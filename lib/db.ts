import "server-only";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const defaultDir = path.join(process.cwd(), ".data");
fs.mkdirSync(defaultDir, { recursive: true });
const configured = process.env.DATABASE_URL || path.join(defaultDir, "ai-voice-lecturer.db");
const dbPath = configured.startsWith("file:") ? configured.slice(5) : configured;
fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
const globalForDb = globalThis as unknown as { avlDb?: any };
export const db = globalForDb.avlDb ?? new Database(dbPath);
globalForDb.avlDb = db;
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
CREATE TABLE IF NOT EXISTS voices (id TEXT PRIMARY KEY, name TEXT NOT NULL, provider TEXT NOT NULL DEFAULT 'elevenlabs', provider_voice_id TEXT NOT NULL, consent INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'ready', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, course TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'video', status TEXT NOT NULL DEFAULT 'draft', voice_id TEXT, avatar_id TEXT, aspect_ratio TEXT NOT NULL DEFAULT '16:9', script TEXT NOT NULL DEFAULT '', provider_video_id TEXT, provider_status TEXT, video_url TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, FOREIGN KEY(voice_id) REFERENCES voices(id) ON DELETE SET NULL);
CREATE TABLE IF NOT EXISTS slides (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, position INTEGER NOT NULL, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', speaker_notes TEXT NOT NULL DEFAULT '', narration TEXT NOT NULL DEFAULT '', audio_asset_id TEXT, duration REAL, FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS assets (id TEXT PRIMARY KEY, project_id TEXT, slide_id TEXT, kind TEXT NOT NULL, filename TEXT NOT NULL, mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL, storage_key TEXT NOT NULL UNIQUE, provider_asset_id TEXT, created_at TEXT NOT NULL, FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY(slide_id) REFERENCES slides(id) ON DELETE SET NULL);
CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, project_id TEXT, slide_id TEXT, provider TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, provider_id TEXT, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY(slide_id) REFERENCES slides(id) ON DELETE SET NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
`);
try { db.exec("ALTER TABLE voices ADD COLUMN status TEXT NOT NULL DEFAULT 'ready'"); } catch {}
export const now = () => new Date().toISOString();
export const id = () => randomUUID();
