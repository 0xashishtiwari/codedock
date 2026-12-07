"use client";

import {
  Maximize2,
  Minimize2,
  RotateCcw,
  Trash2,
} from "lucide-react";
import * as React from "react";

import type { FitAddon as FitAddonType } from "@xterm/addon-fit";
import type { Terminal as TerminalType } from "@xterm/xterm";
import type { SandboxStatus } from "@/lib/projects";

export type TerminalConnectionState =
  | "connecting"
  | "connected"
  | "disconnected"
  | "error"
  | "unavailable";

interface SandboxTerminalProps {
  sandboxId: string;
  status: SandboxStatus;
  errorMessage: string | null;
  maximized: boolean;
  onConnectionChange: (connection: TerminalConnectionState) => void;
  onToggleMaximize: () => void;
}

interface TerminalTicketResponse {
  data?: { ticket?: string; websocketUrl?: string };
  message?: string;
}

const connectionLabel: Record<TerminalConnectionState, string> = {
  connecting: "Connecting",
  connected: "Connected",
  disconnected: "Disconnected",
  error: "Connection failed",
  unavailable: "Unavailable",
};

const connectionTone: Record<TerminalConnectionState, string> = {
  connecting: "border-orange-100",
  connected: "border-emerald-300",
  disconnected: "border-neutral-500",
  error: "border-red-300",
  unavailable: "border-neutral-500",
};

