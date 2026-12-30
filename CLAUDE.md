## Agent skills

### Issue tracker

Issues and specs live as markdown files under `.scratch/<feature>/`, tracked in git. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

After `implement`, a ticket awaits the user's review: report what changed and leave its status as it is. A ticket is done only once the user says the review has passed; agent reviews such as `code-review` do not count. This also applies to tickets built with `implement-spec`.

When the user says the review has passed:

1. Commit all of the ticket's uncommitted changes.
2. Finish the ticket in the tracker it lives in:
   - **Markdown file**: set its status to `done`, commit that change, then push the commits.
   - **GitHub Issues**: push the commits, then close the issue once the push has succeeded.

### Commit messages

Write commit messages in English, in Conventional Commits format. Every commit for a ticket names that ticket:

- **Markdown file**: number and name, taken from the filename, e.g. `feat: add user registration (01-register)`.
- **GitHub Issues**: issue number, e.g. `feat: add user registration (#12)`. Use the bare number: keywords such as `Closes #12` can close the issue on push.

### Finished features

A feature is finished when its `.scratch/<feature>/spec.md` says `Status: done`. Set that status once all of the feature's tickets are done.

Do not read the specs and tickets of finished features unless the user explicitly asks for it.

## Working with the user

- Talk to the user in Ukrainian, in simple words. Code, project documents and commit messages stay in English.
- Do not fix `code-review` findings on your own. First show them to the user, with advice on what to fix and what to leave, and wait for their decision.
