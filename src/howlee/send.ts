/**
 * Outbound message delivery to Howlee.
 *
 * Posts messages back to a Howlee channel via the REST API.
 * Used by the reply delivery pipeline.
 */

import { createHowleeClient } from "./client.js";
import type { ResolvedHowleeAccount, HowleeMessage } from "../types.js";

export interface SendMessageOptions {
  account: ResolvedHowleeAccount;
  channelId: string;
  text: string;
}

/**
 * Send a single message to a Howlee channel.
 */
export async function sendMessageHowlee(opts: SendMessageOptions): Promise<HowleeMessage> {
  const client = createHowleeClient({
    baseUrl: opts.account.baseUrl,
    apiKey: opts.account.apiKey,
  });
  return client.postMessage(opts.channelId, opts.text);
}
