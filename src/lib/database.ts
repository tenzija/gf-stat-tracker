import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { Board, Character, Milestone, Sticker, StickerKind } from "./types";

let db: DatabaseSync | undefined;
export function database() {
  if (db) return db;
  const path = process.env.DATABASE_PATH || "./data/love-arcade.sqlite";
  // The database belongs to the runtime's persistent disk, never to the deployment bundle.
  if (path !== ":memory:")
    mkdirSync(dirname(resolve(/* turbopackIgnore: true */ path)), { recursive: true });
  db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT NOT NULL, dedication TEXT NOT NULL);
    INSERT OR IGNORE INTO settings VALUES (1, 'My Angel', 'For all the little things that make you, you. This little corner of the universe is yours.');
    CREATE TABLE IF NOT EXISTS stickers (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('plus', 'minus')),
      character TEXT NOT NULL CHECK (character IN ('kitty', 'melody', 'cinna', 'kuromi')),
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS stickers_created ON stickers(created_at DESC);
    CREATE TABLE IF NOT EXISTS milestones (id INTEGER PRIMARY KEY, positive_count INTEGER NOT NULL UNIQUE, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, credential_fingerprint TEXT NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
  `);
  return db;
}

export function readBoard(limit = 60): Board {
  const conn = database();
  const settings = conn.prepare("SELECT name, dedication FROM settings WHERE id = 1").get() as {
    name: string;
    dedication: string;
  };
  const counts = conn
    .prepare(
      "SELECT COALESCE(SUM(kind = 'plus'), 0) AS positiveCount, COALESCE(SUM(kind = 'minus'), 0) AS negativeCount, COUNT(*) AS totalStickers FROM stickers",
    )
    .get() as { positiveCount: number; negativeCount: number; totalStickers: number };
  const stickers = conn
    .prepare(
      "SELECT id, kind, character, note, created_at AS createdAt FROM stickers ORDER BY created_at DESC, rowid DESC LIMIT ?",
    )
    .all(limit) as Sticker[];
  const milestones = conn
    .prepare(
      "SELECT id, positive_count AS positiveCount, created_at AS createdAt FROM milestones ORDER BY id",
    )
    .all() as Milestone[];
  return {
    ...settings,
    ...counts,
    stickers,
    milestones,
    score: counts.positiveCount - counts.negativeCount,
    hasMore: counts.totalStickers > stickers.length,
  };
}

export function addSticker(input: {
  id: string;
  kind: StickerKind;
  character: Character;
  note: string;
}) {
  const conn = database();
  conn.exec("BEGIN IMMEDIATE");
  try {
    const existing = conn.prepare("SELECT id FROM stickers WHERE id = ?").get(input.id);
    if (existing) {
      conn.exec("COMMIT");
      return { board: readBoard(), milestone: null, duplicate: true };
    }
    const now = new Date().toISOString();
    conn
      .prepare(
        "INSERT INTO stickers (id, kind, character, note, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run(input.id || randomUUID(), input.kind, input.character, input.note, now);
    let milestone: Milestone | null = null;
    if (input.kind === "plus") {
      const { count } = conn
        .prepare("SELECT COUNT(*) AS count FROM stickers WHERE kind = 'plus'")
        .get() as { count: number };
      if (count > 0 && count % 3 === 0) {
        milestone = { id: count / 3, positiveCount: count, createdAt: now };
        conn
          .prepare(
            "INSERT OR IGNORE INTO milestones (id, positive_count, created_at) VALUES (?, ?, ?)",
          )
          .run(milestone.id, count, now);
      }
    }
    conn.exec("COMMIT");
    return { board: readBoard(), milestone, duplicate: false };
  } catch (error) {
    conn.exec("ROLLBACK");
    throw error;
  }
}

export function updateSettings(name: string, dedication: string) {
  database()
    .prepare("UPDATE settings SET name = ?, dedication = ? WHERE id = 1")
    .run(name, dedication);
  return readBoard();
}

export function consumeRateLimit(key: string, max: number, durationMs: number, now = Date.now()) {
  const conn = database();
  conn.prepare("DELETE FROM rate_limits WHERE expires_at <= ?").run(now);
  const row = conn
    .prepare(
      `INSERT INTO rate_limits (key, count, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count, expires_at AS expiresAt`,
    )
    .get(key, now + durationMs) as { count: number; expiresAt: number };
  return {
    allowed: row.count <= max,
    retryAfter: Math.max(1, Math.ceil((row.expiresAt - now) / 1000)),
  };
}
