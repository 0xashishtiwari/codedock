import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { Duplex } from "node:stream";
import Docker from "dockerode";
import { WebSocket, WebSocketServer } from "ws";

import { prisma } from "../config/prisma.js";
import { redis } from "../config/redis.js";

const TERMINAL_PROTOCOL = "codedock-terminal";
const TICKET_PROTOCOL_PREFIX = "ticket.";
const MAX_WEBSOCKET_PAYLOAD_BYTES = 1024 * 1024;
const MAX_TERMINAL_BUFFERED_BYTES = 2 * 1024 * 1024;

interface TerminalTicket {
  sandboxId: string;
  userId: string;
}

const docker = new Docker();
const activeSandboxes = new Set<string>();
const pendingTerminalCleanups = new Set<Promise<void>>();
const terminalServer = new WebSocketServer({
  noServer: true,
  maxPayload: MAX_WEBSOCKET_PAYLOAD_BYTES,
  handleProtocols: (protocols) =>
    protocols.has(TERMINAL_PROTOCOL) ? TERMINAL_PROTOCOL : false,
});

const allowedOrigins = new Set(
  (process.env.WEB_ORIGINS ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const rejectUpgrade = (
  socket: Duplex,
  statusCode: number,
  statusText: string,
) => {
  if (socket.destroyed) {
    return;
  }

  socket.end(
    `HTTP/1.1 ${statusCode} ${statusText}\r\n` +
      "Connection: close\r\n" +
      "Content-Length: 0\r\n\r\n",
  );
};

const getWebSocketProtocols = (request: IncomingMessage) => {
  const rawProtocols = request.headers["sec-websocket-protocol"];
  return (Array.isArray(rawProtocols)
    ? rawProtocols.flatMap((value) => value.split(","))
    : rawProtocols?.split(",") ?? []
  ).map((protocol) => protocol.trim());
};

const getTicketProtocol = (request: IncomingMessage) =>
  getWebSocketProtocols(request).find((protocol) =>
    protocol.startsWith(TICKET_PROTOCOL_PREFIX),
  );

const consumeTicket = async (ticket: string): Promise<TerminalTicket | null> => {
  const serialized = await redis.eval(
    "local value = redis.call('GET', KEYS[1]); " +
      "if value then redis.call('DEL', KEYS[1]); end; return value",
    1,
    `sandbox-terminal-ticket:${ticket}`,
  );

  if (typeof serialized !== "string") {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(serialized);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "sandboxId" in parsed &&
      typeof parsed.sandboxId === "string" &&
      "userId" in parsed &&
      typeof parsed.userId === "string"
    ) {
      return { sandboxId: parsed.sandboxId, userId: parsed.userId };
    }
  } catch (error) {
    console.error("[worker] Invalid sandbox terminal ticket payload:", error);
  }

  return null;
};

const toBuffer = (data: Buffer | ArrayBuffer | Buffer[]) => {
  if (Buffer.isBuffer(data)) {
    return data;
  }

  return Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data);
};

const waitForControlExec = async (
  container: Docker.Container,
  command: string,
) => {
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
    throw new Error(
      `Terminal cleanup command failed with exit code ${result.ExitCode}`,
    );
  }
};

const terminalPidFile = (terminalId: string) =>
  `/tmp/codedock-terminal-${terminalId}.pid`;

const cleanupTerminalProcess = async (
  container: Docker.Container,
  terminalId: string,
) => {
  const pidFile = terminalPidFile(terminalId);
  const command =
    `pid_file='${pidFile}'; attempts=0; ` +
    `while [ ! -s "$pid_file" ] && [ "$attempts" -lt 20 ]; do ` +
    "sleep 0.1; attempts=$((attempts + 1)); done; " +
    `if [ -s "$pid_file" ]; then read _ pid < "$pid_file"; ` +
    `case "$pid" in ''|*[!0-9]*) exit 0;; esac; ` +
    `collect_tree() { local root_pid="$1"; ` +
    `for child_pid in $(cat "/proc/$root_pid/task/$root_pid/children" 2>/dev/null); ` +
    `do collect_tree "$child_pid"; done; printf '%s ' "$root_pid"; }; ` +
    `pids=$(collect_tree "$pid"); for process_id in $pids; do ` +
    `kill -TERM "$process_id" 2>/dev/null || true; done; sleep 1; ` +
    `for process_id in $pids; do kill -KILL "$process_id" 2>/dev/null || true; ` +
    `done; fi; rm -f "$pid_file"`;

  await waitForControlExec(container, command);
};

const removeTerminalPidFile = async (
  container: Docker.Container,
  terminalId: string,
) => {
  await waitForControlExec(
    container,
    `rm -f '${terminalPidFile(terminalId)}'`,
  );
};

