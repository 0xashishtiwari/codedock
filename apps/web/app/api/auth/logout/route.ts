import { NextResponse } from "next/server";
import {
  API_URL,
  AUTH_COOKIE_NAME,
  getAuthToken,
} from "@/lib/auth";

export async function POST() {
  const token = await getAuthToken();

  if (token) {
    await fetch(`${API_URL}/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }).catch(() => null);
  }

  const response = NextResponse.json({ success: true });
  response.cookies.delete(AUTH_COOKIE_NAME);
  return response;
}
