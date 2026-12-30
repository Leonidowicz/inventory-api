# Stock tracking

Status: ready-for-agent

## Problem Statement

The API knows who works in the warehouse, but nothing about what is kept there. Workers cannot look up which Products the shop has or how much of each is left. When goods arrive or leave, there is nowhere to record it, so nobody can tell later what happened to a Product, when, and who recorded it.

## Solution

The Stock of a Product can never be negative: a Withdrawal or a Correction that would take it below zero is refused and changes nothing.

Administrators keep a list of Products, each with a Name, a SKU and a Unit. Any signed-in Worker sees all Products with their current Stock and the full history of Movements of any Product. Goods come in through Receipts and go out through Withdrawals, which any signed-in Worker can record. Each Movement shows who recorded it and when.

A Movement can never be changed or deleted. When a Movement was wrong, or counting the goods shows a different quantity, an Administrator records a Correction with an explanation.

## User Stories

### Seeing Products and Stock

1. As a Storekeeper, I want to see all Products with their current Stock in one list, so that I know what the warehouse has.
2. As a Storekeeper, I want Products with zero Stock to stay in the list, so that I can see what has run out.
3. As a Storekeeper, I want the list ordered by SKU, so that I can find a Product easily.
4. As a Storekeeper, I want each Product to show its Unit, so that I know what its Stock is counted in.
5. As a Storekeeper, I want to see a single Product with its Stock, so that I can check it before recording a Movement.
6. As an Administrator, I want to see everything a Storekeeper sees, so that I can do warehouse work as well.

### Recording Receipts and Withdrawals

7. As a Storekeeper, I want to record a Receipt, so that arrived goods are added to Stock.
8. As a Storekeeper, I want to record a Withdrawal, so that goods that left are taken off Stock.
9. As a Storekeeper, I want to add an optional comment to a Receipt or a Withdrawal, so that I can note details such as the real date or the reason.
10. As a Storekeeper, I want a Withdrawal larger than the Stock to be refused, so that the records never show less than nothing.
11. As a Storekeeper, I want that refusal to tell me how much is available, so that I can enter a right quantity.
12. As a Storekeeper, I want to withdraw exactly all of the Stock, so that I can record the last goods leaving.
13. As a Storekeeper, I want quantities that are zero, negative, fractional or too large to be refused, so that typing mistakes do not get into the history.
14. As a Storekeeper, I want to see the recorded Movement and the Stock after it straight away, so that I know it was saved correctly.
15. As a Storekeeper, I want two Withdrawals sent at the same moment to be checked one after the other, so that together they cannot take more than there is.
16. As an Administrator, I want to record Receipts and Withdrawals too, so that I can stand in for a Storekeeper.

### History

17. As a Storekeeper, I want to see all Movements of a Product, newest first, so that I can follow what happened to it.
18. As a Storekeeper, I want each Movement to show its type, quantity, comment and time, so that I understand what it recorded.
19. As an Administrator, I want each Movement to show which Worker recorded it, so that I know whom to ask.
20. As an Administrator, I want Movements of a Deactivated Worker to keep showing that Worker, so that the history stays complete after someone leaves.
21. As an Administrator, I want each Movement to show the Stock after it, so that I can find where a mistake happened.
22. As an Administrator, I want Movements to be impossible to change or delete, so that I can trust the history.
23. As an Administrator, I want the system to set the time and the Worker of a Movement itself, so that nobody can record it under another name or date.

### Corrections

24. As an Administrator, I want to record a Correction that raises or lowers Stock, so that I can make up for a mistaken Movement.
25. As an Administrator, I want to record a Correction after counting the goods, so that Stock matches what is really there.
26. As an Administrator, I want every Correction to require a comment, so that its reason is always known.
27. As an Administrator, I want a Correction that would make Stock negative to be refused, so that the rule holds for every Movement.
28. As an Administrator, I want Storekeepers to be unable to record Corrections, so that mismatches always come to my attention.

### Managing Products

