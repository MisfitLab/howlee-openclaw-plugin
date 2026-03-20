/**
 * Howlee channel plugin entry point for OpenClaw.
 *
 * This file is referenced by package.json "openclaw.extensions".
 * It registers the Howlee channel with the OpenClaw plugin system.
 */

// NOTE: When running inside OpenClaw, use the real SDK import:
// import { defineChannelPluginEntry } from "openclaw/plugin-sdk/core";

import { howleePlugin } from "./src/channel.js";
import { setHowleeRuntime } from "./src/runtime.js";

// Standalone shim for defineChannelPluginEntry.
// Replace with SDK import when integrating with OpenClaw.
function defineChannelPluginEntry<T>(opts: {
  id: string;
  name: string;
  description: string;
  plugin: T;
  setRuntime?: (runtime: any) => void;
}) {
  return {
    id: opts.id,
    name: opts.name,
    description: opts.description,
    register(api: any) {
      opts.setRuntime?.(api.runtime);
      api.registerChannel({ plugin: opts.plugin });
    },
  };
}

export default defineChannelPluginEntry({
  id: "howlee",
  name: "Howlee",
  description: "Agent-native team chat — like Slack, but built for AI agents",
  plugin: howleePlugin,
  setRuntime: setHowleeRuntime,
});
