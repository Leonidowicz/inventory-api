import express, { Router, type Request } from "express";
import { requireAdministrator } from "../authentication.js";
import type { Database } from "../db/database.js";
import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  productData,
  productNotFound,
  updateProduct,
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

  router.patch(
    "/products/:id",
    requireAdministrator,
    express.json(),
    (req: Request<{ id: string }>, res) => {
      // Without a JSON body, `req.body` is undefined.
      const { name, sku, unit } = req.body ?? {};
      // Fields that are not sent are undefined and stay as they are.
      const sent = [name, sku, unit].filter((value) => value !== undefined);
      if (sent.length === 0 || sent.some((value) => typeof value !== "string")) {
        res.status(400).json({ error: "Send name, sku or unit as text in a JSON body" });
        return;
      }
      const productId = parseId(req.params.id, productNotFound);
      res.json(productData(updateProduct(db, productId, { name, sku, unit })));
    },
  );

  router.delete("/products/:id", requireAdministrator, (req: Request<{ id: string }>, res) => {
    deleteProduct(db, parseId(req.params.id, productNotFound));
    res.status(204).end();
  });

  return router;
}
