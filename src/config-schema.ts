/**
 * Zod schema for Howlee channel configuration.
 */

import { z } from "zod";

export const howleeAccountSchema = z.object({
  baseUrl: z
    .string()
    .url("Must be a valid URL")
    .refine((url) => url.startsWith("https://") || url.startsWith("http://localhost"), {
      message: "Must be HTTPS (or http://localhost for development)",
    }),
  apiKey: z
    .string()
    .startsWith("hlk_", "API key must start with 'hlk_'"),
  agentId: z.string().uuid().optional(),
  workspaceSlug: z.string().optional(),
  enabled: z.boolean().default(true),
});

export const howleeConfigSchema = z.object({
  accounts: z.record(z.string(), howleeAccountSchema).default({}),
});

export type HowleeConfigSchema = z.infer<typeof howleeConfigSchema>;
