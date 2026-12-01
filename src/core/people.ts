// People: the members of the family. The rules match the Home Assistant integration (people.py), so that people and PINs
// can later be synced with it: roles, a colour from the same list, a four digit PIN kept as sha256("salt:pin").
import type { Db } from './db.ts';

export const ROLES = ['adult', 'child', 'guest'] as const;
export type Role = (typeof ROLES)[number];
export const COLOURS = ['#4fd1a1', '#f59a4d', '#6f80f2', '#e8639f', '#3db6cc', '#e2ac3f', '#cf6fb6', '#e46d5e'];
export const PIN_TRIES = 5;
export const PIN_LOCK_SECONDS = 60;

/** The things the people rules need from the phone, so the tests can supply their own. */
export type Platform = {
  sha256Hex(text: string): Promise<string>;
  randomHex(bytes: number): string;
  uuid(): string;
  now(): Date;
};

export type Person = {
  id: string;
  /** The full name. Shown only when there is no preferred name. */
  name: string;
  preferredName: string;
  emoji: string;
  color: string;
  role: Role;
  photo: string | null;
  hasPin: boolean;
  notify: string | null;
  /** The Home Assistant login this person is linked to (set in Home Assistant, arrives by syncing). */
  userId?: string | null;
};

export type PersonInput = {
  name: string;
  preferredName?: string;
  emoji?: string;
  color?: string;
  role?: Role;
  photo?: string | null;
  /** Four digits, or null to remove the PIN. Leave out to keep the current one. */
  pin?: string | null;
  notify?: string | null;
};

type Row = {
  id: string; name: string; preferred_name: string; emoji: string; color: string; role: Role; photo: string | null;
  pin_salt: string | null; pin_hash: string | null; notify: string | null; extra?: string | null;
};

/** The name shown everywhere: the preferred name when there is one. */
export const displayName = (p: Pick<Person, 'name' | 'preferredName'>): string => p.preferredName.trim() || p.name;

export class PeopleError extends Error {
  code: 'invalid' | 'not_found' | 'last_adult' | 'locked';
  constructor(code: 'invalid' | 'not_found' | 'last_adult' | 'locked', message: string) { super(message); this.code = code; }
}

const toPerson = (r: Row): Person => ({
  id: r.id, name: r.name, preferredName: r.preferred_name, emoji: r.emoji, color: r.color, role: r.role,
  photo: r.photo, hasPin: !!r.pin_hash, notify: r.notify, userId: loginOf(r.extra),
});

function loginOf(extra: string | null | undefined): string | null {
  try { const id = extra ? JSON.parse(extra).user_id : null; return typeof id === 'string' && id ? id : null; } catch { return null; }
}

const validPin = (pin: string) => /^\d{4}$/.test(pin);

export class PeopleRepo {
  /** Wrong PIN tries per person since the last success: [count, time of the first of them]. Kept in memory only. */
  private tries = new Map<string, { count: number; since: number }>();

  private db: Db;
  private platform: Platform;
  constructor(db: Db, platform: Platform) { this.db = db; this.platform = platform; }

  async list(): Promise<Person[]> {
    return (await this.db.all<Row>('SELECT * FROM people ORDER BY created_at, rowid')).map(toPerson);
  }

  async get(id: string): Promise<Person | null> {
    const r = await this.db.first<Row>('SELECT * FROM people WHERE id = ?', [id]);
    return r ? toPerson(r) : null;
  }

  private async hashPin(pin: string, salt: string) {
    return this.platform.sha256Hex(`${salt}:${pin}`);
  }

