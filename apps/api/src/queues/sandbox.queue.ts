import { Queue, QueueEvents } from "bullmq";
import { redis } from "../config/redis.js";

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

export interface TestJobData {
  message: string;
  requestedBy: string;
  requestedAt: string;
}

export interface SandboxJobData {
  sandboxId: string;
  // Used by deletion so the container can still be removed if the row is gone.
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

export type SandboxFileJobInput = SandboxFileJobData extends infer T
  ? T extends { sandboxId: string }
    ? Omit<T, "sandboxId">
    : never
  : never;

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

export type SandboxQueueData =
  | TestJobData
  | SandboxJobData
  | SandboxCommandJobData
  | SandboxFileJobData;

export interface TestJobResult {
  ok: boolean;
  message: string;
  workerId: string;
  processedAt: string;
}

export const sandboxQueue = new Queue<
  SandboxQueueData,
  unknown,
  SandboxQueueJobName
>(SANDBOX_QUEUE_NAME, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 2000,
    },
    removeOnComplete: {
      age: 24 * 60 * 60,
      count: 1000,
    },
    removeOnFail: {
      age: 7 * 24 * 60 * 60,
      count: 5000,
    },
  },
});

export const sandboxQueueEvents = new QueueEvents(SANDBOX_QUEUE_NAME, {
  connection: redis,
});

export const enqueueSandboxFileJob = (data: SandboxFileJobData) =>
  sandboxQueue.add(SANDBOX_FILE_JOB_NAME, data, { attempts: 1 });

export const enqueueSandboxJob = async (
  name: SandboxJobName,
  sandboxId: string,
  containerId?: string,
) => {
  const job = await sandboxQueue.add(name, {
    sandboxId,
    ...(containerId ? { containerId } : {}),
  });

  console.log(
    `[api] Queued ${name} job ${job.id} for sandbox ${sandboxId}`,
  );

  return job;
};

export const enqueueSandboxCommand = async (
  sandboxId: string,
  commandId: string,
) => {
  const job = await sandboxQueue.add(
    SANDBOX_COMMAND_JOB_NAME,
    { sandboxId, commandId },
    { attempts: 1 },
  );

  console.log(
    `[api] Queued command ${commandId} for sandbox ${sandboxId} as job ${job.id}`,
  );

  return job;
};

sandboxQueue.on("error", (error) => {
  console.error("[api] Sandbox queue error:", error);
});

sandboxQueueEvents.on("error", (error) => {
  console.error("[api] Sandbox queue events error:", error);
});
