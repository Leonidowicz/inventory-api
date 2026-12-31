import request from "supertest";
import { expect } from "vitest";
import { createApp } from "../src/app.js";
import { createWorker } from "../src/workers.js";
import { db } from "./migrated-database.js";

/** A client that sends the Session cookie of a signed-in Worker with every request. */
export type Client = Awaited<ReturnType<typeof signIn>>;

/** Signs in and returns a client that sends the Session cookie with every request. */
export async function signIn(login: string, password: string) {
  const client = request.agent(createApp(db));
  const response = await client.post("/login").send({ login, password });
  expect(response.status).toBe(200);
  return client;
}

/** Adds Olena as an Administrator and signs in with that Login. */
export async function signInAsAdministrator() {
  const password = "correct horse";
  await createWorker(db, { name: "Olena Koval", login: "olena", role: "administrator", password });
  return signIn("olena", password);
}

/** Adds Taras as a Storekeeper and signs in with that Login. */
export async function signInAsStorekeeper() {
  const password = "battery staple";
  await createWorker(db, { name: "Taras Bondar", login: "taras", role: "storekeeper", password });
  return signIn("taras", password);
}
