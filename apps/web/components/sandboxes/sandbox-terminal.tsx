"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import * as React from "react";

import type { FitAddon as FitAddonType } from "@xterm/addon-fit";
import type { Terminal as TerminalType } from "@xterm/xterm";
import type { SandboxStatus } from "@/lib/projects";

type ConnectionState =
  | "connecting"
  | "connected"
  | "disconnected"
  | "error"
  | "unavailable";

interface SandboxTerminalProps {
  sandboxId: string;
  status: SandboxStatus;
  errorMessage: string | null;
}

interface TerminalTicketResponse {
  data?: { ticket?: string; websocketUrl?: string };
  message?: string;
}

const connectionLabel: Record<ConnectionState, string> = {
  connecting: "Connecting",
  connected: "Connected",
  disconnected: "Disconnected",
  error: "Connection failed",
  unavailable: "Unavailable",
};

const connectionTone: Record<ConnectionState, string> = {
  connecting: "bg-amber-300",
  connected: "bg-emerald-400",
  disconnected: "bg-stone-500",
  error: "bg-rose-400",
  unavailable: "bg-stone-500",
};

export function SandboxTerminal({
  sandboxId,
  status,
  errorMessage,
}: SandboxTerminalProps) {
  const terminalHost = React.useRef<HTMLDivElement>(null);
  const terminalInstance = React.useRef<TerminalType | null>(null);
  const socket = React.useRef<WebSocket | null>(null);
  const connectRef = React.useRef<() => void>(() => {});
  const [connection, setConnection] =
    React.useState<ConnectionState>("unavailable");
  const [error, setError] = React.useState<string | null>(null);

  const running = status === "RUNNING";

  React.useEffect(() => {
    if (!running || !terminalHost.current) {
      setConnection("unavailable");
      return;
    }

    let disposed = false;
    let terminal: TerminalType | null = null;
    let fit: FitAddonType | null = null;
    let observer: ResizeObserver | null = null;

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
              clearTimeout(readyTimer);
              setConnection("connected");
              terminal?.focus();
            } else if (message.type === "error") {
              setConnection("error");
              setError(message.message ?? "The terminal connection failed.");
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
          background: "#171613",
          foreground: "#eeeae2",
          cursor: "#e5aa62",
          cursorAccent: "#171613",
          selectionBackground: "#5b4935",
          black: "#28251f",
          red: "#e18b78",
          green: "#a7bd8c",
          yellow: "#e5b76d",
          blue: "#8da9c5",
          magenta: "#c5a0c4",
          cyan: "#94c1b6",
          white: "#eeeae2",
          brightBlack: "#79736a",
          brightRed: "#ef9b87",
          brightGreen: "#b9d39c",
          brightYellow: "#f0ca83",
          brightBlue: "#a1bfdd",
          brightMagenta: "#d7b1d6",
          brightCyan: "#a8d7cb",
          brightWhite: "#fffdf8",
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
        className="overflow-hidden rounded-xl border border-card-edge bg-[#191815] text-[#eeeae2]"
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <span className="font-mono text-sm text-amber-200" aria-hidden="true">
            {">_"}
          </span>
          <h2
            id="sandbox-terminal-heading"
            className="text-sm font-semibold tracking-tight"
          >
            Terminal
          </h2>
        </div>
        <div className="px-5 py-10 sm:px-7">
          <p className="text-sm font-medium">
            {preparing
              ? "Your terminal is getting ready."
              : status === "FAILED"
                ? "This sandbox is unavailable."
                : "Start the sandbox to open its terminal."}
          </p>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-400">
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
      className="overflow-hidden rounded-xl border border-card-edge bg-[#171613] text-[#eeeae2]"
    >
      <header className="flex flex-col gap-3 border-b border-white/10 bg-[#211f1a] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="font-mono text-sm text-amber-200"
            aria-hidden="true"
          >
            {">_"}
          </span>
          <div className="min-w-0">
            <h2
              id="sandbox-terminal-heading"
              className="text-sm font-semibold tracking-tight"
            >
              Terminal
            </h2>
            <p className="truncate font-mono text-xs text-stone-400">
              {sandboxId.slice(0, 8)} /workspace
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <p
            className="flex items-center gap-2 text-xs text-stone-300"
            aria-live="polite"
          >
            <span
              className={`size-2 rounded-full ${connectionTone[connection]}`}
              aria-hidden="true"
            />
            {connectionLabel[connection]}
          </p>
          <div className="flex items-center gap-1">
            {connection !== "connected" && connection !== "connecting" && (
              <button
                type="button"
                onClick={() => connectRef.current()}
                className="inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-xs font-medium text-stone-200 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Reconnect
              </button>
            )}
            <button
              type="button"
              onClick={() => terminalInstance.current?.clear()}
              aria-label="Clear terminal"
              title="Clear terminal"
              className="inline-flex size-8 items-center justify-center rounded-md text-stone-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="border-b border-rose-300/20 bg-rose-950/30 px-5 py-2 text-xs text-rose-200"
        >
          {error}
        </p>
      )}

      <div className="h-[min(60vh,680px)] min-h-[320px] px-3 py-4 sm:px-5">
        <div
          ref={terminalHost}
          aria-label="Interactive sandbox terminal"
          className="h-full w-full overflow-hidden focus-within:outline-none"
        />
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-white/10 px-4 py-2.5 font-mono text-[11px] text-stone-400 sm:px-5">
        <span>Shell runs in /workspace</span>
        <span>Resize the panel to fit your work</span>
      </footer>
    </section>
  );
}
