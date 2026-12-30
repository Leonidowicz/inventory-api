import express, { Router } from "express";
import { requireAdministrator } from "../authentication.js";
import type { Database } from "../db/database.js";
import {
  createProduct,
  getProduct,
  listProducts,
  productData,
  productNotFound,
} from "../products.js";
import { parseId } from "./id.js";

export function productsRouter(db: Database): Router {
  const router = Router();

  router.get("/products", (_req, res) => {
    res.json(listProducts(db).map(productData));
  });

  router.get("/products/:id", (req, res) => {
    res.json(productData(getProduct(db, parseId(req.params.id, productNotFound))));
  });

  // The Administrator check comes before the request body is read.
  router.post("/products", requireAdministrator, express.json(), (req, res) => {
    // Without a JSON body, `req.body` is undefined.
    const { name, sku, unit } = req.body ?? {};
    if (typeof name !== "string" || typeof sku !== "string" || typeof unit !== "string") {
      res.status(400).json({ error: "Send name, sku and unit as text in a JSON body" });
      return;
    }
    res.status(201).json(productData(createProduct(db, { name, sku, unit })));
  });

  return router;
}
