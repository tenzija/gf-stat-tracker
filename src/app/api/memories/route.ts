import { NextRequest } from "next/server";
import { json, run } from "@/lib/keepsake-http";
import { database } from "@/lib/database";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: NextRequest) {
  return run(async () => {
    const before = Number(request.nextUrl.searchParams.get("before"));
    const store = await database();
    // Published photos have the same visibility as the public scrapbook.
    const rows = await store.stickers
      .find(
        {
          photo: { $exists: true },
          ...(Number.isSafeInteger(before) && before > 0 ? { sequence: { $lt: before } } : {}),
        },
        { projection: { _id: 0 }, maxTimeMS: 5000 },
      )
      .sort({ sequence: -1 })
      .limit(25)
      .toArray();
    const items = rows.slice(0, 24);
    return json({
      items: items.map((sticker) => ({
        id: sticker.id,
        kind: sticker.kind,
        character: sticker.character,
        note: sticker.note,
        createdAt: sticker.createdAt,
        photo: sticker.photo,
        reaction: sticker.reaction,
        replyCount: sticker.replyCount,
      })),
      next: rows.length > 24 ? items.at(-1)!.sequence : null,
    });
  });
}
