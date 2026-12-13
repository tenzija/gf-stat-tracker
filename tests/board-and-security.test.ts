import assert from "node:assert/strict";
import { before, beforeEach, after, test } from "node:test";
import { randomUUID, scryptSync } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { parseEnv } from "node:util";
import { resolve, join } from "node:path";
import Database from "better-sqlite3";
import { NextRequest } from "next/server";
import {
  addSticker,
  consumeRateLimit,
  database,
  closeDatabase,
  defaultSettings,
  readBoard,
  transaction,
  type Store,
} from "../src/lib/database";
import {
  createSession,
  hasSession,
  ownerConfigured,
  removeSession,
  SESSION_COOKIE,
  verifyPassword,
} from "../src/lib/auth";
import { safeOrigin } from "../src/lib/http";
import { POST as postSticker } from "../src/app/api/stickers/route";
import { GET as getBoard, PATCH as patchBoard } from "../src/app/api/board/route";
import { DELETE as logout, POST as login } from "../src/app/api/session/route";
import { GET as exportBoard } from "../src/app/api/export/route";
import { startTestMongo } from "./mongo-test-server.mjs";
import { importSqlite } from "../scripts/lib/import-sqlite";
import sharp from "sharp";
import { ANGEL_COOKIE, createInvitation, hasAngelAccess, saveLetter } from "../src/lib/keepsakes";
import { POST as createLetter } from "../src/app/api/letters/route";
import {
  GET as getLetter,
  PATCH as editLetter,
  DELETE as removeLetter,
} from "../src/app/api/letters/[id]/route";
import { POST as acceptInvitation } from "../src/app/api/recipient/route";
import { POST as inviteAngel, DELETE as revokeAngel } from "../src/app/api/recipient/invite/route";
import {
  GET as getReplies,
  POST as postReply,
  DELETE as removeReply,
} from "../src/app/api/replies/[id]/route";
import { POST as uploadPhoto } from "../src/app/api/photos/route";
import { GET as getPhoto } from "../src/app/api/photos/[id]/route";
import { PATCH as attachPhoto } from "../src/app/api/stickers/[id]/photo/route";
import { GET as getRoom, PATCH as patchRoom } from "../src/app/api/room/route";
import { POST as postDaily } from "../src/app/api/room/daily/route";
import { GET as getWishes, POST as postWish } from "../src/app/api/wishes/route";
import { PATCH as patchWish, DELETE as deleteWish } from "../src/app/api/wishes/[id]/route";
import {
  dailyHello,
  visitDay,
  readRoom,
  saveRoom,
  addWish,
  readWishes,
} from "../src/lib/world-store";
import { defaultRoom, layoutProblem } from "../src/lib/world";
import { getTreasure, canEquipTreasure, emptyTreasures } from "../src/lib/treasures";
import { changeRepair, readRepair } from "../src/lib/repair-store";
import { GET as getRepair, PATCH as patchRepair } from "../src/app/api/repairs/[id]/route";
import { GET as getActivity, POST as postActivity } from "../src/app/api/activity/route";
import { GET as getMemories } from "../src/app/api/memories/route";
import { GET as getMoment } from "../src/app/api/moments/[id]/route";
import { readActivity, markActivityRead } from "../src/lib/living-store";
import { roomLight } from "../src/lib/living";
import { addReply, readLetter } from "../src/lib/keepsakes";
import { initializeFreshDatabase } from "../scripts/fresh-start.mjs";

let server: Awaited<ReturnType<typeof startTestMongo>>;
let store: Store;
const password = "a-test-only-password-not-used-by-the-app";
const salt = "0123456789abcdef0123456789abcdef";
const passwordHash = "scrypt:" + salt + ":" + scryptSync(password, salt, 64).toString("hex");

before(
  async () => {
    server = await startTestMongo();
    // Override any inherited credentials. Tests can only touch this loopback server.
    process.env.MONGODB_URI = server.getUri();
    process.env.MONGODB_DB = "love_arcade_test";
    process.env.APP_URL = "https://angel.example.com";
    process.env.TRUST_PROXY = "false";
    store = await database();
  },
  { timeout: 300_000 },
);

beforeEach(async () => {
  process.env.OWNER_PASSWORD_HASH = passwordHash;
  await Promise.all([
    store.stickers.deleteMany({}),
    store.milestones.deleteMany({}),
    store.sessions.deleteMany({}),
    store.rateLimits.deleteMany({}),
    ...[
      "letters",
      "photos",
      "replies",
      "invitations",
      "rooms",
      "wishes",
      "repairs",
      "activity_reads",
    ].map((name) => store.db.collection(name).deleteMany({})),
    store.boards.updateOne(
      { _id: "main" },
      {
        $set: { ...defaultSettings, positiveCount: 0, negativeCount: 0, totalStickers: 0 },
        $unset: { legacyImportHash: "", mendedCount: "" },
      },
    ),
  ]);
});
after(async () => {
  await closeDatabase();
  await server?.stop();
});

