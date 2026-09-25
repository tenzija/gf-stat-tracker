import { z } from "zod";
import { database, transaction } from "./database";
import { KeepsakeError } from "./keepsake-errors";
import { repairApproaches, type RepairQuest } from "./treasures";
type RepairDocument = RepairQuest & { _id: string };
export const repairSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("submit"),
      revision: z.number().int().min(0),
      approach: z.enum(repairApproaches),
      reflection: z.string().trim().max(600),
      plan: z.string().trim().max(280),
    })
    .strict()
    .refine((data) => Boolean(data.reflection || data.plan)),
  z
    .object({
      action: z.literal("acknowledge"),
      revision: z.number().int().min(1),
      note: z.string().trim().min(1).max(280),
    })
    .strict(),
]);
export async function readRepair(stickerId: string) {
  const store = await database();
  const sticker = await store.stickers.findOne({ _id: stickerId }, { projection: { kind: 1 } });
  if (!sticker || sticker.kind !== "minus")
    throw new KeepsakeError(404, "Repair quests belong to a little do-over sticker.");
  const quest = await store.db
    .collection<RepairDocument>("repairs")
    .findOne({ _id: stickerId }, { projection: { _id: 0 } });
  return { quest };
}
export async function changeRepair(
  stickerId: string,
  input: z.infer<typeof repairSchema>,
  actor: "owner" | "angel",
) {
  const data = repairSchema.parse(input);
  if (data.action === "submit" && actor !== "angel")
    throw new KeepsakeError(403, "This little reflection is hers to write through her invitation.");
  if (data.action === "acknowledge" && actor !== "owner")
    throw new KeepsakeError(403, "Only the owner can acknowledge a repair.");
  const store = await database();
  return transaction(store, async (session) => {
    // Serialize first creation, revisions and the one-time mended counter together.
    await store.boards.updateOne({ _id: "main" }, { $inc: { keepsakeVersion: 1 } }, { session });
    const sticker = await store.stickers.findOne(
      { _id: stickerId },
      { session, projection: { kind: 1 } },
    );
    if (!sticker || sticker.kind !== "minus")
      throw new KeepsakeError(404, "Repair quests belong to a little do-over sticker.");
    const repairs = store.db.collection<RepairDocument>("repairs");
    const previous = await repairs.findOne({ _id: stickerId }, { session });
    if (previous?.status === "mended") {
      // Retrying the same acknowledgement after a lost response cannot mint another keepsake.
      if (
        data.action === "acknowledge" &&
        previous.revision === data.revision + 1 &&
        previous.ownerNote === data.note
      )
        return { quest: withoutId(previous), duplicate: true };
      throw new KeepsakeError(409, "This little story is already mended and kept safe.");
    }
    if (
      data.action === "submit" &&
      previous &&
      previous.revision === data.revision + 1 &&
      previous.approach === data.approach &&
      previous.reflection === data.reflection &&
      previous.plan === data.plan
    )
      return { quest: withoutId(previous), duplicate: true };
    if ((previous?.revision || 0) !== data.revision)
      throw new KeepsakeError(
        409,
        "This reflection changed on another device. Refresh it before saving.",
      );
    const now = new Date().toISOString();
    let quest: RepairQuest;
    if (data.action === "submit") {
      quest = {
        stickerId,
        approach: data.approach,
        reflection: data.reflection,
        plan: data.plan,
        status: "submitted",
        ownerNote: "",
        revision: data.revision + 1,
        createdAt: previous?.createdAt || now,
        updatedAt: now,
        mendedAt: null,
      };
    } else {
      if (!previous)
        throw new KeepsakeError(409, "Her reflection comes first. Give her time to share it.");
      quest = {
        ...withoutId(previous),
        status: "mended",
        ownerNote: data.note,
        mendedAt: now,
        updatedAt: now,
        revision: previous.revision + 1,
      };
      await store.boards.updateOne({ _id: "main" }, { $inc: { mendedCount: 1 } }, { session });
    }
    await repairs.replaceOne({ _id: stickerId }, quest, { upsert: true, session });
    return { quest, duplicate: false };
  });
}
function withoutId(document: RepairDocument): RepairQuest {
  return {
    stickerId: document.stickerId,
    approach: document.approach,
    reflection: document.reflection,
    plan: document.plan,
    status: document.status,
    ownerNote: document.ownerNote,
    revision: document.revision,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    mendedAt: document.mendedAt,
  };
}
export async function exportRepairs() {
  return (await database()).db
    .collection<RepairDocument>("repairs")
    .find({}, { projection: { _id: 0 } })
    .sort({ createdAt: 1 })
    .toArray();
}
