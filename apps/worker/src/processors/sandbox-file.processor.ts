import type { Job } from "bullmq";
import { prisma } from "../config/prisma.js";
import { getDockerErrorMessage } from "../docker/docker.runtime.js";
import type {
  SandboxFileJobData,
  SandboxFileJobResult,
} from "../queues/sandbox.js";
import { runSandboxFileOperation } from "../services/sandbox-files.js";

const getErrorCode = (message: string) => {
  if (message.includes("not found")) return "NOT_FOUND";
  if (message.includes("already exists") || message.includes("already exists at")) {
    return "ALREADY_EXISTS";
  }
  if (message.includes("too large")) return "TOO_LARGE";
  if (message.includes("Symbolic link")) return "SYMLINK_NOT_ALLOWED";
  if (message.includes("Invalid")) return "INVALID_PATH";
  if (message.includes("Folder")) return "NOT_DIRECTORY";
  return "FILE_OPERATION_FAILED";
};

export const processSandboxFileJob = async (
  job: Job<SandboxFileJobData, SandboxFileJobResult>,
): Promise<SandboxFileJobResult> => {
  const { sandboxId, operation } = job.data;
  const sandbox = await prisma.sandbox.findUnique({
    where: { id: sandboxId },
    select: { status: true, containerId: true },
  });

  if (sandbox?.status !== "RUNNING" || !sandbox.containerId) {
    return {
      ok: false,
      operation,
      code: "SANDBOX_NOT_RUNNING",
      message: "Start the sandbox before managing its files.",
    };
  }

  try {
    switch (job.data.operation) {
      case "list":
        return {
          ok: true,
          operation: "list",
          entries: await runSandboxFileOperation(sandbox.containerId, job.data),
        };
      case "read":
        return {
          ok: true,
          operation: "read",
          content: await runSandboxFileOperation(sandbox.containerId, job.data),
        };
      case "download":
        return {
          ok: true,
          operation: "download",
          ...(await runSandboxFileOperation(sandbox.containerId, job.data)),
        };
      case "write":
      case "create":
      case "delete":
      case "rename":
      case "upload":
        return {
          ok: true,
          operation: job.data.operation,
          ...(await runSandboxFileOperation(sandbox.containerId, job.data)),
        };
    }
  } catch (error) {
    const message = getDockerErrorMessage(error);
    console.error(
      `[worker] Failed ${operation} operation for sandbox ${sandboxId}:`,
      message,
    );
    return {
      ok: false,
      operation,
      code: getErrorCode(message),
      message,
    };
  }
};
