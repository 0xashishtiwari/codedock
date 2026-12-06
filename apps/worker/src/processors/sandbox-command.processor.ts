import type { Job } from "bullmq";
import { prisma } from "../config/prisma.js";
import {
  cleanupSandboxCommand,
  getDockerErrorMessage,
  startSandboxCommand,
  terminateSandboxCommand,
} from "../docker/docker.runtime.js";
import type { SandboxCommandJobData } from "../queues/sandbox.js";

const OUTPUT_POLL_INTERVAL_MS = 250;

export const processSandboxCommand = async (
  job: Job<SandboxCommandJobData>,
): Promise<void> => {
  const { commandId, sandboxId } = job.data;
  const started = await prisma.sandboxCommand.updateMany({
    where: { id: commandId, sandboxId, status: "QUEUED" },
    data: { status: "RUNNING", startedAt: new Date() },
  });

  if (started.count === 0) {
    return;
  }

  const command = await prisma.sandboxCommand.findUnique({
    where: { id: commandId },
    select: { command: true, timeoutMs: true },
  });
  const sandbox = await prisma.sandbox.findUnique({
    where: { id: sandboxId },
    select: { status: true, containerId: true },
  });

  if (!command || !sandbox || sandbox.status !== "RUNNING" || !sandbox.containerId) {
    await prisma.sandboxCommand.updateMany({
      where: { id: commandId, status: "RUNNING" },
      data: {
        status: "FAILED",
        errorMessage: "Sandbox runtime is not available",
        finishedAt: new Date(),
      },
    });
    return;
  }

  let execution;
  try {
    execution = await startSandboxCommand(
      sandbox.containerId,
      command.command,
      commandId,
    );
  } catch (error) {
    await prisma.sandboxCommand.updateMany({
      where: { id: commandId, status: { in: ["RUNNING", "CANCELLING"] } },
      data: {
        status: "FAILED",
        errorMessage: getDockerErrorMessage(error),
        finishedAt: new Date(),
      },
    });
    throw error;
  }

  const executionStartedAt = Date.now();
  let stopReason: "cancelled" | "timed_out" | null = null;
  let terminationError: string | null = null;
  let terminationComplete = false;
  let checking = false;
  let persistedOutput = "";
  let persistedOutputTruncated = false;

  const syncExecution = async () => {
    if (checking) {
      return;
    }

    checking = true;
    try {
      const current = await prisma.sandboxCommand.findUnique({
        where: { id: commandId },
        select: { status: true },
      });
      if (!current) {
        throw new Error(`Sandbox command ${commandId} was deleted while running`);
      }

      const output = execution.getOutput();
      if (
        output.output !== persistedOutput ||
        output.outputTruncated !== persistedOutputTruncated
      ) {
        await prisma.sandboxCommand.updateMany({
          where: {
            id: commandId,
            status: { in: ["RUNNING", "CANCELLING"] },
          },
          data: output,
        });
        persistedOutput = output.output;
        persistedOutputTruncated = output.outputTruncated;
      }

      if (current.status === "CANCELLING" && !stopReason) {
        stopReason = "cancelled";
      } else if (
        !stopReason &&
        Date.now() - executionStartedAt >= command.timeoutMs
      ) {
        stopReason = "timed_out";
        await prisma.sandboxCommand.updateMany({
          where: { id: commandId, status: "RUNNING" },
          data: { status: "CANCELLING" },
        });
      }

      if (stopReason && !terminationComplete) {
        try {
          await terminateSandboxCommand(sandbox.containerId!, commandId);
          terminationComplete = true;
        } catch (error) {
          terminationError = getDockerErrorMessage(error);
          console.error(
            `[worker] Failed to terminate sandbox command ${commandId}:`,
            terminationError,
          );
        }
      }
    } finally {
      checking = false;
    }
  };

  const interval = setInterval(() => {
    void syncExecution().catch((error: unknown) => {
      console.error(
        `[worker] Failed to sync sandbox command ${commandId}:`,
        error,
      );
    });
  }, OUTPUT_POLL_INTERVAL_MS);

  try {
    const result = await execution.completion;
    clearInterval(interval);
    await syncExecution();

    const output = execution.getOutput();
    const current = await prisma.sandboxCommand.findUnique({
      where: { id: commandId },
      select: { status: true },
    });
    const wasCancelled =
      current?.status === "CANCELLING" || stopReason === "cancelled";
    const timedOut = stopReason === "timed_out";
    const status: "FAILED" | "KILLED" | "COMPLETED" = terminationError
      ? "FAILED"
      : timedOut
        ? "FAILED"
        : wasCancelled
          ? "KILLED"
          : result.exitCode === 0
            ? "COMPLETED"
            : "FAILED";
    const errorMessage = terminationError
      ? `Failed to terminate command: ${terminationError}`
      : timedOut
        ? `Command timed out after ${command.timeoutMs}ms`
        : !wasCancelled && result.exitCode !== 0
          ? `Command exited with code ${result.exitCode ?? "unknown"}`
          : null;

    const finalData = {
      ...output,
      status,
      exitCode: result.exitCode,
      errorMessage,
      finishedAt: new Date(),
    };
    const updatedRunning = await prisma.sandboxCommand.updateMany({
      where: { id: commandId, status: "RUNNING" },
      data: finalData,
    });

    if (updatedRunning.count === 0) {
      await prisma.sandboxCommand.updateMany({
        where: { id: commandId, status: "CANCELLING" },
        data: finalData,
      });
    }
  } catch (error) {
    clearInterval(interval);
    const output = execution.getOutput();
    await prisma.sandboxCommand.updateMany({
      where: { id: commandId, status: { in: ["RUNNING", "CANCELLING"] } },
      data: {
        ...output,
        status: "FAILED",
        errorMessage: getDockerErrorMessage(error),
        finishedAt: new Date(),
      },
    });
    throw error;
  } finally {
    clearInterval(interval);
    await cleanupSandboxCommand(sandbox.containerId, commandId).catch((error) => {
      console.error(
        `[worker] Failed to clean up sandbox command ${commandId}:`,
        getDockerErrorMessage(error),
      );
    });
  }
};
