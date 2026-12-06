import { proxyProjectRequest } from "@/lib/projects-proxy";

export async function GET() {
  return proxyProjectRequest("/projects", "GET");
}

export async function POST(request: Request) {
  return proxyProjectRequest("/projects", "POST", request);
}
