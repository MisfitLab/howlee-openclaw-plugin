/**
 * Chunked reply delivery for Howlee.
 *
 * Takes a reply payload from OpenClaw's reply pipeline and delivers
 * it as one or more Howlee messages, respecting message size limits.
 */

import { sendMessageHowlee } from "./send.js";
import type { ResolvedHowleeAccount } from "../types.js";

/** Howlee's practical message size limit. */
const TEXT_CHUNK_LIMIT = 4000;

export interface DeliverReplyOptions {
  account: ResolvedHowleeAccount;
  channelId: string;
  text: string;
  chunkText?: (text: string, limit: number) => string[];
}

/**
 * Deliver a reply to Howlee, chunking if necessary.
 */
export async function deliverHowleeReply(opts: DeliverReplyOptions): Promise<void> {
  const { account, channelId, text, chunkText } = opts;

  if (!text?.trim()) return;

  // If text fits in one message, send directly
  if (text.length <= TEXT_CHUNK_LIMIT) {
    await sendMessageHowlee({ account, channelId, text });
    return;
  }

  // Chunk and send sequentially to preserve order
  const chunks = chunkText
    ? chunkText(text, TEXT_CHUNK_LIMIT)
    : simpleChunk(text, TEXT_CHUNK_LIMIT);

  for (const chunk of chunks) {
    if (chunk.trim()) {
      await sendMessageHowlee({ account, channelId, text: chunk });
    }
  }
}

/**
 * Simple text chunker — splits on newlines near the limit.
 * The SDK's markdown chunker is preferred when available.
 */
function simpleChunk(text: string, limit: number): string[] {
  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > limit) {
    // Try to split at the last newline before the limit
    let splitAt = remaining.lastIndexOf("\n", limit);
    if (splitAt <= 0) {
      // No newline found — split at the limit
      splitAt = limit;
    }
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt).replace(/^\n/, "");
  }

  if (remaining.trim()) {
    chunks.push(remaining);
  }

  return chunks;
}
