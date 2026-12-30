import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { db } from "./migrated-database.js";
import { signInAsAdministrator, signInAsStorekeeper } from "./signed-in-clients.js";

const nails = { name: "Nails 50 mm", sku: "nail-50", unit: "kilogram" };

test("an Administrator adds a Product, which has an uppercase SKU and zero Stock", async () => {
  const administrator = await signInAsAdministrator();

  const response = await administrator.post("/products").send(nails);

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: expect.any(Number),
    name: "Nails 50 mm",
    sku: "NAIL-50",
    unit: "kilogram",
    stock: 0,
  });
});

test("both roles see all Products ordered by SKU, and any single Product", async () => {
  const administrator = await signInAsAdministrator();
  const storekeeper = await signInAsStorekeeper();
  const addedNails = await administrator.post("/products").send(nails);
  // Without uppercase, "cable" would come after "NAIL-50".
  const addedCable = await administrator
    .post("/products")
    .send({ name: "Cable", sku: "cable", unit: "metre" });
  const nailsData = { ...nails, id: addedNails.body.id, sku: "NAIL-50", stock: 0 };
  const cableData = {
    id: addedCable.body.id,
    name: "Cable",
    sku: "CABLE",
    unit: "metre",
    stock: 0,
  };

  for (const worker of [administrator, storekeeper]) {
    const list = await worker.get("/products");
    expect(list.status).toBe(200);
    expect(list.body).toEqual([cableData, nailsData]);

    const single = await worker.get(`/products/${nailsData.id}`);
    expect(single.status).toBe(200);
    expect(single.body).toEqual(nailsData);
  }
});

test.each(["999", "0", "-1", "abc", "1.0", "0x1"])(
  "GET /products/%s, which does not exist, returns 404",
  async (id) => {
    const administrator = await signInAsAdministrator();
    await administrator.post("/products").send(nails);

    const response = await administrator.get(`/products/${id}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: "Product not found" });
  },
);

const notText = "Send name, sku and unit as text in a JSON body";
const nameRule = "Name must be 1 to 100 characters long";
const skuRule =
  "SKU must be 1 to 32 characters long: Latin letters, digits, dots, hyphens and underscores";
const unitRule = "Unit must be piece, kilogram, litre or metre";

test.each([
  ["no body", undefined, notText],
  ["no Name", { ...nails, name: undefined }, notText],
  ["no SKU", { ...nails, sku: undefined }, notText],
  ["no Unit", { ...nails, unit: undefined }, notText],
  ["a Name that is not text", { ...nails, name: 50 }, notText],
  ["a SKU that is not text", { ...nails, sku: 50 }, notText],
  ["a Unit that is not text", { ...nails, unit: null }, notText],
  ["a Name of only spaces", { ...nails, name: "   " }, nameRule],
  ["a Name of 101 characters", { ...nails, name: "n".repeat(101) }, nameRule],
  ["an empty SKU", { ...nails, sku: "" }, skuRule],
  ["a SKU of 33 characters", { ...nails, sku: "s".repeat(33) }, skuRule],
  ["a SKU with a space", { ...nails, sku: "nail 50" }, skuRule],
  ["a SKU with a non-Latin letter", { ...nails, sku: "цвях-50" }, skuRule],
  ["an unknown Unit", { ...nails, unit: "box" }, unitRule],
  ["a Unit in uppercase", { ...nails, unit: "KILOGRAM" }, unitRule],
])("POST /products with %s returns 400 and adds nothing", async (_case, body, explanation) => {
  const administrator = await signInAsAdministrator();

  const response = await administrator.post("/products").send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: explanation });
  expect((await administrator.get("/products")).body).toEqual([]);
});

test.each([
  ["the shortest Name and SKU", { name: "n", sku: "7" }, { name: "n", sku: "7" }],
  [
    "the longest Name and SKU",
    { name: "n".repeat(100), sku: "s".repeat(32) },
    { name: "n".repeat(100), sku: "S".repeat(32) },
  ],
  [
    "spaces around the Name and every kind of SKU character",
    { name: "  Nails 50 mm  ", sku: "aZ0.-_" },
    { name: "Nails 50 mm", sku: "AZ0.-_" },
  ],
])("a Product with %s is added", async (_case, sent, saved) => {
  const administrator = await signInAsAdministrator();

  const response = await administrator.post("/products").send({ ...nails, ...sent });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject(saved);
});

test.each(["piece", "kilogram", "litre", "metre"])(
  "a Product can be counted in the Unit %s",
  async (unit) => {
    const administrator = await signInAsAdministrator();

    const response = await administrator.post("/products").send({ ...nails, unit });

    expect(response.status).toBe(201);
    expect(response.body.unit).toBe(unit);
  },
);

test.each(["nail-50", "NAIL-50", "Nail-50"])(
  "adding a Product with the taken SKU %s returns 409 and changes nothing",
  async (sku) => {
    const administrator = await signInAsAdministrator();
    await administrator.post("/products").send(nails);
    const before = (await administrator.get("/products")).body;

    const response = await administrator
      .post("/products")
      .send({ name: "Other nails", sku, unit: "piece" });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: "This SKU is already taken" });
    expect((await administrator.get("/products")).body).toEqual(before);
  },
);

test("two Products may have the same Name", async () => {
  const administrator = await signInAsAdministrator();
  await administrator.post("/products").send(nails);

  const response = await administrator.post("/products").send({ ...nails, sku: "nail-50-zinc" });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({ name: "Nails 50 mm", sku: "NAIL-50-ZINC" });
});

test.each([
  ["a valid body", nails],
  ["no body", undefined],
])("a Storekeeper adding a Product with %s gets 403 and adds nothing", async (_case, body) => {
  const storekeeper = await signInAsStorekeeper();

  const response = await storekeeper.post("/products").send(body);

  expect(response.status).toBe(403);
  expect(response.body).toEqual({ error: "Only an Administrator can do this" });
  expect((await storekeeper.get("/products")).body).toEqual([]);
});

test("a Storekeeper sending invalid JSON gets 403, because the body is not read", async () => {
  const storekeeper = await signInAsStorekeeper();

  const response = await storekeeper.post("/products").type("json").send("{");

  expect(response.status).toBe(403);
});

test.each([
  ["GET", "/products", "get"],
  ["GET", "/products/1", "get"],
  ["POST", "/products", "post"],
] as const)("%s %s without a Session returns 401", async (_name, path, method) => {
  const response = await request(createApp(db))[method](path);

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
});
