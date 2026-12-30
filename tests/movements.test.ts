import request from "supertest";
import { describe, expect, test } from "vitest";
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

test("a recorded Withdrawal is returned with a positive quantity, lowers Stock and appears in the history", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  const receipt = await administrator.post(`${product}/receipts`).send({ quantity: 50 });
  const storekeeper = await signInAsStorekeeper();

  const first = await storekeeper
    .post(`${product}/withdrawals`)
    .send({ quantity: 10, comment: "Sold" });
  const second = await administrator.post(`${product}/withdrawals`).send({ quantity: 5 });

  expect(first.status).toBe(201);
  expect(first.body).toEqual({
    id: expect.any(Number),
    type: "withdrawal",
    quantity: 10,
    comment: "Sold",
    recordedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
    recordedBy: { id: (await storekeeper.get("/me")).body.id, name: "Taras Bondar" },
    stockAfter: 40,
  });
  expect(second.status).toBe(201);
  expect(second.body).toMatchObject({ quantity: 5, comment: null, stockAfter: 35 });
  expect((await storekeeper.get(`${product}/movements`)).body).toEqual([
    second.body,
    first.body,
    receipt.body,
  ]);
  expect((await storekeeper.get(product)).body.stock).toBe(35);
});

test("withdrawing exactly all of the Stock leaves 0", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  await administrator.post(`${product}/receipts`).send({ quantity: 50 });

  const response = await administrator.post(`${product}/withdrawals`).send({ quantity: 50 });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({ quantity: 50, stockAfter: 0 });
  expect((await administrator.get(product)).body.stock).toBe(0);
});

test.each([
  [40, 41],
  [0, 1],
])("with a Stock of %i, a Withdrawal of %i returns 409 and records nothing", async (stock, quantity) => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  if (stock > 0) {
    await administrator.post(`${product}/receipts`).send({ quantity: stock });
  }
  const history = (await administrator.get(`${product}/movements`)).body;

  const response = await administrator.post(`${product}/withdrawals`).send({ quantity });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: `Not enough stock: ${stock} available` });
  expect((await administrator.get(`${product}/movements`)).body).toEqual(history);
  expect((await administrator.get(product)).body.stock).toBe(stock);
});

test("a Correction that lowers Stock to exactly 0 is recorded", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  await administrator.post(`${product}/receipts`).send({ quantity: 35 });

  const response = await administrator
    .post(`${product}/corrections`)
    .send({ quantity: -35, comment: "Nothing on the shelf" });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({ quantity: -35, stockAfter: 0 });
  expect((await administrator.get(product)).body.stock).toBe(0);
});

test("a Correction that would make Stock negative returns 409 and records nothing", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  const receipt = await administrator.post(`${product}/receipts`).send({ quantity: 35 });

  const response = await administrator
    .post(`${product}/corrections`)
    .send({ quantity: -36, comment: "Too much" });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: "Not enough stock: 35 available" });
  expect((await administrator.get(`${product}/movements`)).body).toEqual([receipt.body]);
  expect((await administrator.get(product)).body.stock).toBe(35);
});

test("of several Withdrawals sent at once, only those the Stock is enough for succeed", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  await administrator.post(`${product}/receipts`).send({ quantity: 50 });

  const responses = await Promise.all(
    Array.from({ length: 8 }, () =>
      administrator.post(`${product}/withdrawals`).send({ quantity: 20 }),
    ),
  );

  const recorded = responses.filter(({ status }) => status === 201);
  const refused = responses.filter(({ status }) => status === 409);
  expect(recorded).toHaveLength(2);
  expect(refused).toHaveLength(6);
  for (const response of refused) {
    expect(response.body).toEqual({ error: "Not enough stock: 10 available" });
  }
  expect((await administrator.get(product)).body.stock).toBe(10);
  expect((await administrator.get(`${product}/movements`)).body).toHaveLength(3);
});

