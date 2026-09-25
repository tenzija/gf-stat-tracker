import { NextRequest } from "next/server";
import { actor, json, parse, run, throttle } from "@/lib/keepsake-http";
import { readRoom, roomSchema, saveRoom } from "@/lib/world-store";
import { hasSession, SESSION_COOKIE } from "@/lib/auth";
import { ANGEL_COOKIE, hasAngelAccess } from "@/lib/keepsakes";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request?: NextRequest) {
  return run(async () => {
    const personal = Boolean(
      request &&
      ((await hasSession(request.cookies.get(SESSION_COOKIE)?.value)) ||
        (await hasAngelAccess(request.cookies.get(ANGEL_COOKIE)?.value))),
    );
    return json({ room: await readRoom(personal) });
  });
}
export function PATCH(request: NextRequest) {
  return run(async () => {
    await actor(request, true);
    await throttle("room", 40);
    return json({ room: await saveRoom(await parse(request, roomSchema)) });
  });
}
