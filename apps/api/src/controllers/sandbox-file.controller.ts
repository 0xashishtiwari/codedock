import type { Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import {
  enqueueSandboxFileJob,
  sandboxQueueEvents,
  type SandboxFileJobInput,
  type SandboxFileJobResult,
} from "../queues/sandbox.queue.js";
import {
  createSandboxFileSchema,
  deleteSandboxFileSchema,
  MAX_SANDBOX_FILE_BYTES,
  MAX_SANDBOX_TRANSFER_BYTES,
  renameSandboxFileSchema,
  sandboxPathSchema,
  updateSandboxFileSchema,
  uploadSandboxFileSchema,
} from "../validators/sandbox-file.validator.js";
const FILE_OPERATION_TIMEOUT_MS = 30_000;

const findOwnedSandbox = (sandboxId: string, userId: string) =>
  prisma.sandbox.findFirst({
    where: { id: sandboxId, project: { userId } },
    select: { id: true, status: true },
  });

const validateSandbox = async (
  sandboxId: string,
  userId: string,
  res: Response,
) => {
  const sandbox = await findOwnedSandbox(sandboxId, userId);
  if (!sandbox) {
    res.status(404).json({ success: false, message: "Sandbox not found" });
    return false;
  }

  if (sandbox.status !== "RUNNING") {
    res.status(409).json({
      success: false,
      message: "Start the sandbox before managing its files.",
    });
    return false;
  }

  return true;
};

const executeFileJob = async (
  sandboxId: string,
  operation: SandboxFileJobInput,
): Promise<SandboxFileJobResult> => {
  try {
    await sandboxQueueEvents.waitUntilReady();
    const job = await enqueueSandboxFileJob({ ...operation, sandboxId });
    return (await job.waitUntilFinished(
      sandboxQueueEvents,
      FILE_OPERATION_TIMEOUT_MS,
    )) as SandboxFileJobResult;
  } catch (error) {
    console.error(
      `[api] File worker did not complete ${operation.operation} for sandbox ${sandboxId}:`,
      error,
    );
    return {
      ok: false,
      operation: operation.operation,
      code: "WORKER_UNAVAILABLE",
      message: "The sandbox worker did not respond. Try again shortly.",
    };
  }
};

const errorStatus: Record<string, number> = {
  INVALID_PATH: 400,
  SYMLINK_NOT_ALLOWED: 400,
  NOT_FOUND: 404,
  NOT_DIRECTORY: 400,
  ALREADY_EXISTS: 409,
  TOO_LARGE: 413,
  SANDBOX_NOT_RUNNING: 409,
  WORKER_UNAVAILABLE: 503,
};

const sendJobFailure = (
  res: Response,
  result: SandboxFileJobResult,
): result is Extract<SandboxFileJobResult, { ok: false }> => {
  if (!result.ok) {
    res.status(errorStatus[result.code] ?? 500).json({
      success: false,
      message: result.message,
      code: result.code,
    });
    return true;
  }

  return false;
};

const sendValidationError = (
  res: Response,
  issues: readonly { message: string; path: PropertyKey[] }[],
) => {
  res.status(400).json({
    success: false,
    message: "Validation failed",
    errors: issues.map((issue) => ({
      field: issue.path.join(".") || "query",
      message: issue.message,
    })),
  });
};

const parseQueryPath = (rawPath: unknown, allowRoot: boolean) => {
  return sandboxPathSchema(allowRoot).safeParse(
    rawPath === undefined && allowRoot ? "" : rawPath,
  );
};

export const listSandboxFiles = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsedPath = parseQueryPath(req.query.path, true);
  if (!parsedPath.success) {
    sendValidationError(res, parsedPath.error.issues);
    return;
  }

  if (!(await validateSandbox(req.params.id, req.user!.id, res))) return;
  const result = await executeFileJob(req.params.id, {
    operation: "list",
    path: parsedPath.data,
  });
  if (sendJobFailure(res, result)) return;
  if (result.operation !== "list") throw new Error("Unexpected file list result");

  res.status(200).json({
    success: true,
    data: { entries: result.entries },
  });
};

export const readSandboxFile = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsedPath = parseQueryPath(req.query.path, false);
  if (!parsedPath.success) {
    sendValidationError(res, parsedPath.error.issues);
    return;
  }

  if (!(await validateSandbox(req.params.id, req.user!.id, res))) return;
  const result = await executeFileJob(req.params.id, {
    operation: "read",
    path: parsedPath.data,
  });
  if (sendJobFailure(res, result)) return;
  if (result.operation !== "read") throw new Error("Unexpected file read result");

  res.status(200).json({
    success: true,
    data: { path: parsedPath.data, content: result.content },
  });
};

