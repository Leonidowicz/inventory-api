# 02: Logout

Status: ready-for-agent
Blocked by: 01 (First sign-in)
Spec: `.scratch/worker-authentication/spec.md`

## What to build

A signed-in Worker logs out. Their Session is deleted from the database, and its token stops working immediately, even if somebody kept a copy.

## Acceptance criteria

### Requests to check

- [ ] `POST /logout` with a valid cookie → `204`, and the response clears the cookie.
- [ ] `GET /me` with the same old cookie after logout → `401`.
- [ ] `POST /logout` without a Session, or a second time with the old cookie → `401`.
- [ ] `POST /login` after logout → `200`, and `GET /me` with the new cookie → `200`.

### Behaviour, tests and documentation

- [ ] Logging out does not affect other Workers' Sessions.
- [ ] The behaviour is covered through the HTTP seam.
- [ ] The README lists `POST /logout`.
