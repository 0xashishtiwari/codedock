import Link from "next/link";

import { Backdrop } from "@/components/auth/backdrop";
import { ThemeSwitcher } from "@/components/landing/chaiui/components/theme-switcher";
import type { AuthUser } from "@/lib/auth";

import { DashboardNav } from "./dashboard-nav";
import { SignOutButton } from "./sign-out-button";

/**
 * The chrome behind every signed-in page: the warm backdrop, a quiet header
 * with the wordmark, the section links and the account actions.
 */
export function DashboardShell({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-background text-foreground">
      <Backdrop />

      <header className="border-b border-card-edge">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3 sm:px-12">
          <Link
            href="/dashboard"
            aria-label="CodeDock dashboard"
            className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <span className="inline-flex items-center gap-2.5 font-onest text-[17px] font-semibold tracking-[-0.06em]">
              <span
                aria-hidden="true"
                className="grid size-8 place-items-center rounded-lg border border-foreground/80 font-mono text-[10px] font-semibold tracking-[-0.04em] text-brand"
              >
                CD
              </span>
              <span>
                CodeDock<span className="text-brand">.</span>
              </span>
            </span>
          </Link>

          <DashboardNav className="order-3 w-full sm:order-none sm:w-auto" />

          <div className="ml-auto flex items-center gap-1.5">
            <span className="hidden max-w-[18ch] truncate text-xs text-muted-foreground lg:block">
              {user.name ?? user.email}
            </span>
            <ThemeSwitcher />
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 sm:px-12 sm:py-14">
        {children}
      </main>

      <footer className="border-t border-card-edge px-6 py-6 text-center font-montserrat text-[13px] text-gray-500 sm:px-12">
        © {new Date().getFullYear()} CodeDock. All rights reserved.
      </footer>
    </div>
  );
}
