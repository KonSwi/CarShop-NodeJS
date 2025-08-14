import { Pool } from "pg";
import dotenv from "dotenv";
import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";

dotenv.config({ override: true });

const PGHOST = (process.env.PGHOST || "127.0.0.1").trim();
const PGPORT = Number((process.env.PGPORT || "5433").trim());
const PGUSER = (process.env.PGUSER || "postgres").trim();
const PGPASSWORD = (process.env.PGPASSWORD || "postgres").trim();
const PGDATABASE = (process.env.PGDATABASE || "carshop").trim();

export const pool = new Pool({
  host: PGHOST,
  port: PGPORT,
  user: PGUSER,
  password: PGPASSWORD,
  database: PGDATABASE,
  ssl: false,
});

// helper
export function query<T = any>(text: string, params?: any[]) {
  return pool.query<T>(text, params);
}

export async function initDb() {
  const schemaPath = path.join(__dirname, "sql", "schema.sql");
  let schemaSql: string;
  try {
    schemaSql = fs.readFileSync(schemaPath, "utf-8");
  } catch {
    throw new Error(`Brak pliku schematu: ${schemaPath}`);
  }

  await pool.query(schemaSql);

  const exists = await pool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM users WHERE username = $1",
    ["admin"]
  );
  if (exists.rows[0]?.count === "0") {
    const hash = await bcrypt.hash("admin123", 10);
    await pool.query(
      "INSERT INTO users (id, username, password, role, balance) VALUES ($1,$2,$3,'admin',0)",
      [randomUUID(), "admin", hash]
    );
    console.log("Seed: utworzono admin/admin123");
  }
}

export async function closeDb() {
  await pool.end();
}
