/**
 * Howlee channel monitor — the core inbound message handler.
 *
 * Connects to Howlee's SSE stream, processes incoming messages,
 * and dispatches them to the OpenClaw reply pipeline.
 *
 * This is the Howlee equivalent of Mattermost's monitorMattermostProvider,
 * but dramatically simpler because:
 * - SSE instead of WebSocket (no auth handshake, built-in reconnect semantics)
 * - No threads, reactions, slash commands, or model picker
 * - No DM/group distinction — Howlee has channels only
 * - Filtering uses author_type + directed_to_id instead of mention gating
 */

import { connectSSE } from "./monitor-sse.js";
import { runWithReconnect } from "./reconnect.js";
import { deliverHowleeReply } from "./reply-delivery.js";
import { createHowleeClient } from "./client.js";
import type { HowleeMessage, ResolvedHowleeAccount } from "../types.js";
import type { PluginRuntime } from "../runtime.js";

/** Simple TTL-based dedup cache. */
function createDedupeCache(ttlMs: number, maxSize: number) {
  const seen = new Map<string, number>();

  return {
    /** Returns true if this key is a duplicate. Adds it if new. */
    check(key: string): boolean {
      const now = Date.now();
      // Evict expired entries periodically
      if (seen.size > maxSize) {
        for (const [k, ts] of seen) {
          if (now - ts > ttlMs) seen.delete(k);
        }
      }
      if (seen.has(key)) return true;
      seen.set(key, now);
      return false;
    },
  };
}

export interface MonitorHowleeOptions {
  account: ResolvedHowleeAccount;
  config: any; // OpenClawConfig
  runtime: PluginRuntime;
  abortSignal?: AbortSignal;
  statusSink?: (status: Record<string, unknown>) => void;
}

/**
 * Start monitoring a Howlee account.
 *
 * Connects to SSE, processes inbound messages, and dispatches
 * them through the OpenClaw reply pipeline.
 */
export async function monitorHowleeProvider(opts: MonitorHowleeOptions): Promise<void> {
  const { account, config, runtime, abortSignal, statusSink } = opts;
  const core = runtime;

  const client = createHowleeClient({
    baseUrl: account.baseUrl,
    apiKey: account.apiKey,
  });

  const dedupe = createDedupeCache(60_000, 2000);
  let lastEventId: string | undefined;

  async function handleMessage(message: HowleeMessage): Promise<void> {
    // Track last event ID for reconnection
    if (message.id) {
      lastEventId = message.id;
    }

    // --- Filtering ---

    // Skip duplicate messages
    if (dedupe.check(message.id)) return;

    // Only process messages from humans (unless agent-to-agent is desired)
    if (message.author_type !== "user") return;

    // Skip empty messages
    if (!message.body_markdown?.trim()) return;

    // Skip system messages
    if (message.kind === "system") return;

    // --- Route to agent ---

    const route = core.channel.routing.resolveAgentRoute({
      channel: "howlee",
      accountId: account.accountId,
      cfg: config,
    });

    if (!route) {
      core.log?.(`[howlee] No agent route for account ${account.accountId}`);
      return;
    }

    // --- Build inbound context ---

    const senderName = message.author?.name ?? "Unknown";
    const chatType = "channel";

    const ctxPayload = core.channel.reply.finalizeInboundContext({
      Body: message.body_markdown,
      From: `howlee:${message.channel_id}`,
      To: account.agentId ?? account.accountId,
      SessionKey: `howlee:${account.accountId}:${message.channel_id}`,
      ChatType: chatType,
      Provider: "howlee",
      SenderName: senderName,
      channel: "howlee",
      accountId: account.accountId,
      agentId: route.agentId,
      messageId: message.id,
      channelId: message.channel_id,
    });

    // --- Dispatch through reply pipeline ---

    const agentId = route.agentId;
    const to = `howlee:${message.channel_id}`;
    const textLimit = 4000;

    // Create reply pipeline with typing indicator
    const { typingCallbacks, ...replyPipeline } = createReplyPipeline({
      cfg: config,
      agentId,
      channel: "howlee",
      accountId: account.accountId,
      typing: {
        start: () => client.sendTyping(message.channel_id),
        onStartError: (err: unknown) => {
          core.error?.(`[howlee] Typing indicator failed: ${err}`);
        },
      },
    });

    const { dispatcher, replyOptions, markDispatchIdle } =
      core.channel.reply.createReplyDispatcherWithTyping({
        ...replyPipeline,
        humanDelay: core.channel.reply.resolveHumanDelayConfig(config, agentId),
        typingCallbacks,
        deliver: async (payload: any) => {
          const text = payload.text ?? payload.body ?? "";
          const chunkText = core.channel.text.chunkMarkdownText.bind(core.channel.text);
          await deliverHowleeReply({
            account,
            channelId: message.channel_id,
            text,
            chunkText,
          });
        },
        onError: (err: unknown) => {
          core.error?.(`[howlee] Reply delivery failed: ${err}`);
        },
      });

    await core.channel.reply.withReplyDispatcher({
      dispatcher,
      onSettled: () => markDispatchIdle(),
      run: () =>
        core.channel.reply.dispatchReplyFromConfig({
          ctx: ctxPayload,
          cfg: config,
          dispatcher,
          replyOptions,
        }),
    });
  }

  // --- Connect and run ---

  statusSink?.({ baseUrl: account.baseUrl, connected: false });

  await runWithReconnect(
    () =>
      connectSSE({
        baseUrl: account.baseUrl,
        apiKey: account.apiKey,
        lastEventId,
        abortSignal,
        onMessage: handleMessage,
        onTruncated: (data) => {
          core.log?.(
            `[howlee] SSE truncated — oldest replayed: ${data.oldest_replayed_id}`,
          );
        },
        onConnected: () => {
          statusSink?.({ connected: true, lastConnectedAt: Date.now(), lastError: null });
          core.log?.(`[howlee] SSE connected for account ${account.accountId}`);
        },
        onDisconnected: (reason) => {
          statusSink?.({ connected: false });
          core.log?.(`[howlee] SSE disconnected: ${reason}`);
        },
      }),
    {
      abortSignal,
      onError: (err) => {
        core.error?.(`[howlee] SSE connection failed: ${err}`);
        statusSink?.({ lastError: String(err), connected: false });
      },
      onReconnect: (delayMs) => {
        core.log?.(`[howlee] Reconnecting in ${Math.round(delayMs / 1000)}s`);
      },
    },
  );
}

/**
 * Create reply pipeline adapter.
 *
 * When running inside OpenClaw, this delegates to:
 *   import { createChannelReplyPipeline } from "openclaw/plugin-sdk/channel-reply-pipeline";
 *
 * For standalone development, we provide a minimal shim.
 */
function createReplyPipeline(params: {
  cfg: any;
  agentId: string;
  channel: string;
  accountId: string;
  typing?: {
    start: () => Promise<void>;
    onStartError?: (err: unknown) => void;
  };
}) {
  // NOTE: Replace with SDK import when running inside OpenClaw:
  // return createChannelReplyPipeline(params);

  const typingCallbacks = {
    onTypingStart: params.typing?.start,
    onTypingStartError: params.typing?.onStartError,
  };

  return {
    cfg: params.cfg,
    agentId: params.agentId,
    channel: params.channel,
    accountId: params.accountId,
    typingCallbacks,
  };
}
