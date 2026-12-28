import { eq } from "drizzle-orm";
import type { Database } from "./db/database.js";
import { workers, type Worker } from "./db/schema.js";
import { hashPassword } from "./passwords.js";
import { UserError } from "./user-error.js";

export interface NewWorker {
  name: string;
  login: string;
  role: Worker["role"];
  password: string;
}

/** Adds an Active Worker. Throws a `UserError` if the data is invalid or the Login is taken. */
export async function createWorker(db: Database, input: NewWorker): Promise<Worker> {
  const name = parseName(input.name);
  const login = parseLogin(input.login);
  const passwordHash = await hashPassword(parsePassword(input.password));
  // `returning` gives nothing back when the Login is taken, although its type does not say so.
  const worker: Worker | undefined = db
    .insert(workers)
    .values({ name, login, role: input.role, passwordHash })
    .onConflictDoNothing({ target: workers.login })
    .returning()
    .get();
  if (!worker) {
    throw new UserError("This login is already taken");
  }
  return worker;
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

/** What Workers may see about themselves. */
export function ownData({ id, name, login, role }: Worker) {
  return { id, name, login, role };
}
