import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { createWorker } from "../src/workers.js";
import { db } from "./migrated-database.js";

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

const newPassword = "staple battery";

/** Signs in as Olena, an Administrator, who adds Taras, a Storekeeper. */
async function addTaras() {
  const administrator = await signInAsAdministrator();
  const added = await administrator.post("/workers").send(taras);
  expect(added.status).toBe(201);
  return { administrator, passwordPath: `/workers/${added.body.id}/password` };
}

/** Tries to sign in, whether or not the password is right. */
function trySignIn(login: string, password: string) {
  return request(createApp(db)).post("/login").send({ login, password });
}

test("a new password ends the Worker's Session and replaces the old password", async () => {
  const { administrator, passwordPath } = await addTaras();
  const worker = await signIn("taras", taras.password);

  const response = await administrator.put(passwordPath).send({ password: newPassword });

  expect(response.status).toBe(204);
  expect((await worker.get("/me")).status).toBe(401);
  expect((await trySignIn("taras", taras.password)).status).toBe(401);
  expect((await trySignIn("taras", newPassword)).status).toBe(200);
  // The Administrator's own Session is not affected.
  expect((await administrator.get("/me")).status).toBe(200);
});

test("an Administrator sets their own password, which ends their own Session", async () => {
  const administrator = await signInAsAdministrator();
  const { id } = (await administrator.get("/me")).body;

  const response = await administrator
    .put(`/workers/${id}/password`)
    .send({ password: newPassword });

  expect(response.status).toBe(204);
  expect((await administrator.get("/me")).status).toBe(401);
  expect((await trySignIn("olena", newPassword)).status).toBe(200);
});

const passwordNotText = "Send password as text in a JSON body";

test.each([
  ["no body", undefined, passwordNotText],
  ["no password", {}, passwordNotText],
  ["a password that is not text", { password: 123456 }, passwordNotText],
  ["a password of 5 characters", { password: "12345" }, passwordRule],
  ["a password of 129 characters", { password: "p".repeat(129) }, passwordRule],
])("setting a password with %s returns 400 and changes nothing", async (_case, body, explanation) => {
  const { administrator, passwordPath } = await addTaras();
  const worker = await signIn("taras", taras.password);

  const response = await administrator.put(passwordPath).send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: explanation });
  expect((await worker.get("/me")).status).toBe(200);
  expect((await trySignIn("taras", taras.password)).status).toBe(200);
});

test.each(["999", "0", "-1", "abc", "1.0", "0x1"])(
  "setting a password for the Worker %s, who does not exist, returns 404",
  async (id) => {
    const administrator = await signInAsAdministrator();

    const response = await administrator
      .put(`/workers/${id}/password`)
      .send({ password: newPassword });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: "Worker not found" });
    expect((await administrator.get("/me")).status).toBe(200);
  },
);

test("a Storekeeper cannot set a password, not even their own", async () => {
  const { administrator, passwordPath } = await addTaras();
  const { id: administratorId } = (await administrator.get("/me")).body;
  const storekeeper = await signIn("taras", taras.password);

  for (const path of [passwordPath, `/workers/${administratorId}/password`]) {
    const response = await storekeeper.put(path).send({ password: newPassword });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: "Only an Administrator can do this" });
  }
  expect((await storekeeper.get("/me")).status).toBe(200);
  expect((await trySignIn("taras", taras.password)).status).toBe(200);
});

test("setting a password without a Session returns 401 and changes nothing", async () => {
  const { passwordPath } = await addTaras();

  const response = await request(createApp(db)).put(passwordPath).send({ password: newPassword });

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
  expect((await trySignIn("taras", taras.password)).status).toBe(200);
});

test("a sign-in with the old password during the change leaves no valid Session", async () => {
  const { administrator, passwordPath } = await addTaras();

  // By default Node hashes four passwords at a time, so with this many sign-ins some are very likely
  // to read the old password before the change and finish checking it after.
  const [changed, ...signIns] = await Promise.all([
    administrator.put(passwordPath).send({ password: newPassword }),
    ...Array.from({ length: 12 }, () => trySignIn("taras", taras.password)),
  ]);

  expect(changed.status).toBe(204);
  for (const response of signIns) {
    const cookie = response.get("Set-Cookie")?.[0].split(";")[0] ?? "";
    expect((await request(createApp(db)).get("/me").set("Cookie", cookie)).status).toBe(401);
  }
  const lateSignIns = signIns.filter(({ status }) => status === 401);
  expect(lateSignIns).not.toHaveLength(0);
  for (const response of lateSignIns) {
    expect(response.body).toEqual({ error: "Wrong login or password" });
    expect(response.get("Set-Cookie")).toBeUndefined();
  }
  expect((await trySignIn("taras", newPassword)).status).toBe(200);
});
