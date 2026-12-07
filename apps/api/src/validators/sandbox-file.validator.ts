import { z } from "zod";

const isSafeRelativePath = (path: string, allowRoot: boolean) => {
  if (
    Buffer.byteLength(path, "utf8") > 1_024 ||
    path.startsWith("/") ||
    path.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(path)
  ) {
    return false;
  }

  if (!path) return allowRoot;
  return path
    .split("/")
    .every((part) => part.length > 0 && part !== "." && part !== "..");
};

export const sandboxPathSchema = (allowRoot = false) =>
  z.string().refine(
    (path) => isSafeRelativePath(path, allowRoot),
    "Path must be relative to /workspace and cannot contain . or .. segments",
  );

export const createSandboxFileSchema = z.object({
  path: sandboxPathSchema(),
  type: z.enum(["file", "directory"]),
});

export const updateSandboxFileSchema = z.object({
  path: sandboxPathSchema(),
  content: z.string(),
});

export const deleteSandboxFileSchema = z.object({
  path: sandboxPathSchema(),
});

export const renameSandboxFileSchema = z
  .object({
    path: sandboxPathSchema(),
    newPath: sandboxPathSchema(),
  })
  .refine((value) => value.path !== value.newPath, {
    message: "The new path must be different from the current path",
    path: ["newPath"],
  });

export const uploadSandboxFileSchema = z.object({
  path: sandboxPathSchema(true),
  name: z
    .string()
    .min(1)
    .max(255)
    .refine(
      (name) =>
        name !== "." &&
        name !== ".." &&
        !name.includes("/") &&
        !name.includes("\\") &&
        !/[\u0000-\u001f\u007f]/.test(name),
      "File name is invalid",
    ),
});

export const MAX_SANDBOX_FILE_BYTES = 1_000_000;
export const MAX_SANDBOX_TRANSFER_BYTES = 10_000_000;
