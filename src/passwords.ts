import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const saltLength = 16;
const keyLength = 32;
// About 16 MB of memory per password. Changing these makes existing hashes useless.
const cost = { N: 2 ** 14, r: 8, p: 5 };

/** Returns `<salt>:<key>`, with a new random salt every time. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(saltLength);
  const key = await deriveKey(password, salt);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

/**
 * Without a hash to compare with, does the same work and returns false, so that response time does
 * not reveal whether a Worker exists.
 */
export async function verifyPassword(
  password: string,
  passwordHash: string | undefined,
): Promise<boolean> {
  if (passwordHash === undefined) {
    await hashPassword(password);
    return false;
  }
  const [salt, key] = passwordHash.split(":").map((part) => Buffer.from(part, "hex"));
  return timingSafeEqual(await deriveKey(password, salt), key);
}

/** Runs outside the main thread, so other requests are not blocked. */
function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, cost, (error, key) => (error ? reject(error) : resolve(key)));
  });
}
