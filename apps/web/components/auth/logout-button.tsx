"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/landing/chaiui/ui/button";

import { FormError } from "./auth-shell";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setBusy(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });

      if (!response.ok) {
        throw new Error("Sign out failed");
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setError("We could not sign you out. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        size="lg"
        iconRight={null}
        className="w-full"
        onClick={handleSignOut}
        disabled={busy}
        aria-busy={busy || undefined}
      >
        {busy ? "Signing out" : "Sign out"}
      </Button>
      <FormError message={error} />
    </div>
  );
}
