import { createApp } from "./app.js";
import { config } from "./config.js";
import { openDatabase } from "./db/database.js";

const app = createApp(openDatabase(config.databasePath));

app.listen(config.port, (error) => {
  if (error) {
    throw error;
  }
  console.log(`Server is running on http://localhost:${config.port}`);
});
