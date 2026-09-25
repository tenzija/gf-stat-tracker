import { NextRequest } from "next/server";
import { z } from "zod";
import { ANGEL_COOKIE, ANGEL_AGE, hasAngelAccess } from "@/lib/keepsakes";
import { checkOrigin, json, parse, run, throttle } from "@/lib/keepsake-http";
import { KeepsakeError } from "@/lib/keepsake-errors";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  return run(async () =>
    json({ recipient: await hasAngelAccess(request.cookies.get(ANGEL_COOKIE)?.value) }),
  );
}
export async function POST(request: NextRequest) {
  return run(async () => {
    checkOrigin(request);
    await throttle("invitation-exchange", 20);
    const { token } = await parse(
      request,
      z.object({ token: z.string().regex(/^[\w-]{43}$/) }).strict(),
    );
    if (!(await hasAngelAccess(token)))
      throw new KeepsakeError(
        401,
        "This invitation has expired or been replaced. Ask your person for a new link.",
      );
    const response = json({ recipient: true });
    response.cookies.set(ANGEL_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: ANGEL_AGE,
    });
    return response;
  });
}
export async function DELETE(request: NextRequest) {
  return run(async () => {
    checkOrigin(request);
    const response = json({ recipient: false });
    response.cookies.set(ANGEL_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });
    return response;
  });
}