test("recorded Corrections are returned with their sign, change Stock and appear in the history", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  const receipt = await administrator.post(`${product}/receipts`).send({ quantity: 40 });

  const lowering = await administrator
    .post(`${product}/corrections`)
    .send({ quantity: -5, comment: "Counted 35 on the shelf" });
  const raising = await administrator
    .post(`${product}/corrections`)
    .send({ quantity: 3, comment: "Found 3 more" });

  expect(lowering.status).toBe(201);
  expect(lowering.body).toEqual({
    id: expect.any(Number),
    type: "correction",
    quantity: -5,
    comment: "Counted 35 on the shelf",
    recordedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
    recordedBy: { id: (await administrator.get("/me")).body.id, name: "Olena Koval" },
    stockAfter: 35,
  });
  expect(raising.status).toBe(201);
  expect(raising.body).toMatchObject({ type: "correction", quantity: 3, stockAfter: 38 });
  expect((await administrator.get(`${product}/movements`)).body).toEqual([
    raising.body,
    lowering.body,
    receipt.body,
  ]);
  expect((await administrator.get(product)).body.stock).toBe(38);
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

describe.each([
  ["Receipt", "receipts", 1],
  ["Withdrawal", "withdrawals", -1],
])("the data of a %s", (_type, address, direction) => {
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
  ])("%s returns 400 and records nothing", async (_case, body, explanation) => {
    const administrator = await signInAsAdministrator();
    const product = await addProduct(administrator);
    const receipt = await administrator.post(`${product}/receipts`).send({ quantity: 1_000_000 });

    const response = await administrator.post(`${product}/${address}`).send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: explanation });
    expect((await administrator.get(`${product}/movements`)).body).toEqual([receipt.body]);
    expect((await administrator.get(product)).body.stock).toBe(1_000_000);
  });

  test.each([1, 1_000_000])("the quantity %i is recorded", async (quantity) => {
    const administrator = await signInAsAdministrator();
    const product = await addProduct(administrator);
    await administrator.post(`${product}/receipts`).send({ quantity: 1_000_000 });

    const response = await administrator.post(`${product}/${address}`).send({ quantity });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      quantity,
      stockAfter: 1_000_000 + direction * quantity,
    });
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
    const receipt = await administrator.post(`${product}/receipts`).send({ quantity: 50 });

    const response = await administrator.post(`${product}/${address}`).send({ quantity: 50, comment });

    expect(response.status).toBe(201);
    expect(response.body.comment).toBe(saved);
    expect((await administrator.get(`${product}/movements`)).body).toEqual([
      response.body,
      receipt.body,
    ]);
  });
});

