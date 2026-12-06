import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ProjectsView } from "@/components/projects/projects-view";
import { listProjects } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Projects | CodeDock",
  description: "Every CodeDock project in your account.",
};

export default async function ProjectsPage() {
  const result = await listProjects();

  if (!result.ok) {
    if (result.status === 401) {
      redirect("/login");
    }

    return <ProjectsUnavailable message={result.message} />;
  }

  return <ProjectsView projects={result.data} />;
}

function ProjectsUnavailable({ message }: { message: string }) {
  return (
    <div className="card-chai mx-auto max-w-lg p-8 text-center">
      <h1 className="font-montserrat text-xl font-semibold">
        Projects are out of reach
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
