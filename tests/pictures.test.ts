import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_MAX, haPicturesFrom, parsePictures, photoData, pictureOf } from '../src/core/pictures.ts';

const media = (u: string) => (u.startsWith('/') ? `http://ha.local:8123${u}` : u);

test('a face is their own picture, the Home Assistant one, or the emoji', () => {
  const ha = { u1: '/api/image/serve/x/512x512' };
  assert.equal(pictureOf({ photo: null, userId: 'u1' }, ha, media), null);
  assert.equal(pictureOf({ photo: 'data:image/jpeg;base64,AA' }, ha, media), 'data:image/jpeg;base64,AA');
  assert.equal(pictureOf({ photo: 'ha', userId: 'u1' }, ha, media), 'http://ha.local:8123/api/image/serve/x/512x512');
  assert.equal(pictureOf({ photo: 'ha', userId: 'u2' }, ha, media), null);
  assert.equal(pictureOf({ photo: 'ha', userId: null }, ha, media), null);
  assert.equal(pictureOf({ photo: 'ha', userId: 'u1' }, ha, () => null), null);       // not connected anywhere yet
});

test('only people with a login and a picture are taken from the states', () => {
  assert.deepEqual(haPicturesFrom([
    { entity_id: 'person.a', attributes: { user_id: 'u1', entity_picture: '/p1' } },
    { entity_id: 'person.b', attributes: { user_id: 'u2' } },
    { entity_id: 'person.c', attributes: { entity_picture: '/p3' } },
    { entity_id: 'light.d', attributes: { user_id: 'u4', entity_picture: '/p4' } },
  ]), { u1: '/p1' });
  assert.deepEqual(haPicturesFrom(null), {});
  assert.deepEqual(parsePictures('not json'), {});
  assert.deepEqual(parsePictures('[1]'), {});
});

test('a chosen picture has to be small enough for Home Assistant to take', () => {
  assert.equal(photoData('QUJD\nRA=='), 'data:image/jpeg;base64,QUJDRA==');
  assert.equal(photoData('A'.repeat(PHOTO_MAX)), null);
  assert.equal(photoData(null), null);
});
