# Worker authentication

Status: ready-for-agent

Terms such as Worker, Administrator and Session are defined in `GLOSSARY.md`.

## Problem Statement

The shop needs its API to know who is making a request. Today anyone who can reach the API can call it, so no warehouse data can safely be added. There is no way to give a Worker access, take it away when they leave, or reserve management of Workers for Administrators.

The repository is public, so the first Administrator's password must be set without appearing in code or git.

There is also a known defect: `npm run db:migrate` fails when the database folder does not exist yet. It starts to matter with the first table, which this feature adds.

## Solution

Without authentication, only `GET /health` and login (`POST /login`) are available. There is no self-registration: only an Administrator adds Workers. Every other endpoint, including any added later, requires authentication by default.

A Worker signs in with a Login and password. The server creates a Session in the database and puts its token in a cookie. The Session lasts seven days and is not extended by activity. Logging out deletes it, and the token stops working immediately. A Worker has at most one Session, so a new sign-in ends the previous one.

A terminal command creates the first Administrator and asks for the password without showing it. Administrators then add Workers, list them, set new passwords, and deactivate or reactivate Workers.

## User Stories

### Signing in and out

1. As a Worker, I want to sign in with my Login and password, so that the API knows who I am.
2. As a Worker, I want letter case in my Login to be ignored, so that typing `Olena` instead of `olena` does not stop me.
3. As a Worker, I want to stay signed in for seven days, so that I do not enter my password every day.
4. As a Worker, I want my Session to end after seven days even if I am active, so that access does not last forever.
5. As a Worker, I want signing in on a new device to end my previous Session, so that I am never left signed in somewhere I forgot about.
6. As a Worker, I want a failed sign-in to leave my current Session alone, so that somebody guessing my password does not sign me out.
7. As a Worker, I want to log out, so that nobody can continue working under my name.
8. As a Worker, I want my token to stop working immediately after logout, so that a copy of it is useless.
9. As a Worker, I want to see my own Name, Login and role, so that I can check who I am signed in as.
10. As a developer of the future web page, I want to ask who is signed in, so that the page can show the right content.

### Protecting the API

11. As a shop owner, I want everything except the health check and login to require authentication, so that strangers cannot use the API.
12. As a developer, I want new endpoints to require authentication by default, so that forgetting to protect one does not expose data.
13. As a shop owner, I want no self-registration, so that only people chosen by an Administrator get access.
14. As a shop owner, I want every failed sign-in to get the same answer, so that strangers cannot learn which Logins exist or are deactivated.
15. As a stranger without a Session, I want to be told to sign in, whatever address I request, so that I know what to do but not which addresses exist.
16. As a Storekeeper, I want a clear refusal when I try to manage Workers, so that I know I lack the right rather than think something is broken.
17. As a monitoring tool, I want the health check to work without signing in, so that I can tell whether the API is running.

### Managing Workers

18. As an Administrator, I want to add a Worker with a Name, Login, role and initial password, so that they can start working.
19. As an Administrator, I want to add both Storekeepers and other Administrators, so that the shop does not depend on one person.
20. As an Administrator, I want to be told when a Login is already taken, so that I can choose another.
21. As an Administrator, I want different Workers to be able to share a Name, so that namesakes can both be added.
22. As an Administrator, I want to be told what is wrong with the data I entered, so that I can correct it.
23. As an Administrator, I want to list all Workers, including Deactivated Workers, so that I can find the one I need.
24. As an Administrator, I want to set a new password for a Worker, so that someone who forgot theirs can sign in again.
25. As an Administrator, I want setting a new password to end that Worker's Session, so that whoever knew the old password loses access.
26. As an Administrator, I want to set my own new password in the same way, so that I can replace it when needed.
27. As an Administrator, I want to deactivate a Worker who has left, so that they lose access immediately.
28. As an Administrator, I want a Deactivated Worker's record to be kept, so that later features can still show who did what.
29. As an Administrator, I want a Deactivated Worker's Login to stay taken, so that two people are never confused in the history.
30. As an Administrator, I want to reactivate a Worker, so that I can undo a mistake or welcome someone back.
31. As an Administrator, I want to set a Deactivated Worker's password before reactivating them, so that their old password never works again.
32. As an Administrator, I want to be able to deactivate myself while another active Administrator exists, so that I can hand over my duties.
33. As a shop owner, I want deactivating the last active Administrator to be refused, so that the shop is never left without one.
34. As an Administrator, I want repeating a deactivation or activation to be harmless, so that a double click causes no error.
35. As a Worker, I want passwords and their hashes never to be returned by the API, so that nobody can read them, not even an Administrator.

