import { eq, getTableColumns, sql } from "drizzle-orm";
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
    throw new ConflictError("This SKU is already taken");
  }
  return { ...product, stock: 0 };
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
