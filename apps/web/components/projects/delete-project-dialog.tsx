"use client";

import * as React from "react";

import { ConfirmDialog } from "@/components/landing/chaiui/ui/confirm-dialog";
import type { Project } from "@/lib/projects";

interface DeleteProjectDialogProps {
  open: boolean;
  project: Project | null;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteProjectDialog({
  open,
  project,
  onClose,
  onDeleted,
}: DeleteProjectDialogProps) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) setError(null);
  }, [open]);

  async function handleDelete() {
    if (!project) return;

    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "DELETE",
      });

      const payload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setError(
          payload?.message ?? "We could not delete this project. Try again.",
        );
        return;
      }

      onDeleted();
    } catch {
      setError(
        "We could not reach the server. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      open={open && Boolean(project)}
      title={project ? `Delete "${project.name}"?` : "Delete this project?"}
      confirmLabel="Delete project"
      busyLabel="Deleting"
      busy={busy}
      error={error}
      onConfirm={handleDelete}
      onCancel={onClose}
    >
      This removes the project and every sandbox inside it. This cannot be
      undone.
    </ConfirmDialog>
  );
}
