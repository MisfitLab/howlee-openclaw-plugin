/**
 * Exponential backoff reconnection loop.
 *
 * Wraps a connect function and retries on failure with increasing delays.
 * Follows the same pattern as Mattermost's runWithReconnect.
 */

export interface ReconnectOptions {
  abortSignal?: AbortSignal;
  initialDelayMs?: number;
  maxDelayMs?: number;
  jitterRatio?: number;
  onError?: (err: unknown) => void;
  onReconnect?: (delayMs: number) => void;
}

export async function runWithReconnect(
  connectFn: () => Promise<void>,
  opts: ReconnectOptions = {},
): Promise<void> {
  const {
    abortSignal,
    initialDelayMs = 2000,
    maxDelayMs = 60000,
    jitterRatio = 0.2,
    onError,
    onReconnect,
  } = opts;

  let delay = initialDelayMs;

  while (!abortSignal?.aborted) {
    try {
      await connectFn();
      // Clean exit — reset delay for next reconnect
      delay = initialDelayMs;
    } catch (err) {
      if (abortSignal?.aborted) break;

      onError?.(err);

      // Add jitter to prevent thundering herd
      const jitter = delay * jitterRatio * (Math.random() * 2 - 1);
      const actualDelay = Math.max(0, delay + jitter);

      onReconnect?.(actualDelay);

      await sleep(actualDelay, abortSignal);
      delay = Math.min(delay * 2, maxDelayMs);
    }
  }
}

function sleep(ms: number, abortSignal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (abortSignal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    abortSignal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}
