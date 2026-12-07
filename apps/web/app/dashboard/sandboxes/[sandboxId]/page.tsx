import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { SandboxStatusWatcher } from "@/components/sandboxes/sandbox-status-watcher";
import { SandboxWorkspace } from "@/components/sandboxes/sandbox-workspace";
import { getProject, getSandbox } from "@/lib/projects";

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
    <>
      <SandboxStatusWatcher sandboxes={[sandbox]} />
      <SandboxWorkspace
        sandbox={sandbox}
        projectName={project?.name ?? null}
        projectHref={projectHref}
      />
    </>
  );
}
