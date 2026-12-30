import type { CookieOptions, Request, RequestHandler, Response } from "express";
import type { Database } from "./db/database.js";
import type { Worker } from "./db/schema.js";
import { findSessionWorker } from "./sessions.js";

const cookieName = "session";

/** Lets only signed-in Workers through. Later handlers get the Worker from `signedInWorker`. */
export function requireSession(db: Database): RequestHandler {
  return (req, res, next) => {
    const token = readSessionCookie(req);
    const worker = token === undefined ? undefined : findSessionWorker(db, token);
    if (!worker) {
      res.status(401).json({ error: "Sign in to continue" });
      return;
    }
    res.locals.worker = worker;
    next();
  };
}

/** The Worker who sent the request. Only for handlers that come after `requireSession`. */
export function signedInWorker(res: Response): Worker {
  return res.locals.worker;
}

/** Lets only Administrators through. Must come after `requireSession`. */
export const requireAdministrator: RequestHandler = (_req, res, next) => {
  if (signedInWorker(res).role !== "administrator") {
    res.status(403).json({ error: "Only an Administrator can do this" });
    return;
  }
  next();
};

export function setSessionCookie(res: Response, token: string, expires: Date): void {
  res.cookie(cookieName, token, { ...cookieProtection(), expires });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(cookieName, cookieProtection());
}

function cookieProtection(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "strict",
    // Browsers send a Secure cookie only over HTTPS, which local development does not use.
    secure: process.env.NODE_ENV === "production",
  };
}

function readSessionCookie(req: Request): string | undefined {
  const prefix = `${cookieName}=`;
  return req.headers.cookie
    ?.split(";")
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length);
}
