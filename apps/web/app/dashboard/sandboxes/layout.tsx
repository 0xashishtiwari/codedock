import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";

export default async function SandboxesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await getCurrentUser())) redirect("/login");
  return children;
}
