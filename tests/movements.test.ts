import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { db } from "./migrated-database.js";
import { signInAsAdministrator, signInAsStorekeeper } from "./signed-in-clients.js";

type Client = Awaited<ReturnType<typeof signInAsAdministrator>>;

/** Adds a Product with this SKU and returns its address. */
async function addProduct(administrator: Client, sku = "NAIL-50"): Promise<string> {
  const response = await administrator
    .post("/products")
    .send({ name: "Nails 50 mm", sku, unit: "kilogram" });
  expect(response.status).toBe(201);
  return `/products/${response.body.id}`;
}

test("a recorded Receipt is returned with the Worker, the time and the Stock after it", async () => {
  const product = await addProduct(await signInAsAdministrator());
  const storekeeper = await signInAsStorekeeper();
  const { id, name } = (await storekeeper.get("/me")).body;
  const before = Date.now();

  const response = await storekeeper
    .post(`${product}/receipts`)
    .send({ quantity: 50, comment: "First delivery" });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: expect.any(Number),
    type: "receipt",
    quantity: 50,
    comment: "First delivery",
    recordedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
    recordedBy: { id, name },
    stockAfter: 50,
  });
  const recordedAt = Date.parse(response.body.recordedAt);
  expect(recordedAt).toBeGreaterThanOrEqual(before);
  expect(recordedAt).toBeLessThanOrEqual(Date.now());
});

test("the history has only the Movements of that Product, newest first, and Stock is their sum", async () => {
  const administrator = await signInAsAdministrator();
  const storekeeper = await signInAsStorekeeper();
  const nails = await addProduct(administrator);
  const cable = await addProduct(administrator, "CABLE");
  const first = await storekeeper.post(`${nails}/receipts`).send({ quantity: 50 });
  const other = await storekeeper.post(`${cable}/receipts`).send({ quantity: 7 });
  const second = await administrator.post(`${nails}/receipts`).send({ quantity: 25 });

  for (const worker of [administrator, storekeeper]) {
    const history = await worker.get(`${nails}/movements`);
    expect(history.status).toBe(200);
    expect(history.body).toEqual([second.body, first.body]);
    expect(history.body).toMatchObject([
      { quantity: 25, recordedBy: { name: "Olena Koval" }, stockAfter: 75 },
      { quantity: 50, recordedBy: { name: "Taras Bondar" }, stockAfter: 50 },
    ]);
    expect((await worker.get(`${cable}/movements`)).body).toEqual([other.body]);

    expect((await worker.get(nails)).body.stock).toBe(75);
    expect((await worker.get("/products")).body).toMatchObject([
      { sku: "CABLE", stock: 7 },
      { sku: "NAIL-50", stock: 75 },
    ]);
  }
});

test("the history of a Product without Movements is empty", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);

  const response = await administrator.get(`${product}/movements`);

  expect(response.status).toBe(200);
  expect(response.body).toEqual([]);
});

test("Movements of a Deactivated Worker still show that Worker", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  const storekeeper = await signInAsStorekeeper();
  const { id, name } = (await storekeeper.get("/me")).body;
  await storekeeper.post(`${product}/receipts`).send({ quantity: 50 });
  expect((await administrator.post(`/workers/${id}/deactivate`)).status).toBe(204);

  const history = await administrator.get(`${product}/movements`);

  expect(history.body).toMatchObject([{ quantity: 50, recordedBy: { id, name } }]);
});

const wrongTypes =
  "Send quantity as a number and, if there is one, comment as text in a JSON body";
const quantityRule = "Quantity must be a whole number from 1 to 1000000";
const commentRule = "Comment must be at most 500 characters long";

test.each([
  ["no body", undefined, wrongTypes],
  ["no quantity", { comment: "First delivery" }, wrongTypes],
  ["a quantity sent as text", { quantity: "50" }, wrongTypes],
  ["a quantity of null", { quantity: null }, wrongTypes],
  ["a comment that is not text", { quantity: 50, comment: 5 }, wrongTypes],
  ["a zero quantity", { quantity: 0 }, quantityRule],
  ["a negative quantity", { quantity: -1 }, quantityRule],
  ["a fractional quantity", { quantity: 1.5 }, quantityRule],
  ["a quantity of 1,000,001", { quantity: 1_000_001 }, quantityRule],
  ["a comment of 501 characters", { quantity: 50, comment: "c".repeat(501) }, commentRule],
])("a Receipt with %s returns 400 and records nothing", async (_case, body, explanation) => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);

  const response = await administrator.post(`${product}/receipts`).send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: explanation });
  expect((await administrator.get(`${product}/movements`)).body).toEqual([]);
  expect((await administrator.get(product)).body.stock).toBe(0);
});

test.each([1, 1_000_000])("a Receipt with the quantity %i is recorded", async (quantity) => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);

  const response = await administrator.post(`${product}/receipts`).send({ quantity });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({ quantity, stockAfter: quantity });
});

test.each([
  ["missing", undefined, null],
  ["null", null, null],
  ["empty", "", null],
  ["only spaces", "   ", null],
  ["surrounded by spaces", "  First delivery  ", "First delivery"],
  ["500 characters long without the spaces", ` ${"c".repeat(500)} `, "c".repeat(500)],
])("a comment that is %s is saved without spaces around it, or as null when nothing is left", async (_case, comment, saved) => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);

  const response = await administrator.post(`${product}/receipts`).send({ quantity: 50, comment });

  expect(response.status).toBe(201);
  expect(response.body.comment).toBe(saved);
  expect((await administrator.get(`${product}/movements`)).body).toEqual([response.body]);
});

test("a time, a Worker and other extra fields in the body are ignored", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  const storekeeper = await signInAsStorekeeper();
  const { id: administratorId } = (await administrator.get("/me")).body;
  const { id, name } = (await storekeeper.get("/me")).body;
  const before = Date.now();

  const response = await storekeeper.post(`${product}/receipts`).send({
    quantity: 50,
    type: "correction",
    recordedAt: "2020-01-01T00:00:00.000Z",
    recordedBy: { id: administratorId, name: "Olena Koval" },
    workerId: administratorId,
    stockAfter: 1000,
  });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({
    type: "receipt",
    recordedBy: { id, name },
    stockAfter: 50,
  });
  expect(Date.parse(response.body.recordedAt)).toBeGreaterThanOrEqual(before);
});

test.each(["999", "0", "-1", "abc", "1.0"])(
  "the Product %s, which does not exist, has no history and takes no Receipts",
  async (id) => {
    const administrator = await signInAsAdministrator();
    const product = await addProduct(administrator);

    const history = await administrator.get(`/products/${id}/movements`);
    const receipt = await administrator.post(`/products/${id}/receipts`).send({ quantity: 50 });

    for (const response of [history, receipt]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: "Product not found" });
    }
    expect((await administrator.get(product)).body.stock).toBe(0);
  },
);

test.each([
  ["GET", "/products/1/movements", "get"],
  ["POST", "/products/1/receipts", "post"],
] as const)("%s %s without a Session returns 401", async (_name, path, method) => {
  const response = await request(createApp(db))[method](path);

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
});
