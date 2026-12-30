import { UserError } from "./user-error.js";

/** The Name of a Worker or a Product without spaces around it. Throws a `UserError` if invalid. */
export function parseName(value: string): string {
  const name = value.trim();
  if (!hasLength(name, 1, 100)) {
    throw new UserError("Name must be 1 to 100 characters long");
  }
  return name;
}

export function hasLength(value: string, min: number, max: number): boolean {
  const length = [...value].length; // Unlike `value.length`, counts an emoji as one.
  return length >= min && length <= max;
}
