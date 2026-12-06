import { API_URL, type AuthUser } from "./auth";

interface AuthResponseBody {
  data?: { user?: AuthUser; token?: string };
  message?: string;
  errors?: { field: string; message: string }[];
}

export interface AuthErrorBody {
  message?: string;
  errors?: { field: string; message: string }[];
}

export type AuthRequestResult =
  | { ok: true; user: AuthUser; token: string }
  | { ok: false; status: number; body: AuthErrorBody };

/**
 * Calls the API's login or register endpoint from the server, so the JWT never
 * reaches client JavaScript. The caller stores it in an httpOnly cookie.
 */
export async function requestAuth(
  action: "login" | "register",
  body: unknown,
): Promise<AuthRequestResult> {
  try {
    const response = await fetch(`${API_URL}/auth/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => null)) as
      | AuthResponseBody
      | null;

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        body: payload ?? {
          message: "The auth service rejected the request.",
        },
      };
    }

    const token = payload?.data?.token;
    const user = payload?.data?.user;

    if (!token || !user) {
      return {
        ok: false,
        status: 502,
        body: { message: "The auth service returned an unexpected response." },
      };
    }

    return { ok: true, user, token };
  } catch {
    return {
      ok: false,
      status: 503,
      body: {
        message:
          "The auth service is unavailable. Start the API and try again.",
      },
    };
  }
}
