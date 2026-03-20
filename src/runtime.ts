/**
 * Runtime store — singleton reference to the OpenClaw plugin runtime.
 *
 * Set during plugin registration, accessed by all plugin code.
 * Follows the same pattern as the Mattermost plugin.
 */

// NOTE: When running inside OpenClaw, uncomment and use the SDK:
// import { createPluginRuntimeStore } from "openclaw/plugin-sdk/runtime-store";
// import type { PluginRuntime } from "openclaw/plugin-sdk/mattermost";

// For standalone development, we use a minimal implementation:

export interface PluginRuntime {
  channel: {
    reply: {
      createReplyDispatcherWithTyping: (opts: any) => any;
      dispatchReplyFromConfig: (opts: any) => Promise<void>;
      withReplyDispatcher: (opts: any) => Promise<void>;
      finalizeInboundContext: (opts: any) => any;
      resolveHumanDelayConfig: (cfg: any, agentId: string) => any;
    };
    routing: {
      resolveAgentRoute: (opts: any) => any;
    };
    text: {
      chunkMarkdownText: (text: string, limit: number) => string[];
    };
    debounce: {
      createInboundDebouncer: (opts: any) => any;
    };
  };
  config: {
    loadConfig: () => any;
  };
  log?: (...args: any[]) => void;
  error?: (...args: any[]) => void;
}

let _runtime: PluginRuntime | null = null;

export function setHowleeRuntime(runtime: PluginRuntime): void {
  _runtime = runtime;
}

export function getHowleeRuntime(): PluginRuntime {
  if (!_runtime) {
    throw new Error("Howlee runtime not initialized — plugin not registered yet");
  }
  return _runtime;
}
