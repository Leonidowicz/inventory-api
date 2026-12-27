import express, { type Express } from "express";
import type { Database } from "./db/database.js";
import { healthRouter } from "./routes/health.js";

export function createApp(db: Database): Express {
  const app = express();
  app.use(healthRouter(db));
  return app;
}
