import { NextRequest } from "next/server";
import { letterSchema, saveLetter, readLetter, deleteLetter } from "@/lib/keepsakes";
import { json, owner, parse, run, throttle, uuid } from "@/lib/keepsake-http";
import { KeepsakeError } from "@/lib/keepsake-errors";
type Context = { params: Promise<{ id: string }> };
export const runtime = "nodejs";
export async function GET(_request: NextRequest, context: Context) {
  return run(async () => json(await readLetter(uuid((await context.params).id))));
}
export async function PATCH(request: NextRequest, context: Context) {
  return run(async () => {
    await owner(request);
    await throttle("letter-write");
    const id = uuid((await context.params).id);
    const data = await parse(request, letterSchema);
    if (data.id !== id) throw new KeepsakeError(400, "The letter could not be saved.");
    await saveLetter(data, false);
    return json({ saved: true });
  });
}
export async function DELETE(request: NextRequest, context: Context) {
  return run(async () => {
    await owner(request);
    await deleteLetter(uuid((await context.params).id));
    return json({ deleted: true });
  });
}
