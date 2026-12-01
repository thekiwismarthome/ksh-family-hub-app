// How a person looks, as in the Home Assistant hub: their own picture (kept with them as a small data: address), the picture
// Home Assistant has for their login ("ha"), or otherwise their emoji.

/** Home Assistant's picture address for each login id. */
export type HaPictures = Record<string, string>;
export type Pictured = { photo?: string | null; userId?: string | null };

export const PICTURES_KEY = 'ha_pictures';
export const PICTURES_MAX_AGE = 60 * 60 * 1000;
/** The most characters Home Assistant accepts for a picture of someone's own. */
export const PHOTO_MAX = 80_000;
export const PHOTO_SIZE = 160;

export function haPicturesFrom(states: unknown): HaPictures {
  const out: HaPictures = {};
  if (!Array.isArray(states)) return out;
  for (const s of states as any[]) {
    const { user_id: user, entity_picture: picture } = s?.attributes ?? {};
    if (String(s?.entity_id ?? '').startsWith('person.') && typeof user === 'string' && user && typeof picture === 'string' && picture) out[user] = picture;
  }
  return out;
}

export function parsePictures(raw: string | null): HaPictures {
  try {
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

/** The address of the picture to show, or null for the emoji. `media` completes an address Home Assistant serves. */
export function pictureOf(person: Pictured | null | undefined, ha: HaPictures, media: (url: string) => string | null): string | null {
  const photo = person?.photo;
  if (!photo) return null;
  if (photo.startsWith('data:')) return photo;
  if (photo !== 'ha' || !person?.userId) return null;
  const picture = ha[person.userId];
  return picture ? media(picture) : null;
}

/** A chosen picture as it is kept with a person, or null if it is too big to be accepted. */
export function photoData(base64: string | null | undefined): string | null {
  if (!base64) return null;
  const data = `data:image/jpeg;base64,${base64.replace(/\s+/g, '')}`;
  return data.length <= PHOTO_MAX ? data : null;
}
