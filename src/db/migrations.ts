import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import type { Database } from "./database.js";

// The same folder for both src/db/ and the compiled dist/db/.
const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

export const missingMigrationsMessage =
  "The database is missing migrations. Apply them with: npm run db:migrate";

export function applyMigrations(db: Database): void {
  migrate(db, { migrationsFolder });
}

export function hasMissingMigrations(db: Database): boolean {
  const latest = readMigrationFiles({ migrationsFolder }).at(-1);
  return latest !== undefined && lastAppliedMigration(db) < latest.folderMillis;
}

/** Creation time of the newest applied migration, which is how Drizzle tells what to apply. */
function lastAppliedMigration(db: Database): number {
  const journal = db.get(
    sql`select 1 from sqlite_master where type = 'table' and name = '__drizzle_migrations'`,
  );
  if (!journal) {
    return 0;
  }
  const { last } = db.get<{ last: number | null }>(
    sql`select max(created_at) as last from __drizzle_migrations`,
  );
  return last ?? 0;
}
