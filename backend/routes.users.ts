import { Router, Request, Response } from "express";
import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import { query } from "./db";
import { generateToken, setAuthCookie, clearAuthCookie, Role } from "./auth";
import { requireAuth } from "./middleware";

export const usersRouter = Router();

// helper do odczytu użytkownika
function me(req: any) {
  return req.currentUser as { userId: string; role: Role } | undefined;
}

// POST /register
usersRouter.post("/register", async (req: Request, res: Response) => {
  const { username, password } = req.body || {};
  if (
    typeof username !== "string" ||
    !username.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    return res.status(400).json({ error: "Dane są niepoprawne!" });
  }
  const exists = await query("SELECT 1 FROM users WHERE username = $1", [
    username.trim(),
  ]);
  if (exists.rowCount && exists.rowCount > 0) {
    return res.status(400).json({ error: "Dany login jest już zajęty." });
  }
  const id = randomUUID();
  const hash = await bcrypt.hash(password, 10);
  await query(
    "INSERT INTO users (id, username, password, role, balance) VALUES ($1,$2,$3,'user',0)",
    [id, username.trim(), hash]
  );
  const token = generateToken(id, "user");
  setAuthCookie(res, token);
  res.status(201).json({ message: "Rejestracja OK" });
});

// POST /login
usersRouter.post("/login", async (req: Request, res: Response) => {
  const { username, password } = req.body || {};
  const r = await query(
    "SELECT id, password, role FROM users WHERE username = $1",
    [username]
  );
  const u = r.rows[0];
  if (!u)
    return res.status(401).json({ error: "Nieprawidłowy login i/lub hasło!" });
  const ok = await bcrypt.compare(password, u.password);
  if (!ok)
    return res.status(401).json({ error: "Nieprawidłowy login i/lub hasło!" });

  const token = generateToken(u.id, u.role);
  setAuthCookie(res, token);
  res.json({ message: "Zalogowano." });
});

// POST /logout
usersRouter.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.json({ message: "Wylogowano." });
});

// GET /me (zalogowany)
usersRouter.get(
  "/me",
  requireAuth(["admin", "user"]),
  async (req: any, res: Response) => {
    const self = me(req)!;
    const r = await query(
      "SELECT id, username, role, balance FROM users WHERE id=$1",
      [self.userId]
    );
    const row = r.rows[0];
    if (!row) return res.status(404).json({ error: "Not found" });
    res.json(row);
  }
);

// GET /users (admin)
usersRouter.get("/users", requireAuth(["admin"]), async (_req, res) => {
  const r = await query(
    "SELECT id, username, role, balance FROM users ORDER BY username ASC"
  );
  res.json(r.rows);
});

// GET /users/:id (admin/właściciel)
usersRouter.get(
  "/users/:id",
  requireAuth(["admin", "user"]),
  async (req: any, res) => {
    const self = me(req)!;
    const { id } = req.params;
    if (self.role === "user" && self.userId !== id)
      return res.status(403).json({ error: "Forbidden" });
    const r = await query(
      "SELECT id, username, role, balance FROM users WHERE id=$1",
      [id]
    );
    const row = r.rows[0];
    if (!row) return res.status(404).json({ error: "Not found" });
    res.json(row);
  }
);

// PUT /users/:id (admin/właściciel)
usersRouter.put(
  "/users/:id",
  requireAuth(["admin", "user"]),
  async (req: any, res) => {
    const self = me(req)!;
    const { id } = req.params;
    if (self.role === "user" && self.userId !== id)
      return res.status(403).json({ error: "Forbidden" });

    const { username, password, role, balance } = req.body || {};
    const r0 = await query("SELECT * FROM users WHERE id=$1", [id]);
    const u0 = r0.rows[0];
    if (!u0) return res.status(404).json({ error: "Not found" });

    let newUsername = u0.username;
    if (username !== undefined) {
      if (typeof username !== "string" || !username.trim())
        return res.status(400).json({ error: "username nieprawidłowy" });
      const ex = await query(
        "SELECT 1 FROM users WHERE username=$1 AND id<>$2",
        [username, id]
      );
      if (ex.rowCount && ex.rowCount > 0)
        return res.status(400).json({ error: "Taki username już istnieje." });
      newUsername = username.trim();
    }

    let newPassword = u0.password;
    if (password !== undefined) {
      if (typeof password !== "string" || !password)
        return res.status(400).json({ error: "password nieprawidłowe" });
      newPassword = await bcrypt.hash(password, 10);
    }

    let newRole = u0.role;
    let newBalance = u0.balance;
    if (role !== undefined || balance !== undefined) {
      if (self.role !== "admin")
        return res
          .status(403)
          .json({ error: "Only admin can change role/balance" });
    }
    if (role !== undefined) {
      if (role !== "admin" && role !== "user")
        return res.status(400).json({ error: "role: 'admin' | 'user'" });
      newRole = role;
    }
    if (balance !== undefined) {
      if (typeof balance !== "number" || balance < 0)
        return res.status(400).json({ error: "balance >= 0" });
      newBalance = balance;
    }

    const r = await query(
      "UPDATE users SET username=$1, password=$2, role=$3, balance=$4 WHERE id=$5 RETURNING id, username, role, balance",
      [newUsername, newPassword, newRole, newBalance, id]
    );
    res.json(r.rows[0]);
  }
);

// DELETE /users/:id (admin/właściciel)
usersRouter.delete(
  "/users/:id",
  requireAuth(["admin", "user"]),
  async (req: any, res) => {
    const self = me(req)!;
    const { id } = req.params;
    if (self.role === "user" && self.userId !== id)
      return res.status(403).json({ error: "Forbidden" });
    const r = await query("DELETE FROM users WHERE id=$1", [id]);
    if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
    res.json({ message: "User deleted" });
  }
);

// POST /users/:id/fund (admin)
usersRouter.post(
  "/users/:id/fund",
  requireAuth(["admin"]),
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const { amount } = req.body || {};
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "amount > 0" });
    }
    const r = await query(
      "UPDATE users SET balance = balance + $1 WHERE id = $2 RETURNING id, username, role, balance",
      [amount, id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
    res.json({ message: "User funded", ...r.rows[0], added: amount });
  }
);
