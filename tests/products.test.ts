import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { db } from "./migrated-database.js";
import { signInAsAdministrator, signInAsStorekeeper, type Client } from "./signed-in-clients.js";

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
  ["PATCH", "/products/1", "patch"],
  ["DELETE", "/products/1", "delete"],
] as const)("%s %s without a Session returns 401", async (_name, path, method) => {
  const response = await request(createApp(db))[method](path);

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Sign in to continue" });
});

test.each([
  ["the Name", { name: "  Nails 50 mm, zinc " }, { name: "Nails 50 mm, zinc" }],
  ["the SKU", { sku: "nail-50-zinc" }, { sku: "NAIL-50-ZINC" }],
  ["the Unit", { unit: "piece" }, { unit: "piece" }],
  [
    "all fields",
    { name: "Screws", sku: "screw-1", unit: "piece" },
    { name: "Screws", sku: "SCREW-1", unit: "piece" },
  ],
])("changing %s of a Product keeps everything else", async (_case, sent, saved) => {
  const administrator = await signInAsAdministrator();
  const product = (await administrator.post("/products").send(nails)).body;
  const other = (await administrator.post("/products").send({ ...nails, sku: "other" })).body;

  const response = await administrator.patch(`/products/${product.id}`).send(sent);

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ ...product, ...saved });
  expect((await administrator.get(`/products/${product.id}`)).body).toEqual(response.body);
  expect((await administrator.get(`/products/${other.id}`)).body).toEqual(other);
});

const noChanges = "Send name, sku or unit as text in a JSON body";

test.each([
  ["no body", undefined, noChanges],
  ["none of the three fields", { stock: 5 }, noChanges],
  ["a Name that is not text", { name: 50, sku: "new" }, noChanges],
  ["a SKU that is not text", { name: "New", sku: null }, noChanges],
  ["a Unit that is not text", { name: "New", unit: 1 }, noChanges],
  ["a Name of only spaces", { name: "   ", sku: "new" }, nameRule],
  ["an invalid SKU", { name: "New", sku: "nail 50" }, skuRule],
  ["an unknown Unit", { name: "New", unit: "box" }, unitRule],
])("changing a Product with %s returns 400 and changes nothing", async (_case, body, explanation) => {
  const administrator = await signInAsAdministrator();
  const product = (await administrator.post("/products").send(nails)).body;

  const response = await administrator.patch(`/products/${product.id}`).send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: explanation });
  expect((await administrator.get(`/products/${product.id}`)).body).toEqual(product);
});

test.each(["cable", "CABLE", "Cable"])(
  "changing a SKU to %s, taken by another Product, returns 409 and changes nothing",
  async (sku) => {
    const administrator = await signInAsAdministrator();
    const product = (await administrator.post("/products").send(nails)).body;
    await administrator.post("/products").send({ name: "Cable", sku: "cable", unit: "metre" });
    const before = (await administrator.get("/products")).body;

    const response = await administrator
      .patch(`/products/${product.id}`)
      .send({ name: "New", sku, unit: "piece" });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: "This SKU is already taken" });
    expect((await administrator.get("/products")).body).toEqual(before);
  },
);

test("a Product can be sent the SKU it already has, in another letter case", async () => {
  const administrator = await signInAsAdministrator();
  const product = (await administrator.post("/products").send(nails)).body;

  const response = await administrator
    .patch(`/products/${product.id}`)
    .send({ name: "New", sku: "Nail-50" });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ ...product, name: "New" });
});

/** Adds a Product whose Movements add up to zero Stock. */
async function addProductWithMovements(administrator: Client) {
  const product = (await administrator.post("/products").send(nails)).body;
  for (const type of ["receipts", "withdrawals"]) {
    const response = await administrator
      .post(`/products/${product.id}/${type}`)
      .send({ quantity: 5 });
    expect(response.status).toBe(201);
  }
  return product;
}

test("changing the Unit of a Product with Movements returns 409 and changes nothing", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProductWithMovements(administrator);

  const response = await administrator
    .patch(`/products/${product.id}`)
    .send({ name: "New", sku: "new", unit: "piece" });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({
    error: "The unit cannot be changed, because the product has movements",
  });
  expect((await administrator.get(`/products/${product.id}`)).body).toEqual(product);
});

test("the Name and SKU of a Product with Movements change, also when its current Unit is sent", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProductWithMovements(administrator);
  await administrator.post(`/products/${product.id}/receipts`).send({ quantity: 40 });

  const response = await administrator
    .patch(`/products/${product.id}`)
    .send({ name: "New", sku: "new", unit: "kilogram" });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ ...product, name: "New", sku: "NEW", stock: 40 });
});

test.each(["999", "abc"])("changing Product %s, which does not exist, returns 404", async (id) => {
  const administrator = await signInAsAdministrator();

  const response = await administrator.patch(`/products/${id}`).send({ name: "New" });

  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: "Product not found" });
});

test("a deleted Product disappears, and its SKU can be used again with a different id", async () => {
  const administrator = await signInAsAdministrator();
  const other = (await administrator.post("/products").send({ ...nails, sku: "other" })).body;
  const product = (await administrator.post("/products").send(nails)).body;

  const response = await administrator.delete(`/products/${product.id}`);

  expect(response.status).toBe(204);
  expect((await administrator.get(`/products/${product.id}`)).status).toBe(404);
  expect((await administrator.get("/products")).body).toEqual([other]);

  const added = await administrator.post("/products").send(nails);
  expect(added.status).toBe(201);
  expect(added.body.sku).toBe("NAIL-50");
  expect(added.body.id).not.toBe(product.id);
});

test("deleting a Product with Movements returns 409 and keeps it and its history", async () => {
  const administrator = await signInAsAdministrator();
  const product = await addProductWithMovements(administrator);
  const history = (await administrator.get(`/products/${product.id}/movements`)).body;

  const response = await administrator.delete(`/products/${product.id}`);

  expect(response.status).toBe(409);
  expect(response.body).toEqual({
    error: "The product cannot be deleted, because it has movements",
  });
  expect((await administrator.get(`/products/${product.id}`)).body).toEqual(product);
  expect((await administrator.get(`/products/${product.id}/movements`)).body).toEqual(history);
});

test.each(["999", "abc"])("deleting Product %s, which does not exist, returns 404", async (id) => {
  const administrator = await signInAsAdministrator();

  const response = await administrator.delete(`/products/${id}`);

  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: "Product not found" });
});

test("a Storekeeper changing or deleting a Product gets 403, and it stays as it was", async () => {
  const administrator = await signInAsAdministrator();
  const storekeeper = await signInAsStorekeeper();
  const product = (await administrator.post("/products").send(nails)).body;

  const responses = [
    await storekeeper.patch(`/products/${product.id}`).send({ name: "New" }),
    // Neither the body nor the Product is looked at.
    await storekeeper.patch(`/products/${product.id}`).type("json").send("{"),
    await storekeeper.patch("/products/999").send({ name: "New" }),
    await storekeeper.delete(`/products/${product.id}`),
    await storekeeper.delete("/products/999"),
  ];

  for (const response of responses) {
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: "Only an Administrator can do this" });
  }
  expect((await storekeeper.get(`/products/${product.id}`)).body).toEqual(product);
});
