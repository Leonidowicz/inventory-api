import express, { Router, type RequestHandler } from "express";
import { requireAdministrator, signedInWorker } from "../authentication.js";
import type { Database } from "../db/database.js";
import {
  listMovements,
  movementData,
  recordCorrection,
  recordReceipt,
  recordWithdrawal,
} from "../movements.js";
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
  // The Administrator check comes before the request body is read.
  router.post(
    "/products/:id/corrections",
    requireAdministrator,
    express.json(),
    recordWith(
      db,
      recordCorrection,
      "Send quantity as a number and comment as text in a JSON body",
    ),
  );

  return router;
}

/**
 * Handles a request to record a Movement, which `record` saves. `wrongTypesMessage` is the answer
 * when the quantity is missing or the quantity or the comment has a wrong type.
 */
function recordWith(
  db: Database,
  record: typeof recordReceipt,
  wrongTypesMessage = "Send quantity as a number and, if there is one, comment as text in a JSON body",
): RequestHandler<{ id: string }> {
  return (req, res) => {
    // Without a JSON body, `req.body` is undefined.
    const { quantity, comment } = req.body ?? {};
    if (typeof quantity !== "number" || (comment != null && typeof comment !== "string")) {
      res.status(400).json({ error: wrongTypesMessage });
      return;
    }
    const productId = parseId(req.params.id, productNotFound);
    const movement = record(db, productId, signedInWorker(res), { quantity, comment });
    res.status(201).json(movementData(movement));
  };
}