describe("the data of a Correction", () => {
  const correctionWrongTypes = "Send quantity as a number and comment as text in a JSON body";
  const correctionQuantityRule = "Quantity must be a whole number from -1000000 to 1000000, except 0";
  const correctionCommentRule = "Comment must be 1 to 500 characters long";
  const comment = "Counted again";

  test.each([
    ["no body", undefined, correctionWrongTypes],
    ["no quantity", { comment }, correctionWrongTypes],
    ["a quantity sent as text", { quantity: "5", comment }, correctionWrongTypes],
    ["a comment that is not text", { quantity: 5, comment: 5 }, correctionWrongTypes],
    ["a zero quantity", { quantity: 0, comment }, correctionQuantityRule],
    ["a fractional quantity", { quantity: -1.5, comment }, correctionQuantityRule],
    ["a quantity of 1,000,001", { quantity: 1_000_001, comment }, correctionQuantityRule],
    ["a quantity of -1,000,001", { quantity: -1_000_001, comment }, correctionQuantityRule],
    ["no comment", { quantity: 5 }, correctionCommentRule],
    ["a comment of null", { quantity: 5, comment: null }, correctionCommentRule],
    ["an empty comment", { quantity: 5, comment: "" }, correctionCommentRule],
    ["a comment of only spaces", { quantity: 5, comment: "   " }, correctionCommentRule],
    ["a comment of 501 characters", { quantity: 5, comment: "c".repeat(501) }, correctionCommentRule],
  ])("%s returns 400 and records nothing", async (_case, body, explanation) => {
    const administrator = await signInAsAdministrator();
    const product = await addProduct(administrator);
    // Enough Stock for every quantity above, so that none is refused for lack of it.
    const first = await administrator.post(`${product}/receipts`).send({ quantity: 1_000_000 });
    const second = await administrator.post(`${product}/receipts`).send({ quantity: 1 });

    const response = await administrator.post(`${product}/corrections`).send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: explanation });
    expect((await administrator.get(`${product}/movements`)).body).toEqual([
      second.body,
      first.body,
    ]);
    expect((await administrator.get(product)).body.stock).toBe(1_000_001);
  });

  test.each([
    [-1_000_000, 0],
    [-1, 999_999],
    [1, 1_000_001],
    [1_000_000, 2_000_000],
  ])("the quantity %i is recorded", async (quantity, stockAfter) => {
    const administrator = await signInAsAdministrator();
    const product = await addProduct(administrator);
    await administrator.post(`${product}/receipts`).send({ quantity: 1_000_000 });

    const response = await administrator
      .post(`${product}/corrections`)
      .send({ quantity, comment });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ quantity, stockAfter });
  });

  test("a comment of 500 characters is saved without the spaces around it", async () => {
    const administrator = await signInAsAdministrator();
    const product = await addProduct(administrator);

    const response = await administrator
      .post(`${product}/corrections`)
      .send({ quantity: 5, comment: ` ${"c".repeat(500)} ` });

    expect(response.status).toBe(201);
    expect(response.body.comment).toBe("c".repeat(500));
  });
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

test("a Storekeeper cannot record Corrections, whatever they send", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProduct(administrator);
  const receipt = await administrator.post(`${product}/receipts`).send({ quantity: 40 });
  const storekeeper = await signInAsStorekeeper();

  const responses = [
    await storekeeper
      .post(`${product}/corrections`)
      .send({ quantity: -5, comment: "Counted 35 on the shelf" }),
    await storekeeper
      .post(`${product}/corrections`)
      .set("Content-Type", "application/json")
      .send("{ not JSON"),
    await storekeeper
      .post("/products/999/corrections")
      .send({ quantity: -5, comment: "Counted 35 on the shelf" }),
  ];

  for (const response of responses) {
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: "Only an Administrator can do this" });
  }
  expect((await administrator.get(`${product}/movements`)).body).toEqual([receipt.body]);
  expect((await administrator.get(product)).body.stock).toBe(40);
});

test.each(["999", "0", "-1", "abc", "1.0"])(
  "the Product %s, which does not exist, has no history and takes no Movements",
  async (id) => {
    const administrator = await signInAsAdministrator();
    const product = await addProduct(administrator);

    const history = await administrator.get(`/products/${id}/movements`);
    const receipt = await administrator.post(`/products/${id}/receipts`).send({ quantity: 50 });
    const withdrawal = await administrator
      .post(`/products/${id}/withdrawals`)
      .send({ quantity: 50 });
    const correction = await administrator
      .post(`/products/${id}/corrections`)
      .send({ quantity: 50, comment: "Counted again" });

    for (const response of [history, receipt, withdrawal, correction]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: "Product not found" });
    }
    expect((await administrator.get(product)).body.stock).toBe(0);
  },
);

test.each([
  ["GET", "/products/1/movements", "get"],
  ["POST", "/products/1/receipts", "post"],
  ["POST", "/products/1/withdrawals", "post"],
  ["POST", "/products/1/corrections", "post"],
] as const)("%s %s without a Session returns 401", async (_name, path, method) => {
  const response = await request(createApp(db))[method](path);

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
});
