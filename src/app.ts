import express, { type Express } from "express";
import { requireSession } from "./authentication.js";
import type { Database } from "./db/database.js";
import { handleError, handleUnknownAddress } from "./errors.js";
import { healthRouter } from "./routes/health.js";
import { loginRouter } from "./routes/login.js";
import { logoutRouter } from "./routes/logout.js";
import { meRouter } from "./routes/me.js";
import { movementsRouter } from "./routes/movements.js";
import { productsRouter } from "./routes/products.js";
import { workersRouter } from "./routes/workers.js";

export function createApp(db: Database): Express {
  const app = express();
  app.use(healthRouter(db));
  app.use(loginRouter(db));
  // Everything below requires a Session. Only the public endpoints belong above.
  app.use(requireSession(db));
  app.use(logoutRouter(db));
  app.use(meRouter());
  app.use(workersRouter(db));
  app.use(productsRouter(db));
  app.use(movementsRouter(db));
  app.use(handleUnknownAddress);
  app.use(handleError);
  return app;
}