  async add(input: PersonInput): Promise<Person> {
    const name = (input.name ?? '').trim();
    if (!name) throw new PeopleError('invalid', 'Give them a name');
    if (name.length > 40) throw new PeopleError('invalid', 'That name is too long');
    if (input.pin && !validPin(input.pin)) throw new PeopleError('invalid', 'A PIN is four digits');
    const role = input.role ?? 'child';
    if (!ROLES.includes(role)) throw new PeopleError('invalid', 'Choose adult, child or guest');
    const count = (await this.db.first<{ n: number }>('SELECT COUNT(*) AS n FROM people'))?.n ?? 0;
    const now = this.platform.now().toISOString();
    let salt: string | null = null;
    let hash: string | null = null;
    if (input.pin) { salt = this.platform.randomHex(8); hash = await this.hashPin(input.pin, salt); }
    const id = this.platform.uuid().replace(/-/g, '');
    await this.db.run(
      `INSERT INTO people (id, name, preferred_name, emoji, color, role, photo, pin_salt, pin_hash, notify, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, (input.preferredName ?? '').trim(), input.emoji || '🙂', input.color || COLOURS[count % COLOURS.length], role,
        input.photo ?? null, salt, hash, input.notify ?? null, now, now]);
    return (await this.get(id))!;
  }

  async update(id: string, input: Partial<PersonInput>): Promise<Person> {
    const person = await this.get(id);
    if (!person) throw new PeopleError('not_found', 'Person not found');
    if (input.role && input.role !== 'adult' && person.role === 'adult') {
      const others = (await this.list()).filter(p => p.role === 'adult' && p.id !== id);
      if (!others.length) throw new PeopleError('last_adult', 'There has to be at least one adult');
    }
    if (input.name !== undefined && !input.name.trim()) throw new PeopleError('invalid', 'Give them a name');
    if (input.name !== undefined && input.name.trim().length > 40) throw new PeopleError('invalid', 'That name is too long');
    if (input.pin && !validPin(input.pin)) throw new PeopleError('invalid', 'A PIN is four digits');
    if (input.role && !ROLES.includes(input.role)) throw new PeopleError('invalid', 'Choose adult, child or guest');

    const sets: string[] = [];
    const params: (string | number | null)[] = [];
    const set = (col: string, value: string | number | null) => { sets.push(`${col} = ?`); params.push(value); };
    if (input.name !== undefined) set('name', input.name.trim());
    if (input.preferredName !== undefined) set('preferred_name', input.preferredName.trim());
    if (input.emoji !== undefined) set('emoji', input.emoji || '🙂');
    if (input.color !== undefined) set('color', input.color);
    if (input.role !== undefined) set('role', input.role);
    if (input.photo !== undefined) set('photo', input.photo);
    if (input.notify !== undefined) set('notify', input.notify);
    if ('pin' in input) {
      if (input.pin) { const salt = this.platform.randomHex(8); set('pin_salt', salt); set('pin_hash', await this.hashPin(input.pin, salt)); }
      else { set('pin_salt', null); set('pin_hash', null); }
    }
    if (sets.length) {
      set('updated_at', this.platform.now().toISOString());
      await this.db.run(`UPDATE people SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
    }
    return (await this.get(id))!;
  }

  async remove(id: string): Promise<void> {
    const person = await this.get(id);
    if (!person) throw new PeopleError('not_found', 'Person not found');
    if (person.role === 'adult') {
      const others = (await this.list()).filter(p => p.role === 'adult' && p.id !== id);
      if (!others.length) throw new PeopleError('last_adult', 'There has to be at least one adult');
    }
    await this.db.run('DELETE FROM people WHERE id = ?', [id]);
    this.tries.delete(id);
  }

  /** True when the PIN is right (or there is no PIN). Five wrong tries lock the profile for a minute. */
  async checkPin(id: string, pin: string): Promise<boolean> {
    const r = await this.db.first<Row>('SELECT * FROM people WHERE id = ?', [id]);
    if (!r) throw new PeopleError('not_found', 'Person not found');
    if (!r.pin_hash || !r.pin_salt) return true;
    const now = this.platform.now().getTime();
    const t = this.tries.get(id);
    if (t && t.count >= PIN_TRIES) {
      if (now - t.since < PIN_LOCK_SECONDS * 1000) throw new PeopleError('locked', 'Too many tries. Wait a minute.');
      this.tries.delete(id);
    }
    const ok = (await this.hashPin(pin ?? '', r.pin_salt)) === r.pin_hash;
    if (ok) { this.tries.delete(id); return true; }
    const cur = this.tries.get(id);
    this.tries.set(id, { count: (cur?.count ?? 0) + 1, since: cur?.since ?? now });
    return false;
  }
}
