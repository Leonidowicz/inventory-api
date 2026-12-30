import express, { Router } from "express";
import { requireAdministrator } from "../authentication.js";
import type { Database } from "../db/database.js";
import {
  activateWorker,
  createWorker,
  deactivateWorker,
  listWorkers,
  setPassword,
  workerData,
  workerNotFound,
} from "../workers.js";
import { parseId } from "./id.js";

export function workersRouter(db: Database): Router {
  const router = Router();

  // Comes before request bodies are read and covers every address under /workers.
  router.use("/workers", requireAdministrator);

  router.get("/workers", (_req, res) => {
    res.json(listWorkers(db).map(workerData));
  });

  router.post("/workers", express.json(), async (req, res) => {
    // Without a JSON body, `req.body` is undefined.
    const { name, login, role, password } = req.body ?? {};
    if (
      typeof name !== "string" ||
      typeof login !== "string" ||
      typeof role !== "string" ||
      typeof password !== "string"
    ) {
      res
        .status(400)
        .json({ error: "Send name, login, role and password as text in a JSON body" });
      return;
    }
    const worker = await createWorker(db, { name, login, role, password });
    res.status(201).json(workerData(worker));
  });

  router.put("/workers/:id/password", express.json(), async (req, res) => {
    // Without a JSON body, `req.body` is undefined.
    const { password } = req.body ?? {};
    if (typeof password !== "string") {
      res.status(400).json({ error: "Send password as text in a JSON body" });
      return;
    }
    await setPassword(db, parseId(req.params.id, workerNotFound), password);
    res.status(204).end();
  });

  router.post("/workers/:id/deactivate", (req, res) => {
    deactivateWorker(db, parseId(req.params.id, workerNotFound));
    res.status(204).end();
  });

  router.post("/workers/:id/activate", (req, res) => {
    activateWorker(db, parseId(req.params.id, workerNotFound));
    res.status(204).end();
  });

  return router;
}
