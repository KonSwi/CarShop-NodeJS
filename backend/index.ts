import { createServer, ServerResponse } from "http";
import { handleRequest } from "./routes";
import { loadUsers, loadCars, ensureAllPasswordsHashed } from "./db";
import fs from "fs";
import path from "path";
import { parse } from "url";
import { serverError } from "./utils";

const PORT = Number(process.env.PORT) || 3000;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
};

const STATIC_DIR = path.join(__dirname, "../frontend");

const sendFile = (res: ServerResponse, filePath: string): void => {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404).end("Not found");
      return;
    }
    const ext = path.extname(filePath);

    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "text/plain" });
    res.end(data);
  });
};

loadUsers();
ensureAllPasswordsHashed().catch((err) => {
  console.error("Błąd szyfrowania haseł:", err);
});
loadCars();

const server = createServer(async (req, res) => {
  const parsedUrl = parse(req.url || "", true);
  const { pathname } = parsedUrl;

  if (req.method === "GET" && pathname === "/") {
    return sendFile(res, path.join(STATIC_DIR, "index.html"));
  }
  if (req.method === "GET" && pathname === "/style.css") {
    return sendFile(res, path.join(STATIC_DIR, "style.css"));
  }
  if (req.method === "GET" && pathname === "/main.js") {
    return sendFile(res, path.join(STATIC_DIR, "main.js"));
  }

  try {
    await handleRequest(req, res);
  } catch (err) {
    console.error("Błąd handleRequest:", err);

    if (!res.headersSent) {
      serverError(res);
    } else {
      res.end();
    }
  }
});

server.listen(PORT, () => {
  console.log(`Serwer działa pod adresem http://localhost:${PORT}`);
});
