import { proxySandboxFileRequest } from "@/lib/sandbox-files-proxy";

interface SandboxFileDownloadRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: Request,
  { params }: SandboxFileDownloadRouteContext,
) {
  const { id } = await params;
  const query = new URL(request.url).search;
  return proxySandboxFileRequest(
    `/sandboxes/${encodeURIComponent(id)}/files/download${query}`,
    "GET",
  );
}
