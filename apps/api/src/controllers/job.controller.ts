import type { Request, Response } from "express";
import { z } from "zod";
import {
  SANDBOX_QUEUE_NAME,
  sandboxQueue,
  TEST_JOB_NAME,
} from "../queues/sandbox.queue.js";

const testJobSchema = z.object({
  message: z.string().trim().min(1).max(500).optional(),
});

export const enqueueTestJob = async (req: Request, res: Response) => {
  const parsed = testJobSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  const job = await sandboxQueue.add(TEST_JOB_NAME, {
    message: parsed.data.message ?? "Hello from the CodeDock API",
    requestedBy: req.user!.id,
    requestedAt: new Date().toISOString(),
  });

  res.status(202).json({
    success: true,
    message: "Test job queued successfully",
    data: {
      jobId: job.id,
      name: job.name,
      queue: SANDBOX_QUEUE_NAME,
    },
  });
};

export const getJobStatus = async (req: Request<{ id: string }>, res: Response) => {
  const job = await sandboxQueue.getJob(req.params.id);

  if (!job) {
    res.status(404).json({
      success: false,
      message: "Job not found",
    });
    return;
  }

  const state = await job.getState();

  res.status(200).json({
    success: true,
    data: {
      job: {
        id: job.id,
        name: job.name,
        state,
        data: job.data,
        result: job.returnvalue,
        failedReason: job.failedReason,
        attemptsMade: job.attemptsMade,
        queuedAt: job.timestamp,
        processedOn: job.processedOn,
        finishedOn: job.finishedOn,
      },
    },
  });
};
