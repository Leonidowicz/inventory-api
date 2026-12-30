import { Router } from "express";
import { clearSessionCookie, signedInWorker } from "../authentication.js";
import type { Database } from "../db/database.js";
import { endSession } from "../sessions.js";

export function logoutRouter(db: Database): Router {
  const router = Router();

  router.post("/logout", (_req, res) => {
    endSession(db, signedInWorker(res).id);
    clearSessionCookie(res);
    res.status(204).end();
  });

  return router;
}
