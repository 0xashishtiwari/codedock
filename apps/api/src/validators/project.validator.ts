import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Project name is required")
  .max(100, "Project name must be at most 100 characters");

const descriptionSchema = z
  .string()
  .trim()
  .max(1000, "Description must be at most 1000 characters")
  .nullable();

export const createProjectSchema = z.object({
  name: nameSchema,
  description: descriptionSchema.optional(),
});

export const updateProjectSchema = z
  .object({
    name: nameSchema.optional(),
    description: descriptionSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    message: "Provide at least one field to update",
  });

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
