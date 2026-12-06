import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ProjectActions } from "@/components/projects/project-actions";
import { CreateSandboxButton } from "@/components/sandboxes/create-sandbox-button";
import { SandboxCard } from "@/components/sandboxes/sandbox-card";
import { SandboxStatusWatcher } from "@/components/sandboxes/sandbox-status-watcher";
import { formatDate, pluralize } from "@/lib/format";
import { getProject } from "@/lib/projects";

interface ProjectPageProps {
  params: Promise<{ projectId: string }>;
}

export async function generateMetadata({
  params,
}: ProjectPageProps): Promise<Metadata> {
  const { projectId } = await params;
  const result = await getProject(projectId);

  if (!result.ok) {
    return { title: "Project | CodeDock" };
  }

  return {
    title: `${result.data.name} | CodeDock`,
    description:
      result.data.description?.trim() ||
      `Project details for ${result.data.name}.`,
  };
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { projectId } = await params;
  const result = await getProject(projectId);

  if (!result.ok) {
    if (result.status === 401) {
      redirect("/login");
    }

    notFound();
  }

  const project = result.data;
  const sandboxCount = project.sandboxes.length;

  return (
    <div className="space-y-8">
      <SandboxStatusWatcher sandboxes={project.sandboxes} />

      <Link
        href="/dashboard/projects"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors duration-200 hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All projects
      </Link>

      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-medium tracking-tight sm:text-3xl">
            {project.name}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Created{" "}
            <time dateTime={project.createdAt}>
              {formatDate(project.createdAt)}
            </time>
          </p>
        </div>

        <ProjectActions project={project} />
      </header>

      <section className="card-chai p-6 sm:p-8">
        <h2 className="font-montserrat text-sm font-semibold tracking-tight">
          Description
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          {project.description?.trim() ||
            "No description yet. Use Edit project to add one."}
        </p>

        <dl className="mt-6 grid gap-5 border-t border-card-edge pt-5 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Created</dt>
            <dd className="mt-1 text-sm font-medium">
              {formatDate(project.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Last updated</dt>
            <dd className="mt-1 text-sm font-medium">
              {formatDate(project.updatedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Sandboxes</dt>
            <dd className="mt-1 text-sm font-medium">{sandboxCount}</dd>
          </div>
        </dl>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-baseline gap-3">
            <h2 className="font-montserrat text-lg font-semibold">Sandboxes</h2>
            <span className="text-sm text-muted-foreground">
              {pluralize(sandboxCount, "sandbox", "sandboxes")}
            </span>
          </div>
          <CreateSandboxButton projectId={project.id} />
        </div>

        {sandboxCount === 0 ? (
          <div className="card-chai p-6 text-sm text-muted-foreground">
            No sandboxes in this project yet. Create one to get started.
          </div>
        ) : (
          <ul className="grid gap-3">
            {project.sandboxes.map((sandbox) => (
              <li key={sandbox.id}>
                <SandboxCard sandbox={sandbox} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
