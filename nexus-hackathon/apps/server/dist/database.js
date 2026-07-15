import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data');
fs.mkdirSync(dir, { recursive: true });
export const dbPath = path.join(dir, 'nexus.db');
const schema = `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, display_name TEXT NOT NULL, role TEXT NOT NULL, zone TEXT NOT NULL, availability TEXT NOT NULL, emergency_only INTEGER DEFAULT 0, languages_json TEXT DEFAULT '[]', resources_json TEXT DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS user_skills (user_id TEXT NOT NULL, skill TEXT NOT NULL, PRIMARY KEY(user_id,skill), FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS signals (id TEXT PRIMARY KEY, creator_id TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, required_skill TEXT, required_role TEXT, offered_skill TEXT, resource TEXT, quantity INTEGER, zone TEXT NOT NULL, priority TEXT NOT NULL, people_needed INTEGER DEFAULT 1, status TEXT NOT NULL, expires_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, FOREIGN KEY(creator_id) REFERENCES users(id));
CREATE TABLE IF NOT EXISTS signal_matches (signal_id TEXT, user_id TEXT, score INTEGER, reasons_json TEXT, created_at TEXT, PRIMARY KEY(signal_id,user_id)); CREATE TABLE IF NOT EXISTS signal_rejections (signal_id TEXT,user_id TEXT,reason TEXT,created_at TEXT,PRIMARY KEY(signal_id,user_id));
CREATE TABLE IF NOT EXISTS missions (id TEXT PRIMARY KEY, source_signal_id TEXT UNIQUE NOT NULL, title TEXT NOT NULL, objective TEXT NOT NULL, requester_id TEXT NOT NULL, lead_id TEXT NOT NULL, zone TEXT NOT NULL, priority TEXT NOT NULL, status TEXT NOT NULL, resolution_summary TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, resolved_at TEXT);
CREATE TABLE IF NOT EXISTS mission_participants (mission_id TEXT,user_id TEXT,mission_role TEXT,PRIMARY KEY(mission_id,user_id)); CREATE TABLE IF NOT EXISTS mission_tasks (id TEXT PRIMARY KEY,mission_id TEXT,title TEXT,owner_id TEXT,status TEXT,deadline TEXT,created_at TEXT,updated_at TEXT); CREATE TABLE IF NOT EXISTS chat_rooms (id TEXT PRIMARY KEY,type TEXT,mission_id TEXT,created_at TEXT); CREATE TABLE IF NOT EXISTS chat_messages (id TEXT PRIMARY KEY,room_id TEXT,author_id TEXT,content TEXT,created_at TEXT); CREATE TABLE IF NOT EXISTS activity_events (id TEXT PRIMARY KEY,entity_type TEXT,entity_id TEXT,actor_id TEXT,event_type TEXT,metadata_json TEXT,created_at TEXT);
CREATE INDEX IF NOT EXISTS idx_users_availability ON users(availability); CREATE INDEX IF NOT EXISTS idx_users_zone ON users(zone); CREATE INDEX IF NOT EXISTS idx_signals_status ON signals(status); CREATE INDEX IF NOT EXISTS idx_signals_priority ON signals(priority); CREATE INDEX IF NOT EXISTS idx_missions_status ON missions(status); CREATE INDEX IF NOT EXISTS idx_messages_room_time ON chat_messages(room_id,created_at);`;
function open() { const d = new Database(dbPath); d.pragma('foreign_keys = ON'); d.pragma('journal_mode = WAL'); d.exec(schema); return d; }
export let db = open();
// Host handoff: swap the live connection to a different database file, e.g. after receiving
// another host's exported .db so this device can take over as the coordination hub.
export function exportDatabaseFile() { db.pragma('wal_checkpoint(TRUNCATE)'); return fs.readFileSync(dbPath); }
export function replaceDatabaseFile(buffer) {
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.close();
    fs.writeFileSync(dbPath, buffer);
    fs.rmSync(dbPath + '-wal', { force: true });
    fs.rmSync(dbPath + '-shm', { force: true });
    db = open();
}
