import { config } from "../config.js";
import { openDatabase, type Database } from "../db/database.js";
import { hasMissingMigrations, missingMigrationsMessage } from "../db/migrations.js";
import { UserError } from "../user-error.js";
import { createWorker } from "../workers.js";
import { openPrompt } from "./prompt.js";

async function createAdministrator(db: Database): Promise<void> {
  const prompt = openPrompt();
  try {
    const name = await prompt.ask("Name: ");
    const login = await prompt.ask("Login: ");
    const password = await prompt.ask("Password: ", { hidden: true });
    if ((await prompt.ask("Password again: ", { hidden: true })) !== password) {
      throw new UserError("The passwords do not match");
    }
    const worker = await createWorker(db, { name, login, password, role: "administrator" });
    console.log(`Administrator ${worker.login} is created`);
  } finally {
    prompt.close();
  }
}

const db = openDatabase(config.databasePath);

if (hasMissingMigrations(db)) {
  console.error(missingMigrationsMessage);
  process.exitCode = 1;
} else {
  try {
    await createAdministrator(db);
  } catch (error) {
    if (!(error instanceof UserError)) {
      throw error;
    }
    console.error(error.message);
    process.exitCode = 1;
  }
}
