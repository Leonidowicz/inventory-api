import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as baseTest, expect, vi } from "vitest";

// Every test starts several real processes, which is slow, so the tests run concurrently and each
// has its own database.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const test = baseTest.extend<{ project: Project }>({
  project: async ({}, use) => {
    const folder = mkdtempSync(join(tmpdir(), "inventory-api-"));
    const project = new Project(join(folder, "missing", "folder", "inventory.db"));
    await use(project);
    await project.stopServers();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  },
});

/** Runs the project's commands and server as separate processes with their own database. */
class Project {
  private servers: ChildProcess[] = [];

  constructor(private databasePath: string) {}

  /** Runs an npm script, types `answers` into it line by line, and waits for it to exit. */
  async runScript(command: string, answers: string[] = [], env: NodeJS.ProcessEnv = {}) {
    const child = spawn(`npm run ${command}`, {
      shell: true,
      env: { ...process.env, DATABASE_PATH: this.databasePath, ...env },
    });
    const result = collectOutput(child);
    child.stdin.on("error", () => {}); // The command may exit without reading its input.
    child.stdin.end(answers.map((answer) => `${answer}\n`).join(""));
    const exitCode = await new Promise((resolve) => child.on("close", resolve));
    return { exitCode, output: result.output };
  }

  /** Starts the server as a single process, without npm, so that a test can stop it. */
  startServer() {
    const child = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], {
      env: { ...process.env, DATABASE_PATH: this.databasePath, PORT: "0" },
    });
    this.servers.push(child);
    return { child, result: collectOutput(child) };
  }

  async stopServers() {
    await Promise.all(this.servers.map(stop));
  }

  /** Starts the server, passes its address to `use`, and stops it. */
  async withServer<T>(use: (address: string) => Promise<T>) {
    const { child, result } = this.startServer();
    const address = await vi.waitUntil(() => /http:\/\/localhost:\d+/.exec(result.output)?.[0], {
      timeout: 15_000,
    });
    const answer = await use(address);
    await stop(child);
    return { answer, output: result.output };
  }

  /** Whether the server lets someone in with this Login and password. */
  async canSignIn(login: string, password: string): Promise<boolean> {
    const { answer } = await this.withServer((address) => signIn(address, login, password));
    return answer.status === 200;
  }
}

async function stop(server: ChildProcess) {
  if (server.exitCode === null && server.signalCode === null) {
    const closed = new Promise((resolve) => server.on("close", resolve));
    server.kill();
    await closed;
  }
}

function collectOutput(child: ChildProcess) {
  const result = { output: "" };
  child.stdout?.on("data", (chunk) => (result.output += chunk));
  child.stderr?.on("data", (chunk) => (result.output += chunk));
  return result;
}

