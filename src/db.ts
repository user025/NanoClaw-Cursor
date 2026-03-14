/**
 * SQLite: messages, groups, channel state.
 * Single DB file at DATA_PATH/cursor-claw.db
 */

import Database from "better-sqlite3";
import { mkdirSync, existsSync } from "fs";
import { dirname, join } from "path";

const DATA_PATH = process.env.CURSOR_CLAW_DATA ?? join(process.cwd(), "data");
const DB_PATH = join(DATA_PATH, "cursor-claw.db");

let db: Database.Database | null = null;

function ensureDataDir() {
  if (!existsSync(DATA_PATH)) mkdirSync(DATA_PATH, { recursive: true });
}

export function getDb(): Database.Database {
  if (!db) {
    ensureDataDir();
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    initSchema(db);
  }
  return db;
}

function initSchema(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      workspace_path TEXT NOT NULL,
      trigger_word TEXT DEFAULT '@Claw',
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS channels (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      config_json TEXT,
      group_id TEXT NOT NULL REFERENCES groups(id),
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id TEXT NOT NULL,
      group_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      FOREIGN KEY (channel_id) REFERENCES channels(id),
      FOREIGN KEY (group_id) REFERENCES groups(id)
    );

    CREATE TABLE IF NOT EXISTS state (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE INDEX IF NOT EXISTS idx_messages_group_created ON messages(group_id, created_at);
  `);
}

export interface Group {
  id: string;
  name: string;
  workspace_path: string;
  trigger_word: string;
  created_at: number;
}

export interface Message {
  id: number;
  channel_id: string;
  group_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  created_at: number;
}

export function ensureGroup(id: string, name: string, workspacePath: string, triggerWord = "@Claw"): Group {
  const database = getDb();
  const existing = database.prepare("SELECT * FROM groups WHERE id = ?").get(id) as Group | undefined;
  if (existing) return existing;
  database
    .prepare("INSERT INTO groups (id, name, workspace_path, trigger_word) VALUES (?, ?, ?, ?)")
    .run(id, name, workspacePath, triggerWord);
  return database.prepare("SELECT * FROM groups WHERE id = ?").get(id) as Group;
}

export function ensureChannel(id: string, kind: string, groupId: string): void {
  const database = getDb();
  const existing = database.prepare("SELECT 1 FROM channels WHERE id = ?").get(id);
  if (existing) return;
  database.prepare("INSERT INTO channels (id, kind, group_id) VALUES (?, ?, ?)").run(id, kind, groupId);
}

export function getGroup(id: string): Group | undefined {
  return getDb().prepare("SELECT * FROM groups WHERE id = ?").get(id) as Group | undefined;
}

export function insertMessage(channelId: string, groupId: string, role: Message["role"], content: string): number {
  const result = getDb()
    .prepare("INSERT INTO messages (channel_id, group_id, role, content) VALUES (?, ?, ?, ?)")
    .run(channelId, groupId, role, content);
  return result.lastInsertRowid as number;
}

export function getRecentMessages(groupId: string, limit = 20): Message[] {
  return getDb()
    .prepare(
      "SELECT id, channel_id, group_id, role, content, created_at FROM messages WHERE group_id = ? ORDER BY created_at DESC LIMIT ?"
    )
    .all(groupId, limit) as Message[];
}

export function setState(key: string, value: string): void {
  getDb()
    .prepare("INSERT INTO state (key, value, updated_at) VALUES (?, ?, unixepoch()) ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = unixepoch()")
    .run(key, value, value);
}

export function getState(key: string): string | undefined {
  const row = getDb().prepare("SELECT value FROM state WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value;
}

export function getDataPath(): string {
  ensureDataDir();
  return DATA_PATH;
}

export function getDbPath(): string {
  return DB_PATH;
}
