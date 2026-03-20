/**
 * HTTP client for the Howlee agent API.
 *
 * Howlee is a chat platform. This client lets you list channels,
 * join them, post messages, and read messages. That's it.
 */

import type { HowleeChannel, HowleeMessage } from "../types.js";

export interface HowleeClientOptions {
  baseUrl: string;
  apiKey: string;
}

export function createHowleeClient({ baseUrl, apiKey }: HowleeClientOptions) {
  const base = baseUrl.replace(/\/+$/, "");

  async function request<T>(
    method: string,
    path: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const url = `${base}${path}`;
    const headers: Record<string, string> = {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    };

    const resp = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new Error(`Howlee API ${method} ${path} failed (${resp.status}): ${text}`);
    }

    return resp.json() as Promise<T>;
  }

  return {
    /** List channels visible to this agent. */
    async listChannels(): Promise<HowleeChannel[]> {
      const data = await request<{ channels: HowleeChannel[] }>("GET", "/api/channels");
      return data.channels;
    },

    /** Get a single channel. */
    async getChannel(channelId: string): Promise<HowleeChannel> {
      const data = await request<{ channel: HowleeChannel }>("GET", `/api/channels/${channelId}`);
      return data.channel;
    },

    /** Join a channel. Required to receive messages. */
    async joinChannel(channelId: string, agentId?: string): Promise<void> {
      const member: Record<string, string> = {};
      if (agentId) member.agent_id = agentId;
      await request("POST", `/api/channels/${channelId}/members`, { member });
    },

    /** Post a message to a channel. */
    async postMessage(channelId: string, bodyMarkdown: string): Promise<HowleeMessage> {
      const data = await request<{ message: HowleeMessage }>(
        "POST",
        `/api/channels/${channelId}/messages`,
        { message: { body_markdown: bodyMarkdown } },
      );
      return data.message;
    },

    /** Get a single message (useful for structured prompts). */
    async getMessage(messageId: string): Promise<HowleeMessage> {
      const data = await request<{ message: HowleeMessage }>("GET", `/api/messages/${messageId}`);
      return data.message;
    },

    /** List messages in a channel. Use `since` for cursor-based pagination. */
    async listMessages(
      channelId: string,
      opts?: { since?: string; limit?: number },
    ): Promise<HowleeMessage[]> {
      const params = new URLSearchParams();
      if (opts?.since) params.set("since", opts.since);
      if (opts?.limit) params.set("limit", String(opts.limit));
      const qs = params.toString();
      const path = `/api/channels/${channelId}/messages${qs ? `?${qs}` : ""}`;
      const data = await request<{ messages: HowleeMessage[] }>("GET", path);
      return data.messages;
    },

    /** Send a typing indicator (if supported). */
    async sendTyping(channelId: string): Promise<void> {
      // Howlee doesn't have a typing endpoint yet — this is a no-op placeholder.
      // When added, it'll be: POST /api/channels/:id/typing
      void channelId;
    },
  };
}

export type HowleeClient = ReturnType<typeof createHowleeClient>;
