import { Response, Request, Express } from "express";

const clients = new Set<Response>();

export function attachSSE(app: Express) {
  app.get("/events", (req: Request, res: Response) => {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    // Powitalny ping (opcjonalny)
    res.write(
      `event: hello\ndata: ${JSON.stringify({ message: "connected" })}\n\n`
    );
    clients.add(res);
    req.on("close", () => clients.delete(res));
  });
}

export function broadcastSSE(event: string, data: unknown) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    try {
      res.write(frame);
    } catch {
      clients.delete(res);
    }
  }
}
