// The finance document on the phone (see doc-store.ts for how changes are kept safe).
import type { Db } from './db.ts';
import { emptyFinance, type FinanceData } from './finance-logic.ts';
import { DocStore } from './doc-store.ts';

export class FinanceStore extends DocStore<FinanceData> {
  constructor(db: Db) { super(db, 'finance', emptyFinance); }
}
