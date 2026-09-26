import { z } from "zod";
import { database, transaction } from "./database";
import { KeepsakeError } from "./keepsake-errors";
import { characters } from "./types";
import { canEquipTreasure, emptyTreasures, MAX_TREASURE_TIER } from "./treasures";
import { ambiences } from "./living";
import {
  accessories,
  decorations,
  defaultRoom,
  hairColors,
  layoutProblem,
  palettes,
  setups,
  skinTones,
  unlocked,
  wishCategories,
  type RoomConfig,
  type RoomState,
  type Wish,
} from "./world";

const selection = (items: readonly { id: string }[]) =>
  z.string().refine((id) => items.some((item) => item.id === id));
const placement = z
  .object({
    x: z.number().min(-3).max(3),
    z: z.number().min(-3).max(3),
    turn: z.number().int().min(0).max(3),
  })
  .strict();
export const roomSchema = z
  .object({
    revision: z.number().int().min(0),
    config: z
      .object({
        ambience: z.enum(ambiences).default("auto"),
        treasures: z
          .object({
            room: z.number().int().min(1).max(MAX_TREASURE_TIER).nullable(),
            companion: z.number().int().min(1).max(MAX_TREASURE_TIER).nullable(),
            repairRoom: z.boolean(),
            repairCompanion: z.boolean(),
          })
          .strict()
          .default(emptyTreasures),
        palette: selection(palettes),
        setup: z.enum(["cozy", "duo", "streamer", "celestial"]),
        decor: z.enum(["hearts", "clouds", "stars", "galaxy"]),
        avatar: z
          .object({
            skin: z.enum(skinTones),
            hair: z.enum(hairColors),
            style: z.enum(["long", "bob", "buns"]),
            outfit: selection(palettes),
            accessory: z.enum(["bow", "headphones"]),
          })
          .strict(),
        companion: z
          .object({
            character: z.enum(characters),
            color: selection(palettes),
            accessory: z.enum(["bow", "headphones", "flower", "crown", "star"]),
            name: z.string().trim().min(1).max(24),
          })
          .strict(),
        layout: z
          .object({
            bed: placement,
            desk: placement,
            rug: placement,
            plant: placement,
            seat: placement,
            avatar: placement,
            companion: placement,
            treasure: placement.default(defaultRoom.layout.treasure),
          })
          .strict(),
      })
      .strict(),
  })
  .strict();
