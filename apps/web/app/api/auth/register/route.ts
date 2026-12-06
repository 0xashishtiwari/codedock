import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from "@/lib/auth";
import { requestAuth } from "@/lib/auth-request";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { message: "Send a name, email and password." },
      { status: 400 },
    );
  }

  const result = await requestAuth("register", body);

  if (!result.ok) {
    return NextResponse.json(result.body, { status: result.status });
  }

  const response = NextResponse.json({ user: result.user }, { status: 201 });
  response.cookies.set(
    AUTH_COOKIE_NAME,
    result.token,
    getAuthCookieOptions(result.token),
  );
  return response;
}
