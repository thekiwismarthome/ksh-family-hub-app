// The calendar document on the phone (see doc-store.ts for how changes are kept safe).
import type { Db } from './db.ts';
import { emptyCalendar, type CalendarData } from './calendar-logic.ts';
import { DocStore } from './doc-store.ts';

export class CalendarStore extends DocStore<CalendarData> {
  constructor(db: Db) { super(db, 'calendar', emptyCalendar); }
}
