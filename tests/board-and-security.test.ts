import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { randomUUID, scryptSync } from "node:crypto";
import { NextRequest } from "next/server";
import { addSticker, consumeRateLimit, database, readBoard } from "../src/lib/database";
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
import { PATCH as patchBoard } from "../src/app/api/board/route";
import { DELETE as logout, POST as login } from "../src/app/api/session/route";
import { GET as exportBoard } from "../src/app/api/export/route";

process.env.DATABASE_PATH = ":memory:";
process.env.APP_URL = "https://angel.example.com";
process.env.TRUST_PROXY = "false";
const password = "a-test-only-password-not-used-by-the-app";
const salt = "0123456789abcdef0123456789abcdef";
const passwordHash = `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;

beforeEach(() => {
  process.env.OWNER_PASSWORD_HASH = passwordHash;
  database().exec(
    "DELETE FROM stickers; DELETE FROM milestones; DELETE FROM sessions; DELETE FROM rate_limits;",
  );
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
  return new NextRequest(`https://angel.example.com${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      ...(token ? { Cookie: `${SESSION_COOKIE}=${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

test("an empty board has real zero scores and no fabricated memories", () => {
  const board = readBoard();
  assert.equal(board.positiveCount, 0);
  assert.equal(board.negativeCount, 0);
  assert.equal(board.score, 0);
  assert.deepEqual(board.milestones, []);
  assert.deepEqual(board.stickers, []);
});

test("the third positive sticker unlocks a milestone, regardless of minus stickers", () => {
  addSticker(sticker());
  addSticker(sticker("minus"));
  assert.equal(addSticker(sticker()).milestone, null);
  const result = addSticker(sticker());
  assert.equal(result.milestone?.positiveCount, 3);
  assert.equal(result.board.score, 2);
  assert.equal(result.board.milestones.length, 1);
  const afterMinus = addSticker(sticker("minus"));
  assert.equal(afterMinus.board.positiveCount, 3);
  assert.equal(afterMinus.board.milestones.length, 1);
});

test("celebrations repeat every three positive stickers beyond the initial four milestones", () => {
  const unlocked = [];
  for (let index = 0; index < 18; index++) {
    const result = addSticker(sticker());
    if (result.milestone) unlocked.push(result.milestone.positiveCount);
  }
  assert.deepEqual(unlocked, [3, 6, 9, 12, 15, 18]);
});

test("retrying a timed-out sticker request cannot duplicate a sticker or celebration", () => {
  addSticker(sticker());
  addSticker(sticker());
  const input = sticker();
  const first = addSticker(input);
  const retry = addSticker(input);
  assert.equal(first.milestone?.id, 1);
  assert.equal(retry.duplicate, true);
  assert.equal(retry.milestone, null);
  assert.equal(retry.board.totalStickers, 3);
  assert.equal(retry.board.milestones.length, 1);
});

test("scores are allowed to be negative and never change positive progress", () => {
  addSticker(sticker("minus"));
  addSticker(sticker("minus"));
  assert.equal(readBoard().score, -2);
  assert.equal(readBoard().positiveCount, 0);
  assert.deepEqual(readBoard().milestones, []);
});

test("failed writes roll back without damaging the next valid write", () => {
  assert.throws(() => addSticker({ ...sticker(), character: "unknown" as "kitty" }));
  assert.equal(readBoard().totalStickers, 0);
  assert.equal(addSticker(sticker()).board.totalStickers, 1);
});

test("limiting the visible collection does not limit scores or earned milestones", () => {
  for (let index = 0; index < 7; index++) addSticker(sticker());
  const board = readBoard(2);
  assert.equal(board.stickers.length, 2);
  assert.equal(board.totalStickers, 7);
  assert.equal(board.positiveCount, 7);
  assert.equal(board.milestones.length, 2);
  assert.equal(board.hasMore, true);
});

test("owner passwords are checked against a salted scrypt hash", async () => {
  assert.equal(ownerConfigured(), true);
  assert.equal(await verifyPassword(password), true);
  assert.equal(await verifyPassword("wrong-password"), false);
  process.env.OWNER_PASSWORD_HASH = "";
  assert.equal(ownerConfigured(), false);
  assert.equal(await verifyPassword(""), false);
});

test("sessions reject tampering, expiration, logout, and password rotation", () => {
  const token = createSession();
  assert.equal(hasSession(token), true);
  assert.equal(hasSession(token.slice(0, -2) + "XX"), false);
  database()
    .prepare("UPDATE sessions SET expires_at = ?")
    .run(Date.now() - 1);
  assert.equal(hasSession(token), false);
  const next = createSession();
  removeSession(next);
  assert.equal(hasSession(next), false);
  const rotated = createSession();
  process.env.OWNER_PASSWORD_HASH = passwordHash.replace(salt, "f".repeat(32));
  assert.equal(hasSession(rotated), false);
});

test("mutations require exact same-origin requests, including an explicit Origin header", () => {
  assert.equal(safeOrigin(request("/api/stickers", "POST", sticker())), true);
  assert.equal(
    safeOrigin(request("/api/stickers", "POST", sticker(), undefined, "https://evil.example.com")),
    false,
  );
  assert.equal(safeOrigin(new NextRequest("https://angel.example.com/api/stickers")), false);
});

test("visitors and cross-origin requests cannot add stickers or personalize the board", async () => {
  assert.equal((await postSticker(request("/api/stickers", "POST", sticker()))).status, 401);
  assert.equal(
    (await patchBoard(request("/api/board", "PATCH", { name: "Changed", dedication: "No." })))
      .status,
    401,
  );
  const token = createSession();
  assert.equal(
    (
      await postSticker(
        request("/api/stickers", "POST", sticker(), token, "https://evil.example.com"),
      )
    ).status,
    403,
  );
  assert.equal(readBoard().totalStickers, 0);
});

test("owner API accepts valid stickers and rejects invalid, blank, and oversized input", async () => {
  const token = createSession();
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
  assert.equal(readBoard().totalStickers, 1);
});

test("rate limiting blocks excess attempts and recovers after the window expires", () => {
  assert.equal(consumeRateLimit("test", 2, 1000, 100).allowed, true);
  assert.equal(consumeRateLimit("test", 2, 1000, 200).allowed, true);
  assert.equal(consumeRateLimit("test", 2, 1000, 300).allowed, false);
  assert.equal(consumeRateLimit("test", 2, 1000, 1200).allowed, true);
});

test("login throttles guessing even when an attacker changes forwarding headers", async () => {
  for (let index = 0; index < 5; index++) {
    const attempt = request("/api/session", "POST", { password: "wrong" });
    attempt.headers.set("x-forwarded-for", `192.0.2.${index}`);
    assert.equal((await login(attempt)).status, 401);
  }
  const blocked = await login(request("/api/session", "POST", { password }));
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
});

test("successful login issues an HttpOnly strict cookie and logout revokes it", async () => {
  const response = await login(request("/api/session", "POST", { password }));
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=strict/i);
  const token = response.cookies.get(SESSION_COOKIE)!.value;
  assert.equal(hasSession(token), true);
  assert.equal((await logout(request("/api/session", "DELETE", undefined, token))).status, 200);
  assert.equal(hasSession(token), false);
});

test("keepsake exports require the owner and contain the complete board", async () => {
  addSticker(sticker());
  assert.equal(exportBoard(request("/api/export", "GET")).status, 401);
  const response = exportBoard(request("/api/export", "GET", undefined, createSession()));
  const data = await response.json();
  assert.equal(data.version, 1);
  assert.equal(data.totalStickers, 1);
  assert.match(response.headers.get("content-disposition")!, /attachment/);
});
