import { NextResponse } from "next/server";

import { API_URL, getAuthToken } from "./auth";

export async function proxySandboxFileRequest(
  path: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  request?: Request,
) {
  const token = await getAuthToken();
  if (!token) {
    return NextResponse.json(
      { success: false, message: "Not authenticated" },
      { status: 401 },
    );
  }

  try {
    const body =
      request && method !== "GET" ? await request.arrayBuffer() : undefined;
    const contentType = request?.headers.get("content-type");
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(contentType ? { "Content-Type": contentType } : {}),
      },
      body,
      cache: "no-store",
    });
    const headers = new Headers();

    for (const headerName of [
      "content-type",
      "content-disposition",
      "content-length",
      "cache-control",
    ]) {
      const value = response.headers.get(headerName);
      if (value) headers.set(headerName, value);
    }

    return new NextResponse(response.body, {
      status: response.status,
      headers,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "The sandbox file service is unavailable. Try again shortly.",
      },
      { status: 503 },
    );
  }
}
