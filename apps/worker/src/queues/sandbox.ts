export const SANDBOX_QUEUE_NAME = "sandbox";
export const TEST_JOB_NAME = "test";
export const SANDBOX_COMMAND_JOB_NAME = "sandbox.command";
export const SANDBOX_FILE_JOB_NAME = "sandbox.files";

export const SANDBOX_JOB_NAMES = {
  create: "sandbox.create",
  start: "sandbox.start",
  stop: "sandbox.stop",
  delete: "sandbox.delete",
} as const;

export type SandboxJobName =
  (typeof SANDBOX_JOB_NAMES)[keyof typeof SANDBOX_JOB_NAMES];

export type SandboxQueueJobName =
  | typeof TEST_JOB_NAME
  | typeof SANDBOX_COMMAND_JOB_NAME
  | typeof SANDBOX_FILE_JOB_NAME
  | SandboxJobName;

// Keep these payload types in sync with apps/api/src/queues/sandbox.queue.ts.
export interface TestJobData {
  message: string;
  requestedBy: string;
  requestedAt: string;
}

export interface SandboxJobData {
  sandboxId: string;
  containerId?: string;
}

export interface SandboxCommandJobData {
  sandboxId: string;
  commandId: string;
}

export type SandboxFileJobData =
  | { sandboxId: string; operation: "list"; path: string }
  | { sandboxId: string; operation: "read"; path: string }
  | {
      sandboxId: string;
      operation: "write";
      path: string;
      content: string;
    }
  | {
      sandboxId: string;
      operation: "create";
      path: string;
      entryType: "file" | "directory";
    }
  | { sandboxId: string; operation: "delete"; path: string }
  | {
      sandboxId: string;
      operation: "rename";
      path: string;
      newPath: string;
    }
  | {
      sandboxId: string;
      operation: "upload";
      path: string;
      fileName: string;
      contentBase64: string;
    }
  | { sandboxId: string; operation: "download"; path: string };

export type SandboxQueueData =
  | TestJobData
  | SandboxJobData
  | SandboxCommandJobData
  | SandboxFileJobData;

export interface SandboxFileEntry {
  name: string;
  path: string;
  type: "file" | "directory" | "symlink";
  size: number;
}

export type SandboxFileJobResult =
  | {
      ok: true;
      operation: "list";
      entries: SandboxFileEntry[];
    }
  | { ok: true; operation: "read"; content: string }
  | {
      ok: true;
      operation: "write" | "create" | "delete" | "rename" | "upload";
      path: string;
    }
  | {
      ok: true;
      operation: "download";
      fileName: string;
      contentBase64: string;
    }
  | {
      ok: false;
      operation: SandboxFileJobData["operation"];
      code: string;
      message: string;
    };

export interface TestJobResult {
  ok: boolean;
  message: string;
  workerId: string;
  processedAt: string;
}

export interface SandboxRuntimeResult {
  sandboxId: string;
  status: "RUNNING" | "STOPPED" | "DELETED" | "MISSING";
  containerId?: string;
  image?: string;
}
