import { NextRequest } from "next/server";
import { actor, json, run, uuid } from "@/lib/keepsake-http";
import { readMoment } from "@/lib/living-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return run(async () => {
    await actor(request);
    return json(await readMoment(uuid((await context.params).id)));
  });
}
