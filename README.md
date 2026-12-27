# Inventory API

Inventory management API for a small shop. So far it is a skeleton with a single endpoint, `GET /health`.

Stack: TypeScript, Express, Drizzle, SQLite.

## Getting started

Requires Node.js 24 or newer.

```
npm install
npm run dev
```

Then open <http://localhost:3000/health>. The response is:

- `200` and `{ "status": "ok" }` when the database works;
- `503` and `{ "status": "error" }` when it does not. The details are in the server console.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the server and restart it on code changes |
| `npm run build` | Compile to JavaScript in `dist/` |
| `npm start` | Run the compiled server (build first) |
| `npm test` | Run the tests |
| `npm run typecheck` | Check types without building |
| `npm run db:generate` | Create a migration from changes in `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to the database |

There are no tables yet, so the `db:*` commands become useful once the first table is added.

## Settings

Set these as environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `DATABASE_PATH` | `data/inventory.db` | Database file; its folder is created on server start |
