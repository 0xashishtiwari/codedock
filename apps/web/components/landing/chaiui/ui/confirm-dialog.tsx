"use client";

import { TriangleAlert } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/landing/chaiui/ui/button";

import { Dialog, DialogActions } from "./dialog";

/**
 * A confirmation for actions that cannot be undone. Say exactly what will
 * happen in `children`. Focus starts on the safe choice, so Enter keeps the
 * project instead of deleting it.
 */
function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  busyLabel = "Working",
  cancelLabel = "Cancel",
  tone = "danger",
  busy = false,
  error,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: React.ReactNode;
  children?: React.ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "neutral";
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelBtn = React.useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      role="alertdialog"
      busy={busy}
      initialFocus={cancelBtn}
      title={
        <span className="flex items-start gap-4">
          {tone === "danger" && (
            <span
              className="grid size-10 shrink-0 place-items-center rounded-full bg-red-500/12 text-red-600 dark:text-red-400"
              aria-hidden="true"
            >
              <TriangleAlert className="size-5" />
            </span>
          )}
          <span className="min-w-0 flex-1 pt-2">{title}</span>
        </span>
      }
      description={
        children ? (
          <div className={tone === "danger" ? "sm:pl-14" : undefined}>
            {children}
          </div>
        ) : undefined
      }
    >
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <DialogActions>
        <Button ref={cancelBtn} variant="ghost" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button
          variant={tone === "danger" ? "danger" : "soft"}
          onClick={onConfirm}
          disabled={busy}
          aria-busy={busy || undefined}
        >
          {busy ? busyLabel : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export { ConfirmDialog };
