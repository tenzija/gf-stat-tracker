import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { z } from "zod";
import { defaultSettings, stickerSchema, transaction, type Store } from "../../src/lib/database";

export async function importSqlite(sqlitePath: string, store: Store) {
  const source = new Database(sqlitePath, { readonly: true, fileMustExist: true });
  const snapshot = (() => {
    try {
      if (source.pragma("integrity_check", { simple: true }) !== "ok")
        throw new Error("The legacy database failed its integrity check.");
      const settings = z
        .object({ name: z.string().min(1).max(40), dedication: z.string().min(1).max(220) })
        .parse(source.prepare("SELECT name, dedication FROM settings WHERE id = 1").get());
      const stickers = z
        .array(stickerSchema.extend({ createdAt: z.iso.datetime() }))
        .parse(
          source
            .prepare(
              "SELECT id, kind, character, note, created_at AS createdAt FROM stickers ORDER BY created_at, rowid",
            )
            .all(),
        );
      const milestones = z
        .array(
          z.object({
            id: z.number().int().positive(),
            positiveCount: z.number().int().positive(),
            createdAt: z.iso.datetime(),
          }),
        )
        .parse(
          source
            .prepare(
              "SELECT id, positive_count AS positiveCount, created_at AS createdAt FROM milestones ORDER BY id",
            )
            .all(),
        );
      const positiveCount = stickers.filter((sticker) => sticker.kind === "plus").length;
      if (
        milestones.length !== Math.floor(positiveCount / 3) ||
        milestones.some(
          (milestone, index) =>
            milestone.id !== index + 1 || milestone.positiveCount !== milestone.id * 3,
        )
      )
        throw new Error(
          "The legacy milestone history is inconsistent. The source was not changed.",
        );
      return {
        settings,
        stickers,
        milestones,
        positiveCount,
        negativeCount: stickers.length - positiveCount,
      };
    } finally {
      source.close();
    }
  })();
  const fingerprint = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
  return transaction(store, async (session) => {
    const current = await store.boards.findOne({ _id: "main" }, { session });
    if (current?.legacyImportHash === fingerprint)
      return {
        imported: false,
        stickers: snapshot.stickers.length,
        milestones: snapshot.milestones.length,
      };
    if (
      !current ||
      current.legacyImportHash ||
      current.totalStickers !== 0 ||
      current.name !== defaultSettings.name ||
      current.dedication !== defaultSettings.dedication ||
      (await store.stickers.countDocuments({}, { session })) ||
      (await store.milestones.countDocuments({}, { session }))
    ) {
      throw new Error(
        "Import stopped: the MongoDB board already contains different data. Nothing was overwritten.",
      );
    }
    await store.boards.updateOne(
      { _id: "main" },
      {
        $set: {
          ...snapshot.settings,
          positiveCount: snapshot.positiveCount,
          negativeCount: snapshot.negativeCount,
          totalStickers: snapshot.stickers.length,
          legacyImportHash: fingerprint,
        },
      },
      { session },
    );
    if (snapshot.stickers.length)
      await store.stickers.insertMany(
        snapshot.stickers.map((sticker, index) => ({
          ...sticker,
          _id: sticker.id,
          sequence: index + 1,
        })),
        { session },
      );
    if (snapshot.milestones.length)
      await store.milestones.insertMany(
        snapshot.milestones.map((milestone) => ({ ...milestone, _id: milestone.id })),
        { session },
      );
    return {
      imported: true,
      stickers: snapshot.stickers.length,
      milestones: snapshot.milestones.length,
    };
  });
}
