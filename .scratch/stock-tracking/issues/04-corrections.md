# 04: Record Corrections

**What to build:** An Administrator records a Correction that raises or lowers Stock and explains why. It obeys the same rule: Stock is never negative.

**Blocked by:** 03 (Record Withdrawals), whose Stock check it reuses

**Status:** ready-for-agent

- [ ] `POST /products/:id/corrections` returns `201` and the Movement with the signed `quantity` and the right `stockAfter`
- [ ] Positive and negative Corrections change Stock and appear in the history with their sign
- [ ] The quantity is a whole number from -1,000,000 to 1,000,000, except 0; anything else returns `400` and records nothing
- [ ] The comment is required: a missing, `null` or empty one, or one of only spaces or over 500 characters, returns `400` and records nothing
- [ ] A Correction that would make Stock negative returns `409` with the available quantity and records nothing
- [ ] A Storekeeper gets `403`; without a Session the endpoint returns `401`; a Product that does not exist returns `404`
- [ ] The README describes the new endpoint

## Check with a real request

For a Product with Stock 40:

1. As an Administrator, `POST /products/1/corrections` with `{ "quantity": -5, "comment": "Counted 35 on the shelf" }` → `201`, `"quantity": -5`, `"stockAfter": 35`
2. As an Administrator, the same address with `{ "quantity": -36, "comment": "Too much" }` → `409`, `Not enough stock: 35 available`
3. As a Storekeeper, the first request again → `403`
