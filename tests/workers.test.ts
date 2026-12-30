import request from "supertest";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { openDatabase, type Database } from "../src/db/database.js";
import { applyMigrations } from "../src/db/migrations.js";
import { createWorker } from "../src/workers.js";

let db: Database;

beforeEach(() => {
  db = openDatabase(":memory:");
  applyMigrations(db);
});

afterEach(() => {
  db.$client.close();
});

const taras = {
  name: "Taras Bondar",
  login: "Taras",
  role: "storekeeper",
  password: "battery staple",
};

/** Signs in and returns a client that sends the Session cookie with every request. */
async function signIn(login: string, password: string) {
  const client = request.agent(createApp(db));
  const response = await client.post("/login").send({ login, password });
  expect(response.status).toBe(200);
  return client;
}

/** Adds Olena as an Administrator and signs her in. */
async function signInAsAdministrator() {
  const password = "correct horse";
  await createWorker(db, { name: "Olena Koval", login: "olena", role: "administrator", password });
  return signIn("olena", password);
}

test.each(["storekeeper", "administrator"])("an Administrator adds an active %s", async (role) => {
  const administrator = await signInAsAdministrator();

  const response = await administrator.post("/workers").send({ ...taras, role });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: expect.any(Number),
    name: "Taras Bondar",
    login: "taras",
    role,
    active: true,
  });
});

test("an Administrator lists all Workers, including one just added", async () => {
  const administrator = await signInAsAdministrator();
  await administrator.post("/workers").send(taras);

  const response = await administrator.get("/workers");

  expect(response.status).toBe(200);
  const id = expect.any(Number);
  expect(response.body).toEqual([
    { id, name: "Olena Koval", login: "olena", role: "administrator", active: true },
    { id, name: "Taras Bondar", login: "taras", role: "storekeeper", active: true },
  ]);
});

test("a new Worker signs in straight away and sees their own data", async () => {
  const administrator = await signInAsAdministrator();
  const added = await administrator.post("/workers").send(taras);

  const worker = await signIn("taras", taras.password);

  const me = await worker.get("/me");
  expect(me.status).toBe(200);
  expect(me.body).toEqual({
    id: added.body.id,
    name: "Taras Bondar",
    login: "taras",
    role: "storekeeper",
  });
});

test.each([
  ["GET", "get"],
  ["POST", "post"],
] as const)("%s /workers by a Storekeeper returns 403", async (_name, method) => {
  const administrator = await signInAsAdministrator();
  await administrator.post("/workers").send(taras);
  const storekeeper = await signIn("taras", taras.password);

  const response = await storekeeper[method]("/workers");

  expect(response.status).toBe(403);
  expect(response.body).toEqual({ error: "Only an Administrator can do this" });
});

test.each([
  ["GET", "get"],
  ["POST", "post"],
] as const)("%s /workers without a Session returns 401", async (_name, method) => {
  const response = await request(createApp(db))[method]("/workers");

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
});

test.each(["taras", "TARAS"])("adding a Worker with the taken Login %s returns 409", async (login) => {
  const administrator = await signInAsAdministrator();
  await administrator.post("/workers").send(taras);

  const response = await administrator
    .post("/workers")
    .send({ ...taras, login, name: "Another Taras", password: "another password" });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: "This login is already taken" });
  expect((await administrator.get("/workers")).body).toHaveLength(2);
  await signIn("taras", taras.password);
});

const notText = "Send name, login, role and password as text in a JSON body";
const nameRule = "Name must be 1 to 100 characters long";
const loginRule =
  "Login must be 3 to 32 characters long: Latin letters, digits, dots, hyphens and underscores";
const roleRule = "Role must be administrator or storekeeper";
const passwordRule = "Password must be 6 to 128 characters long";

test.each([
  ["no body", undefined, notText],
  ["no Name", { ...taras, name: undefined }, notText],
  ["no Login", { ...taras, login: undefined }, notText],
  ["no role", { ...taras, role: undefined }, notText],
  ["no password", { ...taras, password: undefined }, notText],
  ["a password that is not text", { ...taras, password: 123456 }, notText],
  ["a Name of only spaces", { ...taras, name: "   " }, nameRule],
  ["a Name of 101 characters", { ...taras, name: "n".repeat(101) }, nameRule],
  ["a Login of 2 characters", { ...taras, login: "ta" }, loginRule],
  ["a Login of 33 characters", { ...taras, login: "t".repeat(33) }, loginRule],
  ["a Login with a space", { ...taras, login: "ta ras" }, loginRule],
  ["an unknown role", { ...taras, role: "manager" }, roleRule],
  ["a password of 5 characters", { ...taras, password: "12345" }, passwordRule],
  ["a password of 129 characters", { ...taras, password: "p".repeat(129) }, passwordRule],
])("POST /workers with %s returns 400 and adds nobody", async (_case, body, explanation) => {
  const administrator = await signInAsAdministrator();

  const response = await administrator.post("/workers").send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: explanation });
  expect((await administrator.get("/workers")).body).toHaveLength(1);
});

test("two Workers may have the same Name", async () => {
  const administrator = await signInAsAdministrator();
  await administrator.post("/workers").send(taras);

  const response = await administrator.post("/workers").send({ ...taras, login: "taras2" });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({ name: "Taras Bondar", login: "taras2" });
});
