# 02: Record Receipts and see the history

**What to build:** Any signed-in Worker records a Receipt for a Product. Its Stock grows, and the history shows what was recorded, when, by whom, and the Stock after it.

**Blocked by:** 01 (Add and list Products)

**Status:** ready-for-agent

- [ ] `POST /products/:id/receipts` returns `201` and the Movement with all fields from the spec, including `recordedBy` and `stockAfter`
- [ ] `GET /products/:id/movements` returns all Movements of that Product only, newest first, each with the right `stockAfter`; for a Product without Movements it returns an empty list
- [ ] `GET /products` and `GET /products/:id` show Stock calculated from Movements
- [ ] The quantity is a whole number from 1 to 1,000,000; anything else returns `400` and records nothing
- [ ] The comment is optional, at most 500 characters; a missing, `null` or empty one is returned as `null`
- [ ] A time or a Worker sent in the body is ignored
- [ ] Movements of a Deactivated Worker still show their id and Name
- [ ] Both roles can record Receipts and see the history; without a Session both endpoints return `401`
- [ ] A Product that does not exist returns `404` on both endpoints
- [ ] The README describes the new endpoints

## Check with a real request

As a Storekeeper, for a Product without Movements:

1. `POST /products/1/receipts` with `{ "quantity": 50, "comment": "First delivery" }` → `201`, `"type": "receipt"`, `"stockAfter": 50`
2. `GET /products/1/movements` → `200`, one Movement with the Storekeeper in `recordedBy`
3. `GET /products/1` → `200`, `"stock": 50`
