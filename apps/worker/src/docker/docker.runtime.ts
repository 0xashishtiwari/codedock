import Docker from "dockerode";

export interface SandboxContainerConfig {
  name: string;
  image: string;
  projectId: string;
  sandboxId: string;
}

export interface SandboxRuntimeLimits {
  memoryMb: number;
  cpus: number;
  pidsLimit: number;
  networkMode: string;
}

export interface SandboxCommandExecutionResult {
  exitCode: number | null;
}

export interface SandboxCommandExecution {
  completion: Promise<SandboxCommandExecutionResult>;
  getOutput: () => { output: string; outputTruncated: boolean };
}

interface DockerError {
  statusCode?: number;
  reason?: string;
  message?: string;
  json?: {
    message?: string;
  };
}

const docker = new Docker();

export const SANDBOX_CONTAINER_PREFIX = "codedock-sandbox";

export const sandboxContainerName = (sandboxId: string) =>
  `${SANDBOX_CONTAINER_PREFIX}-${sandboxId}`;

export const getDockerStatusCode = (error: unknown): number | undefined => {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    return (error as DockerError).statusCode;
  }

  return undefined;
};

export const getDockerErrorMessage = (error: unknown): string => {
  if (typeof error === "object" && error !== null) {
    const dockerError = error as DockerError;
    return (
      dockerError.json?.message ??
      dockerError.reason ??
      dockerError.message ??
      "Unknown Docker error"
    );
  }

  return String(error);
};

export const pingDocker = async (): Promise<void> => {
  await docker.ping();
};

