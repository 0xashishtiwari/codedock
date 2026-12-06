import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { LogoutButton } from "@/components/auth/logout-button";
import { Button } from "@/components/landing/chaiui/ui/button";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Dashboard | CodeDock",
  description: "Your CodeDock account.",
};

export default async function DashboardPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const joined = new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
  }).format(new Date(user.createdAt));

  return (
    <AuthShell
      title={user.name ? `Welcome back, ${user.name}` : "Welcome back"}
      description="You are signed in. The API checks your token on every request."
      below={
        <Link
          href="/"
          className="underline-offset-4 transition-colors hover:text-brand hover:underline"
        >
          Back to home
        </Link>
      }
    >
      <dl className="space-y-3 text-sm">
        <div className="flex items-baseline justify-between gap-4 border-b border-border pb-3">
          <dt className="text-muted-foreground">Name</dt>
          <dd className="truncate font-medium">{user.name ?? "Not set"}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-b border-border pb-3">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="truncate font-medium">{user.email}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-muted-foreground">Member since</dt>
          <dd className="font-medium">{joined}</dd>
        </div>
      </dl>

      <div className="mt-6 space-y-3">
        <Button
          asChild
          variant="solid"
          size="lg"
          iconRight={null}
          className="w-full"
        >
          <Link href="/dashboard/projects">View your projects</Link>
        </Button>
        <LogoutButton />
      </div>
    </AuthShell>
  );
}
