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
  const workerPath = `/workers/${added.body.id}`;
  return { administrator, workerPath, passwordPath: `${workerPath}/password` };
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

/** Checks that no sign-in left a valid Session and that at least one was refused for being late. */
async function expectNoValidSession(signIns: request.Response[]) {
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
}

test("a sign-in with the old password during the change leaves no valid Session", async () => {
  const { administrator, passwordPath } = await addTaras();

  // By default Node hashes four passwords at a time, so with this many sign-ins some are very likely
  // to read the old password before the change and finish checking it after.
  const [changed, ...signIns] = await Promise.all([
    administrator.put(passwordPath).send({ password: newPassword }),
    ...Array.from({ length: 12 }, () => trySignIn("taras", taras.password)),
  ]);

  expect(changed.status).toBe(204);
  await expectNoValidSession(signIns);
  expect((await trySignIn("taras", newPassword)).status).toBe(200);
});

test("deactivation ends the Worker's Session and stops them signing in, but keeps their record", async () => {
  const { administrator, workerPath } = await addTaras();
  const worker = await signIn("taras", taras.password);

  const response = await administrator.post(`${workerPath}/deactivate`);

  expect(response.status).toBe(204);
  expect((await worker.get("/me")).status).toBe(401);
  const rightPassword = await trySignIn("taras", taras.password);
  const wrongPassword = await trySignIn("taras", "wrong password");
  expect(rightPassword.status).toBe(401);
  expect(rightPassword.body).toEqual({ error: "Wrong login or password" });
  const withoutDate = ({ headers }: request.Response) => ({ ...headers, date: undefined });
  expect(wrongPassword.body).toEqual(rightPassword.body);
  expect(withoutDate(rightPassword)).toEqual(withoutDate(wrongPassword));
  const id = expect.any(Number);
  expect((await administrator.get("/workers")).body).toEqual([
    { id, name: "Olena Koval", login: "olena", role: "administrator", active: true },
    { id, name: "Taras Bondar", login: "taras", role: "storekeeper", active: false },
  ]);
  expect((await administrator.post("/workers").send(taras)).status).toBe(409);
});

test("the only active Administrator cannot be deactivated, not even by themselves", async () => {
  const { administrator, workerPath } = await addTaras();
  const { id } = (await administrator.get("/me")).body;
  // Neither an active Storekeeper nor a Deactivated Administrator can manage Workers instead.
  const second = await administrator
    .post("/workers")
    .send({ ...taras, login: "ivan", role: "administrator" });
  const secondPath = `/workers/${second.body.id}`;
  expect((await administrator.post(`${secondPath}/deactivate`)).status).toBe(204);

  const response = await administrator.post(`/workers/${id}/deactivate`);

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: "The last active Administrator cannot be deactivated" });
  expect((await administrator.get("/me")).status).toBe(200);
  // Others can still be deactivated, and repeating a deactivation is still harmless.
  expect((await administrator.post(`${workerPath}/deactivate`)).status).toBe(204);
  expect((await administrator.post(`${secondPath}/deactivate`)).status).toBe(204);
});

test("activation lets the Worker sign in again, but does not bring back their old Session", async () => {
  const { administrator, workerPath } = await addTaras();
  const worker = await signIn("taras", taras.password);
  await administrator.post(`${workerPath}/deactivate`);

  const response = await administrator.post(`${workerPath}/activate`);

  expect(response.status).toBe(204);
  expect((await worker.get("/me")).status).toBe(401);
  expect((await trySignIn("taras", taras.password)).status).toBe(200);
  expect((await worker.get("/me")).status).toBe(401);
});

test("a password set for a Deactivated Worker works only after they are activated", async () => {
  const { administrator, workerPath, passwordPath } = await addTaras();
  await administrator.post(`${workerPath}/deactivate`);

  const response = await administrator.put(passwordPath).send({ password: newPassword });

  expect(response.status).toBe(204);
  expect((await trySignIn("taras", newPassword)).status).toBe(401);
  expect((await administrator.post(`${workerPath}/activate`)).status).toBe(204);
  expect((await trySignIn("taras", taras.password)).status).toBe(401);
  expect((await trySignIn("taras", newPassword)).status).toBe(200);
});

