import { MongoClient, MongoServerError, type ClientSession } from "mongodb";
import { z } from "zod";
import {
  characters,
  type Board,
  type Milestone,
  type Sticker,
  type LetterPreview,
  type MemoryPhoto,
} from "./types";
import { KeepsakeError } from "./keepsake-errors";

export const defaultSettings = {
  name: "My Angel",
  dedication:
    "For all the little things that make you, you. This little corner of the universe is yours.",
};
export type BoardDocument = {
  _id: string;
  name: string;
  dedication: string;
  positiveCount: number;
  negativeCount: number;
  totalStickers: number;
  legacyImportHash?: string;
  keepsakeVersion?: number;
  mendedCount?: number;
};
export type StickerDocument = Sticker & { _id: string; sequence: number };
export type MilestoneDocument = Milestone & { _id: number };
export type SessionDocument = { _id: string; credentialFingerprint: string; expiresAt: Date };
type RateLimitDocument = { _id: string; count: number; expiresAt: Date };

function collections(client: MongoClient, name: string) {
  const db = client.db(name);
  return {
    client,
    db,
    boards: db.collection<BoardDocument>("boards"),
    stickers: db.collection<StickerDocument>("stickers"),
    milestones: db.collection<MilestoneDocument>("milestones"),
    sessions: db.collection<SessionDocument>("sessions"),
    rateLimits: db.collection<RateLimitDocument>("rate_limits"),
  };
}
export type Store = ReturnType<typeof collections>;

// Reuse the pool across requests and development hot reloads. Connect lazily so
// builds never need database credentials or a live Atlas connection.
const state = globalThis as typeof globalThis & {
  loveArcadeMongo?: { client: MongoClient; ready: Promise<Store> };
};

async function initialize(client: MongoClient, name: string) {
  await client.connect();
  const store = collections(client, name);
  await Promise.all([
    store.stickers.createIndex({ sequence: -1 }, { unique: true }),
    store.milestones.createIndex({ positiveCount: 1 }, { unique: true }),
    store.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    store.rateLimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    store.db.collection("photos").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    store.db.collection("letters").createIndex({ createdAt: -1, id: -1 }),
    store.db.collection("replies").createIndex({ stickerId: 1, createdAt: 1, id: 1 }),
    store.db.collection("wishes").createIndex({ createdAt: -1, id: -1 }),
    store.db.collection("repairs").createIndex({ status: 1, updatedAt: -1, stickerId: 1 }),
    store.db.collection("replies").createIndex({ from: 1, createdAt: -1 }),
    store.db.collection("wishes").createIndex({ status: 1, from: 1, updatedAt: -1 }),
    store.stickers.createIndex(
      { sequence: -1 },
      { name: "published_photo_history", partialFilterExpression: { photo: { $exists: true } } },
    ),
  ]);
  try {
    await store.boards.updateOne(
      { _id: "main" },
      {
        $setOnInsert: { ...defaultSettings, positiveCount: 0, negativeCount: 0, totalStickers: 0 },
      },
      { upsert: true },
    );
  } catch (error) {
    // Another application instance may initialize the singleton concurrently.
    if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
  }
  return store;
}

export function database(): Promise<Store> {
  if (state.loveArcadeMongo) return state.loveArcadeMongo.ready;
  const uri = process.env.MONGODB_URI?.trim();
  const name = process.env.MONGODB_DB?.trim() || "love_arcade";
  if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri) || uri.includes("*****")) {
    throw new Error("Configure a complete MONGODB_URI in the server environment.");
  }
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(name))
    throw new Error("MONGODB_DB must be a valid database name.");
  const client = new MongoClient(uri, {
    appName: "love-arcade",
    maxPoolSize: 10,
    minPoolSize: 0,
    maxIdleTimeMS: 60_000,
    waitQueueTimeoutMS: 5_000,
    serverSelectionTimeoutMS: 5_000,
    connectTimeoutMS: 5_000,
    socketTimeoutMS: 10_000,
    retryWrites: true,
  });
  const ready = initialize(client, name).catch(async () => {
    delete state.loveArcadeMongo;
    await client.close().catch(() => undefined);
    // Never expose a connection string, credentials, or raw driver error to visitors.
    throw new Error(
      "The database is temporarily unavailable. Check the server's MongoDB configuration.",
    );
  });
  state.loveArcadeMongo = { client, ready };
  return ready;
}

export async function closeDatabase() {
  const connection = state.loveArcadeMongo;
  delete state.loveArcadeMongo;
  if (connection) {
    await connection.ready.catch(() => undefined);
    await connection.client.close();
  }
}

export async function transaction<T>(
  store: Store,
  operation: (session: ClientSession) => Promise<T>,
) {
  return store.client.withSession((session) =>
    session.withTransaction(() => operation(session), {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      readPreference: "primary",
      // Driver 7.6 incorrectly sends maxTimeMS on ordinary cursor getMore calls
      // when the timeout comes from withTransaction. Keep network timeouts on
      // the client and bound commits without enabling transaction-level CSOT.
      maxCommitTimeMS: 5_000,
    }),
  );
}