type RoomDocument = {
  _id: string;
  config: RoomConfig;
  revision: number;
  visits: number;
  lastVisit: string | null;
};
const emptyRoom = (): RoomDocument => ({
  _id: "main",
  config: structuredClone(defaultRoom),
  revision: 0,
  visits: 0,
  lastVisit: null,
});
export function visitDay(now = new Date()) {
  // A fixed home timezone prevents device clock changes and travel from duplicating gifts.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Belgrade",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
function view(
  room: RoomDocument,
  positiveCount: number,
  day = visitDay(),
  mendedCount?: number,
): RoomState {
  return {
    config: {
      ...room.config,
      ambience: room.config.ambience || "auto",
      treasures: { ...emptyTreasures, ...room.config.treasures },
      layout: { ...defaultRoom.layout, ...room.config.layout },
    },
    revision: room.revision,
    visits: room.visits,
    claimedToday: room.lastVisit === day,
    day,
    milestones: Math.floor(positiveCount / 3),
    ...(mendedCount === undefined ? {} : { mendedCount }),
  };
}
export async function readRoom(personal = false) {
  const store = await database();
  return transaction(store, async (session) => {
    const board = await store.boards.findOne({ _id: "main" }, { session });
    const room = await store.db
      .collection<RoomDocument>("rooms")
      .findOne({ _id: "main" }, { session });
    return view(
      room || emptyRoom(),
      board?.positiveCount || 0,
      visitDay(),
      personal ? board?.mendedCount || 0 : undefined,
    );
  });
}
export async function saveRoom(input: { revision: number; config: RoomConfig }) {
  const { config, revision } = roomSchema.parse(input);
  const problem = layoutProblem(config.layout, config.treasures.room !== null);
  if (problem) throw new KeepsakeError(400, problem);
  const store = await database();
  return transaction(store, async (session) => {
    // All world mutations lock this existing document, including first creation.
    const board = await store.boards.findOneAndUpdate(
      { _id: "main" },
      { $inc: { keepsakeVersion: 1 } },
      { session, returnDocument: "after" },
    );
    const collection = store.db.collection<RoomDocument>("rooms");
    const room = (await collection.findOne({ _id: "main" }, { session })) || emptyRoom();
    if (revision !== room.revision)
      throw new KeepsakeError(
        409,
        "Your room changed on another device. Reload the saved room before decorating again.",
      );
    const milestones = Math.floor((board?.positiveCount || 0) / 3);
    for (const slot of ["room", "companion"] as const) {
      const tier = config.treasures[slot];
      if (tier !== null && !canEquipTreasure(tier, slot, milestones))
        throw new KeepsakeError(
          403,
          "That treasure belongs to a later sparkle tier or a different slot.",
        );
    }
    if ((config.treasures.repairRoom || config.treasures.repairCompanion) && !board?.mendedCount)
      throw new KeepsakeError(
        403,
        "Your mended-heart keepsakes unlock after your first acknowledged repair.",
      );
    const items = [
      palettes.find((p) => p.id === config.palette)!,
      palettes.find((p) => p.id === config.avatar.outfit)!,
      palettes.find((p) => p.id === config.companion.color)!,
      setups.find((p) => p.id === config.setup)!,
      decorations.find((p) => p.id === config.decor)!,
      accessories.find((p) => p.id === config.companion.accessory)!,
    ];
    if (items.some((item) => !unlocked(item, milestones, room.visits)))
      throw new KeepsakeError(
        403,
        "That decoration is still on your sparkle journey. Choose an unlocked item.",
      );
    const next = { ...room, config, revision: revision + 1 };
    await collection.replaceOne({ _id: "main" }, next, { session, upsert: true });
    return view(next, board?.positiveCount || 0, visitDay(), board?.mendedCount || 0);
  });
}
export async function dailyHello(now = new Date()) {
  const store = await database();
  const day = visitDay(now);
  return transaction(store, async (session) => {
    const board = await store.boards.findOneAndUpdate(
      { _id: "main" },
      { $inc: { keepsakeVersion: 1 } },
      { session, returnDocument: "after" },
    );
    const collection = store.db.collection<RoomDocument>("rooms");
    const room = (await collection.findOne({ _id: "main" }, { session })) || emptyRoom();
    const awarded = room.lastVisit !== day;
    if (awarded) {
      room.lastVisit = day;
      room.visits++;
      await collection.replaceOne({ _id: "main" }, room, { session, upsert: true });
    }
    return { room: view(room, board?.positiveCount || 0, day, board?.mendedCount || 0), awarded };
  });
}
export const wishSchema = z
  .object({
    id: z.uuid(),
    text: z.string().trim().min(1).max(280),
    category: z.enum(wishCategories),
  })
  .strict();
export const wishUpdateSchema = z
  .object({
    revision: z.number().int().min(0),
    text: z.string().trim().min(1).max(280).optional(),
    category: z.enum(wishCategories).optional(),
    status: z.enum(["waiting", "planned", "fulfilled"]).optional(),
    note: z.string().trim().max(280).optional(),
  })
  .strict();
type WishDocument = Wish & { _id: string };
export async function readWishes(): Promise<Wish[]> {
  return (await database()).db
    .collection<WishDocument>("wishes")
    .find({}, { projection: { _id: 0 } })
    .sort({ createdAt: -1, id: -1 })
    .limit(100)
    .toArray();
}
export async function addWish(input: z.infer<typeof wishSchema>, from: Wish["from"]) {
  const data = wishSchema.parse(input),
    store = await database();
  return transaction(store, async (session) => {
    await store.boards.updateOne({ _id: "main" }, { $inc: { keepsakeVersion: 1 } }, { session });
    const collection = store.db.collection<WishDocument>("wishes");
    const previous = await collection.findOne({ _id: data.id }, { session });
    if (previous) {
      if (previous.from !== from) throw new KeepsakeError(409, "Please try again with a new wish.");
      return;
    }
    if ((await collection.countDocuments({}, { session })) >= 100)
      throw new KeepsakeError(
        409,
        "Your jar holds 100 wishes. Remove an old wish to make a little space.",
      );
    const now = new Date().toISOString();
    await collection.insertOne(
      {
        _id: data.id,
        ...data,
        from,
        status: "waiting",
        note: "",
        createdAt: now,
        updatedAt: now,
        revision: 0,
      },
      { session },
    );
  });
}
export async function changeWish(
  id: string,
  input: z.infer<typeof wishUpdateSchema>,
  actor: Wish["from"],
) {
  const data = wishUpdateSchema.parse(input),
    store = await database();
  return transaction(store, async (session) => {
    const collection = store.db.collection<WishDocument>("wishes");
    const previous = await collection.findOne({ _id: id }, { session });
    if (!previous) throw new KeepsakeError(404, "This wish is no longer in the jar.");
    if (previous.revision !== data.revision)
      throw new KeepsakeError(409, "This wish just changed. Refresh the jar and try again.");
    if (
      actor !== "owner" &&
      (previous.from !== actor ||
        previous.status !== "waiting" ||
        data.status !== undefined ||
        data.note !== undefined)
    )
      throw new KeepsakeError(
        403,
        "You can edit your own wishes while they are waiting. The owner plans the surprises.",
      );
    const { revision, ...changes } = data;
    await collection.updateOne(
      { _id: id, revision },
      { $set: { ...changes, updatedAt: new Date().toISOString() }, $inc: { revision: 1 } },
      { session },
    );
  });
}
export async function removeWish(id: string, revision: number, actor: Wish["from"]) {
  const collection = (await database()).db.collection<WishDocument>("wishes");
  const result = await collection.deleteOne({
    _id: id,
    revision,
    ...(actor === "owner" ? {} : { from: actor, status: "waiting" }),
  });
  if (!result.deletedCount)
    throw new KeepsakeError(409, "This wish changed or cannot be removed. Refresh your jar first.");
}
