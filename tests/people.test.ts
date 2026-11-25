import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readyDb, testPlatform } from './helpers.ts';
import { PeopleRepo, PeopleError, COLOURS, displayName, PIN_TRIES } from '../src/core/people.ts';
import { migrate } from '../src/core/db.ts';
import { MIGRATIONS } from '../src/core/migrations.ts';
import { loadSettings, setSetting } from '../src/core/settings.ts';

const make = async () => { const db = await readyDb(); const platform = testPlatform(); return { db, platform, repo: new PeopleRepo(db, platform) }; };

test('migrations run once and can be repeated safely', async () => {
  const { db } = await make();
  await migrate(db, MIGRATIONS);
  const v = await db.all<{ version: number }>('SELECT version FROM schema_version');
  assert.deepEqual(v.map(r => r.version), [1, 2, 3]);
});

test('adding people: colours rotate, preferred name wins, nothing is added for you', async () => {
  const { repo } = await make();
  assert.deepEqual(await repo.list(), []);
  const a = await repo.add({ name: 'Alexandra Smith', preferredName: 'Alex', role: 'adult', emoji: '🦊' });
  const b = await repo.add({ name: 'Mia', role: 'child' });
  assert.equal(displayName(a), 'Alex');
  assert.equal(displayName(b), 'Mia');
  assert.equal(a.color, COLOURS[0]);
  assert.equal(b.color, COLOURS[1]);
  assert.equal(b.emoji, '🙂');
  assert.equal((await repo.list()).length, 2);
});

test('names are checked', async () => {
  const { repo } = await make();
  await assert.rejects(() => repo.add({ name: '   ' }), (e: PeopleError) => e.code === 'invalid');
  await assert.rejects(() => repo.add({ name: 'x'.repeat(41) }), (e: PeopleError) => e.code === 'invalid');
  await assert.rejects(() => repo.add({ name: 'Mia', pin: '12' }), (e: PeopleError) => e.code === 'invalid');
});

test('the PIN is stored the same way as the Home Assistant integration (sha256 of salt:pin)', async () => {
  const { repo, db } = await make();
  const p = await repo.add({ name: 'Leo', pin: '1234' });
  assert.equal(p.hasPin, true);
  const row = await db.first<{ pin_salt: string; pin_hash: string }>('SELECT pin_salt, pin_hash FROM people WHERE id = ?', [p.id]);
  assert.equal(row!.pin_hash, createHash('sha256').update(`${row!.pin_salt}:1234`).digest('hex'));
  assert.equal(row!.pin_salt.length, 16);
  assert.equal(await repo.checkPin(p.id, '1234'), true);
  assert.equal(await repo.checkPin(p.id, '9999'), false);
});

test('a person without a PIN always passes; changing and removing a PIN', async () => {
  const { repo } = await make();
  const p = await repo.add({ name: 'Gran', role: 'guest' });
  assert.equal(await repo.checkPin(p.id, ''), true);
  await repo.update(p.id, { pin: '4321' });
  assert.equal(await repo.checkPin(p.id, '1234'), false);
  assert.equal(await repo.checkPin(p.id, '4321'), true);
  await repo.update(p.id, { name: 'Granny' });           // leaving pin out keeps it
  assert.equal(await repo.checkPin(p.id, '4321'), true);
  assert.equal((await repo.get(p.id))!.name, 'Granny');
  const removed = await repo.update(p.id, { pin: null });
  assert.equal(removed.hasPin, false);
  assert.equal(await repo.checkPin(p.id, 'anything'), true);
});

test('five wrong PINs lock the profile for a minute', async () => {
  const { repo, platform } = await make();
  const p = await repo.add({ name: 'Leo', pin: '1234' });
  for (let i = 0; i < PIN_TRIES; i++) assert.equal(await repo.checkPin(p.id, '0000'), false);
  await assert.rejects(() => repo.checkPin(p.id, '1234'), (e: PeopleError) => e.code === 'locked');
  platform.advance(61_000);
  assert.equal(await repo.checkPin(p.id, '1234'), true);
});

test('there always has to be one adult', async () => {
  const { repo } = await make();
  const a = await repo.add({ name: 'Alex', role: 'adult' });
  const c = await repo.add({ name: 'Mia', role: 'child' });
  await assert.rejects(() => repo.remove(a.id), (e: PeopleError) => e.code === 'last_adult');
  await assert.rejects(() => repo.update(a.id, { role: 'child' }), (e: PeopleError) => e.code === 'last_adult');
  await repo.remove(c.id);
  const b = await repo.add({ name: 'Sam', role: 'adult' });
  await repo.update(a.id, { role: 'guest' });          // fine, Sam is still an adult
  await assert.rejects(() => repo.remove(b.id), (e: PeopleError) => e.code === 'last_adult');
  await assert.rejects(() => repo.remove('nope'), (e: PeopleError) => e.code === 'not_found');
});

test('settings default sensibly and are remembered', async () => {
  const { db } = await make();
  assert.deepEqual(await loadSettings(db), { theme: 'fintech', mode: 'system', region: '' });
  await setSetting(db, 'theme', 'fresh');
  await setSetting(db, 'theme', 'cafe');
  await setSetting(db, 'mode', 'dark');
  assert.deepEqual(await loadSettings(db), { theme: 'cafe', mode: 'dark', region: '' });
  await setSetting(db, 'mode', 'banana');
  assert.equal((await loadSettings(db)).mode, 'system');
});
