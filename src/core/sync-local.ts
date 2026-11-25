// The phone's side of each synced document: how to read it as the plain document Home Assistant keeps, and how to put a merged
// document back, without losing anything typed on the phone while the sync was talking to Home Assistant.
import type { Db } from './db.ts';
import { ROLES, COLOURS } from './people.ts';
import { DocStore } from './doc-store.ts';
import { mergeDoc, same, sameDoc, type DocSchema, type Json } from './sync-merge.ts';
import { emptyData } from './chores-logic.ts';
import { emptyCalendar } from './calendar-logic.ts';
import { emptyFinance } from './finance-logic.ts';
import { emptyRecipes } from './recipes-logic.ts';
import { emptyShopping, type ShoppingData } from './shopping-logic.ts';
import { SCHEMAS, type SyncDoc } from './sync-schema.ts';

export type LocalDoc = {
  /** What a document with nothing in it looks like. */
  empty: Json;
  read(): Promise<Json>;
  /** True while the phone's copy is only what the app made for itself (a fresh install's one empty shopping list). */
  pristine?(): Promise<boolean>;
  /** Make `doc` the phone's copy. `started` is what the phone's copy was when the sync began: anything changed since is kept. */
  write(doc: Json, started: Json): Promise<void>;
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** A document the app keeps as one JSON document (chores, calendar, finance, recipes, shopping). */
function storeDoc<T extends object>(store: DocStore<T>, schema: DocSchema, empty: () => T, toSync: (d: T) => Json, fromSync: (d: T, doc: any) => void, pristine?: (d: T) => boolean): LocalDoc {
  return {
    empty: toSync(empty()),
    read: async () => toSync(store.data),
    pristine: pristine ? async () => pristine(store.data) : undefined,
    write: (doc, started) => store.mutate(d => {
      const now = toSync(d);
      fromSync(d, sameDoc(schema, now, started) ? doc : mergeDoc(schema, started, now, doc));
    }),
  };
}

const replaceAll = <T extends object>(empty: () => T) => (d: T, doc: any) => {
  for (const k of Object.keys(d)) delete (d as any)[k];
  Object.assign(d, clone({ ...empty(), ...doc }));
};

export function shoppingToSync(d: ShoppingData): Json {
  // which list is open is this phone's own business; the family's own products and counts stay on the phone too
  return clone({ lists: d.lists.map(({ active: _active, ...l }) => l), items: d.items }) as Json;
}

export function shoppingFromSync(d: ShoppingData, doc: any): void {
  const wasActive = new Map(d.lists.map(l => [l.id, l.active]));
  d.lists = clone(doc.lists ?? []).map((l: any) => ({ ...l, active: !!wasActive.get(l.id) }));
  if (d.lists.length && !d.lists.some(l => l.active)) d.lists[0].active = true;
  d.items = clone(doc.items ?? {});
  for (const l of d.lists) d.items[l.id] ??= [];
}

type Stores = { chores: DocStore<any>; calendar: DocStore<any>; finance: DocStore<any>; shopping: DocStore<ShoppingData>; recipes: DocStore<any> };

// ---- people ----

const KNOWN = ['id', 'name', 'preferred_name', 'emoji', 'color', 'role', 'photo', 'pin_salt', 'pin_hash', 'notify', 'created_at'];
type PersonRow = { id: string; name: string; preferred_name: string; emoji: string; color: string; role: string; photo: string | null; pin_salt: string | null; pin_hash: string | null; notify: string | null; created_at: string; updated_at: string; extra: string | null };

async function readPeople(db: Db): Promise<Json> {
  const rows = await db.all<PersonRow>('SELECT * FROM people ORDER BY created_at, rowid');
  return { people: rows.map(r => ({
    id: r.id, name: r.name, emoji: r.emoji, color: r.color, role: r.role, preferred_name: r.preferred_name, photo: r.photo,
    pin_salt: r.pin_salt, pin_hash: r.pin_hash, notify: r.notify, created_at: r.created_at,
    ...(r.extra ? JSON.parse(r.extra) : {}),
  })) } as Json;
}

async function writePeople(db: Db, doc: any, now: string): Promise<void> {
  const people: any[] = Array.isArray(doc?.people) ? doc.people : [];
  await db.transaction(async () => {
    const existing = new Map((await db.all<PersonRow>('SELECT * FROM people')).map(r => [r.id, r]));
    const keep = new Set<string>();
    for (const p of people) if (p?.id && String(p.name ?? '').trim()) keep.add(String(p.id));
    for (const [id] of existing) if (!keep.has(id)) await db.run('DELETE FROM people WHERE id = ?', [id]);
    let n = 0;
    for (const p of people) {
      if (!p?.id || !String(p.name ?? '').trim()) continue;
      const id = String(p.id);
      const extra: Record<string, unknown> = {};
      for (const k of Object.keys(p)) if (!KNOWN.includes(k)) extra[k] = p[k];
      const vals = [
        String(p.name).trim().slice(0, 40), String(p.preferred_name ?? '').slice(0, 40), p.emoji || '🙂', p.color || COLOURS[n % COLOURS.length],
        (ROLES as readonly string[]).includes(p.role) ? p.role : 'child', p.photo ?? null, p.pin_salt ?? null, p.pin_hash ?? null, p.notify ?? null,
        Object.keys(extra).length ? JSON.stringify(extra) : null,
      ];
      n++;
      const old = existing.get(id);
      if (!old) {
        await db.run('INSERT INTO people (id, name, preferred_name, emoji, color, role, photo, pin_salt, pin_hash, notify, extra, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
          [id, ...vals, p.created_at || now, now]);
      } else {
        const same_ = [old.name, old.preferred_name, old.emoji, old.color, old.role, old.photo, old.pin_salt, old.pin_hash, old.notify, old.extra].every((v, i) => v === vals[i]);
        if (!same_) await db.run('UPDATE people SET name=?, preferred_name=?, emoji=?, color=?, role=?, photo=?, pin_salt=?, pin_hash=?, notify=?, extra=?, updated_at=? WHERE id=?', [...vals, now, id]);
      }
    }
  });
}

function peopleDoc(db: Db, now: () => string): LocalDoc {
  return {
    empty: { people: [] },
    read: () => readPeople(db),
    write: async (doc, started) => {
      const current = await readPeople(db);
      await writePeople(db, sameDoc(SCHEMAS.people, current, started) ? doc : mergeDoc(SCHEMAS.people, started, current, doc), now());
    },
  };
}

/** The phone's copy of every document that can be synced. */
export function localDocs(db: Db, stores: Stores, now: () => string): Record<SyncDoc, LocalDoc> {
  return {
    people: peopleDoc(db, now),
    chores: storeDoc(stores.chores, SCHEMAS.chores, emptyData, d => clone(d), replaceAll(emptyData)),
    calendar: storeDoc(stores.calendar, SCHEMAS.calendar, emptyCalendar, d => clone(d), replaceAll(emptyCalendar)),
    finance: storeDoc(stores.finance, SCHEMAS.finance, emptyFinance, d => clone(d), replaceAll(emptyFinance)),
    recipes: storeDoc(stores.recipes, SCHEMAS.recipes, emptyRecipes, d => clone(d), replaceAll(emptyRecipes)),
    shopping: storeDoc(stores.shopping, SCHEMAS.shopping, emptyShopping, shoppingToSync, shoppingFromSync,
      d => d.lists.length <= 1 && d.lists.every(l => !(d.items[l.id] ?? []).length)),
  };
}

export { same };
