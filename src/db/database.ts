import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import BetterSqlite3 from "better-sqlite3";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";

/** Opens the SQLite database at `path`, or a temporary one for ":memory:". */
export function openDatabase(path: string) {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }
  return drizzle(new BetterSqlite3(path));
}

export type Database = ReturnType<typeof openDatabase>;

/** What both a database and a transaction on it can do. */
export type DatabaseOrTransaction = Omit<Database, "$client">;

/** Throws if the database cannot be read. */
export function checkDatabase(db: Database): void {
  // Unlike "select 1", this makes SQLite read the database file itself.
  db.get(sql`select count(*) from sqlite_master`);
}
