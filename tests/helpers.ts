import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Db, Param } from '../src/core/db.ts';
import type { Platform } from '../src/core/people.ts';
import { migrate } from '../src/core/db.ts';
import { MIGRATIONS } from '../src/core/migrations.ts';

/** Node's built-in SQLite behind the same interface the phone uses. */
export function memoryDb(): Db {
  const raw = new DatabaseSync(':memory:');
  let depth = 0;
  return {
    exec: async sql => { raw.exec(sql); },
    run: async (sql, params: Param[] = []) => { raw.prepare(sql).run(...params); },
    all: async <T,>(sql: string, params: Param[] = []) => raw.prepare(sql).all(...params) as T[],
    first: async <T,>(sql: string, params: Param[] = []) => (raw.prepare(sql).get(...params) as T | undefined) ?? null,
    transaction: async work => {
      if (depth++ === 0) raw.exec('BEGIN');
      try { await work(); if (--depth === 0) raw.exec('COMMIT'); }
      catch (e) { if (--depth === 0) raw.exec('ROLLBACK'); throw e; }
    },
  };
}

export async function readyDb(): Promise<Db> {
  const db = memoryDb();
  await migrate(db, MIGRATIONS);
  return db;
}

export function testPlatform(start = new Date('2026-11-25T08:00:00Z')): Platform & { advance(ms: number): void } {
  let t = start.getTime();
  return {
    sha256Hex: async text => createHash('sha256').update(text).digest('hex'),
    randomHex: bytes => randomBytes(bytes).toString('hex'),
    uuid: () => randomUUID(),
    now: () => new Date(t),
    advance: ms => { t += ms; },
  };
}
