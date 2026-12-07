import { proxySandboxFileRequest } from "@/lib/sandbox-files-proxy";

interface SandboxFileContentRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: Request,
  { params }: SandboxFileContentRouteContext,
) {
  const { id } = await params;
  const query = new URL(request.url).search;
  return proxySandboxFileRequest(
    `/sandboxes/${encodeURIComponent(id)}/files/content${query}`,
    "GET",
  );
}

export async function PUT(
  request: Request,
  { params }: SandboxFileContentRouteContext,
) {
  const { id } = await params;
  return proxySandboxFileRequest(
    `/sandboxes/${encodeURIComponent(id)}/files/content`,
    "PUT",
    request,
  );
}
