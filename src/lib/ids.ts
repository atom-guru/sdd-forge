import { customAlphabet } from "nanoid";
import { createHash, randomBytes } from "node:crypto";

const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
const gen = customAlphabet(alphabet, 21);

export const newId = (prefix: string) => `${prefix}_${gen()}`;

export const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "item";

/** A token the user sees, and the hash we keep. Never store the raw value. */
export function newToken() {
  const raw = randomBytes(32).toString("base64url");
  return { raw, hash: sha256(raw) };
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
