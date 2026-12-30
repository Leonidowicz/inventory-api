import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const workers = sqliteTable("workers", {
  id: integer().primaryKey(),
  name: text().notNull(),
  /** Always in lowercase. */
  login: text().notNull().unique(),
  role: text({ enum: ["administrator", "storekeeper"] }).notNull(),
  passwordHash: text("password_hash").notNull(),
  active: integer({ mode: "boolean" }).notNull().default(true),
});

export type Worker = typeof workers.$inferSelect;

export const sessions = sqliteTable("sessions", {
  // Being the primary key, it allows at most one Session per Worker.
  workerId: integer("worker_id")
    .primaryKey()
    .references(() => workers.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const products = sqliteTable("products", {
  // Auto-increment stops SQLite from giving the id of a deleted Product to a new one.
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull(),
  /** Always in uppercase. */
  sku: text().notNull().unique(),
  unit: text({ enum: ["piece", "kilogram", "litre", "metre"] }).notNull(),
});

export type Product = typeof products.$inferSelect;

export const movements = sqliteTable(
  "movements",
  {
    // Movements are never deleted, so a higher id always means a Movement saved later.
    id: integer().primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    workerId: integer("worker_id")
      .notNull()
      .references(() => workers.id),
    type: text({ enum: ["receipt", "withdrawal", "correction"] }).notNull(),
    /** What the Movement adds to Stock, so it is negative when Stock goes down. */
    quantity: integer().notNull(),
    comment: text(),
    recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("movements_product_id_index").on(table.productId)],
);

export type Movement = typeof movements.$inferSelect;
