import { IncomingMessage, ServerResponse } from "http";

export async function parseBody<T = unknown>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve: (value: T) => void) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      if (!raw) return resolve({} as T);
      try {
        resolve(JSON.parse(raw) as T);
      } catch {
        resolve({} as T);
      }
    });
  });
}

export function sendJson<T>(
  res: ServerResponse,
  status: number,
  data: T,
  extraHeaders: Record<string, string> = {}
): void {
  if (!res.headersSent) {
    res.writeHead(status, {
      "Content-Type": "application/json",
      ...extraHeaders,
    });
  }
  res.end(JSON.stringify(data));
}

export function sendError(
  res: ServerResponse,
  status: number,
  message: string,
  meta: Record<string, unknown> = {}
): void {
  sendJson(res, status, { error: message, ...meta });
}

export const badRequest = (
  res: ServerResponse,
  msg = "Bad request",
  meta: Record<string, unknown> = {}
) => sendError(res, 400, msg, meta);
export const unauthorized = (res: ServerResponse, msg = "Unauthorized") =>
  sendError(res, 401, msg);
export const forbidden = (res: ServerResponse, msg = "Forbidden") =>
  sendError(res, 403, msg);
export const notFound = (res: ServerResponse, msg = "Not found") =>
  sendError(res, 404, msg);
export const serverError = (
  res: ServerResponse,
  msg = "Internal Server Error"
) => sendError(res, 500, msg);
