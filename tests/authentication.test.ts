import request from "supertest";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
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
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const olena = { name: "Olena Koval", login: "Olena", password: "correct horse" };

/** Adds Olena as an Administrator and returns her data as the API shows it. */
async function addOlena() {
  const { id } = await createWorker(db, { ...olena, role: "administrator" });
  return { id, name: "Olena Koval", login: "olena", role: "administrator" };
}

function signIn(login = olena.login, password = olena.password) {
  return request(createApp(db)).post("/login").send({ login, password });
}

/** The `name=value` part of the cookie set by `response`, ready to be sent back. */
function cookieOf(response: request.Response): string {
  return setCookieOf(response).split(";")[0];
}

function setCookieOf(response: request.Response): string {
  const cookies = response.get("Set-Cookie") ?? [];
  expect(cookies).toHaveLength(1);
  return cookies[0];
}

function getMe(cookie: string) {
  return request(createApp(db)).get("/me").set("Cookie", cookie);
}

function logOut(cookie: string) {
  return request(createApp(db)).post("/logout").set("Cookie", cookie);
}

test.each(["/me", "/no-such-address"])("GET %s without a Session returns 401", async (path) => {
  const response = await request(createApp(db)).get(path);

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
});

test("a route added without any protection of its own returns 401 without a Session", async () => {
  const app = createApp(db);
  app.get("/added-later", (_req, res) => {
    res.json({ secret: true });
  });

  const response = await request(app).get("/added-later");

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
});

test.each(["olena", "Olena", "OLENA"])("a Worker signs in as %s and sees their own data", async (login) => {
  const ownData = await addOlena();

  const signedIn = await signIn(login);
  expect(signedIn.status).toBe(200);
  expect(signedIn.body).toEqual(ownData);

  const me = await getMe(cookieOf(signedIn));
  expect(me.status).toBe(200);
  expect(me.body).toEqual(ownData);
});

test("a new sign-in ends the previous Session", async () => {
  await addOlena();
  const oldCookie = cookieOf(await signIn());

  const newCookie = cookieOf(await signIn());

  expect((await getMe(oldCookie)).status).toBe(401);
  expect((await getMe(newCookie)).status).toBe(200);
});

test("after logout the old cookie stops working, even for another logout", async () => {
  await addOlena();
  const cookie = cookieOf(await signIn());

  expect((await logOut(cookie)).status).toBe(204);

  expect((await getMe(cookie)).status).toBe(401);
  expect((await logOut(cookie)).status).toBe(401);
});

test("logout clears the cookie", async () => {
  await addOlena();
  const signedIn = await signIn();

  const loggedOut = await logOut(cookieOf(signedIn));

  expect(cookieOf(loggedOut)).toBe("session=");
  expect(setCookieOf(loggedOut)).toContain("Path=/");
  expect(setCookieOf(loggedOut)).toContain("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
});

test("logging out does not affect another Worker's Session", async () => {
  await addOlena();
  await createWorker(db, {
    name: "Taras Bondar",
    login: "taras",
    role: "storekeeper",
    password: "battery staple",
  });
  const olenaCookie = cookieOf(await signIn());
  const tarasCookie = cookieOf(await signIn("taras", "battery staple"));

  expect((await logOut(olenaCookie)).status).toBe(204);

  const me = await getMe(tarasCookie);
  expect(me.status).toBe(200);
  expect(me.body.login).toBe("taras");
});

test("a Worker can sign in again after logout", async () => {
  await addOlena();
  const loggedOut = await logOut(cookieOf(await signIn()));
  expect(loggedOut.status).toBe(204);

  const signedIn = await signIn();

  expect(signedIn.status).toBe(200);
  expect((await getMe(cookieOf(signedIn))).status).toBe(200);
});

test("POST /logout without a Session returns 401", async () => {
  const response = await request(createApp(db)).post("/logout");

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
});

test("a failed sign-in gets one answer for any reason and keeps the existing Session", async () => {
  await addOlena();
  const cookie = cookieOf(await signIn());

  const wrongPassword = await signIn("olena", "wrong password");
  const unknownLogin = await signIn("nobody", olena.password);

  for (const response of [wrongPassword, unknownLogin]) {
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "Wrong login or password" });
    expect(response.get("Set-Cookie")).toBeUndefined();
  }
  const withoutDate = ({ headers }: request.Response) => ({ ...headers, date: undefined });
  expect(withoutDate(unknownLogin)).toEqual(withoutDate(wrongPassword));
  expect((await getMe(cookie)).status).toBe(200);
});

