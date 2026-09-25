import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { database, transaction } from "./database";
import { KeepsakeError } from "./keepsake-errors";
import { characters, reactions, type LoveLetter, type Reply, type Reaction } from "./types";

export const ANGEL_COOKIE = "love_arcade_angel";
export const ANGEL_AGE = 60 * 60 * 24 * 365;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
type Invitation = { _id: string; hash: string; expiresAt: Date; credentialFingerprint: string };
export const letterSchema = z
  .object({
    id: z.uuid(),
    title: z.string().trim().min(1).max(80),
    character: z.enum(characters),
    body: z.string().trim().min(1).max(4000),
  })
  .strict();
export const responseSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("react"), reaction: z.enum(reactions).nullable() }).strict(),
  z
    .object({ action: z.literal("reply"), id: z.uuid(), text: z.string().trim().min(1).max(500) })
    .strict(),
]);

export async function createInvitation() {
  const token = randomBytes(32).toString("base64url");
  const store = await database();
  await store.db.collection<Invitation>("invitations").replaceOne(
    { _id: "angel" },
    {
      hash: digest(token),
      expiresAt: new Date(Date.now() + ANGEL_AGE * 1000),
      credentialFingerprint: digest(process.env.OWNER_PASSWORD_HASH || ""),
    },
    { upsert: true },
  );
  return token;
}
export async function hasAngelAccess(token?: string) {
  if (!token || !/^[\w-]{43}$/.test(token)) return false;
  const store = await database();
  return Boolean(
    await store.db.collection<Invitation>("invitations").findOne(
      {
        _id: "angel",
        hash: digest(token),
        expiresAt: { $gt: new Date() },
        credentialFingerprint: digest(process.env.OWNER_PASSWORD_HASH || ""),
      },
      { projection: { _id: 1 } },
    ),
  );
}
export async function revokeInvitation() {
  await (await database()).db.collection<Invitation>("invitations").deleteOne({ _id: "angel" });
}

export async function readLetter(id: string) {
  const letter = await (
    await database()
  ).db
    .collection<LoveLetter & { _id: string }>("letters")
    .findOne({ _id: id }, { projection: { _id: 0 } });
  if (!letter) throw new KeepsakeError(404, "This letter is no longer in the letterbox.");
  return letter;
}
export async function saveLetter(input: z.infer<typeof letterSchema>, create: boolean) {
  const data = letterSchema.parse(input);
  const store = await database();
  return transaction(store, async (session) => {
    // Serialize creations so concurrent requests cannot exceed the library limit.
    await store.boards.updateOne({ _id: "main" }, { $inc: { keepsakeVersion: 1 } }, { session });
    const letters = store.db.collection<LoveLetter & { _id: string }>("letters");
    const previous = await letters.findOne({ _id: data.id }, { session });
    if (create && previous) return previous.id;
    if (!create && !previous) throw new KeepsakeError(404, "This letter no longer exists.");
    if (!previous && (await letters.countDocuments({}, { session })) >= 100)
      throw new KeepsakeError(
        409,
        "Your letterbox holds 100 letters. Remove one before adding another.",
      );
    const now = new Date().toISOString();
    await letters.replaceOne(
      { _id: data.id },
      { ...data, createdAt: previous?.createdAt || now, updatedAt: now },
      { session, upsert: true },
    );
    return data.id;
  });
}
export async function deleteLetter(id: string) {
  await (
    await database()
  ).db
    .collection<LoveLetter & { _id: string }>("letters")
    .deleteOne({ _id: id });
}
export async function readConversation(stickerId: string) {
  const store = await database();
  return transaction(store, async (session) => {
    const sticker = await store.stickers.findOne(
      { _id: stickerId },
      { session, projection: { reaction: 1 } },
    );
    if (!sticker) throw new KeepsakeError(404, "This moment could not be found.");
    const replies = await store.db
      .collection<Reply>("replies")
      .find({ stickerId }, { session, projection: { _id: 0 } })
      .sort({ createdAt: 1, id: 1 })
      .toArray();
    return { reaction: sticker.reaction || null, replies };
  });
}
export async function reactToSticker(stickerId: string, reaction: Reaction | null) {
  const result = await (
    await database()
  ).stickers.updateOne({ _id: stickerId }, { $set: { reaction } });
  if (!result.matchedCount) throw new KeepsakeError(404, "This moment could not be found.");
}
export async function addReply(stickerId: string, id: string, text: string, from: Reply["from"]) {
  const store = await database();
  return transaction(store, async (session) => {
    const replies = store.db.collection<Reply & { _id: string }>("replies");
    const existing = await replies.findOne({ _id: id }, { session });
    if (existing) {
      if (existing.stickerId !== stickerId || existing.from !== from)
        throw new KeepsakeError(409, "Please try sending this reply again.");
      return;
    }
    const sticker = await store.stickers.findOneAndUpdate(
      { _id: stickerId, $or: [{ replyCount: { $exists: false } }, { replyCount: { $lt: 100 } }] },
      { $inc: { replyCount: 1 } },
      { session },
    );
    if (!sticker)
      throw new KeepsakeError(409, "This moment is unavailable or already has 100 replies.");
    await replies.insertOne(
      { _id: id, id, stickerId, text, from, createdAt: new Date().toISOString() },
      { session },
    );
  });
}
export async function exportKeepsakes() {
  const store = await database();
  return {
    letters: await store.db
      .collection<LoveLetter>("letters")
      .find({}, { projection: { _id: 0 } })
      .sort({ createdAt: 1 })
      .toArray(),
    replies: await store.db
      .collection<Reply>("replies")
      .find({}, { projection: { _id: 0 } })
      .sort({ createdAt: 1, id: 1 })
      .toArray(),
  };
}
export async function deleteReply(stickerId: string, replyId: string, from: Reply["from"]) {
  const store = await database();
  await transaction(store, async (session) => {
    const replies = store.db.collection<Reply & { _id: string }>("replies");
    const reply = await replies.findOne({ _id: replyId, stickerId }, { session });
    if (!reply) return;
    if (from !== "owner" && reply.from !== from)
      throw new KeepsakeError(403, "You can only remove your own replies.");
    await replies.deleteOne({ _id: replyId, stickerId }, { session });
    await store.stickers.updateOne({ _id: stickerId }, { $inc: { replyCount: -1 } }, { session });
  });
}
