import { desc, eq, getTableColumns, sql } from "drizzle-orm";
import type { Database } from "./db/database.js";
import { movements, workers, type Movement, type Worker } from "./db/schema.js";
import { getProduct } from "./products.js";
import { hasLength } from "./text-rules.js";
import { ConflictError, UserError } from "./user-error.js";

export interface NewMovement {
  quantity: number;
  comment?: string | null;
}

export type MovementWithDetails = Movement & { workerName: string; stockAfter: number };

/**
 * Records goods that arrived. Throws a `UserError` if the data is invalid, a `NotFoundError` if
 * there is no such Product.
 */
export function recordReceipt(
  db: Database,
  productId: number,
  worker: Worker,
  input: NewMovement,
): MovementWithDetails {
  const quantity = parseQuantity(input.quantity);
  const comment = parseComment(input.comment);
  return saveMovement(db, productId, worker, { type: "receipt", quantity, comment });
}

/**
 * Records goods that left. Throws a `UserError` if the data is invalid, a `NotFoundError` if there
 * is no such Product, a `ConflictError` if there is not enough Stock.
 */
export function recordWithdrawal(
  db: Database,
  productId: number,
  worker: Worker,
  input: NewMovement,
): MovementWithDetails {
  const quantity = -parseQuantity(input.quantity);
  const comment = parseComment(input.comment);
  return saveMovement(db, productId, worker, { type: "withdrawal", quantity, comment });
}

/**
 * Records a change that makes up for a mistake or a mismatch; `quantity` is negative to lower Stock.
 * Throws a `UserError` if the data is invalid, a `NotFoundError` if there is no such Product, a
 * `ConflictError` if there is not enough Stock.
 */
export function recordCorrection(
  db: Database,
  productId: number,
  worker: Worker,
  input: NewMovement,
): MovementWithDetails {
  const quantity = parseCorrectionQuantity(input.quantity);
  const comment = parseCorrectionComment(input.comment);
  return saveMovement(db, productId, worker, { type: "correction", quantity, comment });
}

/**
 * Here `quantity` is what the Movement adds to Stock, so it is negative when Stock goes down.
 * Throws a `NotFoundError` if there is no such Product, a `ConflictError` if Stock would become
 * negative.
 */
function saveMovement(
  db: Database,
  productId: number,
  worker: Worker,
  movement: Pick<Movement, "type" | "quantity" | "comment">,
): MovementWithDetails {
  return db.transaction(
    (tx) => {
      const { stock } = getProduct(tx, productId);
      const stockAfter = stock + movement.quantity;
      if (stockAfter < 0) {
        throw new ConflictError(`Not enough stock: ${stock} available`);
      }
      const saved = tx
        .insert(movements)
        .values({ ...movement, productId, workerId: worker.id, recordedAt: new Date() })
        .returning()
        .get();
      return { ...saved, workerName: worker.name, stockAfter };
    },
    // Locks the database before Stock is read, so that it is still right when the Movement is saved.
    { behavior: "immediate" },
  );
}

/** All Movements of the Product, newest first. Throws a `NotFoundError` if there is no such Product. */
export function listMovements(db: Database, productId: number): MovementWithDetails[] {
  getProduct(db, productId);
  return db
    .select({
      ...getTableColumns(movements),
      workerName: workers.name,
      stockAfter: sql<number>`sum(${movements.quantity}) over (order by ${movements.id})`,
    })
    .from(movements)
    .innerJoin(workers, eq(workers.id, movements.workerId))
    .where(eq(movements.productId, productId))
    .orderBy(desc(movements.id))
    .all();
}

function parseQuantity(value: number): number {
  if (!Number.isInteger(value) || value < 1 || value > 1_000_000) {
    throw new UserError("Quantity must be a whole number from 1 to 1000000");
  }
  return value;
}

function parseCorrectionQuantity(value: number): number {
  if (!Number.isInteger(value) || value === 0 || Math.abs(value) > 1_000_000) {
    throw new UserError("Quantity must be a whole number from -1000000 to 1000000, except 0");
  }
  return value;
}

/** The comment without spaces around it, or `null` if nothing is left. */
function parseComment(value: string | null | undefined): string | null {
  const comment = value?.trim() ?? "";
  if (!hasLength(comment, 0, 500)) {
    throw new UserError("Comment must be at most 500 characters long");
  }
  return comment || null;
}

/** The comment without spaces around it. A Correction must always have one. */
function parseCorrectionComment(value: string | null | undefined): string {
  const comment = value?.trim() ?? "";
  if (!hasLength(comment, 1, 500)) {
    throw new UserError("Comment must be 1 to 500 characters long");
  }
  return comment;
}

/** What Workers may see about a Movement. */
export function movementData(movement: MovementWithDetails) {
  const { id, type, quantity, comment, recordedAt, workerId, workerName, stockAfter } = movement;
  return {
    id,
    type,
    // The type already says that a Withdrawal lowers Stock, so its quantity is shown as entered.
    quantity: type === "withdrawal" ? -quantity : quantity,
    comment,
    recordedAt,
    recordedBy: { id: workerId, name: workerName },
    stockAfter,
  };
}
