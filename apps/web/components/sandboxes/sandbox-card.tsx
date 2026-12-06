import Link from "next/link";

import {
  formatDate,
  formatStatus,
  sandboxStatusTone,
} from "@/lib/format";
import type { Sandbox } from "@/lib/projects";
import { cn } from "@/lib/utils";

import { SandboxActions } from "./sandbox-actions";

export function SandboxCard({ sandbox }: { sandbox: Sandbox }) {
  return (
    <article className="card-chai group relative flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h3 className="truncate text-sm font-medium">
          <Link
            href={`/dashboard/sandboxes/${sandbox.id}`}
            className="underline-offset-4 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {sandbox.name}
          </Link>
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span
            className={cn(
              "font-medium",
              sandboxStatusTone[sandbox.status],
            )}
          >
            {formatStatus(sandbox.status)}
          </span>
          <span aria-hidden="true">·</span>
          <span>Created {formatDate(sandbox.createdAt)}</span>
        </p>
        {sandbox.status === "FAILED" && sandbox.errorMessage && (
          <p className="mt-2 max-w-2xl text-xs text-red-600 dark:text-red-400">
            {sandbox.errorMessage}
          </p>
        )}
      </div>

      <div className="relative z-10 shrink-0 self-end sm:self-auto">
        <SandboxActions sandbox={sandbox} />
      </div>
    </article>
  );
}
