import { NextRequest } from "next/server";
import { actor, json, parse, run, throttle, uuid } from "@/lib/keepsake-http";
import { changeRepair, readRepair, repairSchema } from "@/lib/repair-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export function GET(request: NextRequest, context: Context) {
  return run(async () => {
    await actor(request);
    return json(await readRepair(uuid((await context.params).id)));
  });
}
export function PATCH(request: NextRequest, context: Context) {
  return run(async () => {
    const from = await actor(request, true);
    await throttle("repairs", 30);
    return json(
      await changeRepair(uuid((await context.params).id), await parse(request, repairSchema), from),
    );
  });
}
