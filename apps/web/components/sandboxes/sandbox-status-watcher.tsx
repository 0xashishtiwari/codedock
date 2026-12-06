"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import type { Sandbox, SandboxStatus } from "@/lib/projects";
import {
  SANDBOX_STATUS_PENDING_EVENT,
  type SandboxStatusPendingDetail,
} from "@/lib/sandbox-status";

/** Statuses that only settle once the worker finishes a Docker operation. */
const TRANSIENT_STATUSES = new Set<SandboxStatus>(["CREATING", "DELETING"]);

const POLL_INTERVAL_MS = 2_000;
const PENDING_WINDOW_MS = 90_000;
const REFRESH_COOLDOWN_MS = 1_500;

const MISSING = "MISSING" as const;

type WatchedStatus = SandboxStatus | typeof MISSING;

interface PendingSandbox {
  /** Status before the user queued a start/stop job. */
  baseline: SandboxStatus;
  expiresAt: number;
}

type WatchedSandbox = Pick<Sandbox, "id" | "status">;

/**
 * Keeps server-rendered sandbox statuses live. It renders nothing: when a
 * sandbox is provisioning (or a start/stop job was just queued) it polls the
 * status endpoint and refreshes the route only once the status actually
 * changes, so no manual reload is needed.
 */
export function SandboxStatusWatcher({
  sandboxes,
}: {
  sandboxes: WatchedSandbox[];
}) {
  const router = useRouter();

  const latest = React.useRef(sandboxes);
  const pending = React.useRef(new Map<string, PendingSandbox>());
  const lastRefreshAt = React.useRef(0);
  const wake = React.useRef<() => void>(() => {});

  React.useEffect(() => {
    latest.current = sandboxes;
  }, [sandboxes]);

  React.useEffect(() => {
    const handlePending = (event: Event) => {
      const detail = (event as CustomEvent<SandboxStatusPendingDetail>).detail;
      if (!detail?.sandboxId) return;

      const sandbox = latest.current.find(
        (item) => item.id === detail.sandboxId,
      );

      if (!sandbox) return;

      pending.current.set(sandbox.id, {
        baseline: sandbox.status,
        expiresAt: Date.now() + PENDING_WINDOW_MS,
      });
      wake.current();
    };

    window.addEventListener(SANDBOX_STATUS_PENDING_EVENT, handlePending);

    return () =>
      window.removeEventListener(SANDBOX_STATUS_PENDING_EVENT, handlePending);
  }, []);

  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const watchedIds = () => {
      const now = Date.now();

      for (const [id, action] of pending.current) {
        if (action.expiresAt <= now) pending.current.delete(id);
      }

      const ids = new Set<string>(pending.current.keys());

      for (const sandbox of latest.current) {
        if (TRANSIENT_STATUSES.has(sandbox.status)) ids.add(sandbox.id);
      }

      return [...ids];
    };

    const schedule = (delay = POLL_INTERVAL_MS) => {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void tick(), delay);
    };

    const tick = async () => {
      if (stopped) return;

      // Background tabs do not tick more often than the browser allows, so
      // wait for the tab to be visible again instead of burning requests.
      if (document.visibilityState !== "visible") {
        schedule();
        return;
      }

      const ids = watchedIds();
      if (ids.length === 0) return;

      const results = await Promise.all(
        ids.map(async (id) => ({ id, status: await readStatus(id) })),
      );

      if (stopped) return;

      let refresh = false;

      for (const { id, status } of results) {
        // `undefined` means the request failed; retry on the next tick.
        if (status === undefined) continue;

        const action = pending.current.get(id);

        if (action && status !== action.baseline) {
          pending.current.delete(id);
          refresh = true;
        }

        const rendered = latest.current.find((item) => item.id === id)?.status;

        if (rendered !== status) refresh = true;
      }

      // Cooldown keeps a slow refresh from firing again before the new props
      // land, while still retrying if a refresh ever fails.
      if (refresh && Date.now() - lastRefreshAt.current > REFRESH_COOLDOWN_MS) {
        lastRefreshAt.current = Date.now();
        router.refresh();
      }

      if (watchedIds().length > 0) schedule();
    };

    wake.current = () => schedule(0);
    schedule();

    const onVisibility = () => {
      if (document.visibilityState === "visible") schedule(0);
    };

    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router]);

  // A newly created sandbox or a status change can create new work, such as a
  // card that just appeared in `CREATING`, so wake the loop when that happens.
  const statusKey = sandboxes
    .map((sandbox) => `${sandbox.id}:${sandbox.status}`)
    .join("|");

  React.useEffect(() => {
    wake.current();
  }, [statusKey]);

  return null;
}

async function readStatus(id: string): Promise<WatchedStatus | undefined> {
  try {
    const response = await fetch(`/api/sandboxes/${encodeURIComponent(id)}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });

    if (response.status === 404) return MISSING;
    if (!response.ok) return undefined;

    const payload = (await response.json()) as {
      data?: { sandbox?: { status?: SandboxStatus } };
    };

    return payload.data?.sandbox?.status;
  } catch {
    return undefined;
  }
}
