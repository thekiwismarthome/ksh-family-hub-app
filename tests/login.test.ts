import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIENT_ID, LoginError, sendCode, signIn, tokenFor, type FetchLike } from '../src/core/ha-login.ts';
import { namedAddresses, parsePairing, redeem } from '../src/core/pairing.ts';
import type { SocketLike } from '../src/core/ha-socket.ts';

type Call = { url: string; body: any };
const reply = (data: unknown, status = 200) => ({ ok: status < 400, status, json: async () => data });
function server(routes: (url: string, body: any, n: number) => { data: unknown; status?: number }) {
  const calls: Call[] = [];
  const fetchFn: FetchLike = async (url, init) => {
    const body = init.headers['Content-Type'].includes('json') ? JSON.parse(init.body) : Object.fromEntries(new URLSearchParams(init.body));
    calls.push({ url, body });
    const r = routes(url, body, calls.length);
    return reply(r.data, r.status);
  };
  return { fetchFn, calls };
}

const HOME = 'http://192.168.1.5:8123';

test('a username and password give a code', async () => {
  const s = server(url => url.endsWith('/auth/login_flow') ? { data: { type: 'form', flow_id: 'f1', step_id: 'init' } } : { data: { type: 'create_entry', result: 'CODE1' } });
  assert.deepEqual(await signIn(HOME, 'sam', 'pw', s.fetchFn), { kind: 'done', code: 'CODE1' });
  assert.equal(s.calls[0].body.client_id, CLIENT_ID);
  assert.deepEqual(s.calls[0].body.handler, ['homeassistant', null]);
  assert.deepEqual(s.calls[1].body, { client_id: CLIENT_ID, username: 'sam', password: 'pw' });
  assert.ok(s.calls[1].url.endsWith('/auth/login_flow/f1'));
});

test('a wrong password says so, and two-step sign-in asks for the code', async () => {
  const wrong = server(url => url.endsWith('/auth/login_flow') ? { data: { type: 'form', flow_id: 'f1' } } : { data: { type: 'form', flow_id: 'f1', step_id: 'init', errors: { base: 'invalid_auth' } } });
  assert.deepEqual(await signIn(HOME, 'sam', 'no', wrong.fetchFn), { kind: 'wrong', flowId: 'f1', message: 'That username or password is not right.' });

  let n = 0;
  const mfa = server(url => {
    if (url.endsWith('/auth/login_flow')) return { data: { type: 'form', flow_id: 'f1' } };
    return ++n === 1 ? { data: { type: 'form', flow_id: 'f1', step_id: 'mfa', errors: null, description_placeholders: { mfa_module_name: 'Authenticator' } } }
      : n === 2 ? { data: { type: 'form', flow_id: 'f1', step_id: 'mfa', errors: { base: 'invalid_code' } } } : { data: { type: 'create_entry', result: 'CODE2' } };
  });
  assert.deepEqual(await signIn(HOME, 'sam', 'pw', mfa.fetchFn), { kind: 'mfa', flowId: 'f1', hint: 'Authenticator' });
  assert.equal((await sendCode(HOME, 'f1', '000000', mfa.fetchFn)).kind, 'wrong');
  assert.deepEqual(await sendCode(HOME, 'f1', ' 123456 ', mfa.fetchFn), { kind: 'done', code: 'CODE2' });
  assert.equal(mfa.calls[3].body.code, '123456');
});

test('too many tries, an expired sign-in and a stranger on that address are explained', async () => {
  const lock = server(url => url.endsWith('/auth/login_flow') ? { data: { type: 'form', flow_id: 'f1' } } : { data: { type: 'abort', reason: 'too_many_attempts' } });
  await assert.rejects(signIn(HOME, 'sam', 'pw', lock.fetchFn), (e: LoginError) => e.code === 'too_many_attempts' && /Too many/.test(e.message));
  const stranger = server(() => ({ data: '<html>', status: 404 }));
  await assert.rejects(signIn(HOME, 'sam', 'pw', stranger.fetchFn), /did not answer like Home Assistant/);
});

test('the password is never sent without encryption away from home', async () => {
  const s = server(() => ({ data: {} }));
  await assert.rejects(signIn('http://example.com:8123', 'sam', 'pw', s.fetchFn), (e: LoginError) => e.code === 'address');
  await assert.rejects(signIn('not an address', 'sam', 'pw', s.fetchFn), (e: LoginError) => e.code === 'address');
  assert.equal(s.calls.length, 0);
});

// ---- the token that lasts ----

function fakeSocket(log: { sent: any[] }, failNames: number): (url: string) => SocketLike {
  return () => {
    let failed = 0;
    const sock: SocketLike = {
      onopen: null, onclose: null, onerror: null, onmessage: null,
      close() { /* nothing */ },
      send(data: string) {
        const msg = JSON.parse(data);
        log.sent.push(msg);
        if (msg.type === 'auth') setTimeout(() => sock.onmessage?.({ data: JSON.stringify(msg.access_token === 'ACCESS' ? { type: 'auth_ok', ha_version: '2026.12.0' } : { type: 'auth_invalid' }) }), 0);
        else if (msg.type === 'auth/long_lived_access_token') {
          const ok = failed >= failNames;
          failed++;
          setTimeout(() => sock.onmessage?.({ data: JSON.stringify(ok ? { id: msg.id, type: 'result', success: true, result: 'LONGTOKEN' } : { id: msg.id, type: 'result', success: false, error: { code: 'home_assistant_error', message: 'Client name already exists' } }) }), 0);
        }
      },
    };
    setTimeout(() => sock.onmessage?.({ data: JSON.stringify({ type: 'auth_required' }) }), 0);
    return sock;
  };
}

