import { config } from "../config.js";
import { openDatabase } from "../db/database.js";
import { applyMigrations } from "../db/migrations.js";

applyMigrations(openDatabase(config.databasePath));
console.log("Migrations are applied");
