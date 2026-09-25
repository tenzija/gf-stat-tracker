import { NextRequest } from "next/server";
import { letterSchema, saveLetter } from "@/lib/keepsakes";
import { json, owner, parse, run, throttle } from "@/lib/keepsake-http";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  return run(async () => {
    await owner(request);
    await throttle("letter-write");
    const data = await parse(request, letterSchema);
    return json({ id: await saveLetter(data, true) }, 201);
  });
}
