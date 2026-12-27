import { DatabaseSync } from 'node:sqlite';
import { DB_PATH } from './config.js';

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS favorites (path TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS albums (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS album_items (
    album_id INTEGER NOT NULL,
    path TEXT NOT NULL,
    PRIMARY KEY (album_id, path)
  );
`);

function addColumn(table, name, definition) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
}

addColumn('users', 'folder', "TEXT NOT NULL DEFAULT ''");
addColumn('users', 'can_write', 'INTEGER NOT NULL DEFAULT 1');
addColumn('users', 'can_delete', 'INTEGER NOT NULL DEFAULT 1');
addColumn('albums', 'user_id', 'INTEGER NOT NULL DEFAULT 1');