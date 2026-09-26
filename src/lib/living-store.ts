import { MongoServerError, type Document } from "mongodb";
import { z } from "zod";
import { database } from "./database";
import { KeepsakeError } from "./keepsake-errors";
import { visitDay } from "./world-store";
import type { ActivityFeed, ActivityItem, ActivityKind } from "./living";

type Actor = "owner" | "angel";
type Source = {
  collection: string;
  kind: ActivityKind;
  match: Document;
  title: unknown;
  target: unknown;
  version: unknown;
  date: unknown;
  pending?: boolean;
};
function sources(actor: Actor): Source[] {
  const shared: Source[] = [
    {
      collection: "wishes",
      kind: "wish",
      match:
        actor === "owner"
          ? { status: "waiting", from: "angel" }
          : { status: { $in: ["planned", "fulfilled"] } },
      title: "$text",
      target: "$id",
      version: { $toString: "$revision" },
      date: "$updatedAt",
      pending: actor === "owner",
    },
    {
      collection: "replies",
      kind: "reply",
      match: { from: actor === "owner" ? "angel" : "owner" },
      title: "$text",
      target: "$stickerId",
      version: "$createdAt",
      date: "$createdAt",
    },
    {
      collection: "repairs",
      kind: "repair",
      match: { status: actor === "owner" ? "submitted" : "mended" },
      title:
        actor === "owner"
          ? { $cond: [{ $ne: ["$reflection", ""] }, "$reflection", "$plan"] }
          : "$ownerNote",
      target: "$stickerId",
      version: { $toString: "$revision" },
      date: "$updatedAt",
      pending: actor === "owner",
    },
  ];
  if (actor === "angel")
    shared.push(
      {
        collection: "letters",
        kind: "letter",
        match: {},
        title: "$title",
        target: "$id",
        version: "$updatedAt",
        date: "$updatedAt",
      },
      {
        collection: "stickers",
        kind: "sticker",
        match: { kind: "plus" },
        title: "$note",
        target: "$id",
        version: "$createdAt",
        date: "$createdAt",
      },
      {
        collection: "milestones",
        kind: "milestone",
        match: {},
        title: { $concat: ["Sparkle tier ", { $toString: "$id" }] },
        target: { $toString: "$id" },
        version: "$createdAt",
        date: "$createdAt",
      },
    );
  return shared;
}
function project(source: Source): Document {
  return {
    $project: {
      _id: 0,
      id: { $toString: "$_id" },
      kind: { $literal: source.kind },
      version: source.version,
      title: source.title,
      targetId: source.target,
      createdAt: source.date,
      pending: { $literal: Boolean(source.pending) },
    },
  };
}
export async function readActivity(
  actor: Actor,
  page = 0,
  now = new Date(),
): Promise<ActivityFeed> {
  const { db } = await database();
  const parts = sources(actor);
  const pipeline: Document[] = [{ $match: parts[0].match }, project(parts[0])];
  for (const source of parts.slice(1))
    pipeline.push({
      $unionWith: {
        coll: source.collection,
        pipeline: [{ $match: source.match }, project(source)],
      },
    });
  pipeline.push(
    { $set: { receipt: { $concat: [actor + ":", "$kind", ":", "$id", ":", "$version"] } } },
    { $lookup: { from: "activity_reads", localField: "receipt", foreignField: "_id", as: "read" } },
    {
      $facet: {
        count: [
          { $match: { $or: [{ pending: true }, { "read.0": { $exists: false } }] } },
          { $count: "total" },
        ],
        items: [
          { $match: { $or: [{ pending: true }, { "read.0": { $exists: false } }] } },
          { $sort: { createdAt: -1, kind: 1, id: 1 } },
          { $skip: page * 12 },
          { $limit: 12 },
          { $project: { receipt: 0, read: 0 } },
        ],
        readLetters: [
          { $match: { kind: "letter", "read.0": { $exists: true } } },
          { $project: { id: 1 } },
        ],
        unreadLetters: [
          { $match: { kind: "letter", "read.0": { $exists: false } } },
          { $count: "total" },
        ],
      },
    },
  );
  const [result] = await db
    .collection(parts[0].collection)
    .aggregate<{
      items: ActivityItem[];
      count: { total: number }[];
      readLetters: { id: string }[];
      unreadLetters: { total: number }[];
    }>(pipeline, { maxTimeMS: 5000 })
    .toArray();
  // A real, deterministic older memory, independent of the first loaded scrapbook page.
  const day = visitDay(now);
  const cutoff = new Date(Date.parse(day + "T00:00:00Z") - 7 * 86400000).toISOString();
  const count =
    actor === "angel"
      ? await db
          .collection("stickers")
          .countDocuments(
            { kind: "plus", photo: { $exists: true }, createdAt: { $lt: cutoff } },
            { maxTimeMS: 5000 },
          )
      : 0;
  const dayNumber = Math.floor(Date.parse(day + "T12:00:00Z") / 86400000);
  const memory = count
    ? await db
        .collection("stickers")
        .find(
          { kind: "plus", photo: { $exists: true }, createdAt: { $lt: cutoff } },
          { projection: { _id: 0, id: 1, note: 1, createdAt: 1 }, maxTimeMS: 5000 },
        )
        .sort({ sequence: 1 })
        .skip(dayNumber % count)
        .limit(1)
        .next()
    : null;
  return {
    items: result?.items || [],
    total: result?.count[0]?.total || 0,
    page,
    day,
    readLetters: result?.readLetters.map((item) => item.id) || [],
    unreadLetters: result?.unreadLetters[0]?.total || 0,
    memory: memory as ActivityFeed["memory"],
  };
}
export const activityReadSchema = z
  .object({
    kind: z.enum(["letter", "sticker", "milestone", "wish", "reply", "repair"]),
    id: z.string().min(1).max(64),
    version: z.string().min(1).max(80),
  })
  .strict();
export async function markActivityRead(actor: Actor, input: z.infer<typeof activityReadSchema>) {
  const data = activityReadSchema.parse(input);
  const source = sources(actor).find((item) => item.kind === data.kind);
  if (!source) throw new KeepsakeError(404, "This update is not in your little inbox.");
  const id = data.kind === "milestone" ? Number(data.id) : data.id;
  if (data.kind === "milestone" && (!Number.isSafeInteger(id) || Number(id) < 1))
    throw new KeepsakeError(400, "This tier could not be found.");
  const { db } = await database();
  const [item] = await db
    .collection(source.collection)
    .aggregate<ActivityItem>([{ $match: { ...source.match, _id: id } }, project(source)], {
      maxTimeMS: 5000,
    })
    .toArray();
  if (!item || item.version !== data.version)
    throw new KeepsakeError(409, "This update has changed. Refresh your little inbox.");
  if (!item.pending) {
    try {
      await db
        .collection<{ _id: string; readAt: string }>("activity_reads")
        .updateOne(
          { _id: `${actor}:${item.kind}:${item.id}:${item.version}` },
          { $setOnInsert: { readAt: new Date().toISOString() } },
          { upsert: true },
        );
    } catch (error) {
      if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
    }
  }
  return { ok: true };
}
export async function readMoment(id: string) {
  const sticker = await (
    await database()
  ).stickers.findOne({ _id: id }, { projection: { _id: 0, sequence: 0 } });
  if (!sticker) throw new KeepsakeError(404, "This moment could not be found.");
  return sticker;
}
export async function exportActivityReads() {
  return (await database()).db
    .collection("activity_reads")
    .find({}, { projection: { _id: 0, key: "$_id", readAt: 1 } })
    .toArray();
}
