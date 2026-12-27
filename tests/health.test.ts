import request from "supertest";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createApp } from "../src/app.js";
import { openDatabase, type Database } from "../src/db/database.js";

let db: Database;

beforeEach(() => {
  db = openDatabase(":memory:");
});

afterEach(() => {
  db.$client.close();
  vi.restoreAllMocks();
});

test("GET /health returns 200 when the database works", async () => {
  const response = await request(createApp(db)).get("/health");

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
});

test("GET /health returns 503 when the database does not work", async () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  db.$client.close();

  const response = await request(createApp(db)).get("/health");

  expect(response.status).toBe(503);
  expect(response.body).toEqual({ status: "error" });
  expect(consoleError).toHaveBeenCalledOnce();
});
