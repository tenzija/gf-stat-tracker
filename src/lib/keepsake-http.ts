import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasSession, SESSION_COOKIE } from "./auth";
import { ANGEL_COOKIE, hasAngelAccess } from "./keepsakes";
import { KeepsakeError } from "./keepsake-errors";
import { consumeRateLimit } from "./database";
import { readJson, safeOrigin, storageFailure } from "./http";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}
export async function run(operation: () => Promise<Response>) {
  try {
    return await operation();
  } catch (error) {
    return storageFailure("Keepsake request failed", error);
  }
}
export async function parse<T>(request: NextRequest, schema: z.ZodType<T>) {
  try {
    return schema.parse(await readJson(request, 24_000));
  } catch {
    throw new KeepsakeError(400, "Please check the fields and try again.");
  }
}
export function uuid(id: string) {
  if (!z.uuid().safeParse(id).success)
    throw new KeepsakeError(400, "This item could not be found.");
  return id;
}
export function checkOrigin(request: NextRequest) {
  if (!safeOrigin(request))
    throw new KeepsakeError(403, "Please make this change from the app itself.");
}
export async function actor(request: NextRequest, write = false) {
  if (write) checkOrigin(request);
  if (await hasSession(request.cookies.get(SESSION_COOKIE)?.value)) return "owner" as const;
  if (await hasAngelAccess(request.cookies.get(ANGEL_COOKIE)?.value)) return "angel" as const;
  throw new KeepsakeError(
    401,
    "Open your personal invitation link to unlock your little world, or sign in as the owner.",
  );
}
export async function owner(request: NextRequest) {
  checkOrigin(request);
  if (!(await hasSession(request.cookies.get(SESSION_COOKIE)?.value)))
    throw new KeepsakeError(401, "Please unlock owner access first.");
}
export async function throttle(key: string, max = 30, duration = 60_000) {
  const result = await consumeRateLimit("keepsakes:" + key, max, duration);
  if (!result.allowed)
    throw new KeepsakeError(429, "A little too fast. Please wait a minute and try again.");
}
