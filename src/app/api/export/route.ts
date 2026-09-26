import { NextRequest, NextResponse } from "next/server";
import { hasSession, SESSION_COOKIE } from "@/lib/auth";
import { readBoard } from "@/lib/database";
import { storageFailure } from "@/lib/http";
import { exportKeepsakes } from "@/lib/keepsakes";
import { readRoom, readWishes } from "@/lib/world-store";
import { exportRepairs } from "@/lib/repair-store";
import { exportActivityReads } from "@/lib/living-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  try {
    if (!(await hasSession(request.cookies.get(SESSION_COOKIE)?.value)))
      return NextResponse.json({ error: "Owner access required." }, { status: 401 });
    return new NextResponse(
      JSON.stringify(
        {
          version: 5,
          exportedAt: new Date().toISOString(),
          ...(await readBoard(2147483647)),
          ...(await exportKeepsakes()),
          room: await readRoom(true),
          repairs: await exportRepairs(),
          readBookmarks: await exportActivityReads(),
          wishes: await readWishes(),
          photoNote:
            "Photo files are separate from this JSON. Download them from each moment while signed in.",
        },
        null,
        2,
      ),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="love-arcade-' + new Date().toISOString().slice(0, 10) + '.json"',
          "Cache-Control": "private, no-store",
        },
      },
    );
  } catch (error) {
    return storageFailure("Board export failed", error);
  }
}
