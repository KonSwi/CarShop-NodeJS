import express from "express";
import cookieParser from "cookie-parser";
import path from "path";
import dotenv from "dotenv";

import { initDb } from "./db";
import { readUserFromCookie } from "./auth";
import { usersRouter } from "./routes.users";
import { carsRouter } from "./routes.cars";
import { attachSSE } from "./sse";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json());
app.use(cookieParser());

app.use(readUserFromCookie);

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});
app.get("/style.css", (_req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/style.css"));
});
app.get("/main.js", (_req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/main.js"));
});

app.use(usersRouter);
app.use(carsRouter);

attachSSE(app);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

initDb()
  .then(() => {
    app.listen(PORT, () =>
      console.log(`Serwe API on http://localhost:${PORT}`)
    );
  })
  .catch((e) => {
    console.error("DB init failed:", e);
    process.exit(1);
  });
