import type { Request, Response } from "express";
import bcrypt from "bcrypt";
import { prisma } from "../config/prisma.js";
import { signAuthToken } from "../utils/jwt.js";
import { loginSchema, registerSchema } from "../validators/auth.validator.js";

const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  createdAt: true,
} as const;

const formatIssues = (issues: readonly { path: PropertyKey[]; message: string }[]) =>
  issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));

export const register = async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: formatIssues(parsed.error.issues),
    });
    return;
  }

  const { email, name, password } = parsed.data;

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    res.status(409).json({
      success: false,
      message: "An account with this email already exists",
    });
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: { email, name, password: hashedPassword },
    select: publicUserSelect,
  });

  res.status(201).json({
    success: true,
    message: "Account created successfully",
    data: {
      user,
      token: signAuthToken(user),
    },
  });
};

export const login = async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: formatIssues(parsed.error.issues),
    });
    return;
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  const passwordMatches = user
    ? await bcrypt.compare(password, user.password)
    : false;

  if (!user || !passwordMatches) {
    res.status(401).json({
      success: false,
      message: "Invalid email or password",
    });
    return;
  }

  res.status(200).json({
    success: true,
    message: "Logged in successfully",
    data: {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt,
      },
      token: signAuthToken(user),
    },
  });
};

export const logout = (_req: Request, res: Response) => {
  // JWTs are stateless: the client is responsible for discarding the token.
  res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
};

export const getCurrentUser = (req: Request, res: Response) => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: "Not authenticated",
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: { user: req.user },
  });
};