### Setup and operation

36. As the person setting up the API, I want to create the first Administrator from the terminal, so that someone can sign in and add the others.
37. As the person setting up the API, I want the password to be hidden while I type it, so that it does not end up on screen, in terminal history, in code or in git.
38. As the person setting up the API, I want to enter the password twice, so that a typing mistake does not lock me out.
39. As the person running the API, I want the command to work when an Administrator already exists, so that I can regain access if the only one forgot their password.
40. As the person setting up the API, I want `npm run db:migrate` to create the database folder, so that setup works on a fresh copy of the project.
41. As the person running the API, I want to apply migrations myself, so that the database structure changes only when I decide.
42. As the person running the API, I want the server and the Administrator command to tell me when migrations are missing and which command to run, so that a forgotten step is easy to fix.

## Implementation Decisions

### Data

- There are two tables: Workers and Sessions.
- A Worker has an id, Name, Login, role, password hash and an active/deactivated state. The Login is stored in lowercase and is unique across all Workers, including Deactivated Workers.
- A Session belongs to one Worker and stores a hash of its token and its expiry time. The database itself enforces at most one Session per Worker.
- An expired Session is treated as absent. No cleanup job is needed, because each Worker has at most one Session row.

### Input rules

- **Name:** required, 1 to 100 characters after removing spaces from both ends. Need not be unique.
- **Login:** 3 to 32 characters: Latin letters, digits, dot, hyphen and underscore. It cannot be changed later.
- **Password:** 6 to 128 characters, with no other requirements. It is used exactly as entered, including spaces.
- **Role:** Administrator or Storekeeper.
- The API and the Administrator command share the same rules. The length and character rules apply when a Worker is added or a password is set. Sign-in only requires that Login and password are present as text, so that any wrong value gets the usual sign-in failure.

### Passwords and tokens

- Passwords are hashed with Node's built-in `scrypt` and a random salt for each password. No new library is added. Hashing must not block other requests.
- Session tokens are long and cryptographically random. Only a hash of the token is stored, so a stolen database contains no usable tokens.
- When the Login is unknown, sign-in still does comparable password-hashing work, so that response time does not reveal which Logins exist.
- Passwords, tokens and their hashes are never logged or returned in response bodies.

### Cookie

- The token is sent only in a cookie that JavaScript cannot read (`HttpOnly`), that is not sent with requests from other sites (`SameSite=Strict`), and that expires together with the Session.
- With `NODE_ENV=production`, the cookie is sent only over HTTPS (`Secure`). Local development does not need this setting.
- Logout also clears the cookie.

### Access control

- Authentication is applied once for the whole application, after the two public endpoints and before everything else. A new endpoint is therefore protected without any extra step.
- Authentication runs before request bodies are read and before unknown addresses are reported.
- Managing Workers additionally requires the Administrator role.

### API contract

| Request | Purpose | Who | Success |
| --- | --- | --- | --- |
| `GET /health` | Check that the API works | Everyone | `200`, unchanged |
| `POST /login` | Sign in with `login` and `password` | Everyone | `200`, own data, and the cookie |
| `POST /logout` | End the current Session | Any signed-in Worker | `204` |
| `GET /me` | Show own data | Any signed-in Worker | `200`, own data |
| `GET /workers` | List all Workers | Administrator | `200`, list |
| `POST /workers` | Add a Worker with `name`, `login`, `role` and `password` | Administrator | `201`, the new Worker |
| `PUT /workers/:id/password` | Set a new `password` | Administrator | `204` |
| `POST /workers/:id/deactivate` | Withdraw access | Administrator | `204` |
| `POST /workers/:id/activate` | Restore access | Administrator | `204` |

- Own data consists of id, Name, Login and role. For Administrators, Worker data also includes whether the Worker is active.
- Requests and responses use JSON. Errors have the form `{ "error": "<explanation in English>" }`; the existing health response keeps its own form.

| Status | When |
| --- | --- |
| `400` | The data is invalid; the explanation says what to correct |
| `401` | Sign-in failed, or there is no valid Session. Without a Session this applies to every address except the two public endpoints, even one that does not exist |
| `403` | A Storekeeper requests something reserved for Administrators |
| `404` | A signed-in Worker requests an unknown address, or an Administrator refers to a Worker that does not exist |
| `409` | The Login is taken, or the action would deactivate the last active Administrator |

- An unknown Login, a wrong password and a Deactivated Worker all produce an identical sign-in response.

### Behaviour of actions

