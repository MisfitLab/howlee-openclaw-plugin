/**
 * SSE connection to Howlee's event stream.
 *
 * Connects to GET /api/events with text/event-stream accept header.
 * Parses SSE events and invokes callbacks for messages.
 * Handles heartbeat and truncated events internally.
 */

import type { HowleeMessage } from "../types.js";

export interface SSEConnectionOptions {
  baseUrl: string;
  apiKey: string;
  lastEventId?: string;
  abortSignal?: AbortSignal;
  onMessage: (message: HowleeMessage) => Promise<void>;
  onTruncated?: (data: { oldest_replayed_id: string; oldest_replayed_at: string }) => void;
  onConnected?: () => void;
  onDisconnected?: (reason: string) => void;
}

/**
 * Connect to Howlee SSE and process events until disconnected or aborted.
 * Throws on connection failure so the caller can implement reconnect logic.
 */
export async function connectSSE(opts: SSEConnectionOptions): Promise<void> {
  const base = opts.baseUrl.replace(/\/+$/, "");
  const params = new URLSearchParams();
  if (opts.lastEventId) {
    params.set("last_event_id", opts.lastEventId);
  }
  const qs = params.toString();
  const url = `${base}/api/events${qs ? `?${qs}` : ""}`;

  const resp = await fetch(url, {
    method: "GET",
    headers: {
      "x-api-key": opts.apiKey,
      Accept: "text/event-stream",
    },
    signal: opts.abortSignal,
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Howlee SSE connection failed (${resp.status}): ${text}`);
  }

  if (!resp.body) {
    throw new Error("Howlee SSE response has no body");
  }

  opts.onConnected?.();

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let currentEvent = "";
  let currentData = "";
  let currentId = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      // Keep the last incomplete line in the buffer
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (line === "") {
          // Empty line = end of event
          if (currentEvent && currentData) {
            await dispatchEvent(opts, currentEvent, currentData, currentId);
          }
          currentEvent = "";
          currentData = "";
          currentId = "";
        } else if (line.startsWith("event: ")) {
          currentEvent = line.slice(7);
        } else if (line.startsWith("data: ")) {
          currentData += (currentData ? "\n" : "") + line.slice(6);
        } else if (line.startsWith("id: ")) {
          currentId = line.slice(4);
        }
        // Ignore comments (lines starting with ':') and unknown fields
      }
    }
  } finally {
    reader.releaseLock();
    opts.onDisconnected?.("stream ended");
  }
}

async function dispatchEvent(
  opts: SSEConnectionOptions,
  event: string,
  data: string,
  id: string,
): Promise<void> {
  if (event === "heartbeat") {
    return; // Ignore heartbeats
  }

  if (event === "truncated") {
    try {
      const parsed = JSON.parse(data);
      opts.onTruncated?.(parsed);
    } catch {
      // Ignore malformed truncated events
    }
    return;
  }

  if (event === "message") {
    try {
      const message = JSON.parse(data) as HowleeMessage;
      // Use the SSE id if available, fall back to message.id
      if (id && !message.id) {
        message.id = id;
      }
      await opts.onMessage(message);
    } catch (err) {
      // Log but don't crash on malformed message events
      console.error("[howlee] Failed to parse SSE message event:", err);
    }
  }
}
