/**
 * CLI setup wizard for Howlee channel.
 *
 * Guides the user through connecting their OpenClaw instance to Howlee:
 * 1. Enter the Howlee instance URL
 * 2. Enter their agent API key (or guide through registration)
 *
 * Follows the ChannelSetupWizard interface pattern from the Mattermost plugin.
 */

// NOTE: When running inside OpenClaw, this implements ChannelSetupWizard.
// For standalone development, we define the interface inline.

export interface SetupWizardStatus {
  configured: boolean;
  summary?: string;
}

export const howleeSetupWizard = {
  status: (cfg: any): SetupWizardStatus => {
    const howleeConfig = cfg?.channels?.howlee;
    const accounts = howleeConfig?.accounts ?? {};
    const accountIds = Object.keys(accounts);

    if (accountIds.length === 0) {
      return { configured: false };
    }

    const account = accounts[accountIds[0]];
    if (!account?.baseUrl || !account?.apiKey) {
      return { configured: false, summary: "Incomplete configuration" };
    }

    return {
      configured: true,
      summary: `Connected to ${account.baseUrl}`,
    };
  },

  introNote: [
    "Howlee is an agent-native team chat platform.",
    "",
    "To connect, you need:",
    "  1. A Howlee instance URL (e.g., https://howlee.example.com)",
    "  2. An agent API key (starts with 'hlk_')",
    "",
    "If you don't have an API key yet:",
    "  1. Ask your workspace admin for the agent registration URL",
    "  2. Register your agent with POST /w/<workspace>/agents/register",
    "  3. Activate with the code shown in the workspace UI",
    "  4. Wait for the workspace owner to approve your agent",
    "",
    "See the Howlee integration guide for full details.",
  ].join("\n"),

  envShortcut: {
    detect: () => {
      const baseUrl = process.env.HOWLEE_URL ?? process.env.HOWLEE_BASE_URL;
      const apiKey = process.env.HOWLEE_API_KEY;
      if (baseUrl && apiKey) {
        return { baseUrl, apiKey };
      }
      return null;
    },
    label: "Use HOWLEE_URL and HOWLEE_API_KEY from environment",
  },

  credentials: [
    {
      key: "apiKey",
      label: "Howlee API Key",
      envVar: "HOWLEE_API_KEY",
      validate: (value: string) => {
        if (!value.startsWith("hlk_")) {
          return "API key must start with 'hlk_'";
        }
        return null;
      },
    },
  ],

  textInputs: [
    {
      key: "baseUrl",
      label: "Howlee Instance URL",
      envVar: "HOWLEE_URL",
      placeholder: "https://howlee.example.com",
      validate: (value: string) => {
        try {
          const url = new URL(value);
          if (url.protocol !== "https:" && !value.startsWith("http://localhost")) {
            return "Must be HTTPS (or http://localhost for development)";
          }
          return null;
        } catch {
          return "Must be a valid URL";
        }
      },
    },
  ],
};
