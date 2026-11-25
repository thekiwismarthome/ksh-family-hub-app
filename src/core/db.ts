// The small database interface the app's logic uses. The phone gives it SQLite through expo-sqlite (src/data/expo-db.ts);
// the tests give it Node's built-in SQLite, so the rules run without a phone.
export type Param = string | number | null;

export interface Db {
  /** Run one or more statements with no parameters (schema changes). */
  exec(sql: string): Promise<void>;
  /** Run one statement that changes data. */
  run(sql: string, params?: Param[]): Promise<void>;
  all<T>(sql: string, params?: Param[]): Promise<T[]>;
  first<T>(sql: string, params?: Param[]): Promise<T | null>;
  /** All the changes inside succeed together or none do. */
  transaction(work: () => Promise<void>): Promise<void>;
}

export type Migration = { version: number; sql: string };

/** Brings the database up to the newest layout. Each migration runs once, in order, and is remembered. */
export async function migrate(db: Db, migrations: Migration[]): Promise<void> {
  await db.exec('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)');
  const row = await db.first<{ version: number }>('SELECT MAX(version) AS version FROM schema_version');
  const current = row?.version ?? 0;
  for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
    if (m.version <= current) continue;
    await db.transaction(async () => {
      await db.exec(m.sql);
      await db.run('INSERT INTO schema_version (version) VALUES (?)', [m.version]);
    });
  }
}
