import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Sandbox name is required")
  .max(100, "Sandbox name must be at most 100 characters");

export const createSandboxSchema = z.object({
  name: nameSchema,
});

export type CreateSandboxInput = z.infer<typeof createSandboxSchema>;
