import { NextRequest } from "next/server";
import { z } from "zod";
import { actor, json, parse, run, throttle, uuid } from "@/lib/keepsake-http";
import { changeWish, readWishes, removeWish, wishUpdateSchema } from "@/lib/world-store";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export function PATCH(request: NextRequest, context: Context) {
  return run(async () => {
    const from = await actor(request, true);
    await throttle("wishes:edit", 40);
    await changeWish(uuid((await context.params).id), await parse(request, wishUpdateSchema), from);
    return json({ wishes: await readWishes() });
  });
}
export function DELETE(request: NextRequest, context: Context) {
  return run(async () => {
    const from = await actor(request, true);
    await throttle("wishes:edit", 40);
    const { revision } = await parse(
      request,
      z.object({ revision: z.number().int().min(0) }).strict(),
    );
    await removeWish(uuid((await context.params).id), revision, from);
    return json({ wishes: await readWishes() });
  });
}