const startTerminalSession = async (
  websocket: WebSocket,
  containerId: string,
  sandboxId: string,
) => {
  const container = docker.getContainer(containerId);
  const terminalId = randomUUID();
  const pidFile = terminalPidFile(terminalId);
  const shellScript =
    `printf "pid %s\\n" "$$" > "$1"; ` +
    `if [ -x /bin/bash ]; then exec /bin/bash -l; ` +
    `elif [ -x /usr/bin/bash ]; then exec /usr/bin/bash -l; ` +
    `else exec /bin/sh -l; fi`;
  const exec = await container.exec({
    Cmd: ["sh", "-c", shellScript, "codedock-terminal", pidFile],
    AttachStdin: true,
    AttachStdout: true,
    AttachStderr: true,
    Tty: true,
    WorkingDir: "/workspace",
    Env: ["TERM=xterm-256color", "HOME=/workspace"],
  });
  const stream = await exec.start({ hijack: true, stdin: true });

  let shellExited = false;
  let cleanupPromise: Promise<void> | null = null;

  const sendJson = (value: object) => {
    if (websocket.readyState === WebSocket.OPEN) {
      websocket.send(JSON.stringify(value));
    }
  };

  const markShellExited = () => {
    if (shellExited) {
      return;
    }

    shellExited = true;
    activeSandboxes.delete(sandboxId);
    if (!cleanupPromise) {
      void removeTerminalPidFile(container, terminalId).catch(
        (error: unknown) => {
          console.error(
            `[worker] Failed to remove terminal pid file for sandbox ${sandboxId}:`,
            error,
          );
        },
      );
    }

    if (websocket.readyState === WebSocket.OPEN) {
      websocket.close(1000, "Shell exited");
    }
  };

  const stopTerminal = () => {
    if (!cleanupPromise) {
      cleanupPromise = cleanupTerminalProcess(container, terminalId).finally(
        () => {
          shellExited = true;
          activeSandboxes.delete(sandboxId);
          stream.end();
        },
      );
      pendingTerminalCleanups.add(cleanupPromise);
      void cleanupPromise.then(
        () => pendingTerminalCleanups.delete(cleanupPromise!),
        () => pendingTerminalCleanups.delete(cleanupPromise!),
      );
    }

    return cleanupPromise;
  };

  stream.on("data", (chunk: Buffer | string) => {
    if (websocket.readyState !== WebSocket.OPEN) {
      return;
    }

    if (websocket.bufferedAmount > MAX_TERMINAL_BUFFERED_BYTES) {
      websocket.close(1013, "Terminal output is too fast");
      return;
    }

    websocket.send(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk), {
      binary: true,
    });
  });

  stream.once("end", markShellExited);
  stream.once("close", markShellExited);
  stream.once("error", (error: Error) => {
    console.error(
      `[worker] Sandbox terminal stream failed for ${sandboxId}:`,
      error,
    );
    sendJson({ type: "error", message: "The terminal connection failed." });
    if (websocket.readyState === WebSocket.OPEN) {
      websocket.close(1011, "Terminal connection failed");
    }
    void stopTerminal().catch((cleanupError: unknown) => {
      console.error(
        `[worker] Failed to stop terminal process for sandbox ${sandboxId}:`,
        cleanupError,
      );
    });
  });

  websocket.on("message", (data, isBinary) => {
    if (isBinary) {
      const input = toBuffer(data);
      if (input.length > 64 * 1024) {
        websocket.close(1009, "Terminal input is too large");
        return;
      }
      stream.write(input);
      return;
    }

    let message: unknown;
    try {
      message = JSON.parse(data.toString());
    } catch {
      websocket.close(1003, "Expected a terminal message");
      return;
    }

    if (typeof message !== "object" || message === null || !("type" in message)) {
      websocket.close(1003, "Invalid terminal message");
      return;
    }

    if (message.type === "input" && "data" in message) {
      if (typeof message.data === "string") {
        if (Buffer.byteLength(message.data) > 64 * 1024) {
          websocket.close(1009, "Terminal input is too large");
          return;
        }
        stream.write(message.data);
      }
      return;
    }

    if (
      message.type === "resize" &&
      "cols" in message &&
      "rows" in message &&
      typeof message.cols === "number" &&
      typeof message.rows === "number" &&
      Number.isInteger(message.cols) &&
      Number.isInteger(message.rows)
    ) {
      const cols = Math.max(20, Math.min(300, message.cols));
      const rows = Math.max(5, Math.min(100, message.rows));
      void exec.resize({ w: cols, h: rows }).catch((error: unknown) => {
        console.error(
          `[worker] Failed to resize sandbox terminal ${sandboxId}:`,
          error,
        );
      });
      return;
    }

    websocket.close(1003, "Unsupported terminal message");
  });

  websocket.once("close", () => {
    if (shellExited) {
      return;
    }

    void stopTerminal().catch((error: unknown) => {
      console.error(
        `[worker] Failed to stop disconnected terminal for sandbox ${sandboxId}:`,
        error,
      );
    });
  });

  websocket.once("error", (error) => {
    console.error(
      `[worker] Sandbox terminal socket failed for ${sandboxId}:`,
      error,
    );
    stream.end();
  });

  sendJson({ type: "ready" });
};