29. As an Administrator, I want to add a Product with a Name, a SKU and a Unit, so that its Movements can be recorded.
30. As an Administrator, I want a taken SKU to be refused in any letter case, so that a SKU always means one Product.
31. As an Administrator, I want different Products to be allowed the same Name, so that I am not forced to invent Names.
32. As an Administrator, I want to change the Name or the SKU of a Product at any time, so that I can fix a mistake or follow a new coding scheme.
33. As an Administrator, I want to change the Unit of a Product without Movements, so that I can fix a mistake made while adding it.
34. As an Administrator, I want a change of the Unit to be refused once the Product has Movements, so that recorded quantities keep their meaning.
35. As an Administrator, I want to delete a Product without Movements, so that one added by mistake does not stay in the list.
36. As an Administrator, I want deleting a Product with Movements to be refused, so that history is never lost.
37. As an Administrator, I want to use the SKU of a deleted Product again, so that a mistaken Product does not block it.
38. As an Administrator, I want Storekeepers to be unable to add, change or delete Products, so that the list stays under my control.

### Access and errors

39. As an Administrator, I want Products and Movements to be hidden from anyone who is not signed in, so that warehouse data stays private.
40. As a Worker, I want a clear explanation when a request is refused, so that I know what to correct.

## Implementation Decisions

### Access

- All new endpoints require a Session. As before, only `GET /health` and `POST /login` work without one. The existing check that guards every route placed after it is reused.
- "Any Worker" below means any signed-in Worker, whatever their role.
- The existing Administrator check is applied only to the Administrator endpoints, not to every address under `/products`. It runs before the body is read and before the Product is looked up, so a Storekeeper gets `403` in any case.

### Endpoints

| Request | Who | Success |
| --- | --- | --- |
| `GET /products` | Any Worker | `200` and all Products, ordered by SKU |
| `GET /products/:id` | Any Worker | `200` and the Product |
| `POST /products` | Administrator | `201` and the new Product |
| `PATCH /products/:id` | Administrator | `200` and the changed Product |
| `DELETE /products/:id` | Administrator | `204` |
| `GET /products/:id/movements` | Any Worker | `200` and all Movements of the Product, newest first |
| `POST /products/:id/receipts` | Any Worker | `201` and the new Movement |
| `POST /products/:id/withdrawals` | Any Worker | `201` and the new Movement |
| `POST /products/:id/corrections` | Administrator | `201` and the new Movement |

There are no endpoints to change or delete a Movement.

A Product, including in the list:

```json
{ "id": 1, "name": "Nails 50 mm", "sku": "NAIL-50", "unit": "kilogram", "stock": 40 }
```

A Movement, both in the history and right after recording:

```json
{
  "id": 7,
  "type": "withdrawal",
  "quantity": 10,
  "comment": null,
  "recordedAt": "2026-12-30T09:15:00.000Z",
  "recordedBy": { "id": 2, "name": "Taras Bondar" },
  "stockAfter": 40
}
```

### Product rules

- Name: spaces around it are removed, then 1 to 100 characters, as for a Worker. It does not have to be unique.
- SKU: entered by an Administrator, never generated. 1 to 32 characters: Latin letters, digits, dots, hyphens and underscores. Stored and returned in uppercase; unique regardless of letter case.
- Unit: `piece`, `kilogram`, `litre` or `metre`.
- Adding a Product takes `name`, `sku` and `unit`, all required. A new Product always has zero Stock; an initial quantity is recorded as a Receipt.
- `PATCH` takes any of `name`, `sku` and `unit` and changes only those sent. A body with none of them is refused with `400`. Either all sent changes are saved or none.
- The Unit can change only while the Product has no Movements. Sending the Unit it already has is not a change and is allowed.
- A Product can be deleted only while it has no Movements. Its SKU can then be used again, but its id is never given to another Product, so an outdated request cannot reach the wrong one.

### Movement rules

- A Movement belongs to exactly one Product and is a `receipt`, a `withdrawal` or a `correction`.
- The body takes `quantity`, a JSON number, and `comment`, text.
- For a Receipt or a Withdrawal, `quantity` is a whole number from 1 to 1,000,000. For a Correction it is the difference to apply: a whole number from -1,000,000 to 1,000,000, except 0.
- Quantities are returned as entered: positive for Receipts and Withdrawals, whose direction follows from the type, and signed for Corrections.
- Comment: spaces around it are removed, then at most 500 characters. It is required and must not be empty for a Correction. For the other types it is optional, and a missing, `null` or empty comment is returned as `null`.
- The server sets the time and takes the Worker from the Session. Neither can be sent by the client, and a Movement cannot be backdated.
- A Correction does not refer to another Movement, because a mismatch found by counting has no particular Movement behind it.
- The history shows the id and Name of the Worker, also for a Deactivated Worker.

