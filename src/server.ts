import type { AddressInfo } from "node:net";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { openDatabase } from "./db/database.js";
import { hasMissingMigrations, missingMigrationsMessage } from "./db/migrations.js";

const db = openDatabase(config.databasePath);

if (hasMissingMigrations(db)) {
  console.error(missingMigrationsMessage);
  process.exitCode = 1;
} else {
  const server = createApp(db).listen(config.port, (error) => {
    if (error) {
      throw error;
    }
    // With PORT=0 the system picks a free port, so ask the server for the real one.
    const { port } = server.address() as AddressInfo;
    console.log(`Server is running on http://localhost:${port}`);
  });
}