test("an Administrator deactivates themselves while another active Administrator exists", async () => {
  const administrator = await signInAsAdministrator();
  const { id } = (await administrator.get("/me")).body;
  await administrator.post("/workers").send({ ...taras, role: "administrator" });

  const response = await administrator.post(`/workers/${id}/deactivate`);

  expect(response.status).toBe(204);
  expect((await administrator.get("/me")).status).toBe(401);
  expect((await trySignIn("olena", "correct horse")).status).toBe(401);
});

test("repeating a deactivation or an activation changes nothing", async () => {
  const { administrator, workerPath } = await addTaras();
  const activeStates = async () =>
    (await administrator.get("/workers")).body.map((worker: { active: boolean }) => worker.active);

  for (let attempt = 0; attempt < 2; attempt++) {
    expect((await administrator.post(`${workerPath}/deactivate`)).status).toBe(204);
    expect(await activeStates()).toEqual([true, false]);
  }
  expect((await administrator.post(`${workerPath}/activate`)).status).toBe(204);
  const worker = await signIn("taras", taras.password);
  expect((await administrator.post(`${workerPath}/activate`)).status).toBe(204);
  expect(await activeStates()).toEqual([true, true]);
  expect((await worker.get("/me")).status).toBe(200);
});

const accessActions = ["deactivate", "activate"];

test.each(accessActions)("to %s a Worker who does not exist returns 404", async (action) => {
  const administrator = await signInAsAdministrator();

  for (const id of ["999", "abc"]) {
    const response = await administrator.post(`/workers/${id}/${action}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: "Worker not found" });
  }
});

/** Adds Ivan, a Storekeeper whom `action` would change: only a Deactivated Worker can be activated. */
async function addIvanFor(action: string, administrator: Awaited<ReturnType<typeof signIn>>) {
  const added = await administrator.post("/workers").send({ ...taras, login: "ivan" });
  const ivanPath = `/workers/${added.body.id}`;
  if (action === "activate") {
    expect((await administrator.post(`${ivanPath}/deactivate`)).status).toBe(204);
  }
  return ivanPath;
}

test.each(accessActions)("a Storekeeper cannot %s a Worker", async (action) => {
  const { administrator } = await addTaras();
  const ivanPath = await addIvanFor(action, administrator);
  const before = (await administrator.get("/workers")).body;
  const storekeeper = await signIn("taras", taras.password);

  const response = await storekeeper.post(`${ivanPath}/${action}`);

  expect(response.status).toBe(403);
  expect(response.body).toEqual({ error: "Only an Administrator can do this" });
  expect((await administrator.get("/workers")).body).toEqual(before);
});

test.each(accessActions)("to %s a Worker without a Session returns 401", async (action) => {
  const administrator = await signInAsAdministrator();
  const ivanPath = await addIvanFor(action, administrator);
  const before = (await administrator.get("/workers")).body;

  const response = await request(createApp(db)).post(`${ivanPath}/${action}`);

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
  expect((await administrator.get("/workers")).body).toEqual(before);
});

test("a sign-in that overlaps with deactivation leaves no valid Session", async () => {
  const { administrator, workerPath } = await addTaras();

  // By default Node hashes four passwords at a time, so with this many sign-ins some are very likely
  // to finish checking the password after the deactivation. It is sent last, so that they find the
  // Worker still active.
  const signingIn = Promise.all(
    Array.from({ length: 12 }, () => trySignIn("taras", taras.password)),
  );
  const deactivated = await administrator.post(`${workerPath}/deactivate`);
  const signIns = await signingIn;

  expect(deactivated.status).toBe(204);
  await expectNoValidSession(signIns);
});
