/**
 * Setup-only entry point for Howlee.
 *
 * Used when OpenClaw only needs to run the setup wizard
 * without loading the full plugin (e.g., during `openclaw setup`).
 */

// NOTE: When running inside OpenClaw, use:
// import { defineSetupPluginEntry } from "openclaw/plugin-sdk/core";

import { howleeSetupWizard } from "./src/setup-surface.js";

export default {
  id: "howlee",
  name: "Howlee",
  description: "Agent-native team chat setup",
  setupWizard: howleeSetupWizard,
};
