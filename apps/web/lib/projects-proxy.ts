import { NextResponse } from "next/server";

import { API_URL, getAuthToken } from "./auth";

/**
 * Forwards a browser mutation to the Express API with the JWT from the
 * httpOnly cookie, keeping the token out of client JavaScript.
 */
export async function proxyProjectRequest(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  request?: Request,
): Promise<NextResponse> {
  const token = await getAuthToken();

  if (!token) {
    return NextResponse.json(
      { success: false, message: "Not authenticated" },
      { status: 401 },
    );
  }

  const body =
    request && method !== "GET" && method !== "DELETE"
      ? await request.text()
      : undefined;

  try {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body || undefined,
      cache: "no-store",
    });

    const text = await response.text();

    return new NextResponse(text || null, {
      status: response.status,
      headers: text ? { "Content-Type": "application/json" } : undefined,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message:
          "The projects service is unavailable. Start the API and try again.",
      },
      { status: 503 },
    );
  }
}
