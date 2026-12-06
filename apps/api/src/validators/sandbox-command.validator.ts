import { z } from "zod";

export const sandboxCommandSchema = z.object({
  command: z
    .string()
    .trim()
    .min(1, "Command is required")
    .max(10_000, "Command must be at most 10000 characters"),
  timeoutMs: z
    .number()
    .int()
    .min(1_000, "Timeout must be at least 1000ms")
    .max(300_000, "Timeout must be at most 300000ms")
    .optional(),
});
