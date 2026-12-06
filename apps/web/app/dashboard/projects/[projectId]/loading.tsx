export default function ProjectLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-live="polite">
      <div className="h-5 w-28 rounded bg-muted motion-safe:animate-pulse" />

      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-3">
          <div className="h-9 w-64 max-w-full rounded-md bg-muted motion-safe:animate-pulse" />
          <div className="h-4 w-40 rounded bg-muted motion-safe:animate-pulse" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-32 rounded-md bg-muted motion-safe:animate-pulse" />
          <div className="h-9 w-24 rounded-md bg-muted motion-safe:animate-pulse" />
        </div>
      </div>

      <div className="h-48 rounded-xl border border-card-edge bg-muted/40 motion-safe:animate-pulse" />

      <span className="sr-only">Loading project</span>
    </div>
  );
}
