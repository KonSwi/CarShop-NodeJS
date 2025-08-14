import jwt from "jsonwebtoken";
import { Response, Request, NextFunction } from "express";
import dotenv from "dotenv";
dotenv.config();

export type Role = "admin" | "user";

export interface JwtPayload {
  userId: string;
  role: Role;
  iat?: number;
  exp?: number;
}

// cookie na 10 minut.
const JWT_SECRET = process.env.JWT_SECRET || "super_secret_key";
const TOKEN_EXP_SECONDS = 10 * 60;
export function generateToken(userId: string, role: Role) {
  return jwt.sign({ userId, role }, JWT_SECRET, {
    expiresIn: TOKEN_EXP_SECONDS,
  });
}

export function setAuthCookie(res: Response, token: string) {
  res.cookie("auth", token, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: TOKEN_EXP_SECONDS * 1000,
    path: "/",
  });
}

export function clearAuthCookie(res: Response) {
  res.cookie("auth", "", {
    httpOnly: true,
    sameSite: "lax",
    expires: new Date(0),
    path: "/",
  });
}

// middleware
export function readUserFromCookie(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const token = (req as any).cookies?.auth;
  if (!token) return next();
  try {
    (req as any).currentUser = jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {}
  next();
}
