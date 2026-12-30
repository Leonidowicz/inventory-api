# 05: Deactivate and activate Workers

Status: ready-for-agent
Blocked by: 03 (Add and list Workers), 04 (Set a Worker's password)
Spec: `.scratch/worker-authentication/spec.md`

## What to build

An Administrator withdraws a Worker's access, for example when they leave the job, and can restore it later. The Worker's Session ends immediately, while their record and Login are kept. The last active Administrator cannot be deactivated.

## Acceptance criteria

### Requests to check

- [ ] `POST /workers/:id/deactivate` by an Administrator → `204`, then `GET /me` with the Worker's old cookie → `401`.
- [ ] `POST /login` as the Deactivated Worker → `401`, identical to the response for a wrong password.
- [ ] `GET /workers` still shows the Deactivated Worker, marked as not active.
- [ ] `POST /workers` with the Deactivated Worker's Login → `409`.
- [ ] `POST /workers/:id/activate` → `204`, then `POST /login` with the existing password → `200`. The cookie from before deactivation still gets `401`.
- [ ] `PUT /workers/:id/password` for a Deactivated Worker → `204`, but `POST /login` still gets `401` until they are activated. After that only the new password works.
- [ ] `POST /workers/:id/deactivate` for the only active Administrator, including by themselves → `409` with an explanation, and their Session keeps working.
- [ ] `POST /workers/:id/deactivate` by an Administrator for themselves while another active Administrator exists → `204`, and their old cookie then gets `401`.
- [ ] Repeating either action → `204`, and nothing changes.
- [ ] Either action for a Worker that does not exist → `404`; by a Storekeeper → `403`; without a Session → `401`.

### Behaviour, tests and documentation

- [ ] Deactivation, the deletion of the Session and the check for the last active Administrator are one operation.
- [ ] A sign-in that overlaps with deactivation leaves no valid Session behind.
- [ ] The behaviour is covered through the HTTP seam.
- [ ] A test checks that `GET /workers` returns `active: false` for a Deactivated Worker (agreed in the review of 03).
- [ ] The README lists both endpoints and who may use them.
