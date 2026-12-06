import { proxyProjectRequest } from "@/lib/projects-proxy";

interface ProjectSandboxesRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: Request,
  { params }: ProjectSandboxesRouteContext,
) {
  const { id } = await params;
  return proxyProjectRequest(
    `/projects/${encodeURIComponent(id)}/sandboxes`,
    "GET",
  );
}

export async function POST(
  request: Request,
  { params }: ProjectSandboxesRouteContext,
) {
  const { id } = await params;
  return proxyProjectRequest(
    `/projects/${encodeURIComponent(id)}/sandboxes`,
    "POST",
    request,
  );
}