### Stock

- Stock is calculated from Movements and not stored separately, so it can never disagree with the history. `stockAfter` is the running total up to and including that Movement.
- Movements are ordered by when they were saved, not by their clock time, so a clock change cannot reorder the history.
- Checking the Stock and saving the Movement happen in one transaction that locks the database before the check, as is already done when deactivating a Worker. The checks for Movements before deleting a Product or changing its Unit follow the same rule.

### Schema

- Two new tables, Products and Movements, added by one or more migrations. Existing tables do not change.
- The SKU is unique in the database. A Movement refers to its Product and its Worker, so neither can disappear while the Movement exists.

### Errors

Errors keep the existing format and the existing kinds of user error.

- `400`: the data is missing, has a wrong type or breaks a rule above.
- `401`: no Session. `403`: a Storekeeper uses an Administrator endpoint.
- `404`: there is no such Product, including an id that is not a plain whole number.
- `409`: the data is valid, but the action conflicts with what is stored:
  - a Withdrawal or a Correction would make Stock negative; the message names the current Stock, for example `Not enough stock: 40 available`;
  - the SKU is taken;
  - the Product to delete has Movements;
  - the Unit is to be changed, but the Product has Movements.

A refused request changes nothing.

### Modules

- Products and Movements get their own domain logic and routes, separated in the same way as for Workers.
- The README is updated with the new endpoints, their responses and what the API can now do.

## Testing Decisions

### Seams

There is one seam, and it already exists: **the HTTP API of the whole application**. Tests create the app on a new in-memory database with all migrations applied, sign in as a real Worker and send requests with the Session cookie. No new seam is needed.

Workers may be prepared through the existing function that creates them, as current tests do. Products and Movements are prepared through the API. Tests do not call the new domain functions directly and do not read the new tables.

### What makes a good test

- It checks what a client can observe: the status, the body and what later requests return. It does not depend on how Stock is calculated or how tables are arranged.
- After a refused request it also checks that nothing changed, by reading the Product or its history.

### What to test

- Products: adding, listing in SKU order with zero Stock included, reading one, partial changes, deleting, and using the SKU of a deleted Product again.
- Stock: it follows Receipts, Withdrawals and Corrections; withdrawing exactly everything works; one more than available is refused with the available quantity; a negative Correction obeys the same rule.
- Overlapping Withdrawals: when several are sent at once and Stock is enough for only some, exactly those succeed and Stock does not go below zero.
- History: order, all fields, `stockAfter`, and Movements of a Deactivated Worker.
- Time and Worker sent in the body are ignored.
- Rules for each field at their limits, for example quantities 0, 1, 1,000,000 and 1,000,001, and fractions.
- All `409` cases, including a taken SKU in another letter case, on both adding and changing.
- Access for every new endpoint: `401` without a Session, `403` for a Storekeeper on Administrator endpoints, and success for both roles on the others.
- `404` for a Product that does not exist, on every endpoint with an id.

### Prior art

The existing tests for Workers use the same seam: helpers that sign in as a Worker of a given role, tables of invalid bodies with their expected messages, checks that a refused request changed nothing, and overlapping requests sent together.

## Out of Scope

- Minimum Stock and a mark for reordering.
- Delivery notes that cover several Products at once.
- Archiving Products that are no longer sold. A Product with Movements stays in the list.
- Protection against a request accidentally sent twice. The repeat is visible in the history, and an Administrator makes up for it with a Correction.
- Search, filters and splitting lists into pages.
- Prices, suppliers and several warehouses.
- Reports, and a history of changes to the Product itself.
- Fractional quantities.
- Backdated Movements.

## Further Notes

- Terms are defined in `GLOSSARY.md`. A Withdrawal covers goods leaving for any reason, including a sale, and not only loss or damage.
- After updating, `npm run db:migrate` must be run, otherwise the server does not start.
