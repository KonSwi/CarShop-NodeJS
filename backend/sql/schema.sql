CREATE TABLE IF NOT EXISTS users (
  id       TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role     TEXT NOT NULL CHECK (role IN ('admin','user')),
  balance  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cars (
  id        TEXT PRIMARY KEY,
  model     TEXT NOT NULL,
  price     INTEGER NOT NULL CHECK (price > 0),
  quantity  INTEGER NOT NULL CHECK (quantity >= 0),
  owner_id  TEXT
);
