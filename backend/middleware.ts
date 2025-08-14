// middleware sprawdzający zalogowanie i rolę

import { Request, Response, NextFunction } from "express";
import { Role } from "./auth";

export function requireAuth(roles: Role[] = ["admin", "user"]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const me = (req as any).currentUser as
      | { userId: string; role: Role }
      | undefined;
    if (!me) return res.status(401).json({ error: "Not authenticated" });
    if (!roles.includes(me.role))
      return res.status(403).json({ error: "Forbidden" });
    next();
  };
}
