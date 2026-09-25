import { NextRequest } from "next/server";
import { actor, json, parse, run, throttle } from "@/lib/keepsake-http";
import { readRoom, roomSchema, saveRoom } from "@/lib/world-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET() {
  return run(async () => json({ room: await readRoom() }));
}
export function PATCH(request: NextRequest) {
  return run(async () => {
    await actor(request, true);
    await throttle("room", 40);
    return json({ room: await saveRoom(await parse(request, roomSchema)) });
  });
}