function sticker(kind: "plus" | "minus" = "plus") {
  return { id: randomUUID(), kind, character: "kitty" as const, note: "You made my day brighter." };
}
function request(
  path: string,
  method: string,
  body?: unknown,
  token?: string,
  origin = "https://angel.example.com",
) {
  return new NextRequest("https://angel.example.com" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      ...(token ? { Cookie: SESSION_COOKIE + "=" + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

test("an empty board has real zero scores and no fabricated memories", async () => {
  const board = await readBoard();
  assert.equal(board.positiveCount, 0);
  assert.equal(board.negativeCount, 0);
  assert.equal(board.score, 0);
  assert.deepEqual(board.milestones, []);
  assert.deepEqual(board.stickers, []);
});

test("fresh setup isolates all content and can resume without resetting progress", async () => {
  const name = "fresh_isolated";
  const plan = {
    instanceId: randomUUID(),
    name: "My Sarica Bubamarica",
    dedication: "Just for you.",
  };
  await addSticker(sticker());
  await initializeFreshDatabase(store.client, plan, name, store.db.databaseName);
  const fresh = store.client.db(name);
  const boards = fresh.collection<{
    _id: string;
    name: string;
    positiveCount: number;
    negativeCount: number;
    totalStickers: number;
  }>("boards");
  const board = await boards.findOne({ _id: "main" });
  assert.equal(board?.name, plan.name);
  assert.equal(board?.positiveCount, 0);
  assert.equal(board?.negativeCount, 0);
  assert.equal(board?.totalStickers, 0);
  assert.deepEqual(
    (await fresh.listCollections({}, { nameOnly: true }).toArray())
      .map((entry) => entry.name)
      .sort(),
    ["boards", "provisioning"],
  );
  assert.equal((await readBoard()).positiveCount, 1, "source history is preserved");
  await boards.updateOne({ _id: "main" }, { $set: { positiveCount: 3 } });
  await initializeFreshDatabase(store.client, plan, name, store.db.databaseName);
  assert.equal((await boards.findOne({ _id: "main" }))?.positiveCount, 3);
});

test("fresh setup refuses occupied databases and another setup's reservation", async () => {
  const plan = { instanceId: randomUUID(), name: "A new gift", dedication: "Just for you." };
  const occupied = store.client.db("fresh_occupied");
  await occupied.collection("memories").insertOne({ note: "Keep this memory." });
  await assert.rejects(
    initializeFreshDatabase(store.client, plan, occupied.databaseName, store.db.databaseName),
    /already contains collections/,
  );
  assert.equal(await occupied.collection("memories").countDocuments(), 1);
  assert.equal(await occupied.collection("boards").countDocuments(), 0);
  await initializeFreshDatabase(store.client, plan, "fresh_reserved", store.db.databaseName);
  await assert.rejects(
    initializeFreshDatabase(
      store.client,
      { ...plan, instanceId: randomUUID() },
      "fresh_reserved",
      store.db.databaseName,
    ),
    /another setup/,
  );
  await assert.rejects(
    initializeFreshDatabase(store.client, plan, store.db.databaseName, store.db.databaseName),
    /own valid name/,
  );
});

test("fresh setup command preserves credentials and resumes with an updated cluster connection", () => {
  const directory = mkdtempSync(resolve("test-results", "fresh-setup-"));
  const source = `MONGODB_URI=${server.getUri()}\nMONGODB_DB=previous_gift\nOWNER_PASSWORD_HASH=previous-hash\n`;
  writeFileSync(join(directory, ".env.local"), source);
  const run = () => {
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", resolve("scripts/fresh-start.mjs"), "--project", "isolated-gift"],
      { cwd: directory, encoding: "utf8", timeout: 20_000, windowsHide: true },
    );
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  run();
  const saved = join(directory, "data", "fresh-start", "isolated-gift");
  const productionPath = join(saved, ".env.production");
  const production = parseEnv(readFileSync(productionPath, "utf8"));
  const local = parseEnv(readFileSync(join(directory, ".env.local"), "utf8"));
  const access = readFileSync(join(saved, "owner-access.txt"), "utf8");
  assert.equal(readFileSync(join(saved, "previous.env.local"), "utf8"), source);
  assert.notEqual(production.MONGODB_DB, "previous_gift");
  assert.notEqual(local.MONGODB_DB, production.MONGODB_DB);
  assert.notEqual(production.OWNER_PASSWORD_HASH, "previous-hash");
  assert.ok(production.OWNER_PASSWORD_HASH);
  assert.equal(local.OWNER_PASSWORD_HASH, production.OWNER_PASSWORD_HASH);
  const stale = { ...production, MONGODB_URI: "mongodb://127.0.0.1:1" };
  writeFileSync(
    productionPath,
    Object.entries(stale)
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join("\n"),
  );
  const output = run();
  const resumed = parseEnv(readFileSync(productionPath, "utf8"));
  assert.equal(resumed.MONGODB_URI, server.getUri());
  assert.equal(resumed.OWNER_PASSWORD_HASH, production.OWNER_PASSWORD_HASH);
  assert.equal(readFileSync(join(saved, "owner-access.txt"), "utf8"), access);
  assert.equal(output.includes(production.OWNER_PASSWORD_HASH), false);
});

test("preparation stages fresh credentials without touching MongoDB or exporting placeholder credentials", async () => {
  const directory = mkdtempSync(resolve("test-results", "fresh-prepare-"));
  const localPath = join(directory, ".env.local");
  writeFileSync(localPath, `MONGODB_URI=${server.getUri()}\nMONGODB_DB=previous_gift\n`);
  const run = (prepare: boolean) =>
    spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        resolve("scripts/fresh-start.mjs"),
        "--project",
        "prepared-gift",
        ...(prepare ? ["--prepare-only"] : []),
      ],
      { cwd: directory, encoding: "utf8", timeout: 10_000, windowsHide: true },
    );
  const first = run(true);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /No database connection or verification was performed/);
  const directoryPath = join(directory, "data", "fresh-start", "prepared-gift");
  const productionPath = join(directoryPath, ".env.production");
  const production = parseEnv(readFileSync(productionPath, "utf8"));
  const local = parseEnv(readFileSync(localPath, "utf8"));
  assert.equal(
    (await store.client.db(production.MONGODB_DB).listCollections().toArray()).length,
    0,
  );
  assert.equal((await store.client.db(local.MONGODB_DB).listCollections().toArray()).length, 0);
  const passwordFile = readFileSync(join(directoryPath, "owner-access.txt"), "utf8");
  const placeholder = "mongodb+srv://gift:<db_password>@cluster.example.com/";
  writeFileSync(
    localPath,
    Object.entries({ ...local, MONGODB_URI: placeholder })
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join("\n"),
  );
  const second = run(true);
  assert.equal(second.status, 0, second.stderr);
  const prepared = parseEnv(readFileSync(productionPath, "utf8"));
  assert.equal(prepared.MONGODB_URI, "");
  assert.equal(prepared.OWNER_PASSWORD_HASH, production.OWNER_PASSWORD_HASH);
  assert.equal(readFileSync(join(directoryPath, "owner-access.txt"), "utf8"), passwordFile);
  assert.equal(parseEnv(readFileSync(localPath, "utf8")).MONGODB_URI, placeholder);
  const rejected = run(false);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /Set a complete MONGODB_URI/);
  assert.equal(rejected.stderr.includes(placeholder), false);
});

test("large sparkle journeys load older sticker pages and all milestones across cursor batches", async () => {
  const createdAt = new Date().toISOString();
  const stickers = Array.from({ length: 330 }, (_, index) => {
    const entry = sticker();
    return { ...entry, _id: entry.id, sequence: index + 1, createdAt };
  });
  await store.stickers.insertMany(stickers);
  await store.milestones.insertMany(
    Array.from({ length: 110 }, (_, index) => ({
      _id: index + 1,
      id: index + 1,
      positiveCount: (index + 1) * 3,
      createdAt,
    })),
  );
  await store.boards.updateOne(
    { _id: "main" },
    { $set: { positiveCount: 330, totalStickers: 330 } },
  );
  const page = await readBoard(120);
  assert.equal(page.stickers.length, 120);
  assert.equal(page.stickers.at(-1)?.id, stickers[210].id);
  assert.equal(page.milestones.length, 110);
  assert.equal(page.hasMore, true);
  const complete = await readBoard(1000);
  assert.equal(complete.stickers.length, 330);
  assert.equal(complete.hasMore, false);
});

test("the third positive sticker unlocks a milestone independently of minus stickers", async () => {
  await addSticker(sticker());
  await addSticker(sticker("minus"));
  assert.equal((await addSticker(sticker())).milestone, null);
  const result = await addSticker(sticker());
  assert.equal(result.milestone?.positiveCount, 3);
  assert.equal(result.board.score, 2);
  const afterMinus = await addSticker(sticker("minus"));
  assert.equal(afterMinus.board.positiveCount, 3);
  assert.equal(afterMinus.board.milestones.length, 1);
});

test("concurrent awards unlock every third milestone exactly once", async () => {
  const results = await Promise.all(Array.from({ length: 18 }, () => addSticker(sticker())));
  assert.deepEqual(
    results
      .flatMap((result) => (result.milestone ? [result.milestone.positiveCount] : []))
      .sort((a, b) => a - b),
    [3, 6, 9, 12, 15, 18],
  );
  const board = await readBoard();
  assert.equal(board.positiveCount, 18);
  assert.equal(board.stickers.length, 18);
  assert.equal(board.milestones.length, 6);
});

test("simultaneous retries cannot duplicate a sticker, counter, or milestone", async () => {
  await addSticker(sticker());
  await addSticker(sticker());
  const input = sticker();
  const results = await Promise.all(Array.from({ length: 6 }, () => addSticker(input)));
  assert.equal(results.filter((result) => !result.duplicate).length, 1);
  const board = await readBoard();
  assert.equal(board.totalStickers, 3);
  assert.equal(board.milestones.length, 1);
});

test("scores can be negative without changing positive progress", async () => {
  await addSticker(sticker("minus"));
  await addSticker(sticker("minus"));
  const board = await readBoard();
  assert.equal(board.score, -2);
  assert.equal(board.positiveCount, 0);
  assert.deepEqual(board.milestones, []);
});

test("transaction failure rolls back counter changes", async () => {
  await assert.rejects(
    transaction(store, async (session) => {
      await store.boards.updateOne(
        { _id: "main" },
        { $inc: { positiveCount: 1, totalStickers: 1 } },
        { session },
      );
      throw new Error("Simulated failure between counter and sticker writes");
    }),
    /Simulated failure/,
  );
  assert.equal((await readBoard()).totalStickers, 0);
  assert.equal((await addSticker(sticker())).board.totalStickers, 1);
});

test("invalid input is rejected before storage changes", async () => {
  await assert.rejects(addSticker({ ...sticker(), character: "unknown" as "kitty" }));
  assert.equal((await readBoard()).totalStickers, 0);
});

test("limited collections retain complete counts and milestones and omit database internals", async () => {
  for (let index = 0; index < 7; index++) await addSticker(sticker());
  const board = await readBoard(2);
  assert.equal(board.stickers.length, 2);
  assert.equal(board.totalStickers, 7);
  assert.equal(board.milestones.length, 2);
  assert.equal(board.hasMore, true);
  assert.equal("_id" in board.stickers[0], false);
  assert.equal("sequence" in board.stickers[0], false);
  assert.equal("_id" in board.milestones[0], false);
});

test("password checks remain salted scrypt and fail closed without configuration", async () => {
  assert.equal(ownerConfigured(), true);
  assert.equal(await verifyPassword(password), true);
  assert.equal(await verifyPassword("wrong"), false);
  process.env.OWNER_PASSWORD_HASH = "";
  assert.equal(ownerConfigured(), false);
  assert.equal(await verifyPassword(""), false);
});

test("sessions reject tampering, expired records, logout, and password rotation", async () => {
  const token = await createSession();
  assert.equal(await hasSession(token), true);
  assert.equal(await hasSession(token.slice(0, -2) + "XX"), false);
  await store.sessions.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1) } });
  assert.equal(await hasSession(token), false);
  const next = await createSession();
  await removeSession(next);
  assert.equal(await hasSession(next), false);
  const rotated = await createSession();
  process.env.OWNER_PASSWORD_HASH = passwordHash.replace(salt, "f".repeat(32));
  assert.equal(await hasSession(rotated), false);
});

