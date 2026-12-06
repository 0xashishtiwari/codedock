import { prisma } from "../config/prisma.js";
import {
  createContainer,
  ensureImage,
  findContainerByName,
  getContainer,
  getDockerErrorMessage,
  inspectContainer,
  removeContainer,
  sandboxContainerName,
  startContainer,
  stopContainer,
  type SandboxRuntimeLimits,
} from "../docker/docker.runtime.js";
import type { SandboxRuntimeResult } from "../queues/sandbox.js";

const DEFAULT_SANDBOX_IMAGE = "alpine:3.20";

const positiveNumberFromEnv = (name: string, fallback: number) => {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const getSandboxImage = () =>
  process.env.SANDBOX_IMAGE?.trim() || DEFAULT_SANDBOX_IMAGE;

const getRuntimeLimits = (): SandboxRuntimeLimits => ({
  memoryMb: positiveNumberFromEnv("SANDBOX_MEMORY_MB", 512),
  cpus: positiveNumberFromEnv("SANDBOX_CPUS", 1),
  pidsLimit: positiveNumberFromEnv("SANDBOX_PIDS_LIMIT", 256),
  networkMode: process.env.SANDBOX_NETWORK?.trim() || "none",
});

const findSandbox = (sandboxId: string) =>
  prisma.sandbox.findUnique({ where: { id: sandboxId } });

const markFailed = async (sandboxId: string, error: unknown) => {
  const errorMessage = getDockerErrorMessage(error);

  // updateMany keeps this safe if the sandbox was deleted while the job ran.
  try {
    await prisma.sandbox.updateMany({
      where: { id: sandboxId },
      data: {
        status: "FAILED",
        errorMessage,
      },
    });
  } catch (updateError) {
    console.error(
      `[orchestrator] Failed to record provisioning error for sandbox ${sandboxId}:`,
      updateError,
    );
  }

  return errorMessage;
};

export const provisionSandbox = async (
  sandboxId: string,
): Promise<SandboxRuntimeResult> => {
  const sandbox = await findSandbox(sandboxId);

  if (!sandbox) {
    console.warn(`[orchestrator] Sandbox ${sandboxId} no longer exists`);
    return { sandboxId, status: "MISSING" };
  }

  try {
    if (sandbox.containerId) {
      const existingContainer = getContainer(sandbox.containerId);
      const existingInfo = await inspectContainer(existingContainer);

      if (existingInfo) {
        await startContainer(existingContainer);
        const startedInfo = await inspectContainer(existingContainer);

        if (startedInfo?.State.Running) {
          await prisma.sandbox.update({
            where: { id: sandbox.id },
            data: { status: "RUNNING", errorMessage: null },
          });

          console.log(
            `[orchestrator] Sandbox ${sandbox.id} is running in existing container ${existingContainer.id}`,
          );

          return {
            sandboxId: sandbox.id,
            status: "RUNNING",
            containerId: existingContainer.id,
            image: sandbox.image ?? undefined,
          };
        }

        await removeContainer(existingContainer);
      }

      // The container exited or was removed outside of CodeDock.
      await prisma.sandbox.update({
        where: { id: sandbox.id },
        data: { containerId: null },
      });
    }

    const image = getSandboxImage();
    await ensureImage(image);

    const containerName = sandboxContainerName(sandbox.id);
    const staleContainer = await findContainerByName(containerName);

    if (staleContainer) {
      console.warn(
        `[orchestrator] Removing stale container "${containerName}" before creating a new one`,
      );
      await removeContainer(staleContainer);
    }

    const container = await createContainer(
      {
        name: containerName,
        image,
        projectId: sandbox.projectId,
        sandboxId: sandbox.id,
      },
      getRuntimeLimits(),
    );

    try {
      await startContainer(container);
      const containerInfo = await inspectContainer(container);
      if (!containerInfo?.State.Running) {
        const exitCode = containerInfo?.State.ExitCode;
        throw new Error(
          `Sandbox container exited during startup${exitCode === undefined ? "" : ` with exit code ${exitCode}`}`,
        );
      }
    } catch (error) {
      try {
        await removeContainer(container);
      } catch (cleanupError) {
        console.error(
          `[orchestrator] Failed to remove sandbox container ${container.id} after startup failure:`,
          cleanupError,
        );
      }
      throw error;
    }

    const sandboxStillExists = await prisma.sandbox.findUnique({
      where: { id: sandbox.id },
      select: { id: true },
    });

    if (!sandboxStillExists) {
      await removeContainer(container);
      console.warn(
        `[orchestrator] Sandbox ${sandbox.id} was deleted before its container finished starting`,
      );
      return { sandboxId, status: "DELETED", containerId: container.id };
    }

    await prisma.sandbox.update({
      where: { id: sandbox.id },
      data: {
        status: "RUNNING",
        containerId: container.id,
        image,
        errorMessage: null,
      },
    });

    console.log(
      `[orchestrator] Sandbox ${sandbox.id} is running in container ${container.id}`,
    );

    return {
      sandboxId: sandbox.id,
      status: "RUNNING",
      containerId: container.id,
      image,
    };
  } catch (error) {
    const errorMessage = await markFailed(sandboxId, error);
    console.error(
      `[orchestrator] Failed to provision sandbox ${sandboxId}:`,
      errorMessage,
    );
    throw error;
  }
};

export const startSandboxRuntime = async (
  sandboxId: string,
): Promise<SandboxRuntimeResult> => {
  const sandbox = await findSandbox(sandboxId);

  if (!sandbox) {
    return { sandboxId, status: "MISSING" };
  }

  try {
    if (!sandbox.containerId) {
      throw new Error(
        "Sandbox does not have a container yet. Wait for provisioning to finish.",
      );
    }

    const container = getContainer(sandbox.containerId);
    const info = await inspectContainer(container);

    if (!info) {
      await prisma.sandbox.update({
        where: { id: sandbox.id },
        data: {
          status: "FAILED",
          containerId: null,
          errorMessage: "Sandbox container no longer exists",
        },
      });

      throw new Error(
        "Sandbox container no longer exists. Delete and recreate the sandbox.",
      );
    }

    await startContainer(container);
    await prisma.sandbox.update({
      where: { id: sandbox.id },
      data: { status: "RUNNING", errorMessage: null },
    });

    console.log(
      `[orchestrator] Sandbox ${sandbox.id} started in container ${container.id}`,
    );

    return {
      sandboxId: sandbox.id,
      status: "RUNNING",
      containerId: container.id,
      image: sandbox.image ?? undefined,
    };
  } catch (error) {
    const errorMessage = await markFailed(sandboxId, error);
    console.error(
      `[orchestrator] Failed to start sandbox ${sandboxId}:`,
      errorMessage,
    );
    throw error;
  }
};

export const stopSandboxRuntime = async (
  sandboxId: string,
): Promise<SandboxRuntimeResult> => {
  const sandbox = await findSandbox(sandboxId);

  if (!sandbox) {
    return { sandboxId, status: "MISSING" };
  }

  try {
    if (!sandbox.containerId) {
      await prisma.sandbox.update({
        where: { id: sandbox.id },
        data: { status: "STOPPED", errorMessage: null },
      });

      return { sandboxId: sandbox.id, status: "STOPPED" };
    }

    const container = getContainer(sandbox.containerId);
    const info = await inspectContainer(container);

    if (!info) {
      await prisma.sandbox.update({
        where: { id: sandbox.id },
        data: { status: "STOPPED", containerId: null, errorMessage: null },
      });

      return { sandboxId: sandbox.id, status: "STOPPED" };
    }

    await stopContainer(container);
    await prisma.sandbox.update({
      where: { id: sandbox.id },
      data: { status: "STOPPED", errorMessage: null },
    });

    console.log(
      `[orchestrator] Sandbox ${sandbox.id} stopped in container ${container.id}`,
    );

    return {
      sandboxId: sandbox.id,
      status: "STOPPED",
      containerId: container.id,
      image: sandbox.image ?? undefined,
    };
  } catch (error) {
    const errorMessage = await markFailed(sandboxId, error);
    console.error(
      `[orchestrator] Failed to stop sandbox ${sandboxId}:`,
      errorMessage,
    );
    throw error;
  }
};

export const deleteSandboxRuntime = async (
  sandboxId: string,
  fallbackContainerId?: string,
): Promise<SandboxRuntimeResult> => {
  const sandbox = await findSandbox(sandboxId);
  const containerId = sandbox?.containerId ?? fallbackContainerId;

  try {
    if (containerId) {
      await removeContainer(getContainer(containerId));
    }

    // Also cover the case where the container id was lost from the database.
    const containerByName = await findContainerByName(
      sandboxContainerName(sandboxId),
    );

    if (containerByName) {
      await removeContainer(containerByName);
    }

    if (sandbox) {
      // deleteMany is safe if a project deletion already cascaded the row away.
      await prisma.sandbox.deleteMany({ where: { id: sandboxId } });
    }

    console.log(`[orchestrator] Sandbox ${sandboxId} deleted`);

    return { sandboxId, status: "DELETED" };
  } catch (error) {
    const errorMessage = getDockerErrorMessage(error);

    if (sandbox) {
      await markFailed(sandboxId, error);
    }

    console.error(
      `[orchestrator] Failed to delete sandbox ${sandboxId}:`,
      errorMessage,
    );
    throw error;
  }
};
