import { IncomingMessage, ServerResponse } from "http";
import { parseCookies, getUserFromToken } from "./auth";
import { User } from "./types";

export function withAuth(
  req: IncomingMessage,
  res: ServerResponse,
  roles: Array<"admin" | "user">,
  callback: (user: User) => void
) {
  const cookies = parseCookies(req);
  const token = cookies["auth"];
  if (!token) {
    res.writeHead(401, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: "Not authenticated" }));
  }

  const user = getUserFromToken(token);
  if (!user) {
    res.writeHead(401, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: "Invalid or expired token" }));
  }

  if (!roles.includes(user.role)) {
    res.writeHead(403, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: "Forbidden: no permissions" }));
  }

  callback(user);
}
