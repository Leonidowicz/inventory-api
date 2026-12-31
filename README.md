# Inventory API

Inventory management API for a small shop. So far Workers can sign in, see their own data, see Products with their Stock and history, record Receipts and Withdrawals and log out, and Administrators can also record Corrections, add, change and delete Products, add and list Workers, set their passwords, and deactivate or activate them.

Stack: TypeScript, Express, Drizzle, SQLite.

## Getting started

Requires Node.js 24 or newer.

```
npm install
npm run db:migrate
npm run admin:create
npm run dev
```

- `db:migrate` creates the database and its tables. Run it again whenever new migrations appear: without them the server does not start.
- `admin:create` asks for the Name, Login and password of the first Administrator. The password is not shown while you type it.
- `dev` starts the server at <http://localhost:3000>.

> [!WARNING]
> The API is not ready to be exposed to the internet. Before that, `NODE_ENV=production` and HTTPS are required, and protection against password guessing must be added.

## Endpoints

Every endpoint except `GET /health` and `POST /login` requires a Session. Without one, any address returns `401`.

| Request | What it does | Responses |
| --- | --- | --- |
| `GET /health` | Check that the API works | `200` and `{ "status": "ok" }`, or `503` and `{ "status": "error" }` when the database does not work; the details are in the server console |
| `POST /login` | Sign in with `login` and `password` in a JSON body | `200`, your own data and the Session cookie; `400` when something is missing; `401` when the Login or password is wrong or the Worker is deactivated |
| `POST /logout` | End your Session | `204`, and the Session cookie is cleared |
| `GET /me` | Show who is signed in | `200` and your own data |
| `GET /workers` | List all Workers. Administrators only | `200` and a list of Workers; `403` for a Storekeeper |
| `POST /workers` | Add a Worker with `name`, `login`, `role` (`administrator` or `storekeeper`) and an initial `password` in a JSON body. Administrators only | `201` and the new Worker; `400` when the data is invalid; `403` for a Storekeeper; `409` when the Login is taken |
| `PUT /workers/:id/password` | Set a new `password` in a JSON body for any Worker, including yourself. Administrators only | `204`, and the Worker's Session ends; `400` when the password is missing or invalid; `403` for a Storekeeper; `404` when there is no such Worker |
| `POST /workers/:id/deactivate` | Withdraw the access of any Worker, including yourself; their record and Login are kept. Administrators only | `204`, and the Worker's Session ends; `403` for a Storekeeper; `404` when there is no such Worker; `409` for the last active Administrator |
| `POST /workers/:id/activate` | Let a Deactivated Worker sign in again with their existing password. Administrators only | `204`; `403` for a Storekeeper; `404` when there is no such Worker |
| `GET /products` | List all Products, ordered by SKU | `200` and a list of Products |
| `GET /products/:id` | Show one Product | `200` and the Product; `404` when there is no such Product |
| `POST /products` | Add a Product with `name`, `sku` and `unit` (`piece`, `kilogram`, `litre` or `metre`) in a JSON body. Administrators only | `201` and the new Product; `400` when the data is invalid; `403` for a Storekeeper; `409` when the SKU is taken |
| `PATCH /products/:id` | Change any of `name`, `sku` and `unit` of a Product in a JSON body, under the same rules as for adding one; the fields not sent stay as they are. Administrators only | `200` and the changed Product; `400` when the data is invalid or none of the three is sent; `403` for a Storekeeper; `404` when there is no such Product; `409` when the SKU is taken by another Product, or the Unit would change but the Product has Movements |
| `DELETE /products/:id` | Delete a Product added by mistake. Administrators only | `204`; `403` for a Storekeeper; `404` when there is no such Product; `409` when the Product has Movements |
| `GET /products/:id/movements` | Show the history of a Product: all its Movements, newest first | `200` and a list of Movements; `404` when there is no such Product |
| `POST /products/:id/receipts` | Record a Receipt with `quantity` (a whole number from 1 to 1,000,000) and an optional `comment` (at most 500 characters) in a JSON body | `201` and the new Movement; `400` when the data is invalid; `404` when there is no such Product |
| `POST /products/:id/withdrawals` | Record a Withdrawal with `quantity` and an optional `comment` in a JSON body, under the same rules as for a Receipt | `201` and the new Movement; `400` when the data is invalid; `404` when there is no such Product; `409` when there is not enough Stock, with the available quantity |
| `POST /products/:id/corrections` | Record a Correction with `quantity` (a whole number from -1,000,000 to 1,000,000, except 0; negative to lower Stock) and a required `comment` (1 to 500 characters) in a JSON body. Administrators only | `201` and the new Movement; `400` when the data is invalid; `403` for a Storekeeper; `404` when there is no such Product; `409` when there is not enough Stock, with the available quantity |

Your own data looks like this:

```json
{ "id": 1, "name": "Olena Koval", "login": "olena", "role": "administrator" }
```

For Administrators, a Worker also shows whether they are active:

```json
{ "id": 2, "name": "Taras Bondar", "login": "taras", "role": "storekeeper", "active": true }
```

A new Worker is active and can sign in straight away.

A Product looks like this:

```json
{ "id": 1, "name": "Nails 50 mm", "sku": "NAIL-50", "unit": "kilogram", "stock": 50 }
```

The SKU is always returned in uppercase, and its letter case does not matter when checking whether it is taken. Different Products may have the same Name. Stock is calculated from the Product's Movements, so a new Product has zero Stock. Stock is never negative: a Withdrawal or a Correction that would take it below zero is refused with a message such as `Not enough stock: 40 available`, and nothing is recorded.

Once a Product has Movements, its Unit cannot change and it cannot be deleted; its Name and SKU can still change. When any part of a change is refused, nothing is changed. The SKU of a deleted Product can be used again, but its id is never given to another Product.

A Movement looks like this:

```json
{
  "id": 1,
  "type": "receipt",
  "quantity": 50,
  "comment": "First delivery",
  "recordedAt": "2026-12-30T09:15:00.000Z",
  "recordedBy": { "id": 2, "name": "Taras Bondar" },
  "stockAfter": 50
}
```

`type` is `receipt`, `withdrawal` or `correction`. `quantity` is positive for a Receipt and a Withdrawal, although a Withdrawal lowers Stock; for a Correction it has a sign: negative when Stock goes down. `stockAfter` is the Stock right after that Movement. Without a comment, `comment` is `null`. The server sets the time and the Worker itself and ignores them in the body. A Movement cannot be changed or deleted, so a wrong one is made up for with a Correction. A Movement keeps showing its Worker even after they are deactivated.

The Session cookie works for seven days. Signing in again ends the previous Session, and logging out, getting a new password or being deactivated ends the current one immediately.

Errors look like this: `{ "error": "Wrong login or password" }`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the server and restart it on code changes |
| `npm run build` | Compile to JavaScript in `dist/` |
| `npm start` | Run the compiled server (build first) |
| `npm test` | Run the tests |
| `npm run typecheck` | Check types without building |
| `npm run db:generate` | Create a migration from changes in `src/db/schema.ts` |
| `npm run db:migrate` | Create the database if needed and apply migrations to it |
| `npm run admin:create` | Create an Administrator; also helps when the only one forgot their password |

## Settings

Set these as environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `DATABASE_PATH` | `data/inventory.db` | Database file; `npm run db:migrate` creates it together with its folder |
| `NODE_ENV` | not set | Set to `production` to send the Session cookie only over HTTPS |
