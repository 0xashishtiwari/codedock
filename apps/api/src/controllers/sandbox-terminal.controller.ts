import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import { redis } from "../config/redis.js";

const TERMINAL_TICKET_TTL_SECONDS = 30;

export const createSandboxTerminalTicket = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const sandbox = await prisma.sandbox.findFirst({
    where: { id: req.params.id, project: { userId: req.user!.id } },
    select: { id: true, status: true, containerId: true },
  });

  if (!sandbox) {
    res.status(404).json({ success: false, message: "Sandbox not found" });
    return;
  }

  if (sandbox.status !== "RUNNING" || !sandbox.containerId) {
    res.status(409).json({
      success: false,
      message: "Start the sandbox before opening its terminal",
    });
    return;
  }

  const ticket = randomBytes(32).toString("base64url");
  const websocketBase = (
    process.env.TERMINAL_WS_URL ?? "ws://localhost:4001/api/v1"
  ).replace(/\/+$/, "");
  await redis.set(
    `sandbox-terminal-ticket:${ticket}`,
    JSON.stringify({ sandboxId: sandbox.id, userId: req.user!.id }),
    "EX",
    TERMINAL_TICKET_TTL_SECONDS,
  );

  res.status(201).json({
    success: true,
    data: {
      ticket,
      expiresIn: TERMINAL_TICKET_TTL_SECONDS,
      websocketUrl: `${websocketBase}/sandboxes/${encodeURIComponent(sandbox.id)}/terminal`,
    },
  });
};