export const writeSandboxFile = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsed = updateSandboxFileSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }
  if (Buffer.byteLength(parsed.data.content, "utf8") > MAX_SANDBOX_FILE_BYTES) {
    res.status(413).json({
      success: false,
      message: "Files larger than 1 MB cannot be edited in the browser.",
    });
    return;
  }

  if (!(await validateSandbox(req.params.id, req.user!.id, res))) return;
  const result = await executeFileJob(req.params.id, {
    operation: "write",
    ...parsed.data,
  });
  if (sendJobFailure(res, result)) return;
  if (result.operation !== "write") throw new Error("Unexpected file write result");

  res.status(200).json({ success: true, data: { path: parsed.data.path } });
};

export const createSandboxFile = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsed = createSandboxFileSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  if (!(await validateSandbox(req.params.id, req.user!.id, res))) return;
  const result = await executeFileJob(req.params.id, {
    operation: "create",
    path: parsed.data.path,
    entryType: parsed.data.type,
  });
  if (sendJobFailure(res, result)) return;
  if (result.operation !== "create") throw new Error("Unexpected file create result");

  res.status(201).json({ success: true, data: { path: parsed.data.path } });
};

export const deleteSandboxFile = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsed = deleteSandboxFileSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  if (!(await validateSandbox(req.params.id, req.user!.id, res))) return;
  const result = await executeFileJob(req.params.id, {
    operation: "delete",
    path: parsed.data.path,
  });
  if (sendJobFailure(res, result)) return;
  if (result.operation !== "delete") throw new Error("Unexpected file delete result");

  res.status(200).json({ success: true, data: { path: parsed.data.path } });
};

export const renameSandboxFile = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsed = renameSandboxFileSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  if (!(await validateSandbox(req.params.id, req.user!.id, res))) return;
  const result = await executeFileJob(req.params.id, {
    operation: "rename",
    ...parsed.data,
  });
  if (sendJobFailure(res, result)) return;
  if (result.operation !== "rename") {
    throw new Error("Unexpected file rename result");
  }

  res.status(200).json({ success: true, data: { path: parsed.data.newPath } });
};

export const uploadSandboxFile = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsed = uploadSandboxFileSchema.safeParse({
    path: req.query.path ?? "",
    name: req.query.name,
  });
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  if (!Buffer.isBuffer(req.body)) {
    res.status(400).json({
      success: false,
      message: "Upload must use application/octet-stream.",
    });
    return;
  }
  if (req.body.byteLength > MAX_SANDBOX_TRANSFER_BYTES) {
    res.status(413).json({
      success: false,
      message: "Files larger than 10 MB cannot be uploaded.",
    });
    return;
  }

  if (!(await validateSandbox(req.params.id, req.user!.id, res))) return;
  const result = await executeFileJob(req.params.id, {
    operation: "upload",
    path: parsed.data.path,
    fileName: parsed.data.name,
    contentBase64: req.body.toString("base64"),
  });
  if (sendJobFailure(res, result)) return;
  if (result.operation !== "upload") throw new Error("Unexpected file upload result");

  res.status(201).json({ success: true, data: { path: result.path } });
};

export const downloadSandboxFile = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsedPath = parseQueryPath(req.query.path, false);
  if (!parsedPath.success) {
    sendValidationError(res, parsedPath.error.issues);
    return;
  }

  if (!(await validateSandbox(req.params.id, req.user!.id, res))) return;
  const result = await executeFileJob(req.params.id, {
    operation: "download",
    path: parsedPath.data,
  });
  if (sendJobFailure(res, result)) return;
  if (result.operation !== "download") throw new Error("Unexpected file download result");

  const filename = result.fileName.replace(/[^\x20-\x7e"\\]/g, "_").replace(/["\\]/g, "_");
  const encodedFilename = encodeURIComponent(result.fileName).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  const content = Buffer.from(result.contentBase64, "base64");
  res
    .status(200)
    .set({
      "Content-Type": "application/octet-stream",
      "Content-Length": String(content.byteLength),
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodedFilename}`,
      "Cache-Control": "no-store",
    })
    .send(content);
};