function signIn(address: string, login: string, password: string) {
  return fetch(`${address}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login, password }),
  });
}

const olena = ["Olena Koval", "Olena", "correct horse", "correct horse"];

test.concurrent("db:migrate succeeds when the database folder does not exist", async ({ project }) => {
  const { exitCode, output } = await project.runScript("db:migrate");

  expect(output).toContain("Migrations are applied");
  expect(exitCode).toBe(0);
});

test.concurrent("the server refuses to start without migrations and names the command to run", async ({ project }) => {
  const server = project.startServer();

  const exitCode = await new Promise((resolve) => server.child.on("close", resolve));

  expect(server.result.output).toContain("npm run db:migrate");
  expect(exitCode).toBe(1);
});

test.concurrent("an Administrator made by admin:create signs in and sees their own data", async ({ project }) => {
  await project.runScript("db:migrate");

  const { exitCode, output } = await project.runScript("admin:create", olena);

  expect(output).toContain("Administrator olena is created");
  expect(output).not.toContain("correct horse");
  expect(exitCode).toBe(0);
  const server = await project.withServer(async (address) => {
    const signedIn = await signIn(address, "olena", "correct horse");
    const cookie = signedIn.headers.getSetCookie()[0].split(";")[0];
    const me = await fetch(`${address}/me`, { headers: { Cookie: cookie } });
    return { cookie, status: me.status, body: await me.json() };
  });
  expect(server.answer.status).toBe(200);
  expect(server.answer.body).toEqual({
    id: expect.any(Number),
    name: "Olena Koval",
    login: "olena",
    role: "administrator",
  });
  expect(server.output).not.toContain("correct horse");
  expect(server.output).not.toContain(server.answer.cookie.split("=")[1]);
});

test.concurrent("admin:create refuses to work without migrations and names the command to run", async ({ project }) => {
  const { exitCode, output } = await project.runScript("admin:create", olena);

  expect(output).toContain("npm run db:migrate");
  expect(output).not.toContain("Name:");
  expect(exitCode).toBe(1);
});

test.concurrent("admin:create works when an Administrator already exists", async ({ project }) => {
  await project.runScript("db:migrate");
  await project.runScript("admin:create", olena);

  const { exitCode } = await project.runScript("admin:create", ["Ivan", "ivan", "secret1", "secret1"]);

  expect(exitCode).toBe(0);
  expect(await project.canSignIn("ivan", "secret1")).toBe(true);
});

test.concurrent("admin:create refuses a taken Login and leaves its owner alone", async ({ project }) => {
  await project.runScript("db:migrate");
  await project.runScript("admin:create", olena);

  const answers = ["Another Olena", "OLENA", "another password", "another password"];
  const { exitCode, output } = await project.runScript("admin:create", answers);

  expect(output).toContain("This login is already taken");
  expect(output).not.toContain("another password");
  expect(exitCode).toBe(1);
  expect(await project.canSignIn("olena", "another password")).toBe(false);
  expect(await project.canSignIn("olena", "correct horse")).toBe(true);
});

test.concurrent("admin:create creates nothing when the passwords differ", async ({ project }) => {
  await project.runScript("db:migrate");

  const answers = ["Olena", "olena", "correct horse", "correct house"];
  const { exitCode, output } = await project.runScript("admin:create", answers);

  expect(output).toContain("The passwords do not match");
  expect(output).not.toMatch(/correct ho/);
  expect(exitCode).toBe(1);
  expect(await project.canSignIn("olena", "correct horse")).toBe(false);
});

test.concurrent("admin:create does not take the password from arguments or the environment", async ({ project }) => {
  await project.runScript("db:migrate");

  const { exitCode, output } = await project.runScript(
    "admin:create -- --password=hunter22",
    ["Olena", "olena"],
    { PASSWORD: "hunter22", ADMIN_PASSWORD: "hunter22" },
  );

  expect(output).toContain("not all questions were answered");
  expect(output).not.toContain("    at "); // No stack trace.
  expect(exitCode).toBe(1);
  expect(await project.canSignIn("olena", "hunter22")).toBe(false);
});

const nameRule = "Name must be 1 to 100 characters long";
const loginRule = "Login must be 3 to 32 characters long";
const passwordRule = "Password must be 6 to 128 characters long";

test.concurrent.for([
  ["an empty Name", "   ", "olena", "correct horse", nameRule],
  ["a long Name", "n".repeat(101), "olena", "correct horse", nameRule],
  ["a short Login", "Olena", "ol", "correct horse", loginRule],
  ["a long Login", "Olena", "o".repeat(33), "correct horse", loginRule],
  ["a Login with other characters", "Olena", "ol ena", "correct horse", loginRule],
  ["a short password", "Olena", "olena", "12345", passwordRule],
  ["a long password", "Olena", "olena", "p".repeat(129), passwordRule],
])("admin:create explains %s and creates nothing", async ([_case, name, login, password, rule], { project }) => {
  await project.runScript("db:migrate");

  const { exitCode, output } = await project.runScript("admin:create", [name, login, password, password]);

  expect(output).toContain(rule);
  expect(output).not.toContain(password);
  expect(exitCode).toBe(1);
  expect(await project.canSignIn(login, password)).toBe(false);
});

test.concurrent.for([
  ["shortest", "O", "o-1", " a b  "],
  ["longest", "n".repeat(100), "o._-".repeat(8), "p".repeat(128)],
])("admin:create accepts the %s allowed data", async ([_case, name, login, password], { project }) => {
  await project.runScript("db:migrate");

  const answers = [`  ${name}  `, login, password, password];
  const { exitCode } = await project.runScript("admin:create", answers);

  expect(exitCode).toBe(0);
  const { answer } = await project.withServer(async (address) => {
    const response = await signIn(address, login, password);
    return response.json();
  });
  expect(answer).toMatchObject({ name, login });
});
