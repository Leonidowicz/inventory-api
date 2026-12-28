# 01: First sign-in

Status: done
Blocked by: None (can start immediately)
Spec: `.scratch/worker-authentication/spec.md`

## What to build

On a fresh copy of the project, a person applies migrations, creates the first Administrator in the terminal, starts the server, signs in and sees their own data. Everything except the health check and login now requires a Session, including endpoints added later.

This ticket lays the foundation for the feature: the Worker and Session tables with their first migration, the fix for `npm run db:migrate` failing when the database folder is missing, the check for missing migrations, and `npm run admin:create`.

## Acceptance criteria

### Requests to check

- [x] `GET /health` without a Session → `200` and `{ "status": "ok" }`, as before.
- [x] `GET /me` without a Session → `401`; an address that does not exist → also `401`.
- [x] `POST /login` with the Administrator's Login and password → `200`, their id, Name, Login and role, and a cookie. The Login works in any letter case.
- [x] `GET /me` with that cookie → `200` and the same data.
- [x] `POST /login` with a wrong password and with an unknown Login → `401` with identical responses. An existing Session keeps working.
- [x] `POST /login` without a Login or password, or with invalid JSON → `400` with an explanation.
- [x] A second successful `POST /login`, then `GET /me` with the old cookie → `401`; with the new cookie → `200`.
- [x] A signed-in request to an address that does not exist → `404`.

### Session and protection

- [x] A Session works just before seven days and stops at seven days, even if used in between.
- [x] A route added without any protection of its own returns `401` without a Session.
- [x] The cookie is `HttpOnly` and `SameSite=Strict`, and expires with the Session. It is `Secure` only with `NODE_ENV=production`.
- [x] Passwords are stored only as salted `scrypt` hashes and Session tokens only as hashes. None of them appear in response bodies or logs.
- [x] Sign-in with an unknown Login does comparable password-hashing work to sign-in with a wrong password.
- [x] Errors other than the health response have the form `{ "error": "<explanation in English>" }`.

### Terminal commands and startup

- [x] `npm run db:migrate` succeeds when the database folder does not exist. The first migration is in git.
- [x] `npm run admin:create` asks for the Name, Login and password, then the password again, and creates an active Administrator. It also works when an Administrator already exists.
- [x] The password is not shown while typed (checked by hand) and never appears in the output. The command does not accept it as an argument or environment variable.
- [x] Invalid data, mismatched passwords or a taken Login create nothing, explain the problem and exit with an error. Input rules follow the spec.
- [x] When its input is not an interactive terminal, the command reads the answers line by line.
- [x] Without migrations, the server and `admin:create` stop with a message naming `npm run db:migrate`. The server never applies migrations itself.

### Tests and documentation

- [x] Both seams from the spec are covered: HTTP, and commands run as separate processes with a temporary database folder.
- [x] The README describes first-time setup, the new command, `POST /login` and `GET /me`. It says that `NODE_ENV=production`, HTTPS and password-guessing protection are required before the API is exposed to the internet.
