import { proxyProjectRequest } from "@/lib/projects-proxy";

interface SandboxStartRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: Request,
  { params }: SandboxStartRouteContext,
) {
  const { id } = await params;
  return proxyProjectRequest(
    `/sandboxes/${encodeURIComponent(id)}/start`,
    "POST",
  );
}
