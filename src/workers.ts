import { and, eq } from "drizzle-orm";
import type { Database, DatabaseOrTransaction } from "./db/database.js";
import { workers, type Worker } from "./db/schema.js";
import { hashPassword } from "./passwords.js";
import { endSession } from "./sessions.js";
import { ConflictError, NotFoundError, UserError } from "./user-error.js";

export interface NewWorker {
  name: string;
  login: string;
  role: string;
  password: string;
}

/**
 * Adds an Active Worker. Throws a `UserError` if the data is invalid, a `ConflictError` if the
 * Login is taken.
 */
export async function createWorker(db: Database, input: NewWorker): Promise<Worker> {
  const name = parseName(input.name);
  const login = parseLogin(input.login);
  const role = parseRole(input.role);
  const passwordHash = await hashPassword(parsePassword(input.password));
  // `returning` gives nothing back when the Login is taken, although its type does not say so.
  const worker: Worker | undefined = db
    .insert(workers)
    .values({ name, login, role, passwordHash })
    .onConflictDoNothing({ target: workers.login })
    .returning()
    .get();
  if (!worker) {
    throw new ConflictError("This login is already taken");
  }
  return worker;
}

/**
 * Replaces the Worker's password and ends their Session. Throws a `UserError` if the password is
 * invalid, a `NotFoundError` if there is no such Worker.
 */
export async function setPassword(db: Database, workerId: number, password: string): Promise<void> {
  const passwordHash = await hashPassword(parsePassword(password));
  db.transaction((tx) => {
    const { changes } = tx
      .update(workers)
      .set({ passwordHash })
      .where(eq(workers.id, workerId))
      .run();
    if (changes === 0) {
      throw workerNotFound();
    }
    endSession(tx, workerId);
  });
}

/**
 * Withdraws the Worker's access and ends their Session. Does nothing if they are already
 * deactivated. Throws a `NotFoundError` if there is no such Worker, a `ConflictError` if they are
 * the last active Administrator.
 */
export function deactivateWorker(db: Database, workerId: number): void {
  db.transaction(
    (tx) => {
      const worker = tx.select().from(workers).where(eq(workers.id, workerId)).get();
      if (!worker) {
        throw workerNotFound();
      }
      if (!worker.active) {
        return;
      }
      if (worker.role === "administrator" && countActiveAdministrators(tx) === 1) {
        throw new ConflictError("The last active Administrator cannot be deactivated");
      }
      tx.update(workers).set({ active: false }).where(eq(workers.id, workerId)).run();
      endSession(tx, workerId);
    },
    // Locks the database before the check, so that nothing changes between it and the update.
    { behavior: "immediate" },
  );
}

/**
 * Lets the Worker sign in again with their existing password. Does nothing if they are already
 * active. Throws a `NotFoundError` if there is no such Worker.
 */
export function activateWorker(db: Database, workerId: number): void {
  const { changes } = db
    .update(workers)
    .set({ active: true })
    .where(eq(workers.id, workerId))
    .run();
  if (changes === 0) {
    throw workerNotFound();
  }
}

function countActiveAdministrators(db: DatabaseOrTransaction): number {
  return db
    .select()
    .from(workers)
    .where(and(eq(workers.role, "administrator"), eq(workers.active, true)))
    .all().length;
}

/** The error for a request that refers to a Worker who does not exist. */
export function workerNotFound(): NotFoundError {
  return new NotFoundError("Worker not found");
}

function parseName(value: string): string {
  const name = value.trim();
  if (!hasLength(name, 1, 100)) {
    throw new UserError("Name must be 1 to 100 characters long");
  }
  return name;
}

function parseLogin(value: string): string {
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(value)) {
    throw new UserError(
      "Login must be 3 to 32 characters long: Latin letters, digits, dots, hyphens and underscores",
    );
  }
  return value.toLowerCase();
}

function parseRole(value: string): Worker["role"] {
  const role = workers.role.enumValues.find((allowed) => allowed === value);
  if (!role) {
    throw new UserError("Role must be administrator or storekeeper");
  }
  return role;
}

/** Returns the password exactly as entered, including spaces. */
function parsePassword(value: string): string {
  if (!hasLength(value, 6, 128)) {
    throw new UserError("Password must be 6 to 128 characters long");
  }
  return value;
}

function hasLength(value: string, min: number, max: number): boolean {
  const length = [...value].length; // Unlike `value.length`, counts an emoji as one.
  return length >= min && length <= max;
}

/** Finds a Worker by Login in any letter case. */
export function findWorkerByLogin(db: Database, login: string): Worker | undefined {
  return db.select().from(workers).where(eq(workers.login, login.toLowerCase())).get();
}

/** All Workers, in the order they were added. */
export function listWorkers(db: Database): Worker[] {
  return db.select().from(workers).orderBy(workers.id).all();
}

/** What Workers may see about themselves. */
export function ownData({ id, name, login, role }: Worker) {
  return { id, name, login, role };
}

/** What Administrators may see about any Worker. */
export function workerData(worker: Worker) {
  return { ...ownData(worker), active: worker.active };
}
