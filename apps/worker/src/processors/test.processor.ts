import type { Job } from "bullmq";
import type { TestJobData, TestJobResult } from "../queues/sandbox.js";

export const processTestJob = async (
  job: Job<TestJobData, TestJobResult>,
): Promise<TestJobResult> => {
  console.log(
    `[worker] Job ${job.id} started: "${job.data.message}" (requested by ${job.data.requestedBy})`,
  );

  await job.updateProgress(50);

  const result: TestJobResult = {
    ok: true,
    message: job.data.message,
    workerId: `worker-${process.pid}`,
    processedAt: new Date().toISOString(),
  };

  await job.updateProgress(100);

  return result;
};
