import type { SandboxStatus } from "./projects";

/** Formats an API date the same way on the server and in the browser. */
export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function formatStatus(value: string): string {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** Status is shown as coloured text, never as a filled pill. */
export const sandboxStatusTone: Record<SandboxStatus, string> = {
  CREATING: "text-amber-600 dark:text-amber-400",
  RUNNING: "text-emerald-600 dark:text-emerald-400",
  STOPPED: "text-muted-foreground",
  FAILED: "text-red-600 dark:text-red-400",
  DELETING: "text-muted-foreground",
};
