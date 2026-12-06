"use client";

import * as React from "react";

import { Field } from "@/components/auth/field";
import { Input } from "@/components/auth/input";
import { Button } from "@/components/landing/chaiui/ui/button";
import {
  Dialog,
  DialogActions,
} from "@/components/landing/chaiui/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { Project } from "@/lib/projects";

interface ProjectFieldErrors {
  name?: string;
  description?: string;
}

interface ProjectDialogProps {
  open: boolean;
  /** Present in edit mode, absent when creating. */
  project?: Project | null;
  onClose: () => void;
  onSaved: (project: Project) => void;
}

/** One dialog for both creating and editing a project. */
export function ProjectDialog({
  open,
  project,
  onClose,
  onSaved,
}: ProjectDialogProps) {
  const editing = Boolean(project);
  const nameInput = React.useRef<HTMLInputElement>(null);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [errors, setErrors] = React.useState<ProjectFieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;

    setName(project?.name ?? "");
    setDescription(project?.description ?? "");
    setErrors({});
    setFormError(null);
  }, [open, project]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    const nextErrors: ProjectFieldErrors = {};

    if (!trimmedName) {
      nextErrors.name = "Give the project a name.";
    } else if (trimmedName.length > 100) {
      nextErrors.name = "Keep the name under 100 characters.";
    }

    if (trimmedDescription.length > 1000) {
      nextErrors.description = "Keep the description under 1000 characters.";
    }

    setErrors(nextErrors);
    setFormError(null);

    if (nextErrors.name || nextErrors.description) return;

    setBusy(true);

    try {
      const response = await fetch(
        project ? `/api/projects/${project.id}` : "/api/projects",
        {
          method: project ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            description: trimmedDescription || null,
          }),
        },
      );

      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const parsed = parseProjectError(payload);
        setErrors(parsed.fields);
        setFormError(parsed.message);
        return;
      }

      const saved = (payload as { data?: { project?: Project } } | null)?.data
        ?.project;

      if (!saved) {
        setFormError("The server returned an unexpected response.");
        return;
      }

      onSaved(saved);
    } catch {
      setFormError(
        "We could not reach the server. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={busy}
      initialFocus={nameInput}
      title={editing ? "Edit project" : "New project"}
      description={
        editing
          ? "Update the name or description. Changes show up right away."
          : "Give your workspace a name. You can add sandboxes once it is created."
      }
    >
      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <Field
          label="Project name"
          error={errors.name}
          aside={name ? `${name.length}/100` : undefined}
        >
          <Input
            ref={nameInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            placeholder="My first project"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>

        <Field
          label="Description"
          hint="Optional."
          error={errors.description}
          aside={description ? `${description.length}/1000` : undefined}
        >
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="What are you building?"
          />
        </Field>

        {formError && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {formError}
          </p>
        )}

        <DialogActions>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="solid"
            iconRight={null}
            disabled={busy}
            aria-busy={busy || undefined}
          >
            {busy
              ? editing
                ? "Saving"
                : "Creating"
              : editing
                ? "Save changes"
                : "Create project"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function parseProjectError(payload: unknown): {
  message: string;
  fields: ProjectFieldErrors;
} {
  const fields: ProjectFieldErrors = {};
  let message = "Something went wrong. Please try again.";

  if (payload && typeof payload === "object") {
    const data = payload as { message?: unknown; errors?: unknown };

    if (typeof data.message === "string" && data.message.trim()) {
      message = data.message;
    }

    if (Array.isArray(data.errors)) {
      for (const item of data.errors) {
        if (!item || typeof item !== "object") continue;

        const { field, message: fieldMessage } = item as {
          field?: unknown;
          message?: unknown;
        };

        if (
          (field === "name" || field === "description") &&
          typeof fieldMessage === "string"
        ) {
          fields[field] = fieldMessage;
        }
      }
    }
  }

  return { message, fields };
}
