"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/landing/chaiui/ui/button";
import type { Project } from "@/lib/projects";

import { DeleteProjectDialog } from "./delete-project-dialog";
import { ProjectDialog } from "./project-dialog";

/** The edit and delete actions at the top of a project's detail page. */
export function ProjectActions({ project }: { project: Project }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="md" onClick={() => setEditing(true)}>
        <Pencil className="size-4" aria-hidden="true" />
        Edit project
      </Button>
      <Button
        variant="ghost"
        size="md"
        onClick={() => setDeleting(true)}
        className="text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
      >
        <Trash2 className="size-4" aria-hidden="true" />
        Delete
      </Button>

      <ProjectDialog
        open={editing}
        project={project}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          router.refresh();
        }}
      />

      <DeleteProjectDialog
        open={deleting}
        project={project}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          setDeleting(false);
          router.replace("/dashboard/projects");
        }}
      />
    </div>
  );
}