const handleUpgrade = async (
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer,
) => {
  const pathname = request.url?.split("?")[0] ?? "";
  const match = pathname.match(/^\/api\/v1\/sandboxes\/([^/]+)\/terminal$/);
  if (!match) {
    rejectUpgrade(socket, 404, "Not Found");
    return;
  }

  const origin = request.headers.origin;
  if (typeof origin !== "string" || !allowedOrigins.has(origin)) {
    rejectUpgrade(socket, 403, "Forbidden");
    return;
  }

  const protocols = getWebSocketProtocols(request);
  const ticketProtocol = getTicketProtocol(request);
  const ticket = ticketProtocol?.slice(TICKET_PROTOCOL_PREFIX.length);
  if (
    !ticket ||
    !/^[A-Za-z0-9_-]{43}$/.test(ticket) ||
    !protocols.includes(TERMINAL_PROTOCOL)
  ) {
    rejectUpgrade(socket, 401, "Unauthorized");
    return;
  }

  let sandboxId: string;
  try {
    sandboxId = decodeURIComponent(match[1]);
  } catch {
    rejectUpgrade(socket, 400, "Bad Request");
    return;
  }

  const ticketData = await consumeTicket(ticket);
  if (!ticketData || ticketData.sandboxId !== sandboxId) {
    rejectUpgrade(socket, 401, "Unauthorized");
    return;
  }

  const sandbox = await prisma.sandbox.findFirst({
    where: {
      id: sandboxId,
      status: "RUNNING",
      project: { userId: ticketData.userId },
    },
    select: { containerId: true },
  });
  if (!sandbox?.containerId) {
    rejectUpgrade(socket, 409, "Conflict");
    return;
  }

  if (activeSandboxes.has(sandboxId)) {
    rejectUpgrade(socket, 409, "Conflict");
    return;
  }

  activeSandboxes.add(sandboxId);
  try {
    terminalServer.handleUpgrade(request, socket, head, (websocket) => {
      void startTerminalSession(websocket, sandbox.containerId!, sandboxId).catch(
        (error: unknown) => {
          console.error(
            `[worker] Failed to open sandbox terminal ${sandboxId}:`,
            error,
          );
          activeSandboxes.delete(sandboxId);
          if (websocket.readyState === WebSocket.OPEN) {
            websocket.send(
              JSON.stringify({
                type: "error",
                message: "Could not start the shell inside this sandbox.",
              }),
            );
            websocket.close(1011, "Could not start shell");
          }
        },
      );
    });
  } catch (error) {
    activeSandboxes.delete(sandboxId);
    throw error;
  }
};

export const attachSandboxTerminalWebSocket = (server: Server) => {
  server.on("upgrade", (request, socket, head) => {
    void handleUpgrade(request, socket, head).catch((error: unknown) => {
      console.error("[worker] Sandbox terminal upgrade failed:", error);
      rejectUpgrade(socket, 503, "Service Unavailable");
    });
  });
};

export const closeSandboxTerminalConnections = async () => {
  const closingClients = [...terminalServer.clients].map(
    (websocket) =>
      new Promise<void>((resolve) => {
        if (websocket.readyState === WebSocket.CLOSED) {
          resolve();
          return;
        }

        const timer = setTimeout(() => websocket.terminate(), 1_500);
        websocket.once("close", () => {
          clearTimeout(timer);
          resolve();
        });
        websocket.close(1001, "Worker is shutting down");
      }),
  );

  await Promise.all(closingClients);
  await Promise.all(
    [...pendingTerminalCleanups].map((cleanup) =>
      cleanup.catch((error: unknown) => {
        console.error("[worker] Failed to stop a terminal session:", error);
      }),
    ),
  );
};

export const startSandboxTerminalServer = (port: number) => {
  const server = createServer((_request, response) => {
    response.writeHead(404);
    response.end();
  });
  attachSandboxTerminalWebSocket(server);
  server.on("error", (error) => {
    console.error("[worker] Sandbox terminal server error:", error);
  });
  server.listen(port, () => {
    console.log(`[worker] Sandbox terminal WebSocket listening on port ${port}`);
  });

  return {
    close: async () => {
      await closeSandboxTerminalConnections();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      });
    },
  };
};
