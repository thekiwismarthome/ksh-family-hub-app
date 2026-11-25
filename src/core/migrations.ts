import type { Migration } from './db.ts';

// Add a new entry for every change to the layout; never edit one that has shipped.
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      CREATE TABLE people (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        preferred_name TEXT NOT NULL DEFAULT '',
        emoji TEXT NOT NULL DEFAULT '🙂',
        color TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('adult', 'child', 'guest')),
        photo TEXT,
        pin_salt TEXT,
        pin_hash TEXT,
        notify TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    sql: `
      -- One JSON document per part of the hub, in the same shape the Home Assistant integration keeps (so they can be synced)
      CREATE TABLE docs (name TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL);
    `,
  },
];
