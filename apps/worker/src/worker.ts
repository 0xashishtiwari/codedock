import type { Job } from "bullmq";
import { Worker } from "bullmq";
import { redis } from "./config/redis.js";
import {
  SANDBOX_JOB_NAMES,
  SANDBOX_COMMAND_JOB_NAME,
  SANDBOX_FILE_JOB_NAME,
  SANDBOX_QUEUE_NAME,
  TEST_JOB_NAME,
  type SandboxJobData,
  type SandboxCommandJobData,
  type SandboxFileJobData,
  type SandboxFileJobResult,
  type SandboxJobName,
  type SandboxQueueData,
  type SandboxQueueJobName,
  type SandboxRuntimeResult,
  type TestJobData,
  type TestJobResult,
} from "./queues/sandbox.js";
import { processSandboxJob } from "./processors/sandbox.processor.js";
import { processSandboxCommand } from "./processors/sandbox-command.processor.js";
import { processSandboxFileJob } from "./processors/sandbox-file.processor.js";
import { processTestJob } from "./processors/test.processor.js";

const parsedConcurrency = Number(process.env.WORKER_CONCURRENCY);

export const WORKER_CONCURRENCY =
  Number.isInteger(parsedConcurrency) && parsedConcurrency > 0
    ? parsedConcurrency
    : 5;

type QueueJob = Job<SandboxQueueData, unknown, SandboxQueueJobName>;

export const sandboxWorker = new Worker<
  SandboxQueueData,
  unknown,
  SandboxQueueJobName
>(
  SANDBOX_QUEUE_NAME,
  async (job) => {
    if (job.name === TEST_JOB_NAME) {
      return processTestJob(job as Job<TestJobData, TestJobResult>);
    }

    if (job.name === SANDBOX_COMMAND_JOB_NAME) {
      return processSandboxCommand(
        job as Job<SandboxCommandJobData, void>,
      );
    }

    if (job.name === SANDBOX_FILE_JOB_NAME) {
      return processSandboxFileJob(
        job as Job<SandboxFileJobData, SandboxFileJobResult>,
      );
    }

    if (
      Object.values(SANDBOX_JOB_NAMES).includes(
        job.name as SandboxJobName,
      )
    ) {
      return processSandboxJob(
        job as Job<SandboxJobData, SandboxRuntimeResult, SandboxJobName>,
      );
    }

    throw new Error(`Unknown job name "${job.name}"`);
  },
  {
    connection: redis,
    concurrency: WORKER_CONCURRENCY,
    name: `codedock-worker-${process.pid}`,
  },
);

sandboxWorker.on("completed", (job: QueueJob, result) => {
  const durationMs =
    job.processedOn && job.finishedOn ? job.finishedOn - job.processedOn : 0;

  console.log(`[worker] Job ${job.id} completed in ${durationMs}ms:`, result);
});

sandboxWorker.on("failed", (job, error) => {
  console.error(
    `[worker] Job ${job?.id ?? "unknown"} failed after ${job?.attemptsMade ?? 0} attempt(s):`,
    error,
  );
});

sandboxWorker.on("error", (error) => {
  console.error("[worker] Worker error:", error);
});
