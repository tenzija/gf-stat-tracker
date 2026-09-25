import { NextRequest, NextResponse } from "next/server";
import { hasSession, SESSION_COOKIE } from "./auth";
import { KeepsakeError } from "./keepsake-errors";

export function safeOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const expected =
    process.env.APP_URL || (process.env.NODE_ENV !== "production" ? request.nextUrl.origin : "");
  try {
    return new URL(origin).origin === new URL(expected).origin;
  } catch {
    return false;
  }
}

export async function requireOwner(request: NextRequest) {
  if (!safeOrigin(request))
    return NextResponse.json(
      { error: "This request could not be verified. Please refresh and try again." },
      { status: 403 },
    );
  if (!(await hasSession(request.cookies.get(SESSION_COOKIE)?.value)))
    return NextResponse.json(
      { error: "Please unlock owner access to make changes." },
      { status: 401 },
    );
  return null;
}

export function storageFailure(operation: string, error: unknown) {
  if (error instanceof KeepsakeError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  console.error(operation, { type: error instanceof Error ? error.name : "UnknownError" });
  return NextResponse.json(
    { error: "Your little world is temporarily unavailable. Please try again in a moment." },
    { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "5" } },
  );
}

export async function readJson(request: NextRequest, maxBytes = 8192) {
  if (!request.headers.get("content-type")?.includes("application/json"))
    throw new Error("Expected JSON");
  const declared = Number(request.headers.get("content-length"));
  if (declared > maxBytes) throw new Error("Request too large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Empty request");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("Request too large");
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
