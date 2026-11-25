// Merging the phone's copy of a document with Home Assistant's, given the copy both started from (the "base", what the two
// agreed on at the last sync). A change made on only one side is kept; a change on both sides is merged field by field, and
// where both changed the same thing, Home Assistant wins. Pure, no phone code, so it is tested in Node.
//
// A document is described by a schema: which of its parts are lists of records (matched by an identity such as `id`), maps of
// records, maps of lists, small groups of settings, or plain values.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Obj = { [key: string]: Json };
type Identity = (record: any) => string;

export type PartSchema =
  | { kind: 'list'; identity: Identity }          // [records], matched by identity
  | { kind: 'map' }                                // {key: record or value}
  | { kind: 'mapOfLists'; identity: Identity }     // {key: [records]}
  | { kind: 'fields' }                             // {setting: value}: merged setting by setting
  | { kind: 'value' };                             // anything else: all or nothing
export type DocSchema = Record<string, PartSchema>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A stable text for a value: the same whatever order object keys were written in. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
/** `undefined` means "not there", which is not the same as an empty value. */
export const same = (a: unknown, b: unknown): boolean => (a === undefined || b === undefined ? a === b : a === b || canonical(a) === canonical(b));

const copy = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** One record (or value) three ways. `undefined` means "not there". Home Assistant wins when both sides changed the same thing. */
export function mergeRecord(base: Json | undefined, local: Json | undefined, remote: Json | undefined): Json | undefined {
  if (same(local, remote)) return copy(remote);
  if (same(local, base)) return copy(remote);          // only Home Assistant changed it (or deleted it)
  if (same(remote, base)) return copy(local);          // only the phone changed it (or deleted it)
  // both changed
  if (remote === undefined) return undefined;          // Home Assistant deleted it: that wins
  if (local === undefined) return copy(remote);        // the phone deleted what Home Assistant changed: Home Assistant wins
  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : {};
    const out: Obj = {};
    for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      const v = mergeRecord(b[key], local[key], remote[key]);
      if (v !== undefined) out[key] = v;
    }
    return out;
  }
  return copy(remote);
}

function mergeList(base: Json[] | undefined, local: Json[] | undefined, remote: Json[] | undefined, identity: Identity): Json[] {
  const toMap = (list: Json[] | undefined) => new Map((list ?? []).map(r => [identity(r), r]));
  const b = toMap(base), l = toMap(local), r = toMap(remote);
  const out: Json[] = [];
  const done = new Set<string>();
  // Home Assistant's order first, then what is only on the phone
  for (const id of [...r.keys(), ...l.keys()]) {
    if (done.has(id)) continue;
    done.add(id);
    const m = mergeRecord(b.get(id), l.get(id), r.get(id));
    if (m !== undefined) out.push(m);
  }
  return out;
}

/** Equal parts of a document. A list of records is the same list whatever order it is in (the order is only for show). */
export function samePart(part: PartSchema | undefined, a: Json | undefined, b: Json | undefined): boolean {
  if (part?.kind === 'list' && Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    const by = (list: Json[]) => new Map(list.map(r => [part.identity(r), canonical(r)]));
    const x = by(a), y = by(b);
    if (x.size !== a.length || y.size !== b.length) return same(a, b);       // two records with one identity: only an exact match will do
    for (const [k, v] of x) if (y.get(k) !== v) return false;
    return true;
  }
  return same(a, b);
}

/** Whether two copies of a whole document are the same (see samePart). */
export function sameDoc(schema: DocSchema, a: Json, b: Json): boolean {
  if (!isObj(a) || !isObj(b)) return same(a, b);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (!samePart(schema[k], a[k], b[k])) return false;
  return true;
}

function mergePart(part: PartSchema | undefined, base: Json | undefined, local: Json | undefined, remote: Json | undefined): Json | undefined {
  if (samePart(part, local, remote)) return copy(remote);
  if (samePart(part, local, base)) return copy(remote);
  if (samePart(part, remote, base)) return copy(local);
  switch (part?.kind) {
    case 'list':
      if (Array.isArray(local) && Array.isArray(remote)) return mergeList(Array.isArray(base) ? base : [], local, remote, part.identity);
      break;
    case 'mapOfLists':
      if (isObj(local) && isObj(remote)) {
        const b = isObj(base) ? base : {};
        const out: Obj = {};
        for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
          const lk = local[key], rk = remote[key], bk = b[key];
          // a whole list that only one side has or changed is taken as it is; lists both changed are merged record by record
          if (lk === undefined || rk === undefined || !Array.isArray(lk) || !Array.isArray(rk)) {
            const v = mergeRecord(bk, lk, rk);
            if (v !== undefined) out[key] = v;
          } else out[key] = mergeList(Array.isArray(bk) ? bk : [], lk, rk, part.identity);
        }
        return out;
      }
      break;
    case 'map':
    case 'fields':
      if (isObj(local) && isObj(remote)) return mergeRecord(isObj(base) ? base : {}, local, remote);
      break;
    default:
  }
  return mergeRecord(base, local, remote);
}

/** Merge two copies of a document. With no base (the first sync) every record on either side counts as new. */
export function mergeDoc(schema: DocSchema, base: Json | null, local: Json, remote: Json): Json {
  if (!isObj(local) || !isObj(remote)) return copy(remote);
  const b = isObj(base) ? base : {};
  const out: Obj = {};
  for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    const v = mergePart(schema[key], b[key], local[key], remote[key]);
    if (v !== undefined) out[key] = v;
  }
  return out;
}

/** What differs between two copies (for the status line): how many parts of the document changed. */
export function changedParts(a: Json, b: Json): string[] {
  if (!isObj(a) || !isObj(b)) return same(a, b) ? [] : ['*'];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => !same(a[k], b[k]));
}
