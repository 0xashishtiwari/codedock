"use client";

import { FolderPlus, Pencil, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Input } from "@/components/auth/input";
import { Button } from "@/components/landing/chaiui/ui/button";
import { formatDate, pluralize } from "@/lib/format";
import type { Project } from "@/lib/projects";

import { DeleteProjectDialog } from "./delete-project-dialog";
import { ProjectDialog } from "./project-dialog";

export function ProjectsView({ projects }: { projects: Project[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return projects;

    return projects.filter((project) => {
      const name = project.name.toLowerCase();
      const description = project.description?.toLowerCase() ?? "";
      return name.includes(needle) || description.includes(needle);
    });
  }, [projects, query]);

  function handleSaved() {
    setCreateOpen(false);
    setEditing(null);
    router.refresh();
  }

  function handleDeleted() {
    setDeleting(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">
            Projects
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">
            Create a project for each app, then keep every sandbox in{" "}
            <span className="highlight">one place</span>.
          </p>
        </div>

        <Button
          variant="solid"
          size="md"
          onClick={() => setCreateOpen(true)}
          className="self-start sm:self-auto"
        >
          Create project
        </Button>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects"
            aria-label="Search projects"
            className="h-10 pl-9"
          />
        </div>

        <p className="text-sm text-muted-foreground">
          {query.trim()
            ? `${pluralize(filtered.length, "match", "matches")} found`
            : pluralize(projects.length, "project")}
        </p>
      </div>

      {projects.length === 0 ? (
        <EmptyProjects onCreate={() => setCreateOpen(true)} />
      ) : filtered.length === 0 ? (
        <NoMatches query={query.trim()} onClear={() => setQuery("")} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project) => (
            <li key={project.id}>
              <ProjectCard
                project={project}
                onEdit={() => setEditing(project)}
                onDelete={() => setDeleting(project)}
              />
            </li>
          ))}
        </ul>
      )}

      <ProjectDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={handleSaved}
      />

      <ProjectDialog
        open={Boolean(editing)}
        project={editing}
        onClose={() => setEditing(null)}
        onSaved={handleSaved}
      />

      <DeleteProjectDialog
        open={Boolean(deleting)}
        project={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={handleDeleted}
      />
    </div>
  );
}

function ProjectCard({
  project,
  onEdit,
  onDelete,
}: {
  project: Project;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const sandboxes = project._count?.sandboxes ?? 0;

  return (
    <article className="card-chai group relative flex h-full flex-col p-5 sm:opacity-90 sm:hover:opacity-100">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 font-montserrat text-base leading-snug font-semibold">
          <Link
            href={`/dashboard/projects/${project.id}`}
            className="underline-offset-4 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {project.name}
          </Link>
        </h2>
        <span className="shrink-0 rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
          {pluralize(sandboxes, "sandbox", "sandboxes")}
        </span>
      </div>

      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
        {project.description?.trim() || "No description yet."}
      </p>

      <div className="mt-auto flex items-center justify-between gap-2 pt-5">
        <time
          dateTime={project.createdAt}
          className="text-xs text-muted-foreground"
        >
          Created {formatDate(project.createdAt)}
        </time>

        <div className="relative z-10 flex items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Edit ${project.name}`}
            title={`Edit ${project.name}`}
            onClick={onEdit}
            className="text-muted-foreground hover:text-foreground"
          >
            <Pencil className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Delete ${project.name}`}
            title={`Delete ${project.name}`}
            onClick={onDelete}
            className="text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </article>
  );
}

function EmptyProjects({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="card-chai flex flex-col items-center gap-4 p-10 text-center">
      <span className="grid size-12 place-items-center rounded-full border border-card-edge text-muted-foreground">
        <FolderPlus className="size-5" aria-hidden="true" />
      </span>
      <div>
        <h2 className="font-montserrat text-lg font-semibold">
          No projects yet
        </h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Create your first project to group sandboxes by app, client, or
          experiment.
        </p>
      </div>
      <Button variant="solid" size="md" onClick={onCreate}>
        Create project
      </Button>
    </div>
  );
}

function NoMatches({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="card-chai flex flex-col items-center gap-3 p-10 text-center">
      <span className="grid size-12 place-items-center rounded-full border border-card-edge text-muted-foreground">
        <Search className="size-5" aria-hidden="true" />
      </span>
      <div>
        <h2 className="font-montserrat text-lg font-semibold">
          No projects match
        </h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Nothing matched “{query}”. Try a shorter search or check the spelling.
        </p>
      </div>
      <Button type="button" variant="outline" size="md" onClick={onClear}>
        Clear search
      </Button>
    </div>
  );
}