export function SandboxTerminal({
  sandboxId,
  status,
  errorMessage,
  maximized,
  onConnectionChange,
  onToggleMaximize,
}: SandboxTerminalProps) {
  const terminalHost = React.useRef<HTMLDivElement>(null);
  const terminalInstance = React.useRef<TerminalType | null>(null);
  const socket = React.useRef<WebSocket | null>(null);
  const connectRef = React.useRef<() => void>(() => {});
  const [connection, setConnection] =
    React.useState<TerminalConnectionState>("unavailable");
  const [error, setError] = React.useState<string | null>(null);

  const running = status === "RUNNING";

  React.useEffect(() => {
    onConnectionChange(connection);
  }, [connection, onConnectionChange]);

  React.useEffect(() => {
    if (!running || !terminalHost.current) {
      setConnection("unavailable");
      return;
    }

    let disposed = false;
    let terminal: TerminalType | null = null;
    let fit: FitAddonType | null = null;
    let observer: ResizeObserver | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryCount = 0;

    const sendResize = (target: WebSocket | null = socket.current) => {
      if (!terminal || !fit) {
        return;
      }

      try {
        fit.fit();
      } catch {
        return;
      }

      if (target?.readyState === WebSocket.OPEN) {
        target.send(
          JSON.stringify({
            type: "resize",
            cols: terminal.cols,
            rows: terminal.rows,
          }),
        );
      }
    };

    const connect = async () => {
      if (disposed || !terminal) {
        return;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }

      const currentSocket = socket.current;
      if (
        currentSocket &&
        (currentSocket.readyState === WebSocket.CONNECTING ||
          currentSocket.readyState === WebSocket.OPEN)
      ) {
        return;
      }

      setConnection("connecting");
      setError(null);

      try {
        const response = await fetch(
          `/api/sandboxes/${encodeURIComponent(sandboxId)}/terminal-ticket`,
          { method: "POST", cache: "no-store" },
        );
        const payload = (await response.json().catch(() => null)) as
          | TerminalTicketResponse
          | null;

        if (!response.ok) {
          throw new Error(
            payload?.message ?? "Could not authorize the terminal session.",
          );
        }

        const ticket = payload?.data?.ticket;
        const websocketUrl = payload?.data?.websocketUrl;
        if (!ticket || !websocketUrl) {
          throw new Error("The server returned an invalid terminal ticket.");
        }
        if (disposed) {
          return;
        }

        const terminalSocket = new WebSocket(websocketUrl, [
          "codedock-terminal",
          `ticket.${ticket}`,
        ]);
        terminalSocket.binaryType = "arraybuffer";
        socket.current = terminalSocket;
        let terminalReady = false;
        const readyTimer = setTimeout(() => {
          if (!terminalReady && !disposed) {
            setConnection("error");
            setError("The sandbox shell did not respond. Reconnect to try again.");
            terminalSocket.close(1011, "Shell did not respond");
          }
        }, 15_000);

        terminalSocket.addEventListener("open", () => {
          sendResize(terminalSocket);
        });

        terminalSocket.addEventListener("message", (event: MessageEvent) => {
          if (typeof event.data === "string") {
            let message: { type?: string; message?: string };
            try {
              message = JSON.parse(event.data) as {
                type?: string;
                message?: string;
              };
            } catch {
              terminal?.write(event.data);
              return;
            }

            if (message.type === "ready") {
              terminalReady = true;
              retryCount = 0;
              clearTimeout(readyTimer);
              setConnection("connected");
              terminal?.focus();
            } else if (message.type === "error") {
              setConnection("error");
              setError(message.message ?? "The terminal connection failed.");
              terminalSocket.close(1011, "Terminal connection failed");
            }
            return;
          }

          if (event.data instanceof ArrayBuffer) {
            terminal?.write(new Uint8Array(event.data));
          } else if (event.data instanceof Blob) {
            void event.data.arrayBuffer().then((buffer) => {
              if (!disposed) terminal?.write(new Uint8Array(buffer));
            });
          }
        });

        terminalSocket.addEventListener("error", () => {
          if (!disposed) {
            setConnection("error");
            setError("Could not connect to the sandbox terminal.");
          }
        });

        terminalSocket.addEventListener("close", () => {
          clearTimeout(readyTimer);
          if (!disposed) {
            setConnection((current) =>
              current === "error" ? current : "disconnected",
            );
            if (retryCount < 3) {
              retryCount += 1;
              reconnectTimer = setTimeout(
                () => void connect(),
                retryCount * 1_000,
              );
            }
          }
        });
      } catch (connectError) {
        if (!disposed) {
          setConnection("error");
          setError(
            connectError instanceof Error
              ? connectError.message
              : "Could not connect to the sandbox terminal.",
          );
        }
      }
    };

    const initializeTerminal = async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import("@xterm/xterm"),
        import("@xterm/addon-fit"),
      ]);
      if (disposed || !terminalHost.current) {
        return;
      }

      terminal = new Terminal({
        cursorBlink: true,
        fontFamily: '"Geist Mono Variable", "Geist Mono", monospace',
        fontSize: 13,
        lineHeight: 1.4,
        scrollback: 5_000,
        theme: {
          background: "#0b0b0b",
          foreground: "#f5f5f4",
          cursor: "#ffedd5",
          cursorAccent: "#0b0b0b",
          selectionBackground: "#3d3830",
          black: "#171717",
          red: "#d98a84",
          green: "#a9bf91",
          yellow: "#d5c29a",
          blue: "#9eabb8",
          magenta: "#b9a7bc",
          cyan: "#9ab5ad",
          white: "#e7e5e4",
          brightBlack: "#737373",
          brightRed: "#efaaa2",
          brightGreen: "#bfd3a9",
          brightYellow: "#e8d5ad",
          brightBlue: "#b4c1ce",
          brightMagenta: "#c9b8cc",
          brightCyan: "#b0c9c0",
          brightWhite: "#fafaf9",
        },
      });
      fit = new FitAddon();
      terminal.loadAddon(fit);
      terminal.open(terminalHost.current);
      terminalInstance.current = terminal;
      terminal.onData((data) => {
        const target = socket.current;
        if (
          target?.readyState === WebSocket.OPEN &&
          target.bufferedAmount < 1024 * 1024
        ) {
          target.send(JSON.stringify({ type: "input", data }));
        }
      });

      observer = new ResizeObserver(() => {
        window.requestAnimationFrame(() => sendResize());
      });
      observer.observe(terminalHost.current);
      connectRef.current = () => void connect();
      window.requestAnimationFrame(() => sendResize(null));
      void connect();
    };

    void initializeTerminal().catch((initializeError: unknown) => {
      if (!disposed) {
        setConnection("error");
        setError(
          initializeError instanceof Error
            ? initializeError.message
            : "Could not load the terminal.",
        );
      }
    });

    return () => {
      disposed = true;
      connectRef.current = () => {};
      if (reconnectTimer) clearTimeout(reconnectTimer);
      observer?.disconnect();
      socket.current?.close(1000, "Terminal closed");
      socket.current = null;
      terminal?.dispose();
      terminalInstance.current = null;
    };
  }, [running, sandboxId]);

  if (!running) {
    const preparing = status === "CREATING" || status === "DELETING";

    return (
      <section
        aria-labelledby="sandbox-terminal-heading"
        className="flex h-full min-h-0 flex-col overflow-hidden bg-[#0b0b0b] text-neutral-100"
      >
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 px-3">
          <div className="flex items-center gap-2">
            <h2 id="sandbox-terminal-heading" className="text-xs font-medium">
              Terminal
            </h2>
            <span className="text-[11px] text-neutral-500">
              {connectionLabel.unavailable}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleMaximize}
            aria-label={maximized ? "Restore terminal size" : "Maximize terminal"}
            title={maximized ? "Restore terminal size" : "Maximize terminal"}
            className="flex size-7 items-center justify-center text-neutral-400 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
          >
            {maximized ? (
              <Minimize2 className="size-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="size-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-5 text-center">
          <p className="text-xs font-medium">
            {preparing
              ? "Your terminal is getting ready."
              : status === "FAILED"
                ? "This sandbox is unavailable."
                : "Start the sandbox to open its terminal."}
          </p>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-neutral-500">
            {preparing
              ? "The shell will appear here as soon as the container is running."
              : status === "FAILED"
                ? errorMessage ?? "The worker could not start this sandbox."
                : "The interactive shell runs inside the sandbox container in /workspace."}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="sandbox-terminal-heading"
    className="flex h-full min-h-0 flex-col overflow-hidden bg-[#0b0b0b] text-neutral-100"
    >
    <header className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 bg-[#101010] px-3">
        <div className="flex min-w-0 items-center gap-3">
        <h2 id="sandbox-terminal-heading" className="text-xs font-medium">
          Terminal
        </h2>
        <p className="truncate font-mono text-[11px] text-neutral-500">
          {sandboxId.slice(0, 8)} /workspace
        </p>
        </div>

      <div className="flex items-center gap-1">
          <p
          className="mr-2 flex items-center gap-2 text-[11px] text-neutral-400"
            aria-live="polite"
          >
            <span
            className={`size-1.5 rounded-full border ${connectionTone[connection]}`}
              aria-hidden="true"
            />
            {connectionLabel[connection]}
          </p>
        {connection !== "connected" && connection !== "connecting" && (
          <button
            type="button"
            onClick={() => connectRef.current()}
            aria-label="Reconnect terminal"
            title="Reconnect terminal"
            className="flex size-7 items-center justify-center text-neutral-400 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={() => terminalInstance.current?.clear()}
          aria-label="Clear terminal"
          title="Clear terminal"
          className="flex size-7 items-center justify-center text-neutral-400 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToggleMaximize}
          aria-label={maximized ? "Restore terminal size" : "Maximize terminal"}
          title={maximized ? "Restore terminal size" : "Maximize terminal"}
          className="flex size-7 items-center justify-center text-neutral-400 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
        >
          {maximized ? (
            <Minimize2 className="size-3.5" aria-hidden="true" />
          ) : (
            <Maximize2 className="size-3.5" aria-hidden="true" />
          )}
        </button>
        </div>
      </header>

      {error && (
        <p
          role="alert"
        className="border-b border-red-400/20 px-3 py-1 text-[11px] text-red-200"
        >
          {error}
        </p>
      )}

    <div className="min-h-0 flex-1 px-3 py-2">
        <div
          ref={terminalHost}
          aria-label="Interactive sandbox terminal"
        className="h-full w-full overflow-hidden focus-within:outline-none"
        />
      </div>
    </section>
  );
}
