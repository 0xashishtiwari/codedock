/**
 * Sandbox statuses are written by the worker, not by the request that queues
 * the job. This event tells the status watcher that a job was just queued so
 * it keeps polling until the worker moves the sandbox out of its old state.
 */
export const SANDBOX_STATUS_PENDING_EVENT = "codedock:sandbox-status-pending";

export interface SandboxStatusPendingDetail {
  sandboxId: string;
}

export function notifySandboxStatusPending(sandboxId: string) {
  if (typeof window === "undefined") return;

  window.dispatchEvent(
    new CustomEvent<SandboxStatusPendingDetail>(SANDBOX_STATUS_PENDING_EVENT, {
      detail: { sandboxId },
    }),
  );
}
