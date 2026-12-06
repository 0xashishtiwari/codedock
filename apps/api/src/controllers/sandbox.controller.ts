import type { Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import {
  SANDBOX_JOB_NAMES,
  enqueueSandboxJob,
} from "../queues/sandbox.queue.js";
import { createSandboxSchema } from "../validators/sandbox.validator.js";

const sandboxSelect = {
  id: true,
  name: true,
  status: true,
  image: true,
  containerId: true,
  errorMessage: true,
  projectId: true,
  createdAt: true,
  updatedAt: true,
} as const;

const formatIssues = (
  issues: readonly { path: PropertyKey[]; message: string }[],
) =>
  issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));

const findOwnedSandbox = (id: string, userId: string) =>
  prisma.sandbox.findFirst({
    where: { id, project: { userId } },
    select: sandboxSelect,
  });

export const createSandbox = async (
  req: Request<{ projectId: string }>,
  res: Response,
) => {
  const parsed = createSandboxSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: formatIssues(parsed.error.issues),
    });
    return;
  }

  const project = await prisma.project.findFirst({
    where: { id: req.params.projectId, userId: req.user!.id },
    select: { id: true },
  });

  if (!project) {
    res.status(404).json({
      success: false,
      message: "Project not found",
    });
    return;
  }

  const sandbox = await prisma.sandbox.create({
    data: {
      name: parsed.data.name,
      projectId: project.id,
    },
    select: sandboxSelect,
  });

  try {
    await enqueueSandboxJob(SANDBOX_JOB_NAMES.create, sandbox.id);
  } catch (error) {
    await prisma.sandbox.update({
      where: { id: sandbox.id },
      data: {
        status: "FAILED",
        errorMessage: "Failed to queue sandbox provisioning",
      },
    });

    throw error;
  }

  res.status(201).json({
    success: true,
    message: "Sandbox created and queued for provisioning",
    data: { sandbox },
  });
};

export const listSandboxes = async (
  req: Request<{ projectId: string }>,
  res: Response,
) => {
  const project = await prisma.project.findFirst({
    where: { id: req.params.projectId, userId: req.user!.id },
    select: { id: true },
  });

  if (!project) {
    res.status(404).json({
      success: false,
      message: "Project not found",
    });
    return;
  }

  const sandboxes = await prisma.sandbox.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: "desc" },
    select: sandboxSelect,
  });

  res.status(200).json({
    success: true,
    data: { sandboxes },
  });
};

export const getSandbox = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const sandbox = await findOwnedSandbox(req.params.id, req.user!.id);

  if (!sandbox) {
    res.status(404).json({
      success: false,
      message: "Sandbox not found",
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: { sandbox },
  });
};

export const startSandbox = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const sandbox = await findOwnedSandbox(req.params.id, req.user!.id);

  if (!sandbox) {
    res.status(404).json({
      success: false,
      message: "Sandbox not found",
    });
    return;
  }

  if (sandbox.status === "DELETING") {
    res.status(409).json({
      success: false,
      message: "Sandbox is being deleted",
    });
    return;
  }

  if (sandbox.status === "RUNNING") {
    res.status(409).json({
      success: false,
      message: "Sandbox is already running",
    });
    return;
  }

  if (!sandbox.containerId) {
    res.status(409).json({
      success: false,
      message: "Sandbox runtime is not ready yet",
    });
    return;
  }

  await enqueueSandboxJob(SANDBOX_JOB_NAMES.start, sandbox.id);

  res.status(202).json({
    success: true,
    message: "Sandbox start queued",
    data: { sandbox },
  });
};

export const stopSandbox = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const sandbox = await findOwnedSandbox(req.params.id, req.user!.id);

  if (!sandbox) {
    res.status(404).json({
      success: false,
      message: "Sandbox not found",
    });
    return;
  }

  if (sandbox.status === "DELETING") {
    res.status(409).json({
      success: false,
      message: "Sandbox is being deleted",
    });
    return;
  }

  if (sandbox.status === "STOPPED") {
    res.status(200).json({
      success: true,
      message: "Sandbox is already stopped",
      data: { sandbox },
    });
    return;
  }

  if (!sandbox.containerId) {
    res.status(409).json({
      success: false,
      message: "Sandbox runtime is not ready yet",
    });
    return;
  }

  await enqueueSandboxJob(SANDBOX_JOB_NAMES.stop, sandbox.id);

  res.status(202).json({
    success: true,
    message: "Sandbox stop queued",
    data: { sandbox },
  });
};

export const deleteSandbox = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const sandbox = await findOwnedSandbox(req.params.id, req.user!.id);

  if (!sandbox) {
    res.status(404).json({
      success: false,
      message: "Sandbox not found",
    });
    return;
  }

  if (sandbox.status === "DELETING") {
    res.status(202).json({
      success: true,
      message: "Sandbox deletion is already in progress",
      data: { sandbox },
    });
    return;
  }

  const deletingSandbox = await prisma.sandbox.update({
    where: { id: sandbox.id },
    data: {
      status: "DELETING",
      errorMessage: null,
    },
    select: sandboxSelect,
  });

  try {
    await enqueueSandboxJob(
      SANDBOX_JOB_NAMES.delete,
      sandbox.id,
      sandbox.containerId ?? undefined,
    );
  } catch (error) {
    await prisma.sandbox.update({
      where: { id: sandbox.id },
      data: {
        status: "FAILED",
        errorMessage: "Failed to queue sandbox deletion",
      },
    });

    throw error;
  }

  res.status(202).json({
    success: true,
    message: "Sandbox deletion queued",
    data: { sandbox: deletingSandbox },
  });
};
