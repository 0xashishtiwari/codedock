import { proxySandboxFileRequest } from "@/lib/sandbox-files-proxy";

interface SandboxFilesRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: Request,
  { params }: SandboxFilesRouteContext,
) {
  const { id } = await params;
  const query = new URL(request.url).search;
  return proxySandboxFileRequest(
    `/sandboxes/${encodeURIComponent(id)}/files${query}`,
    "GET",
  );
}

export async function POST(
  request: Request,
  { params }: SandboxFilesRouteContext,
) {
  const { id } = await params;
  return proxySandboxFileRequest(
    `/sandboxes/${encodeURIComponent(id)}/files`,
    "POST",
    request,
  );
}

export async function DELETE(
  request: Request,
  { params }: SandboxFilesRouteContext,
) {
  const { id } = await params;
  return proxySandboxFileRequest(
    `/sandboxes/${encodeURIComponent(id)}/files`,
    "DELETE",
    request,
  );
}

export async function PATCH(
  request: Request,
  { params }: SandboxFilesRouteContext,
) {
  const { id } = await params;
  return proxySandboxFileRequest(
    `/sandboxes/${encodeURIComponent(id)}/files`,
    "PATCH",
    request,
  );
}
