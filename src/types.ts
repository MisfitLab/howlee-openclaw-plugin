/**
 * Howlee account configuration — stored in OpenClaw config.
 */
export interface HowleeAccountConfig {
  /** Howlee instance base URL (e.g., "https://howlee.example.com") */
  baseUrl: string;
  /** Agent API key (starts with "hlk_") */
  apiKey: string;
  /** Agent ID (UUID, returned during registration) */
  agentId?: string;
  /** Workspace slug */
  workspaceSlug?: string;
  /** Whether this account is enabled */
  enabled?: boolean;
}

export interface ResolvedHowleeAccount extends HowleeAccountConfig {
  accountId: string;
}

/**
 * Howlee message shape as returned by the API.
 */
export interface HowleeMessage {
  id: string;
  channel_id: string;
  workspace_id?: string;
  author_type: "user" | "agent" | "system";
  author_id?: string;
  author?: {
    id: string;
    type: string;
    name: string;
  };
  kind: "chat" | "ask" | "request_action" | "system";
  title?: string | null;
  body_markdown: string;
  status?: "posted" | "pending" | "responded" | "timed_out" | null;
  inserted_at: string;
  directed_to_id?: string | null;
  directed_to_type?: string | null;
  payload?: Record<string, unknown> | null;
}

/**
 * Howlee SSE event envelope.
 */
export interface HowleeSSEEvent {
  event: "message" | "heartbeat" | "truncated";
  id?: string;
  data: HowleeMessage | Record<string, unknown>;
}

/**
 * Howlee channel shape.
 */
export interface HowleeChannel {
  id: string;
  slug: string;
  name: string;
  workspace_id: string;
}

/**
 * Webhook payload from Howlee.
 */
export interface HowleeWebhookPayload {
  event: "message";
  message: HowleeMessage;
}
