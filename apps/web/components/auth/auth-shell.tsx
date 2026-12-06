"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { ThemeSwitcher } from "@/components/landing/chaiui/components/theme-switcher";
import { Button } from "@/components/landing/chaiui/ui/button";
import { cn } from "@/lib/utils";

import { Backdrop } from "./backdrop";
import { Field } from "./field";
import { Input } from "./input";

/**
 * The pieces every auth page is made of: the quiet centred layout, the warm
 * hairline card, labelled fields, the password toggle and the form error.
 * The submit button is the one solid button on the screen.
 */
export function AuthShell({
  title,
  description,
  children,
  below,
  homeHref = "/",
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  below?: React.ReactNode;
  homeHref?: string;
}) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-background text-foreground">
      <Backdrop />

      <header className="flex items-center justify-between px-6 py-5 sm:px-12">
        <Link
          href={homeHref}
          aria-label="CodeDock home"
          className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span className="inline-flex items-center gap-2.5 font-onest text-[17px] font-semibold tracking-[-0.06em]">
            <span
              aria-hidden="true"
              className="grid size-8 place-items-center rounded-lg border border-foreground/80 font-mono text-[10px] font-semibold tracking-[-0.04em] text-brand"
            >
              CD
            </span>
            <span>
              CodeDock<span className="text-brand">.</span>
            </span>
          </span>
        </Link>
        <ThemeSwitcher />
      </header>

      <main className="flex flex-1 items-start justify-center px-6 pt-8 pb-16 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">
              {title}
            </h1>
            {description && (
              <p className="mt-2 text-sm text-neutral-700 sm:text-base dark:text-neutral-400">
                {description}
              </p>
            )}
          </div>

          <div className="card-chai p-6 sm:p-8">{children}</div>

          {below && (
            <p className="mt-6 text-center text-sm text-muted-foreground">
              {below}
            </p>
          )}
        </div>
      </main>

      <footer className="px-6 py-6 text-center font-montserrat text-[13px] text-gray-500">
        © {new Date().getFullYear()} CodeDock. All rights reserved.
      </footer>
    </div>
  );
}

/** A text link in auth copy: quiet until hovered, then the brand colour. */
export function AuthLink({
  className,
  ...props
}: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "font-medium text-foreground underline-offset-4 transition-colors duration-200 hover:text-brand hover:underline focus-visible:underline",
        className,
      )}
      {...props}
    />
  );
}

export { Field };

export function TextInput(props: React.ComponentProps<"input">) {
  return <Input {...props} className={cn("h-10", props.className)} />;
}

/** A password box with a show and hide toggle. */
export function PasswordInput(
  props: Omit<React.ComponentProps<"input">, "type">,
) {
  const [shown, setShown] = React.useState(false);

  return (
    <div className="relative">
      <Input
        {...props}
        type={shown ? "text" : "password"}
        className={cn("h-10 pr-10", props.className)}
      />
      <button
        type="button"
        onClick={() => setShown((value) => !value)}
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {shown ? (
          <EyeOff className="size-4" aria-hidden="true" />
        ) : (
          <Eye className="size-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

/** The one solid button on the page. Shows `busyLabel` while the request runs. */
export function SubmitButton({
  busy,
  busyLabel,
  children,
}: {
  busy: boolean;
  busyLabel: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="submit"
      variant="solid"
      size="lg"
      iconRight={null}
      className="w-full"
      disabled={busy}
      aria-busy={busy || undefined}
    >
      {busy ? busyLabel : children}
    </Button>
  );
}

/** The form-level error, announced when it appears. */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;

  return (
    <p
      role="alert"
      className="rounded-md border border-red-500/30 px-3 py-2 text-sm text-red-700 dark:text-red-400"
    >
      {message}
    </p>
  );
}

export interface AuthFieldErrors {
  name?: string;
  email?: string;
  password?: string;
}

/**
 * Turns the API's error body into a form-level message plus per-field errors,
 * so a validation failure lands under the field it belongs to.
 */
export function parseAuthError(payload: unknown): {
  message: string;
  fields: AuthFieldErrors;
} {
  const fields: AuthFieldErrors = {};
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
          typeof field === "string" &&
          typeof fieldMessage === "string" &&
          (field === "name" || field === "email" || field === "password")
        ) {
          fields[field] = fieldMessage;
        }
      }
    }
  }

  return { message, fields };
}

export const isEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
