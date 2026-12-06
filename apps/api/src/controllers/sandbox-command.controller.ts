import type { Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import { enqueueSandboxCommand } from "../queues/sandbox.queue.js";
import { sandboxCommandSchema } from "../validators/sandbox-command.validator.js";

const commandSelect = {
  id: true,
  command: true,
  status: true,
  output: true,
  outputTruncated: true,
  exitCode: true,
  errorMessage: true,
  timeoutMs: true,
  startedAt: true,
  finishedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const findOwnedSandbox = (sandboxId: string, userId: string) =>
  prisma.sandbox.findFirst({
    where: { id: sandboxId, project: { userId } },
    select: { id: true, status: true, containerId: true },
  });

const findSandboxCommand = (sandboxId: string, commandId: string) =>
  prisma.sandboxCommand.findFirst({
    where: { id: commandId, sandboxId },
    select: commandSelect,
  });

export const createSandboxCommand = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsed = sandboxCommandSchema.safeParse(req.body);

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

  const sandbox = await findOwnedSandbox(req.params.id, req.user!.id);
  if (!sandbox) {
    res.status(404).json({ success: false, message: "Sandbox not found" });
    return;
  }

  if (sandbox.status !== "RUNNING" || !sandbox.containerId) {
    res.status(409).json({
      success: false,
      message: "Sandbox must be running before commands can be executed",
    });
    return;
  }

  const command = await prisma.sandboxCommand.create({
    data: {
      command: parsed.data.command,
      timeoutMs: parsed.data.timeoutMs ?? 60_000,
      sandboxId: sandbox.id,
    },
    select: commandSelect,
  });

  try {
    await enqueueSandboxCommand(sandbox.id, command.id);
  } catch (error) {
    await prisma.sandboxCommand.update({
      where: { id: command.id },
      data: {
        status: "FAILED",
        errorMessage: "Failed to queue sandbox command",
        finishedAt: new Date(),
      },
    });

    throw error;
  }

  res.status(202).json({
    success: true,
    message: "Sandbox command queued",
    data: { command },
  });
};

export const getSandboxCommand = async (
  req: Request<{ id: string; commandId: string }>,
  res: Response,
) => {
  const sandbox = await findOwnedSandbox(req.params.id, req.user!.id);
  if (!sandbox) {
    res.status(404).json({ success: false, message: "Sandbox not found" });
    return;
  }

  const command = await findSandboxCommand(sandbox.id, req.params.commandId);
  if (!command) {
    res.status(404).json({ success: false, message: "Command not found" });
    return;
  }

  res.status(200).json({ success: true, data: { command } });
};

export const killSandboxCommand = async (
  req: Request<{ id: string; commandId: string }>,
  res: Response,
) => {
  const sandbox = await findOwnedSandbox(req.params.id, req.user!.id);
  if (!sandbox) {
    res.status(404).json({ success: false, message: "Sandbox not found" });
    return;
  }

  let command = await findSandboxCommand(sandbox.id, req.params.commandId);
  if (!command) {
    res.status(404).json({ success: false, message: "Command not found" });
    return;
  }

  while (command.status === "QUEUED" || command.status === "RUNNING") {
    const wasQueued = command.status === "QUEUED";
    const updated = await prisma.sandboxCommand.updateMany({
      where: { id: command.id, status: command.status },
      data: wasQueued
        ? { status: "KILLED", finishedAt: new Date() }
        : { status: "CANCELLING" },
    });

    command = await findSandboxCommand(sandbox.id, command.id);
    if (!command) {
      res.status(404).json({ success: false, message: "Command not found" });
      return;
    }

    if (updated.count > 0) {
      break;
    }
  }

  const isActive =
    command.status === "QUEUED" ||
    command.status === "RUNNING" ||
    command.status === "CANCELLING";

  res.status(isActive ? 202 : 200).json({
    success: true,
    message: isActive
      ? "Sandbox command termination requested"
      : "Command has finished",
    data: { command },
  });
};
