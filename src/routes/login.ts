import express, { Router } from "express";
import { setSessionCookie } from "../authentication.js";
import type { Database } from "../db/database.js";
import { verifyPassword } from "../passwords.js";
import { startSession } from "../sessions.js";
import { findWorkerByLogin, ownData } from "../workers.js";

export function loginRouter(db: Database): Router {
  const router = Router();

  router.post("/login", express.json(), async (req, res) => {
    // Without a JSON body, `req.body` is undefined.
    const { login, password } = req.body ?? {};
    if (typeof login !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "Send login and password as text in a JSON body" });
      return;
    }
    const worker = findWorkerByLogin(db, login);
    const passwordMatches = await verifyPassword(password, worker?.passwordHash);
    const session = worker && passwordMatches ? startSession(db, worker) : undefined;
    if (!worker || !session) {
      res.status(401).json({ error: "Wrong login or password" });
      return;
    }
    setSessionCookie(res, session.token, session.expiresAt);
    res.json(ownData(worker));
  });

  return router;
}