test("TTL indexes clean sessions and rate limits, and sticker ordering is unique", async () => {
  const sessions = await store.sessions.indexes();
  const limits = await store.rateLimits.indexes();
  const stickers = await store.stickers.indexes();
  assert.ok(sessions.some((index) => index.key.expiresAt === 1 && index.expireAfterSeconds === 0));
  assert.ok(limits.some((index) => index.key.expiresAt === 1 && index.expireAfterSeconds === 0));
  assert.ok(stickers.some((index) => index.key.sequence === -1 && index.unique));
});

test("mutations require exact same-origin requests with an Origin header", () => {
  assert.equal(safeOrigin(request("/api/stickers", "POST", sticker())), true);
  assert.equal(
    safeOrigin(request("/api/stickers", "POST", sticker(), undefined, "https://evil.example.com")),
    false,
  );
  assert.equal(safeOrigin(new NextRequest("https://angel.example.com/api/stickers")), false);
});

test("visitors and cross-origin requests cannot write to MongoDB", async () => {
  assert.equal((await postSticker(request("/api/stickers", "POST", sticker()))).status, 401);
  assert.equal(
    (await patchBoard(request("/api/board", "PATCH", { name: "Changed", dedication: "No." })))
      .status,
    401,
  );
  assert.equal(
    (
      await postSticker(
        request(
          "/api/stickers",
          "POST",
          sticker(),
          await createSession(),
          "https://evil.example.com",
        ),
      )
    ).status,
    403,
  );
  assert.equal((await readBoard()).totalStickers, 0);
});

test("owner API accepts valid stickers and rejects blank, oversized, and invalid input", async () => {
  const token = await createSession();
  assert.equal((await postSticker(request("/api/stickers", "POST", sticker(), token))).status, 201);
  assert.equal(
    (await postSticker(request("/api/stickers", "POST", { ...sticker(), note: "   " }, token)))
      .status,
    400,
  );
  assert.equal(
    (
      await postSticker(
        request("/api/stickers", "POST", { ...sticker(), note: "x".repeat(9000) }, token),
      )
    ).status,
    400,
  );
  assert.equal(
    (await postSticker(request("/api/stickers", "POST", { ...sticker(), kind: "bogus" }, token)))
      .status,
    400,
  );
  assert.equal((await readBoard()).totalStickers, 1);
});

test("rate limits remain atomic when many instances hit the same key", async () => {
  const results = await Promise.all(
    Array.from({ length: 12 }, () => consumeRateLimit("concurrent", 5, 60_000)),
  );
  assert.equal(results.filter((result) => result.allowed).length, 5);
});

test("expired rate limits reset even before TTL cleanup runs", async () => {
  const now = Date.now() + 60_000;
  assert.equal((await consumeRateLimit("expiry", 2, 1000, now)).allowed, true);
  assert.equal((await consumeRateLimit("expiry", 2, 1000, now + 100)).allowed, true);
  assert.equal((await consumeRateLimit("expiry", 2, 1000, now + 200)).allowed, false);
  assert.equal((await consumeRateLimit("expiry", 2, 1000, now + 1100)).allowed, true);
});

test("changing forwarded headers does not bypass login throttling", async () => {
  for (let index = 0; index < 5; index++) {
    const attempt = request("/api/session", "POST", { password: "wrong" });
    attempt.headers.set("x-forwarded-for", "192.0.2." + index);
    assert.equal((await login(attempt)).status, 401);
  }
  const blocked = await login(request("/api/session", "POST", { password }));
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
});

test("login issues an HttpOnly strict cookie and logout revokes the stored session", async () => {
  const response = await login(request("/api/session", "POST", { password }));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie")!, /HttpOnly/i);
  assert.match(response.headers.get("set-cookie")!, /SameSite=strict/i);
  const token = response.cookies.get(SESSION_COOKIE)!.value;
  assert.equal(await hasSession(token), true);
  assert.equal((await logout(request("/api/session", "DELETE", undefined, token))).status, 200);
  assert.equal(await hasSession(token), false);
});

test("exports require owner access and contain the complete history", async () => {
  await addSticker(sticker());
  assert.equal((await exportBoard(request("/api/export", "GET"))).status, 401);
  const response = await exportBoard(
    request("/api/export", "GET", undefined, await createSession()),
  );
  const data = await response.json();
  assert.equal(data.version, 5);
  assert.equal(data.totalStickers, 1);
  assert.equal(data.stickers.length, 1);
});

function legacyFixture() {
  mkdirSync("test-results", { recursive: true });
  const path = join(mkdtempSync(resolve("test-results", "legacy-")), "source.sqlite");
  const db = new Database(path);
  const now = new Date().toISOString();
  db.exec(
    "CREATE TABLE settings (id INTEGER PRIMARY KEY, name TEXT, dedication TEXT); CREATE TABLE stickers (id TEXT PRIMARY KEY, kind TEXT, character TEXT, note TEXT, created_at TEXT); CREATE TABLE milestones (id INTEGER PRIMARY KEY, positive_count INTEGER, created_at TEXT);",
  );
  db.prepare("INSERT INTO settings VALUES (1, ?, ?)").run(
    "My Angel",
    "Our memories should stay with us.",
  );
  const entries = [sticker(), sticker("minus"), sticker(), sticker()];
  for (const entry of entries)
    db.prepare("INSERT INTO stickers VALUES (?, ?, ?, ?, ?)").run(
      entry.id,
      entry.kind,
      entry.character,
      entry.note,
      now,
    );
  db.prepare("INSERT INTO milestones VALUES (1, 3, ?)").run(now);
  db.close();
  return { path, entries };
}

test("legacy import preserves IDs, notes, dates, scores, milestones, and is repeatable", async () => {
  const fixture = legacyFixture();
  const first = await importSqlite(fixture.path, store);
  assert.equal(first.imported, true);
  const board = await readBoard();
  assert.equal(board.totalStickers, 4);
  assert.equal(board.score, 2);
  assert.equal(board.dedication, "Our memories should stay with us.");
  assert.deepEqual(
    board.stickers.map((entry) => entry.id),
    fixture.entries.toReversed().map((entry) => entry.id),
  );
  assert.equal(board.milestones.length, 1);
  await addSticker(sticker());
  assert.equal((await importSqlite(fixture.path, store)).imported, false);
  assert.equal((await readBoard()).totalStickers, 5);
  const original = new Database(fixture.path, { readonly: true });
  assert.equal(
    (original.prepare("SELECT COUNT(*) AS count FROM stickers").get() as { count: number }).count,
    4,
  );
  original.close();
});

test("legacy import refuses to overwrite an existing MongoDB board", async () => {
  const fixture = legacyFixture();
  await addSticker(sticker());
  await assert.rejects(importSqlite(fixture.path, store), /already contains different data/);
  assert.equal((await readBoard()).totalStickers, 1);
});

test("unavailable MongoDB returns a controlled 503, never an empty success or credentials", async () => {
  const uri = process.env.MONGODB_URI;
  await closeDatabase();
  process.env.MONGODB_URI = "";
  try {
    const response = await getBoard(request("/api/board", "GET"));
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.equal("stickers" in body, false);
    assert.ok(!JSON.stringify(body).includes("mongodb"));
  } finally {
    process.env.MONGODB_URI = uri;
    store = await database();
  }
});

const context = (id: string) => ({ params: Promise.resolve({ id }) });
function angelRequest(path: string, method: string, body: unknown, token: string) {
  const req = request(path, method, body);
  req.cookies.set(ANGEL_COOKIE, token);
  return req;
}
const letter = () => ({
  id: randomUUID(),
  title: "you need a little encouragement",
  character: "melody" as const,
  body: "My angel,\nyou make ordinary days feel magical. 💗",
});

