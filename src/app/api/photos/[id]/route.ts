import { NextRequest, NextResponse } from "next/server";
import { hasSession, SESSION_COOKIE } from "@/lib/auth";
import { readPhoto } from "@/lib/photos";
import { run, uuid } from "@/lib/keepsake-http";
export const runtime = "nodejs";
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return run(async () => {
    const photo = await readPhoto(
      uuid((await context.params).id),
      await hasSession(request.cookies.get(SESSION_COOKIE)?.value),
    );
    return new NextResponse(new Uint8Array(photo.data.buffer), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(photo.data.length()),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename="memory-${photo.id}.webp"`,
      },
    });
  });
}
