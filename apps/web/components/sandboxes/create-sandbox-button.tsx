"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Field } from "@/components/auth/field";
import { Input } from "@/components/auth/input";
import { Button } from "@/components/landing/chaiui/ui/button";
import {
  Dialog,
  DialogActions,
} from "@/components/landing/chaiui/ui/dialog";

export function CreateSandboxButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const nameInput = React.useRef<HTMLInputElement>(null);
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;

    setName("");
    setFieldError(null);
    setFormError(null);
  }, [open]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();

    if (!trimmedName) {
      setFieldError("Give the sandbox a name.");
      return;
    }

    if (trimmedName.length > 100) {
      setFieldError("Keep the name under 100 characters.");
      return;
    }

    setBusy(true);
    setFieldError(null);
    setFormError(null);

    try {
      const response = await fetch(
        `/api/projects/${projectId}/sandboxes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmedName }),
        },
      );

      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const parsed = parseSandboxError(payload);
        setFieldError(parsed.field);
        setFormError(parsed.message);
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setFormError(
        "We could not reach the server. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="solid"
        size="md"
        iconRight={<Plus className="size-4" aria-hidden="true" />}
        onClick={() => setOpen(true)}
      >
        New sandbox
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        busy={busy}
        initialFocus={nameInput}
        title="New sandbox"
        description="Give the sandbox a name. You can start or stop it from the project page."
      >
        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <Field
            label="Sandbox name"
            error={fieldError}
            aside={name ? `${name.length}/100` : undefined}
          >
            <Input
              ref={nameInput}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              placeholder="api-preview"
              autoComplete="off"
              spellCheck={false}
            />
          </Field>

          {formError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}

          <DialogActions>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="solid"
              iconRight={null}
              disabled={busy}
              aria-busy={busy || undefined}
            >
              {busy ? "Creating" : "Create sandbox"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}

function parseSandboxError(payload: unknown): {
  message: string;
  field: string | null;
} {
  let message = "Something went wrong. Please try again.";
  let field: string | null = null;

  if (payload && typeof payload === "object") {
    const data = payload as { message?: unknown; errors?: unknown };

    if (typeof data.message === "string" && data.message.trim()) {
      message = data.message;
    }

    if (Array.isArray(data.errors)) {
      for (const item of data.errors) {
        if (!item || typeof item !== "object") continue;

        const { field: itemField, message: itemMessage } = item as {
          field?: unknown;
          message?: unknown;
        };

        if (itemField === "name" && typeof itemMessage === "string") {
          field = itemMessage;
        }
      }
    }
  }

  return { message, field };
}
