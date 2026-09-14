import { NextRequest, NextResponse } from "next/server";
import { readBoard, updateSettings } from "@/lib/database";
import { readJson, requireOwner } from "@/lib/http";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const raw = Number(request.nextUrl.searchParams.get("limit") || 60);
  const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.floor(raw), 1), 1000) : 60;
  return NextResponse.json(readBoard(limit), { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: NextRequest) {
  const denied = requireOwner(request);
  if (denied) return denied;
  let data: { name: string; dedication: string };
  try {
    data = z
      .object({
        name: z.string().trim().min(1).max(40),
        dedication: z.string().trim().min(1).max(220),
      })
      .strict()
      .parse(await readJson(request));
  } catch {
    return NextResponse.json(
      { error: "Add a name (up to 40 characters) and a message (up to 220 characters)." },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json(updateSettings(data.name, data.dedication));
  } catch (error) {
    console.error("Board settings update failed", error);
    return NextResponse.json(
      { error: "Your message couldn't be saved. Please try again." },
      { status: 500 },
    );
  }
}
