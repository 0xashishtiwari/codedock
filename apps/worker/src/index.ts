import "dotenv/config";
import { prisma } from "./config/prisma.js";
import { redis, redisTarget } from "./config/redis.js";
import {
  getDockerErrorMessage,
  pingDocker,
} from "./docker/docker.runtime.js";
import { SANDBOX_QUEUE_NAME } from "./queues/sandbox.js";
import { startSandboxTerminalServer } from "./websockets/sandbox-terminal.js";
import { sandboxWorker, WORKER_CONCURRENCY } from "./worker.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;
const parsedTerminalPort = Number(process.env.TERMINAL_PORT);
const terminalPort =
  Number.isInteger(parsedTerminalPort) &&
  parsedTerminalPort > 0 &&
  parsedTerminalPort <= 65_535
    ? parsedTerminalPort
    : 4001;
const sandboxTerminalServer = startSandboxTerminalServer(terminalPort);

const shutdown = async (signal: NodeJS.Signals) => {
  console.log(`[worker] ${signal} received, finishing in-flight jobs...`);

  const forceExit = setTimeout(() => {
    console.error("[worker] Shutdown timed out, exiting forcefully");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  try {
    await sandboxTerminalServer.close();
    await sandboxWorker.close();
    await redis.quit();
    await prisma.$disconnect();
  } catch (error) {
    console.error("[worker] Error while shutting down:", error);
  } finally {
    clearTimeout(forceExit);
  }

  console.log("[worker] Shutdown complete");
  process.exit(0);
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

console.log(
  `[worker] Listening on "${SANDBOX_QUEUE_NAME}" queue at ${redisTarget} (concurrency: ${WORKER_CONCURRENCY})`,
);

void pingDocker()
  .then(() => {
    console.log("[worker] Docker engine connected");
  })
  .catch((error) => {
    console.error(
      "[worker] Docker engine is not reachable:",
      getDockerErrorMessage(error),
    );
  });
