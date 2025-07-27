import * as jwt from "jsonwebtoken";
import { IncomingMessage, ServerResponse } from "http";
import { User } from "./types";
import { users } from "./db";

const JWT_SECRET: jwt.Secret = process.env.JWT_SECRET || "super_secret_key";

const TOKEN_TTL_SEC = 600;
const COOKIE_MAX_AGE_SEC = 600;

interface TokenPayload {
  userId: string;
  role: "admin" | "user";
  iat?: number;
  exp?: number;
}

export function generateToken(userId: string, role: "admin" | "user"): string {
  const payload: TokenPayload = { userId, role };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: TOKEN_TTL_SEC });
}

export function getUserFromToken(token: string): User | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
    return users.find((u) => u.id === decoded.userId) || null;
  } catch {
    return null;
  }
}

export function setAuthCookie(res: ServerResponse, token: string) {
  const isProd = process.env.NODE_ENV === "production";
  const expires = new Date(
    Date.now() + COOKIE_MAX_AGE_SEC * 1000
  ).toUTCString();

  const parts = [
    `auth=${token}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${COOKIE_MAX_AGE_SEC}`,
    `Expires=${expires}`,
    isProd ? "Secure" : "",
  ].filter(Boolean);

  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearAuthCookie(res: ServerResponse) {
  const isProd = process.env.NODE_ENV === "production";
  const parts = [
    "auth=",
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    "Max-Age=0",
    `Expires=${new Date(0).toUTCString()}`,
    isProd ? "Secure" : "",
  ].filter(Boolean);
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie || "";
  if (!header) return {};
  return Object.fromEntries(
    header.split(";").map((cookie) => {
      const [key, value] = cookie.trim().split("=");
      return [key, value ?? ""];
    })
  );
}
