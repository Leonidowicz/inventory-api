import type { NotFoundError } from "../user-error.js";

/**
 * Reads an id from the address. Anything but a plain whole number cannot be the id of something
 * that exists, so it throws the error made by `notFound`.
 */
export function parseId(value: string, notFound: () => NotFoundError): number {
  if (!/^\d+$/.test(value)) {
    throw notFound();
  }
  return Number(value);
}
