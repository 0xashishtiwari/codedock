import { proxyProjectRequest } from "@/lib/projects-proxy";

interface SandboxStopRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: Request,
  { params }: SandboxStopRouteContext,
) {
  const { id } = await params;
  return proxyProjectRequest(
    `/sandboxes/${encodeURIComponent(id)}/stop`,
    "POST",
  );
}
