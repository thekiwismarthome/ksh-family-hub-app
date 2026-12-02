import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RELEASES_REPO, isNewer, latestRelease, updateFor, versionParts } from '../src/core/update.ts';

const file = (v: string) => ({ name: `ksh-family-hub-${v}.apk`, size: 40_000_000, browser_download_url: `https://github.com/${RELEASES_REPO}/releases/download/v${v}/ksh-family-hub-${v}.apk` });
const release = (v: string, extra: Record<string, unknown> = {}) => ({ tag_name: `v${v}`, body: ` Notes for ${v} `, draft: false, prerelease: false, assets: [file(v)], ...extra });

test('versions are compared number by number', () => {
  assert.deepEqual(versionParts('v0.7.10'), [0, 7, 10]);
  assert.equal(versionParts('0.1.0-stage6.3'), null);
  assert.equal(isNewer('0.7.10', '0.7.9'), true);
  assert.equal(isNewer('0.7.0', '0.7.0'), false);
  assert.equal(isNewer('0.6.9', '0.7.0'), false);
  assert.equal(isNewer('1.0.0', '0.99.99'), true);
  assert.equal(isNewer('rubbish', '0.7.0'), false);
});

test('the highest published release with an app file is offered', () => {
  const list = [release('0.7.1'), release('0.8.0'), release('0.9.0', { draft: true }), release('0.9.1', { prerelease: true }), release('0.9.2', { assets: [] })];
  assert.deepEqual(latestRelease(list), { version: '0.8.0', notes: 'Notes for 0.8.0', url: file('0.8.0').browser_download_url, size: 40_000_000 });
  assert.equal(updateFor('0.7.0', list)?.version, '0.8.0');
  assert.equal(updateFor('0.8.0', list), null);
  assert.equal(updateFor('0.7.0', []), null);
  assert.equal(updateFor('0.7.0', { message: 'Not Found' }), null);
});

test('a file that is not from the downloads repository is never offered', () => {
  const elsewhere = release('0.8.0', { assets: [{ name: 'app.apk', size: 1, browser_download_url: 'https://example.com/app.apk' }] });
  assert.equal(latestRelease([elsewhere]), null);
});

test('each new version is announced once', async () => {
  const { worthTellingAbout } = await import('../src/core/update.ts');
  const r = updateFor('0.7.0', [release('0.7.2')]);
  assert.equal(worthTellingAbout(null, null), null);
  assert.equal(worthTellingAbout(r, null)?.version, '0.7.2');
  assert.equal(worthTellingAbout(r, '0.7.1')?.version, '0.7.2');
  assert.equal(worthTellingAbout(r, '0.7.2'), null);
  assert.equal(worthTellingAbout(r, '0.8.0'), null);
});

test('date-style versions are newer than the older 0.x ones, and compare number by number', () => {
  assert.equal(isNewer('2026.12.1', '0.7.2'), true);
  assert.equal(isNewer('2026.12.2', '2026.12.1'), true);
  assert.equal(isNewer('2027.1.1', '2026.12.9'), true);
  assert.equal(isNewer('2026.12.1', '2026.12.1'), false);
  assert.equal(updateFor('0.7.1', [release('2026.12.1')])?.version, '2026.12.1');
});
