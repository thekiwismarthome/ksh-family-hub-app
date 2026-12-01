// The documents that are kept in step with Home Assistant, and how each one's records are told apart.
import type { DocSchema } from './sync-merge.ts';

export const SYNC_DOCS = ['people', 'chores', 'calendar', 'finance', 'shopping', 'recipes'] as const;
export type SyncDoc = (typeof SYNC_DOCS)[number];

const id = (r: any): string => String(r.id);

export const SCHEMAS: Record<SyncDoc, DocSchema> = {
  people: { people: { kind: 'list', identity: id } },
  chores: {
    chores: { kind: 'list', identity: id }, routines: { kind: 'list', identity: id }, rewards: { kind: 'list', identity: id }, redemptions: { kind: 'list', identity: id },
    // a point is awarded once for a given key, whichever side wrote it down first
    ledger: { kind: 'list', identity: (r: any) => String(r.key ?? r.id) },
    pocket_history: { kind: 'list', identity: (r: any) => `${r.person_id}|${r.start}` },
    seasonal: { kind: 'fields' }, instances: { kind: 'map' }, gens: { kind: 'map' }, runs: { kind: 'map' }, reminded: { kind: 'map' }, celebrations: { kind: 'map' }, pocket: { kind: 'map' },
  },
  calendar: { events: { kind: 'list', identity: id }, settings: { kind: 'fields' }, reminded: { kind: 'map' } },
  // pocket money is paid once for a key, even if the phone and Home Assistant both paid it
  finance: { transactions: { kind: 'list', identity: (r: any) => String(r.key ?? r.id) } },
  shopping: { lists: { kind: 'list', identity: id }, items: { kind: 'mapOfLists', identity: id } },
  recipes: { recipes: { kind: 'list', identity: id }, meal_plan: { kind: 'list', identity: id } },
};
