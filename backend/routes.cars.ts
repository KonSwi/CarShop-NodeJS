import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import { pool, query } from "./db";
import { requireAuth } from "./middleware";
import { broadcastSSE } from "./sse";

export const carsRouter = Router();

// GET /cars
carsRouter.get(
  "/cars",
  requireAuth(["admin", "user"]),
  async (_req: Request, res: Response) => {
    const r = await query(
      'SELECT id, model, price, quantity, owner_id AS "ownerId" FROM cars ORDER BY model ASC'
    );
    res.json(r.rows);
  }
);

// GET /cars/:id
carsRouter.get(
  "/cars/:id",
  requireAuth(["admin", "user"]),
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const r = await query(
      'SELECT id, model, price, quantity, owner_id AS "ownerId" FROM cars WHERE id=$1',
      [id]
    );
    const row = r.rows[0];
    if (!row) return res.status(404).json({ error: "Not found" });
    res.json(row);
  }
);

// POST /cars (admin)
carsRouter.post(
  "/cars",
  requireAuth(["admin"]),
  async (req: Request, res: Response) => {
    const { model, price, quantity } = req.body || {};
    if (typeof model !== "string" || !model.trim())
      return res.status(400).json({ error: "model wymagany" });
    if (typeof price !== "number" || !(price > 0))
      return res.status(400).json({ error: "price > 0" });
    if (!Number.isInteger(quantity) || quantity < 0)
      return res.status(400).json({ error: "quantity >= 0 (int)" });

    const id = randomUUID();
    const r = await query(
      "INSERT INTO cars (id, model, price, quantity, owner_id) VALUES ($1,$2,$3,$4,'') RETURNING id, model, price, quantity, owner_id AS \"ownerId\"",
      [id, model.trim(), price, quantity]
    );
    res.status(201).json(r.rows[0]);
  }
);

// PUT /cars/:id (admin)
carsRouter.put(
  "/cars/:id",
  requireAuth(["admin"]),
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const { model, price, quantity } = req.body || {};

    const r0 = await query("SELECT * FROM cars WHERE id=$1", [id]);
    const c0 = r0.rows[0];
    if (!c0) return res.status(404).json({ error: "Not found" });

    let newModel = c0.model;
    if (model !== undefined) {
      if (typeof model !== "string" || !model.trim())
        return res.status(400).json({ error: "model nieprawidłowy" });
      newModel = model.trim();
    }
    let newPrice = c0.price;
    if (price !== undefined) {
      if (typeof price !== "number" || !(price > 0))
        return res.status(400).json({ error: "price > 0" });
      newPrice = price;
    }
    let newQty = c0.quantity;
    if (quantity !== undefined) {
      if (!Number.isInteger(quantity) || quantity < 0)
        return res.status(400).json({ error: "quantity >= 0 (int)" });
      newQty = quantity;
    }

    const r = await query(
      'UPDATE cars SET model=$1, price=$2, quantity=$3 WHERE id=$4 RETURNING id, model, price, quantity, owner_id AS "ownerId"',
      [newModel, newPrice, newQty, id]
    );
    res.json(r.rows[0]);
  }
);

// DELETE /cars/:id (admin)
carsRouter.delete(
  "/cars/:id",
  requireAuth(["admin"]),
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const r = await query("DELETE FROM cars WHERE id=$1", [id]);
    if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
    res.json({ message: "Car deleted" });
  }
);

// POST /cars/:id/buy
carsRouter.post(
  "/cars/:id/buy",
  requireAuth(["admin", "user"]),
  async (req: any, res: Response) => {
    const current = req.currentUser as {
      userId: string;
      role: "admin" | "user";
    };
    const { id } = req.params;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const rCar = await client.query(
        "SELECT * FROM cars WHERE id=$1 FOR UPDATE",
        [id]
      );
      const car = rCar.rows[0];
      if (!car) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Not found" });
      }
      if (car.quantity <= 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Out of stock" });
      }

      const rUser = await client.query(
        "SELECT * FROM users WHERE id=$1 FOR UPDATE",
        [current.userId]
      );
      const user = rUser.rows[0];
      if (!user) {
        await client.query("ROLLBACK");
        return res.status(401).json({ error: "Not authenticated" });
      }
      if (user.balance < car.price) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Insufficient balance" });
      }

      await client.query(
        "UPDATE users SET balance = balance - $1 WHERE id = $2",
        [car.price, current.userId]
      );
      await client.query(
        "UPDATE cars SET quantity = quantity - 1 WHERE id = $1",
        [id]
      );
      await client.query("COMMIT");

      broadcastSSE("purchase", {
        carId: id,
        model: car.model,
        price: car.price,
        buyerId: current.userId,
        timestamp: new Date().toISOString(),
      });

      res.json({ message: "Purchased", carId: id, price: car.price });
    } catch {
      try {
        await client.query("ROLLBACK");
      } catch {}
      res.status(500).json({ error: "Internal Server Error" });
    } finally {
      client.release();
    }
  }
);
