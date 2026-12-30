import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Database } from "./db/database.js";
import { sessions, workers, type Worker } from "./db/schema.js";

const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

/** Starts a Session in place of the Worker's previous one. The returned token is not stored. */
export function startSession(db: Database, workerId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionLifetimeMs);
  const session = { tokenHash: hashToken(token), expiresAt };
  db.insert(sessions)
    .values({ workerId, ...session })
    .onConflictDoUpdate({ target: sessions.workerId, set: session })
    .run();
  return { token, expiresAt };
}

/** Ends the Worker's Session: its token stops working immediately. */
export function endSession(db: Database, workerId: number): void {
  db.delete(sessions).where(eq(sessions.workerId, workerId)).run();
}

/** Finds the Worker whose Session has this token, unless the Session has expired. */
export function findSessionWorker(db: Database, token: string): Worker | undefined {
  return db
    .select({ worker: workers })
    .from(sessions)
    .innerJoin(workers, eq(workers.id, sessions.workerId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .get()?.worker;
}

// A token is long and random, so unlike a password it needs neither salt nor slow hashing.
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