test('the sign-in becomes one long-lived token and the short sign-in is cancelled', async () => {
  const s = server(url => url.endsWith('/auth/token') ? { data: { access_token: 'ACCESS', refresh_token: 'REFRESH' } } : { data: {} });
  const log = { sent: [] as any[] };
  const token = await tokenFor(HOME, 'CODE1', 'Office Tablet', s.fetchFn, fakeSocket(log, 0), new Date('2026-12-02T10:00:00Z'));
  assert.equal(token, 'LONGTOKEN');
  assert.deepEqual(s.calls[0].body, { grant_type: 'authorization_code', code: 'CODE1', client_id: CLIENT_ID });
  const ask = log.sent.find(m => m.type === 'auth/long_lived_access_token');
  assert.equal(ask.client_name, 'KSH Family Hub app: Office Tablet (2026-12-02)');
  assert.equal(ask.lifespan, 3650);
  assert.deepEqual(s.calls[1].body, { token: 'REFRESH', action: 'revoke' });
  assert.ok(s.calls[1].url.endsWith('/auth/revoke'));
});

test('a name already in use gets a number', async () => {
  const s = server(url => url.endsWith('/auth/token') ? { data: { access_token: 'ACCESS', refresh_token: 'R' } } : { data: {} });
  const log = { sent: [] as any[] };
  assert.equal(await tokenFor(HOME, 'C', 'Phone', s.fetchFn, fakeSocket(log, 2), new Date('2026-12-02T10:00:00Z')), 'LONGTOKEN');
  assert.deepEqual(log.sent.filter(m => m.client_name).map(m => m.client_name), ['KSH Family Hub app: Phone (2026-12-02)', 'KSH Family Hub app: Phone (2026-12-02) 2', 'KSH Family Hub app: Phone (2026-12-02) 3']);
});

test('a refused exchange gives a plain message', async () => {
  const s = server(() => ({ data: { error: 'invalid_request' }, status: 400 }));
  await assert.rejects(tokenFor(HOME, 'C', 'Phone', s.fetchFn, fakeSocket({ sent: [] }, 0)), /would not finish signing in/);
});

// ---- QR code ----

const CODE = 'abcDEF0123456789_-abcDEF0123456789';
const QR = `kshhub://pair?c=${CODE}&a=${encodeURIComponent('http://192.168.1.5:8123')}&a=${encodeURIComponent('https://x.ui.nabu.casa')}`;

test('a QR code from the hub is read, and others are not', () => {
  assert.deepEqual(parsePairing(QR), { code: CODE, addresses: ['http://192.168.1.5:8123', 'https://x.ui.nabu.casa'] });
  assert.equal(parsePairing('https://example.com'), null);
  assert.equal(parsePairing('kshhub://pair?c=short&a=http%3A%2F%2Fa.b'), null);
  assert.equal(parsePairing(`kshhub://pair?c=${CODE}`), null);
  assert.equal(parsePairing(`kshhub://pair?c=${CODE}&a=%E0%A4%A`), null);
});

test('addresses from the QR code are named Home and Away', () => {
  assert.deepEqual(namedAddresses(['http://192.168.1.5:8123', 'https://x.ui.nabu.casa', 'http://10.0.0.2:8123']), [{ name: 'Home', url: 'http://192.168.1.5:8123' }, { name: 'Away', url: 'https://x.ui.nabu.casa' }]);
});

test('the code is traded at the first address that answers, never over an open connection', async () => {
  const p = parsePairing(QR)!;
  let tried: string[] = [];
  const fetchFn: FetchLike = async url => {
    tried.push(url);
    if (url.startsWith('http://192')) throw new Error('timeout');
    return reply({ token: 'TKN', name: 'KSH Family Hub app: Tablet' });
  };
  assert.deepEqual(await redeem(p, 'Tablet', fetchFn), { token: 'TKN', via: 'https://x.ui.nabu.casa' });
  assert.deepEqual(tried, ['http://192.168.1.5:8123/api/ksh_family_hub/pair', 'https://x.ui.nabu.casa/api/ksh_family_hub/pair']);

  tried = [];
  await assert.rejects(redeem({ code: CODE, addresses: ['http://example.com:8123'] }, 'Tablet', fetchFn), /Could not reach/);
  assert.deepEqual(tried, []);
});

test('a used code, too many wrong codes and an old integration are explained', async () => {
  const p = parsePairing(QR)!;
  await assert.rejects(redeem(p, 'T', async () => reply({ message: 'x' }, 403)), /used or has run out/);
  await assert.rejects(redeem(p, 'T', async () => reply({ message: 'x' }, 429)), /Too many wrong codes/);
  await assert.rejects(redeem(p, 'T', async () => reply('<html>', 404)), /Update the KSH Family Hub integration/);
});
