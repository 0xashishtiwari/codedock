import { proxySandboxFileRequest } from "@/lib/sandbox-files-proxy";

interface SandboxFileUploadRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  request: Request,
  { params }: SandboxFileUploadRouteContext,
) {
  const { id } = await params;
  const query = new URL(request.url).search;
  return proxySandboxFileRequest(
    `/sandboxes/${encodeURIComponent(id)}/files/upload${query}`,
    "POST",
    request,
  );
}
