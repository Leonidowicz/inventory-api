# 04: Set a Worker's password

Status: done
Blocked by: 03 (Add and list Workers)
Spec: `.scratch/worker-authentication/spec.md`

## What to build

An Administrator sets a new password for any Worker, including themselves, for example when the old one is forgotten. The Worker's Session ends immediately, and only the new password works from then on.

## Acceptance criteria

### Requests to check

- [x] `PUT /workers/:id/password` by an Administrator with a new `password` → `204`.
- [x] `GET /me` with the Worker's old cookie → `401`.
- [x] `POST /login` as that Worker with the old password → `401`; with the new one → `200`.
- [x] `PUT /workers/:id/password` by an Administrator for themselves → `204`, and their own old cookie then gets `401`.
- [x] `PUT /workers/:id/password` with a missing or invalid password → `400` with an explanation, and the old password and Session keep working.
- [x] `PUT /workers/:id/password` for a Worker that does not exist → `404`.
- [x] `PUT /workers/:id/password` by a Storekeeper, even for themselves → `403`; without a Session → `401`.

### Behaviour, tests and documentation

- [x] The password change and the deletion of the Session are one operation. Other Workers' Sessions are not affected.
- [x] A sign-in with the old password that overlaps with the change leaves no valid Session behind.
- [x] The behaviour is covered through the HTTP seam.
- [x] The database setup repeated in `tests/authentication.test.ts` and `tests/workers.test.ts` is moved to a shared test file (agreed in the review of 03).
- [x] The README lists the endpoint and who may use it.