test("signing in with an unknown Login takes about as long as with a wrong password", async () => {
  await addOlena();
  const fastest = async (login: string) => {
    const times: number[] = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      const start = performance.now();
      await signIn(login, "wrong password");
      times.push(performance.now() - start);
    }
    return Math.min(...times);
  };

  const wrongPassword = await fastest("olena");
  const unknownLogin = await fastest("nobody");

  // Half is a wide margin: without hashing, the answer comes tens of times faster.
  expect(unknownLogin).toBeGreaterThan(wrongPassword / 2);
});

test.each([
  ["no body", undefined],
  ["no Login", { password: "correct horse" }],
  ["no password", { login: "olena" }],
  ["a Login that is not text", { login: 1, password: "correct horse" }],
  ["a password that is not text", { login: "olena", password: ["correct horse"] }],
])("POST /login with %s returns 400 with an explanation", async (_case, body) => {
  const response = await request(createApp(db)).post("/login").send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: "Send login and password as text in a JSON body" });
});

test("POST /login with invalid JSON returns 400 without repeating what was sent", async () => {
  const response = await request(createApp(db))
    .post("/login")
    .type("json")
    .send('{"password":hunter2}');

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: "The request body is not valid JSON" });
});

test("a signed-in request to an unknown address returns 404", async () => {
  await addOlena();
  const cookie = cookieOf(await signIn());

  const response = await request(createApp(db)).get("/no-such-address").set("Cookie", cookie);

  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: "Address not found" });
});

test("an unexpected failure returns 500 without details", async () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  db.$client.close();

  const response = await signIn();

  expect(response.status).toBe(500);
  expect(response.body).toEqual({ error: "Internal server error" });
  expect(consoleError).toHaveBeenCalledOnce();
});

test("a Session works just before seven days and stops at seven days, even if used", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01T12:00:00.000Z") });
  await addOlena();
  const cookie = cookieOf(await signIn());

  vi.setSystemTime(new Date("2026-01-05T12:00:00.000Z"));
  expect((await getMe(cookie)).status).toBe(200);
  vi.setSystemTime(new Date("2026-01-08T11:59:59.999Z"));
  expect((await getMe(cookie)).status).toBe(200);
  vi.setSystemTime(new Date("2026-01-08T12:00:00.000Z"));
  expect((await getMe(cookie)).status).toBe(401);
});

test.each([
  ["development", false],
  ["production", true],
])("with NODE_ENV=%s the cookie is protected and Secure is %s", async (nodeEnv, secure) => {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01T12:00:00.000Z") });
  await addOlena();

  const attributes = setCookieOf(await signIn()).split("; ").slice(1);

  expect(attributes).toContain("HttpOnly");
  expect(attributes).toContain("SameSite=Strict");
  expect(attributes).toContain("Expires=Thu, 08 Jan 2026 12:00:00 GMT");
  expect(attributes.includes("Secure")).toBe(secure);
});

test("signing in writes nothing to the logs", async () => {
  const written = [
    ...(["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    ),
    vi.spyOn(process.stdout, "write").mockReturnValue(true),
    vi.spyOn(process.stderr, "write").mockReturnValue(true),
  ];
  await addOlena();

  const signedIn = await signIn();
  await signIn("olena", "wrong password");
  await getMe(cookieOf(signedIn));

  const calls = written.flatMap((spy) => spy.mock.calls);
  expect(calls).toEqual([]);
});