- A successful sign-in replaces the Worker's previous Session as a single operation. A failed sign-in changes nothing.
- Because password checking takes time, the Worker's state is checked again when the Session is created. A sign-in that overlaps with deactivation or a password change must not leave a valid Session behind.
- Setting a password or deactivating a Worker deletes their Session in the same operation. This includes an Administrator acting on themselves.
- Setting a password for a Deactivated Worker is allowed and does not reactivate them.
- A reactivated Worker signs in with their existing password unless a new one was set. Reactivation does not create a Session.
- Checking for the last active Administrator and deactivating are one operation.
- Deactivating a Deactivated Worker or activating an Active Worker succeeds and changes nothing.

### Terminal commands and startup

- `npm run admin:create` asks for the Name, Login and password, then the password again. It creates an active Administrator, whether or not one already exists.
- The command hides the password while it is typed. It never accepts the password as a command-line argument or environment variable.
- If the data is invalid, the passwords differ or the Login is taken, the command explains why, creates nothing and exits with an error.
- When its input is not an interactive terminal, the command reads the same answers line by line. This exists for automated tests.
- `npm run db:migrate` creates the folder of the configured database path if it is missing, then applies migrations.
- The server never applies migrations. If any are missing, the server and `admin:create` stop with a message naming `npm run db:migrate`.
- The first migration is committed to git together with the tables.

### Documentation

- The README describes first-time setup (migrate, create the first Administrator, start), the new command and the endpoints. It states that `NODE_ENV=production` and HTTPS are mandatory before the API is exposed to the internet, and that password-guessing protection must be added first.

## Testing Decisions

A good test checks what a caller can observe: the response, the cookie, the exit code, the message, and whether a later request works. It does not check internal functions, table contents or which hashing function was called, so the code can be reorganised without rewriting tests.

The feature is tested at two seams:

1. **HTTP seam (existing, primary).** Tests send requests to the application returned by `createApp`, with an in-memory database that has the real migrations applied. This covers sign-in, Sessions, cookies, access control and management of Workers. Prior art: the health endpoint tests, which use Vitest, Supertest and an in-memory database.
2. **Command seam (new).** Tests run the real `npm` commands and the server as separate processes, with `DATABASE_PATH` pointing to a temporary folder. They check the exit code, the output and the resulting behaviour. This seam is needed because the commands and startup cannot be reached over HTTP. There is no prior art for it in the repository.

What the HTTP seam must cover in particular:

- Without a Session, protected and unknown addresses both return `401`, while the health check and login remain available.
- A route added to the application without any protection of its own returns `401` without a Session.
- A Session works just before seven days and stops at seven days, even if used in between. Tests control the clock instead of waiting.
- An old token stops working after logout, a new sign-in, a password change and deactivation.
- The three kinds of failed sign-in produce identical responses.
- A Storekeeper gets `403` on every endpoint for managing Workers.
- The last active Administrator cannot be deactivated, including by themselves.
- The cookie has the required attributes, and `Secure` appears only in production mode.
- No response contains a password or password hash.

What the command seam must cover in particular:

- `db:migrate` succeeds when the database folder does not exist.
- The server and `admin:create` refuse to work without migrations and name the command to run.
- An Administrator created by `admin:create` can sign in, and the command also works when an Administrator already exists.
- Mismatched passwords, invalid data and a taken Login create nothing and return an error exit code.
- The password never appears in the command's output.

Hiding the password while it is typed needs an interactive terminal, so it is checked by hand.

## Out of Scope

- **Password-guessing protection.** Deferred while the API runs only on the owner's computer; it must be added before the API is exposed to the internet. Initial idea:
  - after 5 failed attempts, show a warning and temporarily block the IP address;
  - after 5 more attempts from another address, block the Login until an Administrator sets a new password;
  - work out how to avoid locking out the only Administrator, or all Workers who share one IP address.
- **Changing one's own password.** Only Administrators set passwords.
- **Changing a Worker's role.** For now, the person can be added again with another Login and the required role.
- **Rights to goods.** The difference between Administrators and Storekeepers there will be decided in the "Warehouse" feature.
- Self-registration, invitation links and password recovery by email.
- Changing a Worker's Name or Login, and deleting Workers.
- Several simultaneous Sessions for one Worker, and extending a Session.
- The web page itself, and access from pages on other domains.

## Further Notes

- The API currently runs only on the owner's computer. The expected future setup is a web page on the same domain as the API, served over HTTPS.
- An Administrator knows the passwords they set but can never view existing ones. This is an accepted consequence of leaving out changing one's own password.
- If the only Administrator forgets their password, `npm run admin:create` can create another Administrator, who can then set a new password for the first. This adds no new risk, because anyone able to run the command already has access to the database file.
