function parsePort(value: string): number {
  const port = Number(value);
  if (value.trim() === "" || !Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be a whole number from 0 to 65535, got "${value}"`);
  }
  return port;
}

export const config = {
  port: parsePort(process.env.PORT ?? "3000"),
  databasePath: process.env.DATABASE_PATH ?? "data/inventory.db",
};