test("owner creates, edits, and removes letters; summaries never preload their contents", async () => {
  const token = await createSession();
  const data = letter();
  assert.equal((await createLetter(request("/api/letters", "POST", data))).status, 401);
  assert.equal((await createLetter(request("/api/letters", "POST", data, token))).status, 201);
  assert.equal((await createLetter(request("/api/letters", "POST", data, token))).status, 201);
  const board = await readBoard();
  assert.equal(board.letters.length, 1);
  assert.equal("body" in board.letters[0], false);
  assert.equal("_id" in board.letters[0], false);
  const opened = await getLetter(request(`/api/letters/${data.id}`, "GET"), context(data.id));
  assert.equal((await opened.json()).body, data.body);
  assert.equal(
    (
      await editLetter(
        request(
          `/api/letters/${data.id}`,
          "PATCH",
          { ...data, body: "Still cheering you on." },
          token,
        ),
        context(data.id),
      )
    ).status,
    200,
  );
  assert.equal(
    (await createLetter(request("/api/letters", "POST", { ...letter(), body: " " }, token))).status,
    400,
  );
  assert.equal(
    (
      await createLetter(
        request("/api/letters", "POST", { ...letter(), body: "x".repeat(4001) }, token),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await createLetter(
        request("/api/letters", "POST", { ...letter(), body: "💗".repeat(2000) }, token),
      )
    ).status,
    201,
  );
  assert.equal(
    (
      await removeLetter(
        request(`/api/letters/${data.id}`, "DELETE", undefined, token),
        context(data.id),
      )
    ).status,
    200,
  );
  assert.equal(
    (await getLetter(request(`/api/letters/${data.id}`, "GET"), context(data.id))).status,
    404,
  );
  assert.equal((await readBoard()).totalStickers, 0);
});

test("private invitations are hashed, scoped, revocable, and invalidated by owner password changes", async () => {
  const ownerToken = await createSession();
  assert.equal((await inviteAngel(request("/api/recipient/invite", "POST"))).status, 401);
  const issued = await inviteAngel(request("/api/recipient/invite", "POST", undefined, ownerToken));
  const { token } = await issued.json();
  assert.equal(await hasAngelAccess(token), true);
  assert.equal(
    JSON.stringify(await store.db.collection("invitations").findOne({})).includes(token),
    false,
  );
  assert.equal(
    (
      await acceptInvitation(
        request("/api/recipient", "POST", { token }, undefined, "https://evil.example.com"),
      )
    ).status,
    403,
  );
  const accepted = await acceptInvitation(request("/api/recipient", "POST", { token }));
  assert.equal(accepted.status, 200);
  assert.match(accepted.headers.get("set-cookie")!, /HttpOnly/i);
  assert.match(accepted.headers.get("set-cookie")!, /SameSite=strict/i);
  assert.equal(
    (await postSticker(angelRequest("/api/stickers", "POST", sticker(), token))).status,
    401,
  );
  assert.equal(
    (await createLetter(angelRequest("/api/letters", "POST", letter(), token))).status,
    401,
  );
  assert.equal(
    (await patchBoard(angelRequest("/api/board", "PATCH", { name: "No", dedication: "No" }, token)))
      .status,
    401,
  );
  assert.equal(
    (await exportBoard(angelRequest("/api/export", "GET", undefined, token))).status,
    401,
  );
  const replacement = await createInvitation();
  assert.equal(await hasAngelAccess(token), false);
  assert.equal(await hasAngelAccess(replacement), true);
  process.env.OWNER_PASSWORD_HASH = "changed";
  assert.equal(await hasAngelAccess(replacement), false);
  process.env.OWNER_PASSWORD_HASH = passwordHash;
  assert.equal(
    (await revokeAngel(request("/api/recipient/invite", "DELETE", undefined, ownerToken))).status,
    200,
  );
  assert.equal(await hasAngelAccess(replacement), false);
});

test("expired invitations are rejected even without TTL cleanup", async () => {
  const token = await createInvitation();
  await store.db.collection("invitations").updateOne({}, { $set: { expiresAt: new Date(0) } });
  assert.equal(await hasAngelAccess(token), false);
  assert.equal((await acceptInvitation(request("/api/recipient", "POST", { token }))).status, 401);
});

test("only invited girlfriend can react; replies are private and cannot impersonate the owner", async () => {
  const entry = sticker();
  await addSticker(entry);
  const ownerToken = await createSession();
  const token = await createInvitation();
  const path = `/api/replies/${entry.id}`;
  assert.equal((await getReplies(request(path, "GET"), context(entry.id))).status, 401);
  assert.equal(
    (
      await postReply(
        request(path, "POST", { action: "react", reaction: "love" }),
        context(entry.id),
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await postReply(
        request(path, "POST", { action: "react", reaction: "love" }, ownerToken),
        context(entry.id),
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await postReply(
        angelRequest(path, "POST", { action: "react", reaction: "love" }, token),
        context(entry.id),
      )
    ).status,
    200,
  );
  const id = randomUUID();
  const payload = { action: "reply", id, text: "This made my day!" };
  assert.equal(
    (
      await postReply(
        angelRequest(path, "POST", { ...payload, from: "owner" }, token),
        context(entry.id),
      )
    ).status,
    400,
  );
  await postReply(angelRequest(path, "POST", payload, token), context(entry.id));
  await postReply(angelRequest(path, "POST", payload, token), context(entry.id));
  const replyData = await (
    await getReplies(request(path, "GET", undefined, ownerToken), context(entry.id))
  ).json();
  assert.equal(replyData.replies.length, 1);
  assert.equal(replyData.replies[0].from, "angel");
  assert.equal(replyData.reaction, "love");
  const ownerReply = { action: "reply", id: randomUUID(), text: "Love you." };
  await postReply(request(path, "POST", ownerReply, ownerToken), context(entry.id));
  assert.equal(
    (
      await removeReply(
        angelRequest(path, "DELETE", { replyId: ownerReply.id }, token),
        context(entry.id),
      )
    ).status,
    403,
  );
  assert.equal(
    (await removeReply(angelRequest(path, "DELETE", { replyId: id }, token), context(entry.id)))
      .status,
    200,
  );
  const cleared = await postReply(
    angelRequest(path, "POST", { action: "react", reaction: null }, token),
    context(entry.id),
  );
  assert.equal((await cleared.json()).reaction, null);
  const board = await readBoard();
  assert.equal(board.totalStickers, 1);
  assert.equal(board.positiveCount, 1);
  assert.equal(board.stickers[0].replyCount, 1);
  assert.equal(board.milestones.length, 0);
  assert.equal(JSON.stringify(board).includes("Love you."), false);
});

test("simultaneous duplicate replies are stored and counted exactly once", async () => {
  const entry = sticker();
  await addSticker(entry);
  const token = await createInvitation();
  const path = `/api/replies/${entry.id}`;
  const payload = { action: "reply", id: randomUUID(), text: "One little reply." };
  const results = await Promise.all(
    Array.from({ length: 6 }, () =>
      postReply(angelRequest(path, "POST", payload, token), context(entry.id)),
    ),
  );
  assert.ok(results.every((response) => response.status === 200));
  assert.equal((await readBoard()).stickers[0].replyCount, 1);
  assert.equal(await store.db.collection("replies").countDocuments({}), 1);
});

async function photoFixture(token?: string, id = randomUUID()) {
  const input = await sharp({
    create: { width: 2400, height: 1200, channels: 3, background: "#efadcc" },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const req = new NextRequest("https://angel.example.com/api/photos", {
    method: "POST",
    body: new Uint8Array(input),
    headers: {
      Origin: "https://angel.example.com",
      "Content-Type": "image/jpeg",
      "X-Photo-Id": id,
      ...(token ? { Cookie: `${SESSION_COOKIE}=${token}` } : {}),
    },
  });
  return { id, response: await uploadPhoto(req) };
}

test("photos are owner-only, decoded, resized, stripped of EXIF, and hidden until attached", async () => {
  assert.equal((await photoFixture()).response.status, 401);
  const token = await createSession();
  const { id, response } = await photoFixture(token);
  assert.equal(response.status, 201);
  const photo = await response.json();
  assert.equal(photo.width, 800);
  assert.equal(photo.height, 1600);
  assert.equal((await getPhoto(request(`/api/photos/${id}`, "GET"), context(id))).status, 404);
  const preview = await getPhoto(
    request(`/api/photos/${id}`, "GET", undefined, token),
    context(id),
  );
  assert.equal(preview.status, 200);
  const metadata = await sharp(Buffer.from(await preview.arrayBuffer())).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.exif, undefined);
  const entry = sticker();
  await addSticker({ ...entry, photoId: id });
  assert.deepEqual((await readBoard()).stickers[0].photo, photo);
  assert.equal((await getPhoto(request(`/api/photos/${id}`, "GET"), context(id))).status, 200);
  const stored = await store.db.collection("photos").findOne({ id });
  assert.equal(stored?.stickerId, entry.id);
  assert.equal(stored?.expiresAt, undefined);
  assert.equal("data" in (await readBoard()).stickers[0].photo!, false);
  const second = sticker();
  await assert.rejects(addSticker({ ...second, photoId: id }), /no longer available/);
  assert.equal((await readBoard()).totalStickers, 1);
});

test("photo replacement and removal preserve scores, clear old files, and retry safely", async () => {
  const token = await createSession();
  const first = await photoFixture(token);
  const second = await photoFixture(token);
  const entry = sticker();
  await addSticker({ ...entry, photoId: first.id });
  const path = `/api/stickers/${entry.id}/photo`;
  assert.equal(
    (await attachPhoto(request(path, "PATCH", { photoId: second.id }), context(entry.id))).status,
    401,
  );
  for (let attempt = 0; attempt < 2; attempt++)
    assert.equal(
      (await attachPhoto(request(path, "PATCH", { photoId: second.id }, token), context(entry.id)))
        .status,
      200,
    );
  assert.equal(
    (await getPhoto(request(`/api/photos/${first.id}`, "GET", undefined, token), context(first.id)))
      .status,
    404,
  );
  assert.equal(
    (await attachPhoto(request(path, "PATCH", { photoId: null }, token), context(entry.id))).status,
    200,
  );
  assert.equal(await store.db.collection("photos").countDocuments({}), 0);
  assert.equal((await readBoard()).score, 1);
  assert.equal((await readBoard()).stickers[0].photo, undefined);
});

test("upload rejects disguised SVGs, oversized streams, and cross-origin uploads", async () => {
  const token = await createSession();
  const headers = {
    Origin: "https://angel.example.com",
    "Content-Type": "image/png",
    "X-Photo-Id": randomUUID(),
    Cookie: `${SESSION_COOKIE}=${token}`,
  };
  const requestPhoto = (body: Uint8Array | string, customHeaders = headers) =>
    new NextRequest("https://angel.example.com/api/photos", {
      method: "POST",
      headers: customHeaders,
      body: typeof body === "string" ? body : new Uint8Array(body),
    });
  assert.equal(
    (
      await uploadPhoto(
        requestPhoto('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'),
      )
    ).status,
    400,
  );
  assert.equal((await uploadPhoto(requestPhoto(new Uint8Array(3_000_001)))).status, 413);
  assert.equal(
    (await uploadPhoto(requestPhoto("x", { ...headers, Origin: "https://evil.example.com" })))
      .status,
    403,
  );
  assert.equal(await store.db.collection("photos").countDocuments({}), 0);
});

test("keepsake exports include full letters and replies but never invitation credentials", async () => {
  const token = await createInvitation();
  const ownerToken = await createSession();
  const data = letter();
  await saveLetter(data, true);
  const entry = sticker();
  await addSticker(entry);
  await postReply(
    angelRequest(
      `/api/replies/${entry.id}`,
      "POST",
      { action: "reply", id: randomUUID(), text: "Our little memory." },
      token,
    ),
    context(entry.id),
  );
  const result = await (
    await exportBoard(request("/api/export", "GET", undefined, ownerToken))
  ).json();
  assert.equal(result.letters[0].body, data.body);
  assert.equal(result.replies[0].text, "Our little memory.");
  assert.equal(JSON.stringify(result).includes(token), false);
  assert.equal(JSON.stringify(result).includes("credentialFingerprint"), false);
});

test("bedrooms are viewable but only owner or invited angel can save", async () => {
  assert.equal((await getRoom()).status, 200);
  assert.equal((await readRoom()).revision, 0);
  const data = { revision: 0, config: structuredClone(defaultRoom) };
  data.config.companion.name = "Cloudy";
  assert.equal((await patchRoom(request("/api/room", "PATCH", data))).status, 401);
  const token = await createInvitation();
  const response = await patchRoom(angelRequest("/api/room", "PATCH", data, token));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).room.config.companion.name, "Cloudy");
  assert.equal((await readRoom()).revision, 1);
  assert.equal((await readBoard()).positiveCount, 0);
  const forged = request(
    "/api/room",
    "PATCH",
    { ...data, revision: 1 },
    undefined,
    "https://other.example",
  );
  forged.cookies.set(ANGEL_COOKIE, token);
  assert.equal((await patchRoom(forged)).status, 403);
  await revokeAngel(request("/api/recipient/invite", "DELETE", undefined, await createSession()));
  assert.equal(
    (await patchRoom(angelRequest("/api/room", "PATCH", { ...data, revision: 1 }, token))).status,
    401,
  );
  assert.equal(
    (await postDaily(angelRequest("/api/room/daily", "POST", undefined, token))).status,
    401,
  );
});

test("room unlocks are checked against earned positives, never submitted progress or net score", async () => {
  const config = structuredClone(defaultRoom);
  config.setup = "duo";
  await assert.rejects(saveRoom({ revision: 0, config }), { status: 403 });
  for (let i = 0; i < 3; i++) await addSticker(sticker());
  for (let i = 0; i < 4; i++) await addSticker(sticker("minus"));
  const room = await saveRoom({ revision: 0, config });
  assert.equal(room.milestones, 1);
  assert.equal(room.config.setup, "duo");
  const response = await patchRoom(
    request(
      "/api/room",
      "PATCH",
      { config, revision: 1, visits: 100, milestones: 99 },
      await createSession(),
    ),
  );
  assert.equal(response.status, 400);
  config.companion.accessory = "flower";
  await assert.rejects(saveRoom({ revision: 1, config }), { status: 403 });
  config.companion.accessory = "bow";
  config.avatar.outfit = "peach";
  await assert.rejects(saveRoom({ revision: 1, config }), { status: 403 });
});

test("room rejects out-of-bounds and colliding furniture, but permits rugs underneath", async () => {
  assert.equal(layoutProblem(defaultRoom.layout), null);
  const config = structuredClone(defaultRoom);
  config.layout.bed.x = 2.9;
  await assert.rejects(saveRoom({ revision: 0, config }), { status: 400 });
  config.layout.bed = { ...config.layout.desk };
  await assert.rejects(saveRoom({ revision: 0, config }), { status: 400 });
  config.layout = structuredClone(defaultRoom.layout);
  config.layout.rug = { x: config.layout.bed.x, z: config.layout.bed.z, turn: 1 };
  assert.equal((await saveRoom({ revision: 0, config })).revision, 1);
});

test("simultaneous room saves detect conflicts instead of losing another device's changes", async () => {
  const one = structuredClone(defaultRoom),
    two = structuredClone(defaultRoom);
  one.companion.name = "One";
  two.companion.name = "Two";
  const results = await Promise.allSettled([
    saveRoom({ revision: 0, config: one }),
    saveRoom({ revision: 0, config: two }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const failed = results.find((r) => r.status === "rejected");
  assert.equal(failed?.status === "rejected" && failed.reason.status, 409);
  assert.equal((await readRoom()).revision, 1);
});

test("daily hellos use the home timezone, including DST transitions", () => {
  assert.equal(visitDay(new Date("2026-09-25T21:59:59Z")), "2026-09-25");
  assert.equal(visitDay(new Date("2026-09-25T22:00:00Z")), "2026-09-26");
  assert.equal(visitDay(new Date("2026-12-25T22:59:59Z")), "2026-12-25");
  assert.equal(visitDay(new Date("2026-12-25T23:00:00Z")), "2026-12-26");
  assert.equal(visitDay(new Date("2026-10-25T00:59:59Z")), "2026-10-25");
  assert.equal(visitDay(new Date("2026-10-25T01:00:00Z")), "2026-10-25");
});

test("concurrent daily gifts award once, survive gaps, and never change score or room revision", async () => {
  const date = new Date("2026-01-01T12:00:00Z");
  const results = await Promise.all(Array.from({ length: 6 }, () => dailyHello(date)));
  assert.equal(results.filter((r) => r.awarded).length, 1);
  assert.equal((await readRoom()).visits, 1);
  assert.equal((await dailyHello(new Date("2026-01-15T12:00:00Z"))).room.visits, 2);
  const third = await dailyHello(new Date("2026-02-21T12:00:00Z"));
  assert.equal(third.room.visits, 3);
  const config = structuredClone(defaultRoom);
  config.companion.accessory = "flower";
  assert.equal((await saveRoom({ revision: 0, config })).config.companion.accessory, "flower");
  assert.equal((await readBoard()).positiveCount, 0);
});

test("a daily hello and decoration save preserve both updates", async () => {
  const config = structuredClone(defaultRoom);
  config.palette = "lilac";
  await Promise.all([saveRoom({ revision: 0, config }), dailyHello()]);
  const room = await readRoom();
  assert.equal(room.config.palette, "lilac");
  assert.equal(room.revision, 1);
  assert.equal(room.visits, 1);
  assert.equal(room.claimedToday, true);
  assert.equal((await postDaily(request("/api/room/daily", "POST"))).status, 401);
});

test("wishes stay private, persist idempotently, and cannot impersonate the owner", async () => {
  const token = await createInvitation(),
    data = { id: randomUUID(), text: "A private picnic", category: "together" };
  assert.equal((await getWishes(request("/api/wishes", "GET"))).status, 401);
  assert.equal((await postWish(request("/api/wishes", "POST", data))).status, 401);
  assert.equal(
    (await postWish(angelRequest("/api/wishes", "POST", { ...data, from: "owner" }, token))).status,
    400,
  );
  const results = await Promise.all(
    Array.from({ length: 3 }, () => postWish(angelRequest("/api/wishes", "POST", data, token))),
  );
  assert.ok(results.every((r) => r.status === 201));
  const wishes = await readWishes();
  assert.equal(wishes.length, 1);
  assert.equal(wishes[0].from, "angel");
  const board = JSON.stringify(await readBoard());
  assert.equal(board.includes(data.text), false);
  assert.equal(JSON.stringify(await readRoom()).includes(data.text), false);
  await revokeAngel(request("/api/recipient/invite", "DELETE", undefined, await createSession()));
  assert.equal((await getWishes(angelRequest("/api/wishes", "GET", undefined, token))).status, 401);
});

test("angel can edit only her waiting wishes; owner plans and fulfills them", async () => {
  const token = await createInvitation(),
    owner = await createSession();
  const data = { id: randomUUID(), text: "Matching mugs", category: "treat" as const },
    path = `/api/wishes/${data.id}`;
  await addWish(data, "angel");
  assert.equal(
    (
      await patchWish(
        angelRequest(path, "PATCH", { revision: 0, text: "Matching pink mugs" }, token),
        context(data.id),
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await patchWish(
        angelRequest(path, "PATCH", { revision: 1, status: "fulfilled" }, token),
        context(data.id),
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await patchWish(
        request(path, "PATCH", { revision: 1, status: "planned", note: "Saturday!" }, owner),
        context(data.id),
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await patchWish(
        angelRequest(path, "PATCH", { revision: 2, text: "Change planned wish" }, token),
        context(data.id),
      )
    ).status,
    403,
  );
  assert.equal(
    (await deleteWish(angelRequest(path, "DELETE", { revision: 2 }, token), context(data.id)))
      .status,
    409,
  );
  assert.equal(
    (
      await patchWish(
        request(path, "PATCH", { revision: 2, status: "fulfilled" }, owner),
        context(data.id),
      )
    ).status,
    200,
  );
  assert.equal((await readWishes())[0].status, "fulfilled");
  assert.equal((await readWishes())[0].note, "Saturday!");
  assert.equal((await readBoard()).positiveCount, 0);
  const ownerWish = { ...data, id: randomUUID() };
  await addWish(ownerWish, "owner");
  assert.equal(
    (
      await patchWish(
        angelRequest(`/api/wishes/${ownerWish.id}`, "PATCH", { revision: 0, text: "No" }, token),
        context(ownerWish.id),
      )
    ).status,
    403,
  );
});

test("wish edits use revision conflicts, validate content, and require same-origin mutations", async () => {
  const owner = await createSession(),
    id = randomUUID(),
    path = `/api/wishes/${id}`;
  await addWish({ id, text: "A mountain cabin", category: "dream" }, "owner");
  const results = await Promise.all(
    ["First plan", "Second plan"].map((note) =>
      patchWish(request(path, "PATCH", { revision: 0, note }, owner), context(id)),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(
    (
      await patchWish(
        request(path, "PATCH", { revision: 1, text: "x".repeat(281) }, owner),
        context(id),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await patchWish(
        request(path, "PATCH", { revision: 1, note: "Forged" }, owner, "https://bad.example"),
        context(id),
      )
    ).status,
    403,
  );
  assert.equal(
    (await deleteWish(request(path, "DELETE", { revision: 0 }, owner), context(id))).status,
    409,
  );
  assert.equal(
    (await deleteWish(request(path, "DELETE", { revision: 1 }, owner), context(id))).status,
    200,
  );
  assert.equal((await readWishes()).length, 0);
});

test("wish jar limit is enforced under concurrent creation and deletions free space", async () => {
  const now = new Date().toISOString();
  await store.db.collection<{ _id: string }>("wishes").insertMany(
    Array.from({ length: 99 }, () => {
      const id = randomUUID();
      return {
        _id: id,
        id,
        text: "A small wish",
        category: "treat",
        from: "angel",
        status: "waiting",
        note: "",
        revision: 0,
        createdAt: now,
        updatedAt: now,
      };
    }),
  );
  const results = await Promise.allSettled(
    Array.from({ length: 2 }, () =>
      addWish({ id: randomUUID(), text: "One more", category: "together" }, "angel"),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(await store.db.collection("wishes").countDocuments(), 100);
});

test("owner exports include room progress and private wishes without invitation tokens", async () => {
  const token = await createInvitation();
  await dailyHello();
  await addWish({ id: randomUUID(), text: "Our private wish", category: "together" }, "angel");
  const result = await (
    await exportBoard(request("/api/export", "GET", undefined, await createSession()))
  ).json();
  assert.equal(result.version, 5);
  assert.equal(result.room.visits, 1);
  assert.equal(result.wishes[0].text, "Our private wish");
  assert.equal(JSON.stringify(result).includes(token), false);
});

test("every sparkle tier has a stable unique collectible and rarity never goes backwards", () => {
  const names = new Set<string>();
  let rank = -1;
  for (let tier = 1; tier <= 5000; tier++) {
    const reward = getTreasure(tier);
    assert.equal(reward.positiveCount, tier * 3);
    assert.equal(names.has(reward.name), false);
    names.add(reward.name);
    assert.ok(reward.rarity.rank >= rank);
    rank = reward.rarity.rank;
    assert.ok(reward.slot === "room" || reward.slot === "companion");
    assert.deepEqual(reward, getTreasure(tier));
  }
  assert.equal(getTreasure(4).rarity.name, "Rare");
  assert.equal(getTreasure(8).rarity.name, "Epic");
  assert.equal(getTreasure(12).rarity.name, "Legendary");
  assert.equal(getTreasure(20).rarity.name, "Mythic");
  assert.equal(getTreasure(40).rarity.name, "Celestial");
  assert.ok(getTreasure(21).edition > 1);
  assert.throws(() => getTreasure(0));
  assert.throws(() => getTreasure(1.5));
  assert.throws(() => getTreasure(Number.MAX_SAFE_INTEGER));
  assert.equal(canEquipTreasure(2, "room", 99), false);
});

test("historical room saves normalize new slots without resetting a decorated room", async () => {
  const legacy = structuredClone(defaultRoom) as Partial<typeof defaultRoom>;
  delete legacy.treasures;
  const layout = { ...defaultRoom.layout } as Partial<typeof defaultRoom.layout>;
  delete layout.treasure;
  const config = { ...legacy, palette: "lilac", layout };
  await store.db
    .collection<{ _id: string }>("rooms")
    .insertOne({ _id: "main", ...{ config, revision: 7, visits: 4, lastVisit: "2026-01-02" } });
  const room = await readRoom();
  assert.equal(room.config.palette, "lilac");
  assert.equal(room.visits, 4);
  assert.equal(room.revision, 7);
  assert.deepEqual(room.config.treasures, emptyTreasures);
  assert.deepEqual(room.config.layout.treasure, defaultRoom.layout.treasure);
  assert.equal((await saveRoom({ revision: 7, config: room.config })).revision, 8);
});

test("earned collectibles equip without claiming, enforce slots and survive minus stickers", async () => {
  const config = structuredClone(defaultRoom);
  config.treasures.room = 1;
  await assert.rejects(saveRoom({ revision: 0, config }), { status: 403 });
  for (let i = 0; i < 6; i++) await addSticker(sticker());
  for (let i = 0; i < 7; i++) await addSticker(sticker("minus"));
  config.treasures.companion = 2;
  const room = await saveRoom({ revision: 0, config });
  assert.deepEqual(room.config.treasures, {
    room: 1,
    companion: 2,
    repairRoom: false,
    repairCompanion: false,
  });
  config.treasures.room = 2;
  await assert.rejects(saveRoom({ revision: 1, config }), { status: 403 });
  config.treasures.room = 3;
  await assert.rejects(saveRoom({ revision: 1, config }), { status: 403 });
  config.treasures.room = 1;
  config.treasures.repairRoom = true;
  await assert.rejects(saveRoom({ revision: 1, config }), { status: 403 });
  assert.equal((await readBoard()).score, -1);
});

test("an equipped treasure stand respects furniture collisions; an empty stand reserves no floor space", async () => {
  const config = structuredClone(defaultRoom);
  config.layout.treasure = { ...config.layout.seat };
  assert.equal(layoutProblem(config.layout), null);
  assert.notEqual(layoutProblem(config.layout, true), null);
  await saveRoom({ revision: 0, config });
  await store.boards.updateOne({ _id: "main" }, { $set: { positiveCount: 3 } });
  config.treasures.room = 1;
  await assert.rejects(saveRoom({ revision: 1, config }), { status: 400 });
});

const reflection = (revision = 0) => ({
  action: "submit" as const,
  revision,
  approach: "talk" as const,
  reflection: "I want us to understand each other.",
  plan: "Let’s make time for a quiet conversation.",
});

test("repair quests are private, require minus stickers, and use the invitation/owner roles", async () => {
  const minus = sticker("minus"),
    plus = sticker();
  await addSticker(minus);
  await addSticker(plus);
  const angel = await createInvitation(),
    owner = await createSession(),
    path = `/api/repairs/${minus.id}`;
  assert.equal((await getRepair(request(path, "GET"), context(minus.id))).status, 401);
  assert.equal(
    (await patchRepair(request(path, "PATCH", reflection()), context(minus.id))).status,
    401,
  );
  assert.equal(
    (await patchRepair(request(path, "PATCH", reflection(), owner), context(minus.id))).status,
    403,
  );
  assert.equal(
    (
      await patchRepair(
        angelRequest(`/api/repairs/${plus.id}`, "PATCH", reflection(), angel),
        context(plus.id),
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await getRepair(
        angelRequest(`/api/repairs/${randomUUID()}`, "GET", undefined, angel),
        context(randomUUID()),
      )
    ).status,
    404,
  );
  assert.equal(
    (await patchRepair(angelRequest(path, "PATCH", reflection(), angel), context(minus.id))).status,
    200,
  );
  assert.equal(
    (
      await patchRepair(
        angelRequest(path, "PATCH", { action: "acknowledge", revision: 1, note: "Forged" }, angel),
        context(minus.id),
      )
    ).status,
    403,
  );
  const response = await getRepair(request(path, "GET", undefined, owner), context(minus.id));
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal((await response.json()).quest.reflection, reflection().reflection);
  assert.equal(JSON.stringify(await readBoard()).includes(reflection().reflection), false);
  assert.equal(JSON.stringify(await readRoom()).includes(reflection().reflection), false);
  await revokeAngel(request("/api/recipient/invite", "DELETE", undefined, owner));
  assert.equal(
    (await getRepair(angelRequest(path, "GET", undefined, angel), context(minus.id))).status,
    401,
  );
});

test("simultaneous reflection retries and acknowledgements record one mended story", async () => {
  const entry = sticker("minus");
  await addSticker(entry);
  await Promise.all(Array.from({ length: 5 }, () => changeRepair(entry.id, reflection(), "angel")));
  assert.equal((await readRepair(entry.id)).quest?.revision, 1);
  const input = {
    action: "acknowledge" as const,
    revision: 1,
    note: "Thank you for making space for us.",
  };
  const results = await Promise.all(
    Array.from({ length: 5 }, () => changeRepair(entry.id, input, "owner")),
  );
  assert.equal(results.filter((r) => !r.duplicate).length, 1);
  assert.equal((await readRoom(true)).mendedCount, 1);
  assert.equal((await readRepair(entry.id)).quest?.revision, 2);
  assert.equal(await store.db.collection("repairs").countDocuments(), 1);
  const board = await readBoard();
  assert.equal(board.score, -1);
  assert.equal(board.negativeCount, 1);
  assert.equal(board.positiveCount, 0);
  assert.equal(board.milestones.length, 0);
  const config = structuredClone(defaultRoom);
  config.treasures.repairRoom = true;
  config.treasures.repairCompanion = true;
  assert.equal((await saveRoom({ revision: 0, config })).config.treasures.repairRoom, true);
  assert.equal("mendedCount" in (await readRoom()), false);
  assert.equal("mendedCount" in (await (await getRoom()).json()).room, false);
});

test("repair editing uses revision conflicts and finished stories cannot be silently rewritten", async () => {
  const entry = sticker("minus");
  await addSticker(entry);
  await changeRepair(entry.id, reflection(), "angel");
  const results = await Promise.allSettled(
    ["First next step", "Different next step"].map((plan) =>
      changeRepair(entry.id, { ...reflection(1), plan }, "angel"),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(
    changeRepair(entry.id, { action: "acknowledge", revision: 1, note: "Old reflection" }, "owner"),
    { status: 409 },
  );
  await changeRepair(
    entry.id,
    { action: "acknowledge", revision: 2, note: "Thanks for sharing this." },
    "owner",
  );
  await assert.rejects(changeRepair(entry.id, reflection(3), "angel"), { status: 409 });
  await assert.rejects(
    changeRepair(entry.id, { action: "acknowledge", revision: 3, note: "Overwrite" }, "owner"),
    { status: 409 },
  );
  assert.equal((await readRepair(entry.id)).quest?.ownerNote, "Thanks for sharing this.");
});

test("repair payloads reject blank, oversized, injected and cross-origin submissions", async () => {
  const entry = sticker("minus");
  await addSticker(entry);
  const token = await createInvitation(),
    path = `/api/repairs/${entry.id}`;
  for (const input of [
    { ...reflection(), reflection: " ", plan: " " },
    { ...reflection(), reflection: "a".repeat(601) },
    { ...reflection(), plan: "a".repeat(281) },
    { ...reflection(), status: "mended" },
    { ...reflection(), mendedCount: 999 },
  ]) {
    assert.equal(
      (await patchRepair(angelRequest(path, "PATCH", input, token), context(entry.id))).status,
      400,
    );
  }
  const forged = request(path, "PATCH", reflection(), undefined, "https://other.example");
  forged.cookies.set(ANGEL_COOKIE, token);
  assert.equal((await patchRepair(forged, context(entry.id))).status, 403);
  assert.equal((await readRepair(entry.id)).quest, null);
  const onlyPlan = { ...reflection(), reflection: "", plan: "Can we talk this through?" };
  assert.equal(
    (await patchRepair(angelRequest(path, "PATCH", onlyPlan, token), context(entry.id))).status,
    200,
  );
});

test("repair exports include private history; more repairs do not mint positive tier rewards", async () => {
  for (let i = 0; i < 2; i++) {
    const entry = sticker("minus");
    await addSticker(entry);
    await changeRepair(entry.id, reflection(), "angel");
    await changeRepair(
      entry.id,
      { action: "acknowledge", revision: 1, note: "We’re growing together." },
      "owner",
    );
  }
  const owner = await createSession();
  const data = await (await exportBoard(request("/api/export", "GET", undefined, owner))).json();
  assert.equal(data.version, 5);
  assert.equal(data.repairs.length, 2);
  assert.equal(data.room.mendedCount, 2);
  assert.equal(data.room.milestones, 0);
  const angel = await createInvitation();
  assert.equal(
    (await (await getRoom(angelRequest("/api/room", "GET", undefined, angel))).json()).room
      .mendedCount,
    2,
  );
  const config = structuredClone(defaultRoom);
  config.treasures.companion = 2;
  await assert.rejects(saveRoom({ revision: 0, config }), { status: 403 });
});

test("living inboxes are private, scoped by role, and revoked with the invitation", async () => {
  const angel = await createInvitation(),
    owner = await createSession();
  const entry = sticker();
  await addSticker(entry);
  await addReply(entry.id, randomUUID(), "Her private hello", "angel");
  await addReply(entry.id, randomUUID(), "His private hello", "owner");
  const note = letter();
  await saveLetter(note, true);
  assert.equal((await getActivity(request("/api/activity", "GET"))).status, 401);
  const response = await getActivity(angelRequest("/api/activity", "GET", undefined, angel));
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const feed = await response.json();
  assert.ok(feed.items.some((item: { title: string }) => item.title === "His private hello"));
  assert.ok(!JSON.stringify(feed).includes("Her private hello"));
  assert.ok(!JSON.stringify(feed).includes(note.body));
  const personal = await (
    await getActivity(request("/api/activity", "GET", undefined, owner))
  ).json();
  assert.equal(personal.total, 1);
  assert.equal(personal.items[0].title, "Her private hello");
  assert.equal(
    (await getMoment(request(`/api/moments/${entry.id}`, "GET"), context(entry.id))).status,
    401,
  );
  const moment = await (
    await getMoment(
      angelRequest(`/api/moments/${entry.id}`, "GET", undefined, angel),
      context(entry.id),
    )
  ).json();
  assert.equal(moment.id, entry.id);
  assert.equal("sequence" in moment, false);
  assert.equal(
    (await getMoment(angelRequest("/api/moments/no", "GET", undefined, angel), context("no")))
      .status,
    400,
  );
  await revokeAngel(request("/api/recipient/invite", "DELETE", undefined, owner));
  assert.equal(
    (await getActivity(angelRequest("/api/activity", "GET", undefined, angel))).status,
    401,
  );
});

test("read bookmarks sync by role, retry once, and an edited letter becomes unread again", async () => {
  const note = letter();
  await saveLetter(note, true);
  const item = (await readActivity("angel")).items[0];
  await Promise.all(
    Array.from({ length: 6 }, () =>
      markActivityRead("angel", { kind: item.kind, id: item.id, version: item.version }),
    ),
  );
  const read = await readActivity("angel");
  assert.equal(read.total, 0);
  assert.deepEqual(read.readLetters, [note.id]);
  assert.equal(read.unreadLetters, 0);
  assert.equal(await store.db.collection("activity_reads").countDocuments(), 1);
  await assert.rejects(
    markActivityRead("owner", { kind: "letter", id: item.id, version: item.version }),
    { status: 404 },
  );
  await store.db
    .collection<{ _id: string } & Record<string, unknown>>("letters")
    .updateOne(
      { _id: note.id },
      { $set: { body: "New words", updatedAt: "2030-01-01T00:00:00.000Z" } },
    );
  const changed = await readActivity("angel");
  assert.equal(changed.unreadLetters, 1);
  assert.deepEqual(changed.readLetters, []);
  await assert.rejects(
    markActivityRead("angel", { kind: item.kind, id: item.id, version: item.version }),
    { status: 409 },
  );
  assert.equal((await readActivity("angel")).total, 1);
});

test("activity read mutations reject forged versions, injected roles, and foreign origins", async () => {
  const angel = await createInvitation(),
    note = letter();
  await saveLetter(note, true);
  const input = { kind: "letter", id: note.id, version: (await readLetter(note.id)).updatedAt };
  assert.equal((await postActivity(request("/api/activity", "POST", input))).status, 401);
  const forged = request("/api/activity", "POST", input, undefined, "https://other.example");
  forged.cookies.set(ANGEL_COOKIE, angel);
  assert.equal((await postActivity(forged)).status, 403);
  assert.equal(
    (await postActivity(angelRequest("/api/activity", "POST", { ...input, role: "owner" }, angel)))
      .status,
    400,
  );
  assert.equal(
    (
      await postActivity(
        angelRequest("/api/activity", "POST", { ...input, version: "forged" }, angel),
      )
    ).status,
    409,
  );
  assert.equal(await store.db.collection("activity_reads").countDocuments(), 0);
  assert.equal(
    (await postActivity(angelRequest("/api/activity", "POST", input, angel))).status,
    200,
  );
});

test("owner tasks stay pending until the wish is planned or the reflection is acknowledged", async () => {
  const wishId = randomUUID();
  await addWish({ id: wishId, text: "A quiet picnic", category: "together" }, "angel");
  const minus = sticker("minus");
  await addSticker(minus);
  await changeRepair(minus.id, reflection(), "angel");
  const inbox = await readActivity("owner");
  assert.equal(inbox.total, 2);
  for (const item of inbox.items) {
    assert.equal(item.pending, true);
    await markActivityRead("owner", { kind: item.kind, id: item.id, version: item.version });
  }
  assert.equal((await readActivity("owner")).total, 2);
  assert.equal((await readActivity("angel")).total, 0);
  const owner = await createSession();
  assert.equal(
    (
      await patchWish(
        request(
          `/api/wishes/${wishId}`,
          "PATCH",
          { revision: 0, status: "planned", note: "Saturday" },
          owner,
        ),
        context(wishId),
      )
    ).status,
    200,
  );
  await changeRepair(minus.id, { action: "acknowledge", revision: 1, note: "Thank you" }, "owner");
  assert.equal((await readActivity("owner")).total, 0);
  assert.deepEqual((await readActivity("angel")).items.map((item) => item.kind).sort(), [
    "repair",
    "wish",
  ]);
});

test("inboxes paginate all unread items with exact totals, independent of the board limit", async () => {
  const createdAt = new Date().toISOString();
  await store.db.collection<{ _id: string } & Record<string, unknown>>("replies").insertMany(
    Array.from({ length: 35 }, (_, index) => ({
      _id: `reply-${index.toString().padStart(2, "0")}`,
      id: `reply-${index}`,
      from: "angel",
      stickerId: randomUUID(),
      text: `Private reply ${index}`,
      createdAt,
    })),
  );
  const pages = await Promise.all([0, 1, 2].map((page) => readActivity("owner", page)));
  assert.deepEqual(
    pages.map((page) => page.items.length),
    [12, 12, 11],
  );
  assert.ok(pages.every((page) => page.total === 35));
  assert.equal(new Set(pages.flatMap((page) => page.items.map((item) => item.id))).size, 35);
});

test("the photo gallery reaches old attached photos with stable cursor pagination", async () => {
  const createdAt = new Date().toISOString();
  const entries = Array.from({ length: 150 }, (_, index) => {
    const entry = sticker();
    return {
      ...entry,
      _id: entry.id,
      sequence: index + 1,
      createdAt,
      ...(index < 30 ? { photo: { id: randomUUID(), width: 400, height: 300 } } : {}),
    };
  });
  await store.stickers.insertMany(entries);
  await store.db.collection<{ _id: string } & Record<string, unknown>>("photos").insertOne({
    _id: randomUUID(),
    data: Buffer.from("Unattached private upload"),
    expiresAt: new Date(Date.now() + 60000),
  });
  const first = await (await getMemories(request("/api/memories", "GET"))).json();
  assert.equal(first.items.length, 24);
  assert.equal(first.items[0].id, entries[29].id);
  assert.equal(first.next, 7);
  assert.equal("sequence" in first.items[0], false);
  const second = await (
    await getMemories(request(`/api/memories?before=${first.next}`, "GET"))
  ).json();
  assert.equal(second.items.length, 6);
  assert.equal(second.next, null);
  assert.equal(new Set([...first.items, ...second.items].map((item) => item.id)).size, 30);
  assert.ok(!JSON.stringify(first).includes("Unattached private upload"));
});

test("daily throwbacks are real older positive photo memories and remain stable for the day", async () => {
  const positive = sticker(),
    minus = sticker("minus");
  await addSticker(positive);
  await addSticker(minus);
  await store.stickers.updateMany(
    {},
    {
      $set: {
        photo: { id: randomUUID(), width: 400, height: 400 },
        createdAt: "2026-01-01T12:00:00.000Z",
      },
    },
  );
  const now = new Date("2026-06-03T13:00:00Z");
  assert.equal((await readActivity("angel", 0, now)).memory?.id, positive.id);
  assert.deepEqual(
    (await readActivity("angel", 0, now)).memory,
    (await readActivity("angel", 0, new Date("2026-06-03T18:00:00Z"))).memory,
  );
  assert.equal((await readActivity("owner", 0, now)).memory, null);
});

test("room ambience survives saves, validates choices, and follows Belgrade's daylight-saving timezone", async () => {
  const owner = await createSession();
  const legacy = structuredClone(defaultRoom) as Partial<typeof defaultRoom>;
  delete legacy.ambience;
  await store.db
    .collection<{ _id: string } & Record<string, unknown>>("rooms")
    .insertOne({ _id: "main", config: legacy, revision: 8, visits: 4, lastVisit: null });
  assert.equal((await readRoom()).config.ambience, "auto");
  const config = (await readRoom()).config;
  config.ambience = "sunset";
  const response = await patchRoom(request("/api/room", "PATCH", { revision: 8, config }, owner));
  assert.equal(response.status, 200);
  assert.equal((await readRoom()).config.ambience, "sunset");
  assert.equal((await readRoom()).visits, 4);
  assert.equal(
    (
      await patchRoom(
        request(
          "/api/room",
          "PATCH",
          { revision: 9, config: { ...config, ambience: "untrusted" } },
          owner,
        ),
      )
    ).status,
    400,
  );
  assert.equal(roomLight("auto", new Date("2026-07-01T05:00:00Z")), "morning");
  assert.equal(roomLight("auto", new Date("2026-07-01T15:00:00Z")), "sunset");
  assert.equal(roomLight("auto", new Date("2026-07-01T19:00:00Z")), "night");
  assert.equal(roomLight("auto", new Date("2026-01-01T05:00:00Z")), "night");
  assert.equal(roomLight("sunset", new Date("2026-01-01T05:00:00Z")), "sunset");
});
