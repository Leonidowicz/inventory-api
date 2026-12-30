# 02: Logout

Status: done
Blocked by: 01 (First sign-in)
Spec: `.scratch/worker-authentication/spec.md`

## What to build

A signed-in Worker logs out. Their Session is deleted from the database, and its token stops working immediately, even if somebody kept a copy.

## Acceptance criteria

### Requests to check

- [x] `POST /logout` with a valid cookie → `204`, and the response clears the cookie.
- [x] `GET /me` with the same old cookie after logout → `401`.
- [x] `POST /logout` without a Session, or a second time with the old cookie → `401`.
- [x] `POST /login` after logout → `200`, and `GET /me` with the new cookie → `200`.

### Behaviour, tests and documentation

- [x] Logging out does not affect other Workers' Sessions.
- [x] The behaviour is covered through the HTTP seam.
- [x] The README lists `POST /logout`.
