import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { database } from "./database";

export const SESSION_COOKIE = "love_arcade_owner";
export const SESSION_AGE_SECONDS = 60 * 60 * 24 * 7;
const scryptAsync = promisify(scrypt);
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export function ownerConfigured() {
  return /^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(process.env.OWNER_PASSWORD_HASH || "");
}

export async function verifyPassword(password: string) {
  if (!ownerConfigured() || password.length > 256) return false;
  const [, salt, expected] = process.env.OWNER_PASSWORD_HASH!.split(":");
  const actual = (await scryptAsync(password, salt, 64)) as Buffer;
  return timingSafeEqual(actual, Buffer.from(expected, "hex"));
}

export async function createSession() {
  if (!ownerConfigured()) throw new Error("Owner access is not configured.");
  const token = randomBytes(32).toString("base64url");
  const store = await database();
  await store.sessions.insertOne({
    _id: digest(token),
    credentialFingerprint: digest(process.env.OWNER_PASSWORD_HASH!),
    expiresAt: new Date(Date.now() + SESSION_AGE_SECONDS * 1000),
  });
  return token;
}

export async function hasSession(token: string | undefined) {
  if (!token || !/^[\w-]{43}$/.test(token) || !ownerConfigured()) return false;
  const store = await database();
  // TTL cleanup is eventual. Enforce expiration during authentication too.
  return Boolean(
    await store.sessions.findOne(
      {
        _id: digest(token),
        credentialFingerprint: digest(process.env.OWNER_PASSWORD_HASH!),
        expiresAt: { $gt: new Date() },
      },
      { projection: { _id: 1 } },
    ),
  );
}

export async function removeSession(token: string | undefined) {
  if (token) await (await database()).sessions.deleteOne({ _id: digest(token) });
}
