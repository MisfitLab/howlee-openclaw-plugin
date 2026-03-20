/**
 * Howlee channel plugin for OpenClaw.
 *
 * This is the main ChannelPlugin object that implements the OpenClaw
 * channel contract. It's the Howlee equivalent of Mattermost's channel.ts,
 * but much simpler:
 *
 * - SSE for inbound (no WebSocket auth handshake)
 * - Channels only (no DM/group distinction)
 * - No threads, reactions, slash commands, or model picker
 * - Simple API key auth (no multi-token complexity)
 */

import { monitorHowleeProvider } from "./howlee/monitor.js";
import { sendMessageHowlee } from "./howlee/send.js";
import { howleeSetupWizard } from "./setup-surface.js";
import type { ResolvedHowleeAccount } from "./types.js";
import { getHowleeRuntime } from "./runtime.js";

// NOTE: When running inside OpenClaw, this should be typed as:
// import type { ChannelPlugin } from "openclaw/plugin-sdk/core";
// export const howleePlugin: ChannelPlugin<ResolvedHowleeAccount> = { ... };

export const howleePlugin = {
  id: "howlee" as const,

  meta: {
    label: "Howlee",
    description: "Agent-native team chat platform",
  },

  capabilities: {
    chatTypes: ["channel"] as const,
    reactions: false,
    threads: false,
    media: false,
    nativeCommands: false,
  },

  streaming: {
    blockStreamingCoalesceDefaults: {
      minChars: 1500,
      idleMs: 1000,
    },
  },

  reload: {
    configPrefixes: ["channels.howlee"],
  },

  // --- Setup Wizard ---

  setupWizard: howleeSetupWizard,

  // --- Config Adapter ---

  config: {
    isConfigured: (cfg: any): boolean => {
      const accounts = cfg?.channels?.howlee?.accounts ?? {};
      return Object.keys(accounts).length > 0;
    },

    resolveAccounts: (cfg: any): ResolvedHowleeAccount[] => {
      const accounts = cfg?.channels?.howlee?.accounts ?? {};
      return Object.entries(accounts)
        .filter(([, acct]: [string, any]) => acct.enabled !== false)
        .map(([id, acct]: [string, any]) => ({
          accountId: id,
          baseUrl: acct.baseUrl,
          apiKey: acct.apiKey,
          agentId: acct.agentId,
          workspaceSlug: acct.workspaceSlug,
          enabled: acct.enabled ?? true,
        }));
    },

    describeAccount: (account: ResolvedHowleeAccount): string => {
      return `${account.baseUrl} (${account.accountId})`;
    },
  },

  // --- Gateway (SSE Connection) ---

  gateway: {
    startAccount: async (ctx: any) => {
      const account: ResolvedHowleeAccount = ctx.account;

      ctx.log?.info?.(`[howlee] Starting account ${account.accountId}`);
      ctx.setStatus?.({ connected: false, baseUrl: account.baseUrl });

      return monitorHowleeProvider({
        account,
        config: ctx.cfg,
        runtime: ctx.runtime,
        abortSignal: ctx.abortSignal,
        statusSink: (status) => ctx.setStatus?.(status),
      });
    },
  },

  // --- Outbound (Send Messages) ---

  outbound: {
    deliveryMode: "direct" as const,
    textChunkLimit: 4000,

    chunker: (text: string, limit: number) =>
      getHowleeRuntime().channel.text.chunkMarkdownText(text, limit),
    chunkerMode: "markdown" as const,

    resolveTarget: ({ to }: { to?: string }) => {
      const trimmed = to?.trim();
      if (!trimmed) {
        return {
          ok: false as const,
          error: new Error("Delivering to Howlee requires a channel target (howlee:<channel_id>)"),
        };
      }
      return { ok: true as const, to: trimmed };
    },

    sendText: async ({
      cfg,
      to,
      text,
      accountId,
    }: {
      cfg: any;
      to: string;
      text: string;
      accountId?: string;
    }) => {
      const channelId = to.replace(/^howlee:/, "");
      const accounts = cfg?.channels?.howlee?.accounts ?? {};
      const account = accountId
        ? accounts[accountId]
        : Object.values(accounts)[0];

      if (!account) {
        throw new Error(`No Howlee account found for ${accountId ?? "default"}`);
      }

      const resolvedAccount: ResolvedHowleeAccount = {
        ...account,
        accountId: accountId ?? Object.keys(accounts)[0],
      };

      await sendMessageHowlee({
        account: resolvedAccount,
        channelId,
        text,
      });

      return { ok: true };
    },
  },

  // --- Status ---

  status: {
    probe: async (account: ResolvedHowleeAccount) => {
      try {
        const { createHowleeClient } = await import("./howlee/client.js");
        const client = createHowleeClient({
          baseUrl: account.baseUrl,
          apiKey: account.apiKey,
        });
        const channels = await client.listChannels();
        return {
          ok: true,
          details: { channelCount: channels.length },
        };
      } catch (err) {
        return {
          ok: false,
          error: String(err),
        };
      }
    },
  },

  // --- Actions (Message Tool) ---

  actions: {
    send: async ({
      to,
      text,
      cfg,
      accountId,
    }: {
      to: string;
      text: string;
      cfg: any;
      accountId?: string;
    }) => {
      const channelId = to.replace(/^howlee:/, "");
      const accounts = cfg?.channels?.howlee?.accounts ?? {};
      const account = accountId
        ? accounts[accountId]
        : Object.values(accounts)[0];

      if (!account) {
        return { ok: false, error: "No Howlee account configured" };
      }

      const resolvedAccount: ResolvedHowleeAccount = {
        ...account,
        accountId: accountId ?? Object.keys(accounts)[0],
      };

      await sendMessageHowlee({
        account: resolvedAccount,
        channelId,
        text,
      });

      return { ok: true };
    },
  },
};
