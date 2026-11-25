// Keeps one JSON document (one part of the hub) on the phone. Every change runs one after another, is saved before it is
// reported as done, and is rolled back completely if a rule is broken part way.
import type { Db } from './db.ts';

export class DocStore<T extends object> {
  private db: Db;
  private name: string;
  private empty: () => T;
  /** The working copy that rules change. */
  private current: T;
  /** What screens read: a fresh copy after every change, so anything that compares by identity (React) sees it change. */
  private snapshot: T;
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();
  private loaded = false;

  constructor(db: Db, name: string, empty: () => T) {
    this.db = db;
    this.name = name;
    this.empty = empty;
    this.current = empty();
    this.snapshot = empty();
  }

  /** The current document. Read it; change it only through mutate(). It is a new object after every change. */
  get data(): T { return this.snapshot; }

  async load(): Promise<T> {
    const row = await this.db.first<{ json: string }>('SELECT json FROM docs WHERE name = ?', [this.name]);
    this.current = { ...this.empty(), ...(row ? JSON.parse(row.json) : {}) };
    this.snapshot = JSON.parse(JSON.stringify(this.current));
    this.loaded = true;
    return this.snapshot;
  }

  /** Run `action` on the document. If it throws, nothing changes. Otherwise the result is saved, then listeners are told. */
  mutate<R>(action: (data: T) => R): Promise<R> {
    const run = async (): Promise<R> => {
      if (!this.loaded) await this.load();
      const before = JSON.stringify(this.current);
      try {
        const result = action(this.current);
        const json = JSON.stringify(this.current);
        await this.db.run('INSERT INTO docs (name, json) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET json = excluded.json', [this.name, json]);
        this.snapshot = JSON.parse(json);
        this.listeners.forEach(l => l());
        return result;
      } catch (e) {
        this.current = JSON.parse(before);
        throw e;
      }
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
}
