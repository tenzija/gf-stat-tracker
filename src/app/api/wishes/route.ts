import { NextRequest } from "next/server";
import { actor, json, parse, run, throttle } from "@/lib/keepsake-http";
import { addWish, readWishes, wishSchema } from "@/lib/world-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: NextRequest) {
  return run(async () => {
    await actor(request);
    return json({ wishes: await readWishes() });
  });
}
export function POST(request: NextRequest) {
  return run(async () => {
    const from = await actor(request, true);
    await throttle("wishes:create", 15);
    await addWish(await parse(request, wishSchema), from);
    return json({ wishes: await readWishes() }, 201);
  });
}
