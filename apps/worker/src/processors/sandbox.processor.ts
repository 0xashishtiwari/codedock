import type { Job } from "bullmq";
import {
  deleteSandboxRuntime,
  provisionSandbox,
  startSandboxRuntime,
  stopSandboxRuntime,
} from "../services/sandbox.orchestrator.js";
import {
  SANDBOX_JOB_NAMES,
  type SandboxJobData,
  type SandboxJobName,
  type SandboxRuntimeResult,
} from "../queues/sandbox.js";

export const processSandboxJob = async (
  job: Job<SandboxJobData, SandboxRuntimeResult, SandboxJobName>,
): Promise<SandboxRuntimeResult> => {
  console.log(
    `[worker] Sandbox job ${job.id} started: ${job.name} (sandbox ${job.data.sandboxId})`,
  );

  switch (job.name) {
    case SANDBOX_JOB_NAMES.create:
      return provisionSandbox(job.data.sandboxId);
    case SANDBOX_JOB_NAMES.start:
      return startSandboxRuntime(job.data.sandboxId);
    case SANDBOX_JOB_NAMES.stop:
      return stopSandboxRuntime(job.data.sandboxId);
    case SANDBOX_JOB_NAMES.delete:
      return deleteSandboxRuntime(job.data.sandboxId, job.data.containerId);
    default:
      throw new Error(`Unknown sandbox job name "${job.name}"`);
  }
};