async function boardSnapshot(store: Store, session: ClientSession, limit: number): Promise<Board> {
  // The driver requires operations inside a transaction to be sequential.
  const settings = await store.boards.findOne({ _id: "main" }, { session });
  if (!settings) throw new Error("The board has not been initialized.");
  const stickers = await store.stickers
    .find({}, { session, projection: { _id: 0, sequence: 0 } })
    .sort({ sequence: -1 })
    .limit(limit)
    .toArray();
  const milestones = await store.milestones
    .find({}, { session, projection: { _id: 0 } })
    .sort({ id: 1 })
    .toArray();
  const letters = await store.db
    .collection<LetterPreview>("letters")
    .find({}, { session, projection: { _id: 0, body: 0, updatedAt: 0 } })
    .sort({ createdAt: -1, id: -1 })
    .toArray();
  return {
    name: settings.name,
    dedication: settings.dedication,
    positiveCount: settings.positiveCount,
    negativeCount: settings.negativeCount,
    totalStickers: settings.totalStickers,
    score: settings.positiveCount - settings.negativeCount,
    stickers,
    milestones,
    hasMore: settings.totalStickers > stickers.length,
    letters,
  };
}

export async function readBoard(limit = 60): Promise<Board> {
  const store = await database();
  return transaction(store, (session) => boardSnapshot(store, session, limit));
}

export const stickerSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(["plus", "minus"]),
    character: z.enum(characters),
    note: z.string().trim().min(1).max(180),
    photoId: z.uuid().optional(),
  })
  .strict();

export async function addSticker(input: z.infer<typeof stickerSchema>) {
  const data = stickerSchema.parse(input);
  const store = await database();
  return transaction(store, async (session) => {
    const existing = await store.stickers.findOne({ _id: data.id }, { session });
    if (existing)
      return { board: await boardSnapshot(store, session, 60), milestone: null, duplicate: true };
    let photo: MemoryPhoto | undefined;
    if (data.photoId) {
      const stored = await store.db
        .collection<MemoryPhoto & { _id: string; stickerId?: string; expiresAt?: Date }>("photos")
        .findOneAndUpdate(
          { _id: data.photoId, stickerId: { $exists: false }, expiresAt: { $gt: new Date() } },
          { $set: { stickerId: data.id }, $unset: { expiresAt: "" } },
          { session, returnDocument: "after" },
        );
      if (!stored)
        throw new KeepsakeError(409, "That photo is no longer available. Please choose it again.");
      photo = { id: stored.id, width: stored.width, height: stored.height };
    }
    // A shared counter serializes awards. On a write conflict, withTransaction
    // retries the whole operation, including this duplicate check.
    const counters = await store.boards.findOneAndUpdate(
      { _id: "main" },
      {
        $inc: {
          totalStickers: 1,
          positiveCount: data.kind === "plus" ? 1 : 0,
          negativeCount: data.kind === "minus" ? 1 : 0,
        },
      },
      { session, returnDocument: "after" },
    );
    if (!counters) throw new Error("The board has not been initialized.");
    const createdAt = new Date().toISOString();
    await store.stickers.insertOne(
      {
        id: data.id,
        kind: data.kind,
        character: data.character,
        note: data.note,
        ...(photo ? { photo } : {}),
        _id: data.id,
        sequence: counters.totalStickers,
        createdAt,
      },
      { session },
    );
    let milestone: Milestone | null = null;
    if (data.kind === "plus" && counters.positiveCount % 3 === 0) {
      milestone = {
        id: counters.positiveCount / 3,
        positiveCount: counters.positiveCount,
        createdAt,
      };
      await store.milestones.insertOne({ ...milestone, _id: milestone.id }, { session });
    }
    return { board: await boardSnapshot(store, session, 60), milestone, duplicate: false };
  });
}

export async function updateSettings(name: string, dedication: string) {
  const store = await database();
  return transaction(store, async (session) => {
    await store.boards.updateOne({ _id: "main" }, { $set: { name, dedication } }, { session });
    return boardSnapshot(store, session, 60);
  });
}

export async function consumeRateLimit(key: string, max: number, durationMs: number, now?: number) {
  const store = await database();
  const timestamp = now === undefined ? "$$NOW" : { $literal: new Date(now) };
  const expired = { $lte: [{ $ifNull: ["$expiresAt", new Date(0)] }, timestamp] };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const row = await store.rateLimits.findOneAndUpdate(
        { _id: key },
        [
          {
            $set: {
              count: { $cond: [expired, 1, { $add: ["$count", 1] }] },
              expiresAt: { $cond: [expired, { $add: [timestamp, durationMs] }, "$expiresAt"] },
            },
          },
        ],
        { upsert: true, returnDocument: "after" },
      );
      if (!row) throw new Error("Rate limit could not be checked.");
      return {
        allowed: row.count <= max,
        retryAfter: Math.min(
          Math.ceil(durationMs / 1000),
          Math.max(1, Math.ceil((row.expiresAt.getTime() - (now ?? Date.now())) / 1000)),
        ),
      };
    } catch (error) {
      // Simultaneous first requests can race on the unique key during upsert.
      if (!(error instanceof MongoServerError && error.code === 11000) || attempt === 2)
        throw error;
    }
  }
  throw new Error("Rate limit could not be checked.");
}
