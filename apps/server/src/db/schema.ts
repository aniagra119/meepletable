import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS guests (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      recovery_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      avatar TEXT NOT NULL,
      color TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      game_id TEXT NOT NULL,
      host_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      options_json TEXT NOT NULL,
      allow_undo INTEGER NOT NULL,
      turn_timeout_hours INTEGER,
      webhook_url TEXT,
      state_json TEXT,
      rng_state INTEGER,
      version INTEGER NOT NULL,
      undo_stack_json TEXT NOT NULL,
      active_player_ids_json TEXT NOT NULL,
      turn_deadline_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS room_players (
      room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
      player_id TEXT NOT NULL,
      seat_index INTEGER NOT NULL,
      name TEXT NOT NULL,
      avatar TEXT NOT NULL,
      color TEXT NOT NULL,
      is_bot INTEGER NOT NULL,
      team TEXT,
      ready INTEGER NOT NULL,
      PRIMARY KEY (room_code, player_id)
    );

    CREATE TABLE IF NOT EXISTS action_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      player_id TEXT NOT NULL,
      player_name TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_room_players_player ON room_players(player_id);
    CREATE INDEX IF NOT EXISTS idx_action_log_room ON action_log(room_code, seq);
    CREATE INDEX IF NOT EXISTS idx_chat_room ON chat_messages(room_code, id);
  `);

  return db;
}
