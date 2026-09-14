import { NextRequest, NextResponse } from "next/server";
import { readBoard, updateSettings } from "@/lib/database";
import { readJson, requireOwner, storageFailure } from "@/lib/http";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const raw = Number(request.nextUrl.searchParams.get("limit") || 60);
    const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.floor(raw), 1), 1000) : 60;
    return NextResponse.json(await readBoard(limit), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return storageFailure("Board read failed", error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const denied = await requireOwner(request);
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
    return NextResponse.json(await updateSettings(data.name, data.dedication));
  } catch (error) {
    return storageFailure("Board update failed", error);
  }
}
