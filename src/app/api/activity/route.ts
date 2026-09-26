import { NextRequest } from "next/server";
import { actor, json, parse, run, throttle } from "@/lib/keepsake-http";
import { activityReadSchema, markActivityRead, readActivity } from "@/lib/living-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: NextRequest) {
  return run(async () => {
    const from = await actor(request);
    const raw = Number(request.nextUrl.searchParams.get("page") || 0);
    const page = Number.isSafeInteger(raw) && raw >= 0 ? Math.min(raw, 100000) : 0;
    return json(await readActivity(from, page));
  });
}
export function POST(request: NextRequest) {
  return run(async () => {
    const from = await actor(request, true);
    await throttle("activity-read", 120);
    return json(await markActivityRead(from, await parse(request, activityReadSchema)));
  });
}
