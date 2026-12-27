import { Router } from "express";
import { checkDatabase, type Database } from "../db/database.js";

export function healthRouter(db: Database): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    try {
      checkDatabase(db);
    } catch (error) {
      console.error("Health check failed:", error);
      res.status(503).json({ status: "error" });
      return;
    }
    res.json({ status: "ok" });
  });

  return router;
}
