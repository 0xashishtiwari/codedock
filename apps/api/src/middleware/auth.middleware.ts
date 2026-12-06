import type { NextFunction, Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import { verifyAuthToken } from "../utils/jwt.js";

const BEARER_PATTERN = /^Bearer\s+(.+)$/i;

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const match = req.headers.authorization?.match(BEARER_PATTERN);

  if (!match) {
    res.status(401).json({
      success: false,
      message: "Missing or malformed Authorization header",
    });
    return;
  }

  let payload;
  try {
    payload = verifyAuthToken(match[1].trim());
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, name: true, createdAt: true },
  });

  if (!user) {
    res.status(401).json({
      success: false,
      message: "User no longer exists",
    });
    return;
  }

  req.user = user;
  next();
};
