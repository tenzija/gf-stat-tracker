import { NextRequest } from "next/server";
import { actor, json, run, throttle } from "@/lib/keepsake-http";
import { dailyHello } from "@/lib/world-store";
export const runtime = "nodejs";
export function POST(request: NextRequest) {
  return run(async () => {
    await actor(request, true);
    await throttle("daily", 20);
    return json(await dailyHello());
  });
}
