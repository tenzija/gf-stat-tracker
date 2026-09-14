import { NextRequest, NextResponse } from "next/server";
import { addSticker, consumeRateLimit } from "@/lib/database";
import { readJson, requireOwner } from "@/lib/http";
import { characters } from "@/lib/types";
import { z } from "zod";

export const runtime = "nodejs";
const schema = z
  .object({
    id: z.uuid(),
    kind: z.enum(["plus", "minus"]),
    character: z.enum(characters),
    note: z.string().trim().min(1).max(180),
  })
  .strict();

export async function POST(request: NextRequest) {
  const denied = requireOwner(request);
  if (denied) return denied;
  const limit = consumeRateLimit("sticker-write", 30, 60_000);
  if (!limit.allowed)
    return NextResponse.json(
      { error: "A little too fast! Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  let data: z.infer<typeof schema>;
  try {
    data = schema.parse(await readJson(request));
  } catch {
    return NextResponse.json(
      { error: "Choose a sticker and add a note of 1–180 characters." },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json(addSticker(data), {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Sticker save failed", error);
    return NextResponse.json(
      { error: "Your sticker couldn't be saved. Please try again." },
      { status: 500 },
    );
  }
}
