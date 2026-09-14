import { NextRequest, NextResponse } from "next/server";
import { addSticker, consumeRateLimit, stickerSchema } from "@/lib/database";
import { readJson, requireOwner, storageFailure } from "@/lib/http";
import { z } from "zod";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    const denied = await requireOwner(request);
    if (denied) return denied;
    const limit = await consumeRateLimit("sticker-write", 30, 60_000);
    if (!limit.allowed)
      return NextResponse.json(
        { error: "A little too fast! Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
      );
    let data: z.infer<typeof stickerSchema>;
    try {
      data = stickerSchema.parse(await readJson(request));
    } catch {
      return NextResponse.json(
        { error: "Choose a sticker and add a note of 1–180 characters." },
        { status: 400 },
      );
    }
    return NextResponse.json(await addSticker(data), {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return storageFailure("Sticker save failed", error);
  }
}
