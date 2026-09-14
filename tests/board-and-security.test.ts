import assert from "node:assert/strict";
import { before, beforeEach, after, test } from "node:test";
import { randomUUID, scryptSync } from "node:crypto";
import { mkdirSync, mkdtempSync } from "node:fs";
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
    store.boards.updateOne(
      { _id: "main" },
      {
        $set: { ...defaultSettings, positiveCount: 0, negativeCount: 0, totalStickers: 0 },
        $unset: { legacyImportHash: "" },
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
  assert.equal(data.version, 1);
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
