import type { Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import {
  SANDBOX_JOB_NAMES,
  enqueueSandboxJob,
} from "../queues/sandbox.queue.js";
import {
  createProjectSchema,
  updateProjectSchema,
} from "../validators/project.validator.js";

const projectSummarySelect = {
  id: true,
  name: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: { sandboxes: true },
  },
} as const;

const formatIssues = (issues: readonly { path: PropertyKey[]; message: string }[]) =>
  issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));

export const createProject = async (req: Request, res: Response) => {
  const parsed = createProjectSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: formatIssues(parsed.error.issues),
    });
    return;
  }

  const { name, description } = parsed.data;

  const project = await prisma.project.create({
    data: {
      name,
      description: description ?? null,
      userId: req.user!.id,
    },
    select: projectSummarySelect,
  });

  res.status(201).json({
    success: true,
    message: "Project created successfully",
    data: { project },
  });
};

export const listProjects = async (req: Request, res: Response) => {
  const projects = await prisma.project.findMany({
    where: { userId: req.user!.id },
    orderBy: { updatedAt: "desc" },
    select: projectSummarySelect,
  });

  res.status(200).json({
    success: true,
    data: { projects },
  });
};

export const getProject = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const project = await prisma.project.findFirst({
    where: { id: req.params.id, userId: req.user!.id },
    select: {
      ...projectSummarySelect,
      sandboxes: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!project) {
    res.status(404).json({
      success: false,
      message: "Project not found",
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: { project },
  });
};

export const updateProject = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const parsed = updateProjectSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: formatIssues(parsed.error.issues),
    });
    return;
  }

  const existingProject = await prisma.project.findFirst({
    where: { id: req.params.id, userId: req.user!.id },
    select: { id: true },
  });

  if (!existingProject) {
    res.status(404).json({
      success: false,
      message: "Project not found",
    });
    return;
  }

  const project = await prisma.project.update({
    where: { id: existingProject.id },
    data: parsed.data,
    select: projectSummarySelect,
  });

  res.status(200).json({
    success: true,
    message: "Project updated successfully",
    data: { project },
  });
};

export const deleteProject = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const existingProject = await prisma.project.findFirst({
    where: { id: req.params.id, userId: req.user!.id },
    select: {
      id: true,
      sandboxes: {
        select: {
          id: true,
          containerId: true,
        },
      },
    },
  });

  if (!existingProject) {
    res.status(404).json({
      success: false,
      message: "Project not found",
    });
    return;
  }

  // Remove the containers before the cascade deletes the sandbox rows.
  await Promise.all(
    existingProject.sandboxes.map((sandbox) =>
      enqueueSandboxJob(
        SANDBOX_JOB_NAMES.delete,
        sandbox.id,
        sandbox.containerId ?? undefined,
      ),
    ),
  );

  await prisma.project.delete({ where: { id: existingProject.id } });

  res.status(200).json({
    success: true,
    message: "Project deleted successfully",
  });
};
