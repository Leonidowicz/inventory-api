import { and, eq, getTableColumns, ne, sql } from "drizzle-orm";
import type { Database, DatabaseOrTransaction } from "./db/database.js";
import { movements, products, type Product } from "./db/schema.js";
import { parseName } from "./text-rules.js";
import { ConflictError, NotFoundError, UserError } from "./user-error.js";

export interface NewProduct {
  name: string;
  sku: string;
  unit: string;
}

export type ProductWithStock = Product & { stock: number };

/**
 * Adds a Product. Throws a `UserError` if the data is invalid, a `ConflictError` if the SKU is
 * taken.
 */
export function createProduct(db: Database, input: NewProduct): ProductWithStock {
  const name = parseName(input.name);
  const sku = parseSku(input.sku);
  const unit = parseUnit(input.unit);
  // `returning` gives nothing back when the SKU is taken, although its type does not say so.
  const product: Product | undefined = db
    .insert(products)
    .values({ name, sku, unit })
    .onConflictDoNothing({ target: products.sku })
    .returning()
    .get();
  if (!product) {
    throw skuTaken();
  }
  return { ...product, stock: 0 };
}

/**
 * Changes only the given fields of a Product. Throws a `UserError` if the data is invalid, a
 * `NotFoundError` if there is no such Product, a `ConflictError` if the SKU is taken by another
 * Product or the Unit would change although the Product has Movements.
 */
export function updateProduct(
  db: Database,
  productId: number,
  input: Partial<NewProduct>,
): ProductWithStock {
  // Drizzle leaves out the fields that are undefined.
  const changes = {
    name: input.name === undefined ? undefined : parseName(input.name),
    sku: input.sku === undefined ? undefined : parseSku(input.sku),
    unit: input.unit === undefined ? undefined : parseUnit(input.unit),
  };
  return db.transaction(
    (tx) => {
      const product = getProduct(tx, productId);
      if (changes.sku !== undefined && isSkuTakenByAnother(tx, productId, changes.sku)) {
        throw skuTaken();
      }
      const unitChanges = changes.unit !== undefined && changes.unit !== product.unit;
      if (unitChanges && hasMovements(tx, productId)) {
        throw new ConflictError("The unit cannot be changed, because the product has movements");
      }
      const changed = tx
        .update(products)
        .set(changes)
        .where(eq(products.id, productId))
        .returning()
        .get();
      return { ...changed, stock: product.stock };
    },
    // Locks the database before the checks, so that they still hold when the change is saved.
    { behavior: "immediate" },
  );
}

/**
 * Deletes a Product added by mistake. Throws a `NotFoundError` if there is no such Product, a
 * `ConflictError` if it has Movements.
 */
export function deleteProduct(db: Database, productId: number): void {
  db.transaction(
    (tx) => {
      getProduct(tx, productId);
      if (hasMovements(tx, productId)) {
        throw new ConflictError("The product cannot be deleted, because it has movements");
      }
      tx.delete(products).where(eq(products.id, productId)).run();
    },
    // Locks the database before the check, so that no Movement is saved between it and the deletion.
    { behavior: "immediate" },
  );
}

/** All Products, ordered by SKU. */
export function listProducts(db: Database): ProductWithStock[] {
  return selectWithStock(db).orderBy(products.sku).all();
}

/** Throws a `NotFoundError` if there is no such Product. */
export function getProduct(db: DatabaseOrTransaction, productId: number): ProductWithStock {
  const product = selectWithStock(db).where(eq(products.id, productId)).get();
  if (!product) {
    throw productNotFound();
  }
  return product;
}

function isSkuTakenByAnother(db: DatabaseOrTransaction, productId: number, sku: string): boolean {
  const other = db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.sku, sku), ne(products.id, productId)))
    .get();
  return other !== undefined;
}

function hasMovements(db: DatabaseOrTransaction, productId: number): boolean {
  const movement = db
    .select({ id: movements.id })
    .from(movements)
    .where(eq(movements.productId, productId))
    .limit(1)
    .get();
  return movement !== undefined;
}

function skuTaken(): ConflictError {
  return new ConflictError("This SKU is already taken");
}

/** Products with their Stock, which is calculated from their Movements. */
function selectWithStock(db: DatabaseOrTransaction) {
  return db
    .select({
      ...getTableColumns(products),
      stock: sql<number>`coalesce(sum(${movements.quantity}), 0)`,
    })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id);
}

/** The error for a request that refers to a Product that does not exist. */
export function productNotFound(): NotFoundError {
  return new NotFoundError("Product not found");
}

function parseSku(value: string): string {
  if (!/^[A-Za-z0-9._-]{1,32}$/.test(value)) {
    throw new UserError(
      "SKU must be 1 to 32 characters long: Latin letters, digits, dots, hyphens and underscores",
    );
  }
  return value.toUpperCase();
}

function parseUnit(value: string): Product["unit"] {
  const unit = products.unit.enumValues.find((allowed) => allowed === value);
  if (!unit) {
    throw new UserError("Unit must be piece, kilogram, litre or metre");
  }
  return unit;
}

/** What Workers may see about a Product. */
export function productData({ id, name, sku, unit, stock }: ProductWithStock) {
  return { id, name, sku, unit, stock };
}
