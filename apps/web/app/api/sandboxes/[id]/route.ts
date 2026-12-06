import { proxyProjectRequest } from "@/lib/projects-proxy";

interface SandboxRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: Request,
  { params }: SandboxRouteContext,
) {
  const { id } = await params;
  return proxyProjectRequest(`/sandboxes/${encodeURIComponent(id)}`, "GET");
}

export async function DELETE(
  _request: Request,
  { params }: SandboxRouteContext,
) {
  const { id } = await params;
  return proxyProjectRequest(`/sandboxes/${encodeURIComponent(id)}`, "DELETE");
}
