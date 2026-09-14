import { NextRequest, NextResponse } from "next/server";
import {
  createSession,
  hasSession,
  ownerConfigured,
  removeSession,
  SESSION_AGE_SECONDS,
  SESSION_COOKIE,
  verifyPassword,
} from "@/lib/auth";
import { consumeRateLimit } from "@/lib/database";
import { readJson, safeOrigin, storageFailure } from "@/lib/http";
import { z } from "zod";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(
      {
        owner: await hasSession(request.cookies.get(SESSION_COOKIE)?.value),
        configured: ownerConfigured(),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return storageFailure("Session check failed", error);
  }
}
export async function POST(request: NextRequest) {
  if (!safeOrigin(request))
    return NextResponse.json({ error: "Please sign in from the app itself." }, { status: 403 });
  if (!ownerConfigured())
    return NextResponse.json(
      { error: "Owner access needs to be set up on the server first." },
      { status: 503 },
    );
  try {
    const clientKey =
      process.env.TRUST_PROXY === "true"
        ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "owner"
        : "owner";
    const limit = await consumeRateLimit("login:" + clientKey, 5, 15 * 60 * 1000);
    if (!limit.allowed)
      return NextResponse.json(
        { error: "Too many attempts. Please try again in 15 minutes." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
      );
    let password: string;
    try {
      password = z
        .object({ password: z.string().min(1).max(256) })
        .parse(await readJson(request)).password;
    } catch {
      return NextResponse.json({ error: "Please enter your owner password." }, { status: 400 });
    }
    if (!(await verifyPassword(password)))
      return NextResponse.json(
        { error: "That password isn't quite right. Try again." },
        { status: 401 },
      );
    await removeSession(request.cookies.get(SESSION_COOKIE)?.value);
    const token = await createSession();
    const response = NextResponse.json({ owner: true });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: SESSION_AGE_SECONDS,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return storageFailure("Owner login failed", error);
  }
}
export async function DELETE(request: NextRequest) {
  if (!safeOrigin(request))
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  try {
    await removeSession(request.cookies.get(SESSION_COOKIE)?.value);
    const response = NextResponse.json({ owner: false });
    response.cookies.set(SESSION_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (error) {
    return storageFailure("Owner logout failed", error);
  }
}
