import { STATUS_CODES } from "node:http";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { ConflictError, NotFoundError, UserError } from "./user-error.js";

export const handleUnknownAddress: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Address not found" });
};

/** Answers with JSON instead of Express's HTML page. */
export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof UserError) {
    res.status(userErrorStatus(error)).json({ error: error.message });
    return;
  }
  // Express and its body parser set `status` when the request itself is at fault.
  const status: number = error.status ?? 500;
  if (status >= 500) {
    console.error("Request failed:", error);
    res.status(500).json({ error: "Internal server error" });
    return;
  }
  // `error.message` may quote the request body, and with it a password, so it is not sent.
  const explanation =
    error.type === "entity.parse.failed"
      ? "The request body is not valid JSON"
      : (STATUS_CODES[status] ?? "Bad Request");
  res.status(status).json({ error: explanation });
};

function userErrorStatus(error: UserError): number {
  if (error instanceof ConflictError) {
    return 409;
  }
  if (error instanceof NotFoundError) {
    return 404;
  }
  return 400;
}
