import { NextRequest } from "next/server";
import { MAX_PHOTO_BYTES, savePhoto } from "@/lib/photos";
import { json, owner, run, throttle, uuid } from "@/lib/keepsake-http";
import { KeepsakeError } from "@/lib/keepsake-errors";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  return run(async () => {
    await owner(request);
    await throttle("photo-upload", 10);
    const id = uuid(request.headers.get("x-photo-id") || "");
    if (!/^(image\/(jpeg|png|webp))$/.test(request.headers.get("content-type") || ""))
      throw new KeepsakeError(400, "Choose a JPG, PNG, or WebP photo.");
    if (Number(request.headers.get("content-length")) > MAX_PHOTO_BYTES)
      throw new KeepsakeError(413, "Please choose a smaller photo.");
    const reader = request.body?.getReader();
    if (!reader) throw new KeepsakeError(400, "Choose a photo first.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PHOTO_BYTES) {
        await reader.cancel();
        throw new KeepsakeError(413, "Please choose a smaller photo.");
      }
      chunks.push(value);
    }
    return json(await savePhoto(id, Buffer.concat(chunks)), 201);
  });
}
