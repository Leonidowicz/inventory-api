# 01: Add and list Products

**What to build:** An Administrator adds a Product with a Name, a SKU and a Unit. Any signed-in Worker sees all Products and any single Product. Stock is always 0, because there are no Movements yet.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] First, without changing behaviour, what Products will share with Workers is made reusable: the Name rule, reading an id from the address, and signing in within tests. Existing tests pass
- [x] `POST /products` returns `201` and the Product with `id`, `name`, `sku`, `unit` and `stock` 0
- [x] `GET /products` returns all Products ordered by SKU; `GET /products/:id` returns one
- [x] The Name, SKU and Unit rules from the spec are enforced; a violation returns `400` and adds nothing
- [x] The SKU is returned in uppercase; a taken SKU returns `409` in any letter case
- [x] Two Products may have the same Name
- [x] The id of a deleted Product will never be given to another one (the table is set up for this now; ticket 05 tests it)
- [x] Both roles can read; a Storekeeper adding a Product gets `403`; without a Session every new endpoint returns `401`
- [x] A Product that does not exist returns `404`
- [x] The README describes the new endpoints

## Check with a real request

As an Administrator:

1. `POST /products` with `{ "name": "Nails 50 mm", "sku": "nail-50", "unit": "kilogram" }` → `201`, `"sku": "NAIL-50"`, `"stock": 0`
2. The same request again → `409`
3. `GET /products` → `200`, the list contains `NAIL-50`
