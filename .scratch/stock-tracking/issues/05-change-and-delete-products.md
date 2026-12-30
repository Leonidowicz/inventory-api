# 05: Change and delete Products

**What to build:** An Administrator changes a Product's Name, SKU or Unit and deletes a Product added by mistake. Once a Product has Movements, its Unit cannot change and it cannot be deleted.

**Blocked by:** 02 (Record Receipts and see the history)

**Status:** ready-for-agent

- [ ] `PATCH /products/:id` changes only the fields sent and returns `200` and the Product with its current Stock
- [ ] Name and SKU can change even when the Product has Movements
- [ ] A Unit change returns `409` when the Product has Movements; sending the Unit it already has is allowed
- [ ] The rules for adding a Product apply; a body with none of the three fields returns `400`; a SKU taken by another Product returns `409` in any letter case
- [ ] When any part of a change is refused, nothing is changed
- [ ] `DELETE /products/:id` returns `204` for a Product without Movements, and the Product disappears from the list
- [ ] Deleting a Product with Movements returns `409` and keeps the Product and its history
- [ ] The SKU of a deleted Product can be used again, and the new Product gets a different id
- [ ] The check for Movements and the change or deletion are one operation
- [ ] A Storekeeper gets `403`; without a Session both endpoints return `401`; a Product that does not exist returns `404`
- [ ] The README describes the new endpoints

## Check with a real request

As an Administrator, with Product 1 counted in kilograms that has Movements, and Product 2 without any:

1. `PATCH /products/1` with `{ "name": "Nails 50 mm, zinc" }` → `200` and the new Name
2. `PATCH /products/1` with `{ "unit": "piece" }` → `409`
3. `DELETE /products/1` → `409`
4. `DELETE /products/2` → `204`, then `GET /products/2` → `404`
