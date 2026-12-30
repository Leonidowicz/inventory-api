/** A problem the person using the API or a command can correct. The message is written for them. */
export class UserError extends Error {}

/** The data is valid, but conflicts with what is already stored. */
export class ConflictError extends UserError {}

/** What the request refers to does not exist. */
export class NotFoundError extends UserError {}
