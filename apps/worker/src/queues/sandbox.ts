export const SANDBOX_QUEUE_NAME = "sandbox";
export const TEST_JOB_NAME = "test";
export const SANDBOX_COMMAND_JOB_NAME = "sandbox.command";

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

export type SandboxQueueData =
  | TestJobData
  | SandboxJobData
  | SandboxCommandJobData;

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
