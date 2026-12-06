import { proxyProjectRequest } from "@/lib/projects-proxy";

interface ProjectRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: ProjectRouteContext) {
  const { id } = await params;
  return proxyProjectRequest(`/projects/${encodeURIComponent(id)}`, "GET");
}

export async function PATCH(request: Request, { params }: ProjectRouteContext) {
  const { id } = await params;
  return proxyProjectRequest(
    `/projects/${encodeURIComponent(id)}`,
    "PATCH",
    request,
  );
}

export async function DELETE(
  _request: Request,
  { params }: ProjectRouteContext,
) {
  const { id } = await params;
  return proxyProjectRequest(`/projects/${encodeURIComponent(id)}`, "DELETE");
}