export const ensureImage = async (image: string): Promise<void> => {
  try {
    await docker.getImage(image).inspect();
    return;
  } catch (error) {
    if (getDockerStatusCode(error) !== 404) {
      throw error;
    }
  }

  console.log(`[docker] Pulling image "${image}"...`);

  const stream = await docker.pull(image);

  await new Promise<void>((resolve, reject) => {
    docker.modem.followProgress(stream, (error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });

  console.log(`[docker] Image "${image}" is ready`);
};

export const createContainer = async (
  config: SandboxContainerConfig,
  limits: SandboxRuntimeLimits,
) => {
  const options: Docker.ContainerCreateOptions = {
    name: config.name,
    Image: config.image,
    Cmd: ["/bin/sh", "-c", "while :; do sleep 3600; done"],
    WorkingDir: "/workspace",
    Tty: true,
    OpenStdin: true,
    Env: ["HOME=/workspace"],
    Labels: {
      "codedock.managed": "true",
      "codedock.sandboxId": config.sandboxId,
      "codedock.projectId": config.projectId,
    },
    HostConfig: {
      AutoRemove: false,
      Init: true,
      Memory: limits.memoryMb * 1024 * 1024,
      NanoCpus: Math.round(limits.cpus * 1_000_000_000),
      PidsLimit: limits.pidsLimit,
      NetworkMode: limits.networkMode,
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges"],
    },
  };

  return docker.createContainer(options);
};

export const startContainer = async (
  container: Docker.Container,
): Promise<void> => {
  try {
    await container.start();
  } catch (error) {
    // 304 means the container is already running.
    if (getDockerStatusCode(error) !== 304) {
      throw error;
    }
  }
};

export const stopContainer = async (
  container: Docker.Container,
  timeoutSeconds = 10,
): Promise<void> => {
  try {
    await container.stop({ t: timeoutSeconds });
  } catch (error) {
    // 304 means the container is already stopped.
    if (getDockerStatusCode(error) !== 304) {
      throw error;
    }
  }
};

export const removeContainer = async (
  container: Docker.Container,
): Promise<void> => {
  try {
    await container.remove({ force: true, v: true });
  } catch (error) {
    // 404 means it was already removed.
    if (getDockerStatusCode(error) !== 404) {
      throw error;
    }
  }
};

export const inspectContainer = async (container: Docker.Container) => {
  try {
    return await container.inspect();
  } catch (error) {
    if (getDockerStatusCode(error) === 404) {
      return null;
    }

    throw error;
  }
};

export const findContainerByName = async (name: string) => {
  const containers = await docker.listContainers({
    all: true,
    filters: {
      name: [name],
    },
  });

  const match = containers.find((container) =>
    container.Names.includes(`/${name}`),
  );

  return match ? docker.getContainer(match.Id) : null;
};

export const getContainer = (containerId: string) =>
  docker.getContainer(containerId);

const commandPidFile = (commandId: string) =>
  `/tmp/codedock-command-${commandId}.pid`;

const waitForExec = async (container: Docker.Container, command: string) => {
  const exec = await container.exec({
    Cmd: ["sh", "-c", command],
    AttachStdout: true,
    AttachStderr: true,
    Tty: true,
    WorkingDir: "/workspace",
  });
  const stream = await exec.start({ hijack: true, stdin: false });

  await new Promise<void>((resolve, reject) => {
    stream.once("end", resolve);
    stream.once("close", resolve);
    stream.once("error", reject);
  });

  const result = await exec.inspect();
  if (result.ExitCode !== 0) {
    throw new Error(`Sandbox control command failed with exit code ${result.ExitCode}`);
  }
};

export const startSandboxCommand = async (
  containerId: string,
  command: string,
  commandId: string,
): Promise<SandboxCommandExecution> => {
  const container = getContainer(containerId);
  const pidFile = commandPidFile(commandId);
  const exec = await container.exec({
    Cmd: [
      "sh",
      "-c",
      `if command -v setsid >/dev/null 2>&1; then ` +
        `exec setsid sh -c 'printf "group %s\\n" "$$" > "$1"; ` +
        `exec sh -c "$2"' codedock-command "$1" "$2"; ` +
        `else printf "pid %s\\n" "$$" > "$1"; exec sh -c "$2"; fi`,
      "codedock-command",
      pidFile,
      command,
    ],
    AttachStdout: true,
    AttachStderr: true,
    Tty: true,
    WorkingDir: "/workspace",
  });
  const stream = await exec.start({ hijack: true, stdin: false });
  const maxOutputBytes = 1024 * 1024;
  const outputChunks: Buffer[] = [];
  let outputBytes = 0;
  let outputTruncated = false;

  stream.on("data", (chunk: Buffer | string) => {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    const remaining = maxOutputBytes - outputBytes;
    if (remaining > 0) {
      const captured = data.subarray(0, remaining);
      outputChunks.push(captured);
      outputBytes += captured.length;
    }

    if (data.length > remaining) {
      outputTruncated = true;
    }
  });

  const completion = new Promise<SandboxCommandExecutionResult>(
    (resolve, reject) => {
      stream.once("error", reject);
      const inspect = async () => {
        try {
          const result = await exec.inspect();
          resolve({ exitCode: result.ExitCode });
        } catch (error) {
          reject(error);
        }
      };

      stream.once("end", () => void inspect());
      stream.once("close", () => void inspect());
    },
  );

  return {
    completion,
    getOutput: () => ({
      output: Buffer.concat(outputChunks).toString("utf8"),
      outputTruncated,
    }),
  };
};

export const terminateSandboxCommand = async (
  containerId: string,
  commandId: string,
): Promise<void> => {
  const pidFile = commandPidFile(commandId);
  const script =
    `pid_file='${pidFile}'; attempts=0; ` +
    `while [ ! -s "$pid_file" ] && [ "$attempts" -lt 20 ]; do ` +
    "sleep 0.1; attempts=$((attempts + 1)); done; " +
    `if [ -s "$pid_file" ]; then read mode pid < "$pid_file"; ` +
    `case "$pid" in ''|*[!0-9]*) exit 0;; esac; ` +
    `if [ "$mode" = group ]; then ` +
    `kill -TERM -- "-$pid" 2>/dev/null || exit 0; sleep 1; ` +
    `kill -KILL -- "-$pid" 2>/dev/null || true; ` +
    `else collect_tree() { local root_pid="$1"; ` +
    `for child_pid in $(cat "/proc/$root_pid/task/$root_pid/children" 2>/dev/null); ` +
    `do collect_tree "$child_pid"; done; printf '%s ' "$root_pid"; }; ` +
    `pids=$(collect_tree "$pid"); for process_id in $pids; do ` +
    `kill -TERM "$process_id" 2>/dev/null || true; done; sleep 1; ` +
    `for process_id in $pids; do kill -KILL "$process_id" 2>/dev/null || true; ` +
    `done; fi; fi`;

  await waitForExec(getContainer(containerId), script);
};

export const cleanupSandboxCommand = async (
  containerId: string,
  commandId: string,
): Promise<void> => {
  await waitForExec(
    getContainer(containerId),
    `rm -f '${commandPidFile(commandId)}'`,
  );
};
