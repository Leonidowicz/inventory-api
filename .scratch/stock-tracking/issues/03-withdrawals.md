# 03: Record Withdrawals

**What to build:** Any signed-in Worker records a Withdrawal, and Stock goes down. A Withdrawal larger than the Stock is refused with the available quantity.

**Blocked by:** 02 (Record Receipts and see the history)

**Status:** ready-for-agent

- [ ] `POST /products/:id/withdrawals` returns `201` and the Movement with a positive `quantity` and the right `stockAfter`
- [ ] The Withdrawal appears in the history and lowers Stock
- [ ] Withdrawing exactly all of the Stock works and leaves 0
- [ ] Withdrawing more than the Stock returns `409` with a message such as `Not enough stock: 40 available` and records nothing
- [ ] Checking the Stock and saving the Movement are one operation: of several Withdrawals sent at once, only those the Stock is enough for succeed
- [ ] Quantity and comment follow the same rules as for a Receipt
- [ ] Both roles can record Withdrawals; without a Session the endpoint returns `401`; a Product that does not exist returns `404`
- [ ] The README describes the new endpoint

## Check with a real request

As a Storekeeper, for a Product with Stock 50:

1. `POST /products/1/withdrawals` with `{ "quantity": 10 }` → `201`, `"stockAfter": 40`
2. `POST /products/1/withdrawals` with `{ "quantity": 41 }` → `409`, `Not enough stock: 40 available`
3. `GET /products/1` → `200`, `"stock": 40`
