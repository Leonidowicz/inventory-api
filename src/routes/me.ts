import { Router } from "express";
import { signedInWorker } from "../authentication.js";
import { ownData } from "../workers.js";

export function meRouter(): Router {
  const router = Router();

  router.get("/me", (_req, res) => {
    res.json(ownData(signedInWorker(res)));
  });

  return router;
}
