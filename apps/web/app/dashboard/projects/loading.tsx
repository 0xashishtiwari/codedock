export default function ProjectsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <div className="space-y-3">
        <div className="h-8 w-40 rounded-md bg-muted motion-safe:animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded bg-muted motion-safe:animate-pulse" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-10 w-full rounded-md bg-muted motion-safe:animate-pulse sm:max-w-xs" />
        <div className="h-4 w-24 rounded bg-muted motion-safe:animate-pulse" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-44 rounded-xl border border-card-edge bg-muted/40 motion-safe:animate-pulse"
          />
        ))}
      </div>

      <span className="sr-only">Loading projects</span>
    </div>
  );
}
