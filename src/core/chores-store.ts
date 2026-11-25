// The chores document on the phone (see doc-store.ts for how changes are kept safe).
import type { Db } from './db.ts';
import { emptyData, type ChoresData } from './chores-logic.ts';
import { DocStore } from './doc-store.ts';

export class ChoresStore extends DocStore<ChoresData> {
  constructor(db: Db) { super(db, 'chores', emptyData); }
}
