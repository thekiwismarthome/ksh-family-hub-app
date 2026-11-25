import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addressWarning, ago, isPrivateHost, mediaUrl } from '../src/core/sync-address.ts';
import { baseUrl, wsUrl } from '../src/core/ha-socket.ts';

test('addresses become websocket and web addresses', () => {
  assert.equal(wsUrl('http://homeassistant.local:8123'), 'ws://homeassistant.local:8123/api/websocket');
  assert.equal(wsUrl('https://abc.ui.nabu.casa'), 'wss://abc.ui.nabu.casa/api/websocket');
  assert.equal(wsUrl('  192.168.1.20:8123/lovelace/0 '), 'ws://192.168.1.20:8123/api/websocket');
  assert.equal(wsUrl('ha.example.com'), 'ws://ha.example.com/api/websocket');
  assert.equal(wsUrl('https://ha.example.com/'), 'wss://ha.example.com/api/websocket');
  assert.equal(wsUrl(''), null);
  assert.equal(wsUrl('two words'), null);
  assert.equal(wsUrl('ftp://x.com'), null);
  assert.equal(baseUrl('https://abc.ui.nabu.casa/lovelace'), 'https://abc.ui.nabu.casa');
  assert.equal(baseUrl('192.168.1.20:8123'), 'http://192.168.1.20:8123');
});

test('plain http is fine at home and on a VPN, not across the internet', () => {
  for (const h of ['homeassistant.local', 'localhost', 'homeassistant', '192.168.1.20', '10.0.0.5', '172.16.5.5', '100.101.102.103', '127.0.0.1']) assert.equal(isPrivateHost(h), true, h);
  for (const h of ['ha.example.com', '8.8.8.8', '172.32.0.1', '203.0.113.9']) assert.equal(isPrivateHost(h), false, h);
  assert.equal(addressWarning('http://homeassistant.local:8123'), null);
  assert.equal(addressWarning('http://100.64.1.2:8123'), null);
  assert.match(addressWarning('http://ha.example.com:8123')!, /not encrypted/);
  assert.equal(addressWarning('https://ha.example.com'), null);
  assert.equal(addressWarning(''), null);
  assert.match(addressWarning('nope nope')!, /web address/);
});

test('times read like a person says them', () => {
  const now = new Date('2026-11-25T12:00:00Z');
  assert.equal(ago(null, now), 'never');
  assert.equal(ago('2026-11-25T11:59:40Z', now), 'just now');
  assert.equal(ago('2026-11-25T11:55:00Z', now), '5 minutes ago');
  assert.equal(ago('2026-11-25T11:59:00Z', now), '1 minute ago');
  assert.equal(ago('2026-11-25T09:00:00Z', now), '3 hours ago');
  assert.equal(ago('2026-11-24T10:00:00Z', now), 'yesterday');
  assert.equal(ago('2026-11-20T12:00:00Z', now), '5 days ago');
});

test('pictures Home Assistant serves get the address the phone is connected to', () => {
  assert.equal(mediaUrl('/local/images/recipe_manager/recipe_1.webp', 'https://abc.ui.nabu.casa/lovelace'), 'https://abc.ui.nabu.casa/local/images/recipe_manager/recipe_1.webp');
  assert.equal(mediaUrl('/local/x.webp', null), null, 'not connected: no way to fetch it');
  assert.equal(mediaUrl('https://example.com/a.jpg', null), 'https://example.com/a.jpg');
  assert.equal(mediaUrl(null, 'http://x:8123'), null);
  assert.equal(mediaUrl('//cdn.example.com/a.jpg', 'http://x:8123'), '//cdn.example.com/a.jpg');
});
