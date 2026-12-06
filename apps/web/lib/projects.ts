import { cache } from "react";

import { API_URL, getAuthToken } from "./auth";

export interface Project {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  _count: { sandboxes: number };
}

export type SandboxStatus =
  | "CREATING"
  | "RUNNING"
  | "STOPPED"
  | "FAILED"
  | "DELETING";

export interface Sandbox {
  id: string;
  name: string;
  status: SandboxStatus;
  errorMessage: string | null;
  projectId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends Project {
  sandboxes: Sandbox[];
}

export type ProjectsResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string };

interface ApiPayload<T> {
  data?: T;
  message?: string;
}

/**
 * Reads from the Express API as the signed-in user. The JWT stays in the
 * httpOnly cookie, so it never reaches the browser's JavaScript.
 */
async function apiRequest<T>(path: string): Promise<ProjectsResult<T>> {
  const token = await getAuthToken();

  if (!token) {
    return {
      ok: false,
      status: 401,
      message: "Your session has expired. Sign in again.",
    };
  }

  try {
    const response = await fetch(`${API_URL}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => null)) as
      | ApiPayload<T>
      | null;

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: payload?.message ?? "The projects service rejected the request.",
      };
    }

    if (!payload?.data) {
      return {
        ok: false,
        status: 502,
        message: "The projects service returned an unexpected response.",
      };
    }

    return { ok: true, data: payload.data };
  } catch {
    return {
      ok: false,
      status: 503,
      message:
        "The projects service is unavailable. Start the API and refresh the page.",
    };
  }
}

export async function listProjects(): Promise<ProjectsResult<Project[]>> {
  const result = await apiRequest<{ projects: Project[] }>("/projects");

  return result.ok ? { ok: true, data: result.data.projects } : result;
}

/**
 * `cache` dedupes the call made by `generateMetadata` and the page itself, so
 * a project page costs one API request per render.
 */
export const getProject = cache(
  async (projectId: string): Promise<ProjectsResult<ProjectDetail>> => {
    const result = await apiRequest<{ project: ProjectDetail }>(
      `/projects/${encodeURIComponent(projectId)}`,
    );

    return result.ok ? { ok: true, data: result.data.project } : result;
  },
);

export const getSandbox = cache(
  async (sandboxId: string): Promise<ProjectsResult<Sandbox>> => {
    const result = await apiRequest<{ sandbox: Sandbox }>(
      `/sandboxes/${encodeURIComponent(sandboxId)}`,
    );

    return result.ok ? { ok: true, data: result.data.sandbox } : result;
  },
);
