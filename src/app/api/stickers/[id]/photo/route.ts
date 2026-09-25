import { NextRequest } from "next/server";
import { z } from "zod";
import { setStickerPhoto } from "@/lib/photos";
import { json, owner, parse, run, throttle, uuid } from "@/lib/keepsake-http";
export const runtime = "nodejs";
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return run(async () => {
    await owner(request);
    await throttle("photo-attach");
    const { photoId } = await parse(request, z.object({ photoId: z.uuid().nullable() }).strict());
    await setStickerPhoto(uuid((await context.params).id), photoId);
    return json({ saved: true });
  });
}
