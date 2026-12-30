import express, { Router } from "express";
import { signedInWorker } from "../authentication.js";
import type { Database } from "../db/database.js";
import { listMovements, movementData, recordReceipt } from "../movements.js";
import { productNotFound } from "../products.js";
import { parseId } from "./id.js";

export function movementsRouter(db: Database): Router {
  const router = Router();

  router.get("/products/:id/movements", (req, res) => {
    const productId = parseId(req.params.id, productNotFound);
    res.json(listMovements(db, productId).map(movementData));
  });

  router.post("/products/:id/receipts", express.json(), (req, res) => {
    // Without a JSON body, `req.body` is undefined.
    const { quantity, comment } = req.body ?? {};
    if (typeof quantity !== "number" || (comment != null && typeof comment !== "string")) {
      res.status(400).json({
        error: "Send quantity as a number and, if there is one, comment as text in a JSON body",
      });
      return;
    }
    const productId = parseId(req.params.id, productNotFound);
    const receipt = recordReceipt(db, productId, signedInWorker(res), { quantity, comment });
    res.status(201).json(movementData(receipt));
  });

  return router;
}
