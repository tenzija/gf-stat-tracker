import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { startTestMongo } from "../tests/mongo-test-server.mjs";
import { MongoClient } from "mongodb";
import sharp from "sharp";
import { gift, giftTitle } from "../src/lib/gift.ts";

// This test boots the compiled app against its own database, never the gift's data.
const mongo = await startTestMongo();
const port = 3100;
const origin = `http://localhost:${port}`;
const password = randomBytes(18).toString("base64url");
const salt = randomBytes(16).toString("hex");
const hash = `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--port", String(port)],
  {
    env: {
      ...process.env,
      NODE_ENV: "production",
      APP_URL: origin,
      GIFT_NAME: gift.name,
      GIFT_DEDICATION: gift.dedication,
      MONGODB_URI: mongo.getUri(),
      MONGODB_DB: "love_arcade_smoke",
      OWNER_PASSWORD_HASH: hash,
      TRUST_PROXY: "false",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  },
);
let logs = "";
server.stdout.on("data", (chunk) => {
  logs += chunk.toString();
});
server.stderr.on("data", (chunk) => {
  logs += chunk.toString();
});
let cookie = "";
async function call(path, method = "GET", body, authenticated = false) {
  return fetch(`${origin}${path}`, {
    method,
    headers: {
      Origin: origin,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(authenticated ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    if (server.exitCode !== null) throw new Error(`Production server stopped: ${logs}`);
    try {
      const response = await call("/api/session");
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      /* Wait for startup. */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, `Production server did not start: ${logs}`);
  const page = await call("/");
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-frame-options"), "DENY");
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");
  const html = await page.text();
  assert.ok(html.includes(gift.name) && html.includes("Your sticker book"));
  assert.ok(html.includes(`content="${origin}/og.png"`));
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(!html.includes(hash) && !html.includes(password));
  const initial = await (await call("/api/board")).json();
  assert.equal(initial.name, gift.name);
  assert.equal(initial.positiveCount, 0);
  assert.equal(initial.negativeCount, 0);
  assert.equal(initial.totalStickers, 0);
  assert.deepEqual(initial.stickers, []);
  assert.deepEqual(initial.milestones, []);
  assert.deepEqual(initial.letters, []);
  const socialCard = await call("/og.png");
  assert.equal(socialCard.status, 200);
  assert.match(socialCard.headers.get("content-type"), /^image\/png/);
  const imageMetadata = await sharp(Buffer.from(await socialCard.arrayBuffer())).metadata();
  assert.equal(imageMetadata.width, 1200);
  assert.equal(imageMetadata.height, 630);
  const manifest = await (await call("/manifest.webmanifest")).json();
  assert.equal(manifest.name, giftTitle);
  for (const asset of [
    "/art/picnic.webp",
    "/icon.png",
    "/apple-icon.png",
    "/icon-512.png",
    "/characters/kitty.png",
    "/characters/melody.png",
    "/characters/cinna.png",
    "/characters/kuromi.png",
    "/_next/image?url=%2Fcharacters%2Fmelody.png&w=128&q=75",
  ]) {
    assert.equal((await call(asset)).status, 200, `${asset} must load`);
  }
  console.log(
    "PASS: production page, local artwork, image optimization, icons, sharing metadata, and security headers",
  );
  const entry = {
    id: randomUUID(),
    kind: "plus",
    character: "kitty",
    note: "An isolated production test.",
  };
  assert.equal((await call("/api/stickers", "POST", entry)).status, 401);
  const signedIn = await call("/api/session", "POST", { password });
  assert.equal(signedIn.status, 200);
  const setCookie = signedIn.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  cookie = setCookie.split(";")[0];
  for (let index = 0; index < 3; index++) {
    const response = await call("/api/stickers", "POST", { ...entry, id: randomUUID() }, true);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.milestone?.id ?? null, index === 2 ? 1 : null);
  }
  const minus = { ...entry, id: randomUUID(), kind: "minus" };
  await call("/api/stickers", "POST", minus, true);
  await call("/api/stickers", "POST", minus, true);
  const visible = await (await call("/api/board")).json();
  assert.equal(visible.positiveCount, 3);
  assert.equal(visible.negativeCount, 1);
  assert.equal(visible.score, 2);
  assert.equal(visible.milestones.length, 1);
  console.log(
    "PASS: owner login, visitor write protection, real persisted stickers, recurring milestone trigger, and retry safety",
  );
  assert.equal(
    (
      await call(
        "/api/board",
        "PATCH",
        { name: gift.name, dedication: "A private test dedication." },
        true,
      )
    ).status,
    200,
  );
  const exported = await call("/api/export", "GET", undefined, true);
  assert.equal((await exported.json()).stickers.length, 4);
  assert.equal((await call("/api/session", "DELETE", undefined, true)).status, 200);
  assert.equal(
    (await call("/api/stickers", "POST", { ...entry, id: randomUUID() }, true)).status,
    401,
  );
  assert.equal((await call("/missing-page")).status, 404);
  assert.doesNotMatch(
    logs,
    /ExperimentalWarning: SQLite/,
    "The MongoDB-backed app must not load legacy experimental SQLite code",
  );
  console.log(
    "PASS: personalization, complete keepsake export, session revocation, and custom 404",
  );
  if (process.argv.includes("--browser")) {
    const { checkKeepsakeBrowser } = await import("../tests/browser-keepsakes.mjs");
    await checkKeepsakeBrowser({
      origin,
      password,
      seedJourney: async (tiers) => {
        // High-tier rendering fixtures use only this harness's disposable loopback database.
        const uri = mongo.getUri();
        assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:/);
        const client = new MongoClient(uri);
        try {
          await client.connect();
          await client.withSession((session) =>
            session.withTransaction(async () => {
              const db = client.db("love_arcade_smoke");
              const board = await db.collection("boards").findOne({ _id: "main" }, { session });
              const stickers = [],
                milestones = [],
                createdAt = new Date().toISOString();
              for (let positive = board.positiveCount + 1; positive <= tiers * 3; positive++) {
                const id = randomUUID();
                stickers.push({
                  _id: id,
                  id,
                  kind: "plus",
                  character: "kitty",
                  note: `Browser fixture sparkle ${positive}`,
                  createdAt,
                  sequence: board.totalStickers + positive - board.positiveCount,
                });
                if (positive % 3 === 0)
                  milestones.push({
                    _id: positive / 3,
                    id: positive / 3,
                    positiveCount: positive,
                    createdAt,
                  });
              }
              if (stickers.length)
                await db.collection("stickers").insertMany(stickers, { session });
              if (milestones.length)
                await db.collection("milestones").insertMany(milestones, { session });
              await db.collection("boards").updateOne(
                { _id: "main" },
                {
                  $set: {
                    positiveCount: tiers * 3,
                    totalStickers: board.totalStickers + stickers.length,
                  },
                },
                { session },
              );
            }),
          );
        } finally {
          await client.close();
        }
      },
    });
  }
} finally {
  server.kill();
  await mongo.stop();
}
