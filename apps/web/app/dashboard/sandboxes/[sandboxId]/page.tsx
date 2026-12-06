import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { SandboxActions } from "@/components/sandboxes/sandbox-actions";
import { SandboxStatusWatcher } from "@/components/sandboxes/sandbox-status-watcher";
import { SandboxTerminal } from "@/components/sandboxes/sandbox-terminal";
import { formatDate, formatStatus, sandboxStatusTone } from "@/lib/format";
import { getProject, getSandbox } from "@/lib/projects";
import { cn } from "@/lib/utils";

interface SandboxPageProps {
  params: Promise<{ sandboxId: string }>;
}

export async function generateMetadata({
  params,
}: SandboxPageProps): Promise<Metadata> {
  const { sandboxId } = await params;
  const result = await getSandbox(sandboxId);

  if (!result.ok) {
    return { title: "Sandbox | CodeDock" };
  }

  return {
    title: `${result.data.name} | CodeDock`,
    description: `Sandbox details for ${result.data.name}.`,
  };
}

export default async function SandboxPage({ params }: SandboxPageProps) {
  const { sandboxId } = await params;
  const result = await getSandbox(sandboxId);

  if (!result.ok) {
    if (result.status === 401) {
      redirect("/login");
    }

    notFound();
  }

  const sandbox = result.data;
  const projectResult = await getProject(sandbox.projectId);
  const project = projectResult.ok ? projectResult.data : null;
  const projectHref = project
    ? `/dashboard/projects/${project.id}`
    : "/dashboard/projects";

  return (
    <div className="space-y-8">
      <SandboxStatusWatcher sandboxes={[sandbox]} />

      <Link
        href={projectHref}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors duration-200 hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {project ? project.name : "All projects"}
      </Link>

      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-medium tracking-tight sm:text-3xl">
            {sandbox.name}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            <span
              className={cn("font-medium", sandboxStatusTone[sandbox.status])}
            >
              {formatStatus(sandbox.status)}
            </span>{" "}
            sandbox
          </p>
        </div>

        <SandboxActions
          sandbox={sandbox}
          variant="full"
          redirectTo={projectHref}
        />
      </header>

      <SandboxTerminal
        sandboxId={sandbox.id}
        status={sandbox.status}
        errorMessage={sandbox.errorMessage}
      />

      <section className="card-chai p-6 sm:p-8">
        <h2 className="font-montserrat text-sm font-semibold tracking-tight">
          Overview
        </h2>

        <dl className="mt-4 grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Status</dt>
            <dd
              className={cn(
                "mt-1 text-sm font-medium",
                sandboxStatusTone[sandbox.status],
              )}
            >
              {formatStatus(sandbox.status)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Project</dt>
            <dd className="mt-1 truncate text-sm font-medium">
              {project ? (
                <Link
                  href={projectHref}
                  className="underline-offset-4 hover:text-brand hover:underline"
                >
                  {project.name}
                </Link>
              ) : (
                sandbox.projectId
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Created</dt>
            <dd className="mt-1 text-sm font-medium">
              {formatDate(sandbox.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Last updated</dt>
            <dd className="mt-1 text-sm font-medium">
              {formatDate(sandbox.updatedAt)}
            </dd>
          </div>
        </dl>

        <dl className="mt-6 border-t border-card-edge pt-5">
          <dt className="text-xs text-muted-foreground">Sandbox ID</dt>
          <dd className="mt-1 font-mono text-sm break-all text-muted-foreground">
            {sandbox.id}
          </dd>
        </dl>
      </section>
    </div>
  );
}
