import { NextResponse } from "next/server";

import { API_URL, getAuthToken } from "@/lib/auth";

interface TerminalTicketRouteContext {
  params: Promise<{ id: string }>;
}

interface TerminalTicketPayload {
  data?: { ticket?: string; websocketUrl?: string };
  message?: string;
}

export async function POST(
  _request: Request,
  { params }: TerminalTicketRouteContext,
) {
  const token = await getAuthToken();
  if (!token) {
    return NextResponse.json(
      { success: false, message: "Not authenticated" },
      { status: 401 },
    );
  }

  const { id } = await params;
  try {
    const response = await fetch(
      `${API_URL}/sandboxes/${encodeURIComponent(id)}/terminal-ticket`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      },
    );
    const responseText = await response.text();

    if (!response.ok) {
      return new NextResponse(responseText, {
        status: response.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    let payload: TerminalTicketPayload;
    try {
      payload = JSON.parse(responseText) as TerminalTicketPayload;
    } catch {
      return NextResponse.json(
        { success: false, message: "The API returned an invalid ticket." },
        { status: 502 },
      );
    }

    const ticket = payload.data?.ticket;
    const websocketUrl = payload.data?.websocketUrl;
    if (!ticket || !websocketUrl) {
      return NextResponse.json(
        { success: false, message: "The API returned an invalid ticket." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        ticket,
        websocketUrl,
      },
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "The API is unavailable. Try reconnecting in a moment.",
      },
      { status: 503 },
    );
  }
}
