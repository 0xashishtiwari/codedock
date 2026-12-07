"use client";

import { Play, Square, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Button } from "@/components/landing/chaiui/ui/button";
import { ConfirmDialog } from "@/components/landing/chaiui/ui/confirm-dialog";
import type { Sandbox } from "@/lib/projects";
import { notifySandboxStatusPending } from "@/lib/sandbox-status";

type BusyAction = "start" | "stop" | "delete" | null;

interface SandboxActionsProps {
  sandbox: Sandbox;
  /** `compact` is for cards, `toolbar` is for the full-screen IDE. */
  variant?: "compact" | "full" | "toolbar";
  /** Where to go after a delete. Cards refresh in place by default. */
  redirectTo?: string;
  hasUnsavedChanges?: boolean;
}

export function SandboxActions({
  sandbox,
  variant = "compact",
  redirectTo,
  hasUnsavedChanges = false,
}: SandboxActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<BusyAction>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const running = sandbox.status === "RUNNING";
  const statusAction = running ? "stop" : "start";
  const statusLabel = running ? "Stop" : "Start";
  const statusBusyLabel = running ? "Stopping" : "Starting";
  const StatusIcon = running ? Square : Play;

  async function changeStatus() {
    setBusy(statusAction);
    setError(null);

    try {
      const response = await fetch(
        `/api/sandboxes/${sandbox.id}/${statusAction}`,
        { method: "POST" },
      );

      const payload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setError(
          payload?.message ??
            `We could not ${statusAction} this sandbox. Try again.`,
        );
        return;
      }

      // The worker changes the status asynchronously, so tell the watcher to
      // keep polling the sandbox until the new status lands.
      notifySandboxStatusPending(sandbox.id);
      router.refresh();
    } catch {
      setError(
        "We could not reach the server. Check your connection and try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete() {
    setBusy("delete");
    setDeleteError(null);

    try {
      const response = await fetch(`/api/sandboxes/${sandbox.id}`, {
        method: "DELETE",
      });

      const payload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setDeleteError(
          payload?.message ?? "We could not delete this sandbox. Try again.",
        );
        return;
      }

      setConfirmOpen(false);

      if (redirectTo) {
        router.replace(redirectTo);
      } else {
        router.refresh();
      }
    } catch {
      setDeleteError(
        "We could not reach the server. Check your connection and try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className={
        variant === "full" || variant === "toolbar"
          ? "flex items-center gap-1.5"
          : "flex flex-col items-end gap-1"
      }
    >
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant={variant === "full" ? "soft" : "ghost"}
          size={variant === "full" ? "md" : variant === "toolbar" ? "sm" : "icon"}
          onClick={changeStatus}
          disabled={busy !== null}
          aria-label={`${statusLabel} ${sandbox.name}`}
          title={`${statusLabel} ${sandbox.name}`}
          aria-busy={busy === statusAction || undefined}
          className={
            variant === "compact"
              ? "text-muted-foreground hover:text-foreground"
              : variant === "toolbar"
                ? "h-7 px-2 text-xs text-neutral-300 hover:bg-white/5 hover:text-white"
                : undefined
          }
        >
          <StatusIcon className="size-4" aria-hidden="true" />
          {(variant === "full" || variant === "toolbar") &&
            (busy === statusAction ? statusBusyLabel : statusLabel)}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size={variant === "full" ? "md" : variant === "toolbar" ? "sm" : "icon"}
          onClick={() => {
            setDeleteError(null);
            setConfirmOpen(true);
          }}
          disabled={busy !== null}
          aria-label={`Delete ${sandbox.name}`}
          title={`Delete ${sandbox.name}`}
          className={
            variant === "toolbar"
              ? "h-7 px-2 text-xs text-neutral-400 hover:bg-white/5 hover:text-red-300"
              : "text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
          }
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {(variant === "full" || variant === "toolbar") && "Delete"}
        </Button>
      </div>

      {error && (
        <p
          role="alert"
          className={
            variant === "full"
              ? "w-full text-sm text-red-600 dark:text-red-400"
              : "max-w-[240px] text-right text-xs text-red-600 dark:text-red-400"
          }
        >
          {error}
        </p>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={`Delete "${sandbox.name}"?`}
        confirmLabel="Delete sandbox"
        busyLabel="Deleting"
        busy={busy === "delete"}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      >
        This sandbox will be removed from the project. This cannot be undone.
        {hasUnsavedChanges &&
          " Your unsaved editor changes will also be lost."}
      </ConfirmDialog>
    </div>
  );
}
