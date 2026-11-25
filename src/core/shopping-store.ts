// The shopping document on the phone (see doc-store.ts for how changes are kept safe).
import type { Db } from './db.ts';
import { emptyShopping, type ShoppingData } from './shopping-logic.ts';
import { DocStore } from './doc-store.ts';

export class ShoppingStore extends DocStore<ShoppingData> {
  constructor(db: Db) { super(db, 'shopping', emptyShopping); }
}
