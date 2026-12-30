import express, { Router, type RequestHandler } from "express";
import { signedInWorker } from "../authentication.js";
import type { Database } from "../db/database.js";
import { listMovements, movementData, recordReceipt, recordWithdrawal } from "../movements.js";
import { productNotFound } from "../products.js";
import { parseId } from "./id.js";

export function movementsRouter(db: Database): Router {
  const router = Router();

  router.get("/products/:id/movements", (req, res) => {
    const productId = parseId(req.params.id, productNotFound);
    res.json(listMovements(db, productId).map(movementData));
  });

  router.post("/products/:id/receipts", express.json(), recordWith(db, recordReceipt));
  router.post("/products/:id/withdrawals", express.json(), recordWith(db, recordWithdrawal));

  return router;
}

/** Handles a request to record a Movement, which `record` saves. */
function recordWith(
  db: Database,
  record: typeof recordReceipt,
): RequestHandler<{ id: string }> {
  return (req, res) => {
    // Without a JSON body, `req.body` is undefined.
    const { quantity, comment } = req.body ?? {};
    if (typeof quantity !== "number" || (comment != null && typeof comment !== "string")) {
      res.status(400).json({
        error: "Send quantity as a number and, if there is one, comment as text in a JSON body",
      });
      return;
    }
    const productId = parseId(req.params.id, productNotFound);
    const movement = record(db, productId, signedInWorker(res), { quantity, comment });
    res.status(201).json(movementData(movement));
  };
}
