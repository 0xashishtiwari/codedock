import { cookies } from "next/headers";

export const AUTH_COOKIE_NAME = "codedock_token";

const DEFAULT_API_URL = "http://localhost:4000/api/v1";

export const API_URL = (process.env.API_URL ?? DEFAULT_API_URL).replace(
  /\/+$/,
  "",
);

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
}

export async function getAuthToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_COOKIE_NAME)?.value;
}

/**
 * Reads the JWT from the httpOnly cookie and asks the API who it belongs to.
 * Returns null when there is no token, the token expired, or the API is down.
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  const token = await getAuthToken();
  if (!token) return null;

  try {
    const response = await fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (!response.ok) return null;

    const payload = (await response.json()) as { data?: { user?: AuthUser } };
    return payload.data?.user ?? null;
  } catch {
    return null;
  }
}

export function getAuthCookieOptions(token: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: getTokenMaxAge(token),
  };
}

/**
 * Uses the JWT's own expiry so the cookie and the token end together.
 */
function getTokenMaxAge(token: string): number {
  const fallback = 60 * 60 * 24 * 7;

  try {
    const encodedPayload = token.split(".")[1];
    if (!encodedPayload) return fallback;

    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as { exp?: number };

    if (typeof payload.exp !== "number") return fallback;

    const secondsLeft = payload.exp - Math.floor(Date.now() / 1000);
    return secondsLeft > 60 ? secondsLeft : 60;
  } catch {
    return fallback;
  }
}
