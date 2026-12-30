import { afterEach, beforeEach } from "vitest";
import { openDatabase, type Database } from "../src/db/database.js";
import { applyMigrations } from "../src/db/migrations.js";

/** A new in-memory database with all migrations for every test of the file that imports it. */
export let db: Database;

beforeEach(() => {
  db = openDatabase(":memory:");
  applyMigrations(db);
});

afterEach(() => {
  db.$client.close();
});
