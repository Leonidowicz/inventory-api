# 03: Add and list Workers

Status: ready-for-agent
Blocked by: 01 (First sign-in)
Spec: `.scratch/worker-authentication/spec.md`

## What to build

An Administrator adds Storekeepers and other Administrators with an initial password, and sees all Workers in a list. New Workers can sign in straight away. A Storekeeper can sign in but cannot manage Workers.

## Acceptance criteria

### Requests to check

- [ ] `POST /workers` by an Administrator with `name`, `login`, `role` and `password` → `201` and the new Worker: id, Name, Login, role and whether they are active. Both roles can be added.
- [ ] `GET /workers` by an Administrator → `200` and all Workers with the same fields, including the new one.
- [ ] `POST /login` as the new Worker → `200`, and `GET /me` shows their data.
- [ ] `POST /workers` with a taken Login, including one that differs only in letter case → `409` with an explanation.
- [ ] `POST /workers` with missing or invalid data, such as a password of 5 characters or an unknown role → `400` with an explanation of what to correct.
- [ ] `GET /workers` and `POST /workers` by a Storekeeper → `403`; without a Session → `401`.

### Behaviour, tests and documentation

- [ ] Names, Logins and passwords follow the spec's input rules, shared with `admin:create`. Two Workers may have the same Name.
- [ ] A new Worker is active.
- [ ] No response contains a password or password hash.
- [ ] The behaviour is covered through the HTTP seam.
- [ ] The README lists both endpoints and who may use them.
