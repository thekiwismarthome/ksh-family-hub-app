import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';
import { getLocales } from 'expo-localization';
import { canSwitchTo, startingPerson } from '@/core/actor';
import { ChoresStore } from '@/core/chores-store';
import { catalogFor, ensureList, type Catalog, type ShoppingData } from '@/core/shopping-logic';
import { ShoppingStore } from '@/core/shopping-store';
import { prune as pruneCalendar, type CalendarData } from '@/core/calendar-logic';
import { CalendarStore } from '@/core/calendar-store';
import type { FinanceData } from '@/core/finance-logic';
import { FinanceStore } from '@/core/finance-store';
import type { RecipesData } from '@/core/recipes-logic';
import { RecipesStore } from '@/core/recipes-store';
import { settlePocketMoney } from '@/core/pocket-settle';
import { setMoneyCurrency } from '@/core/money';
import { HOUSEHOLD_KEY, LATITUDE_KEY, SyncService, type SyncStatus } from '@/core/sync-service';
import { HA_CALENDARS_KEY, HA_EVENTS_KEY, parseCalendars, parseEventCache, type HaCalendar, type HaEvent } from '@/core/ha-calendar';
import { isNorth } from '@/core/seasonal';
import { localDocs } from '@/core/sync-local';
import { mediaUrl } from '@/core/sync-address';
import { PICTURES_KEY, parsePictures, pictureOf, type HaPictures, type Pictured } from '@/core/pictures';
import { phoneSecrets } from './secret-store';
import { localToday, type Day } from '@/core/dates';
import { parsePrefs, planReminders, DEFAULT_REMINDERS, type ReminderPrefs } from '@/core/reminders';
import { applyPlan, askPermission, permission } from './reminder-scheduler';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { todaySummary } from '@/core/widget-summary';
import { todayWidget } from '@/widget/today-widget';
import { WIDGET_NAME } from '@/widget/task-handler';
import { migrate, type Db } from '@/core/db';
import { MIGRATIONS } from '@/core/migrations';
import { PeopleError, PeopleRepo, type Person } from '@/core/people';
import { DEFAULT_SETTINGS, getSetting, loadSettings, setSetting, type Mode, type Settings } from '@/core/settings';
import type { Actor, ChoresData } from '@/core/chores-logic';
import { openExpoDb } from './expo-db';
import { phonePlatform } from './platform';

type Result = { ok: true } | { ok: false; error: string };

type AppState = {
  db: Db;
  repo: PeopleRepo;
  people: Person[];
  settings: Settings;
  refreshPeople(): Promise<void>;
  setTheme(id: string): Promise<void>;
  setMode(mode: Mode): Promise<void>;
  /** Which country's products and aisles the shopping lists use. */
  setRegion(region: string): Promise<void>;
  /** The shopping document and the product catalogue for the chosen region. */
  shopping: ShoppingStore;
  shoppingData: ShoppingData;
  catalog: Catalog;
  /** The family calendar document. */
  calendar: CalendarStore;
  calendarData: CalendarData;
  /** The pocket money accounts (Cash and Bank for each child). */
  finance: FinanceStore;
  financeData: FinanceData;
  /** Recipes and the weekly meal plan. */
  recipes: RecipesStore;
  recipesData: RecipesData;
  /** Syncing with Home Assistant (optional), and how it is going. */
  sync: SyncService;
  syncStatus: SyncStatus;
  /** A picture address Home Assistant serves ("/local/…") made whole; other addresses pass through. */
  media(url: string | null | undefined): string | null;
  /** The household's name from the hub, or empty when there is none. */
  household: string;
  /** Home Assistant's other calendars, and the events of those picked for the family calendar. */
  haCalendars: HaCalendar[];
  haEvents: HaEvent[];
  /** Whether home is north of the equator (it turns the seasons round). */
  north: boolean;
  /** The picture to show for a person, or null for their emoji. */
  picture(person: Pictured): string | null;
  /** The chores document and a number that changes whenever it does (so screens redraw). */
  chores: ChoresStore;
  choresData: ChoresData;
  /** Who is using the app now (null until someone has been added). */
  person: Person | null;
  actor: Actor | null;
  switchTo(personId: string, pin?: string): Promise<Result>;
  /** The kids' screen is locked on this child until an adult unlocks it. */
  kidsLock: string | null;
  lockKids(personId: string): Promise<void>;
  unlockKids(pin?: string): Promise<Result>;
  today: Day;
  /** Reminders sent as phone notifications: on or off, and about whom. */
  reminders: ReminderPrefs;
  setReminders(prefs: ReminderPrefs): Promise<void>;
  /** Kiosk mode (a wall tablet): the screen stays on and the phone's own bars are hidden. */
  kiosk: boolean;
  setKiosk(on: boolean): Promise<void>;
};

const Ctx = createContext<AppState | null>(null);

const wrongPin = (e: unknown): Result => ({ ok: false, error: e instanceof PeopleError && e.code === 'locked' ? 'Too many tries. Wait a minute.' : 'That PIN is not right' });

/** Opens the database, brings it up to date and loads what every screen needs. Renders nothing until that is done. */
export function AppProvider({ children, loading, failed }: { children: ReactNode; loading: ReactNode; failed: (message: string) => ReactNode }) {
  const [db, setDb] = useState<Db | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [actingId, setActingId] = useState<string | null>(null);
  const [kidsLock, setKidsLock] = useState<string | null>(null);
  const [reminders, setRemindersState] = useState<ReminderPrefs>(DEFAULT_REMINDERS);
  const [kiosk, setKioskState] = useState(false);
  const [rev, setRev] = useState(0);
  const [today, setToday] = useState<Day>(localToday());
  const repoRef = useRef<PeopleRepo | null>(null);
  const storeRef = useRef<ChoresStore | null>(null);
  const shoppingRef = useRef<ShoppingStore | null>(null);
  const calendarRef = useRef<CalendarStore | null>(null);
  const financeRef = useRef<FinanceStore | null>(null);
  const recipesRef = useRef<RecipesStore | null>(null);
  const syncRef = useRef<SyncService | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ phase: 'off', via: null, lastSync: null, message: null, docs: [] });
  const [haPictures, setHaPictures] = useState<HaPictures>({});
  const [household, setHousehold] = useState('');
  const [haCalendars, setHaCalendars] = useState<HaCalendar[]>([]);
  const [haEvents, setHaEvents] = useState<HaEvent[]>([]);
  const [latitude, setLatitude] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const opened = await openExpoDb();
        await migrate(opened, MIGRATIONS);
        const repo = new PeopleRepo(opened, phonePlatform);
        const store = new ChoresStore(opened);
        const shop = new ShoppingStore(opened);
        const cal = new CalendarStore(opened);
        const fin = new FinanceStore(opened);
        const rec = new RecipesStore(opened);
        const [s, list, acting, lock, remindJson, kioskFlag] = await Promise.all([loadSettings(opened), repo.list(), getSetting(opened, 'acting'), getSetting(opened, 'kids_lock'), getSetting(opened, 'reminders'), getSetting(opened, 'kiosk'), store.load(), shop.load(), cal.load(), fin.load(), rec.load()]);
        if (cancelled) return;
        repoRef.current = repo;
        storeRef.current = store;
        shoppingRef.current = shop;
        calendarRef.current = cal;
        financeRef.current = fin;
        recipesRef.current = rec;
        store.subscribe(() => setRev(r => r + 1));
        shop.subscribe(() => setRev(r => r + 1));
        cal.subscribe(() => setRev(r => r + 1));
        fin.subscribe(() => setRev(r => r + 1));
        rec.subscribe(() => setRev(r => r + 1));
        const service = new SyncService({
          db: opened, docs: localDocs(opened, { chores: store, calendar: cal, finance: fin, shopping: shop, recipes: rec }, () => new Date().toISOString()),
          secrets: phoneSecrets, socketFactory: url => new WebSocket(url) as any, now: () => new Date().toISOString(),
          onApplied: docs => { if (docs.includes('people')) void repo.list().then(l => { if (!cancelled) setPeople(l); }); },
          onPictures: found => { if (!cancelled) setHaPictures(found); },
          onHousehold: name => { if (!cancelled) setHousehold(name); },
          onLatitude: value => { if (!cancelled) setLatitude(value); },
          onCalendars: found => { if (!cancelled) setHaCalendars(found); },
          onEvents: found => { if (!cancelled) setHaEvents(found); },
        });
        await service.load();
        setHaPictures(parsePictures(await getSetting(opened, PICTURES_KEY)));
        setHousehold((await getSetting(opened, HOUSEHOLD_KEY)) ?? '');
        setHaCalendars(parseCalendars(await getSetting(opened, HA_CALENDARS_KEY)));
        setHaEvents(parseEventCache(await getSetting(opened, HA_EVENTS_KEY)).events);
        const lat = Number((await getSetting(opened, LATITUDE_KEY)) || NaN);
        setLatitude(Number.isFinite(lat) ? lat : null);
        service.subscribe(setSyncStatus);
        setSyncStatus(service.status);
        syncRef.current = service;
        // there is always a list to add to
        await shop.mutate(d => { ensureList(d, new Date().toISOString()); });
        await cal.mutate(d => { pruneCalendar(d, localToday()); });
        setSettings(s);
        setRemindersState(parsePrefs(remindJson));
        setKioskState(kioskFlag === '1');
        setPeople(list);
        setActingId(acting);
        setKidsLock(lock && list.some(p => p.id === lock) ? lock : null);
        setDb(opened);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Syncing with Home Assistant: when the app opens or comes back, when something changes on the phone or at home, and once a minute as a safety net
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSync = useCallback((delay = 1500) => {
    const service = syncRef.current;
    if (!service) return;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => { void service.syncNow(); }, delay);
  }, []);
  useEffect(() => {
    const service = syncRef.current;
    if (!db || !service) return;
    service.onRemoteChange(() => requestSync(400));
    void service.syncNow();
    const sub = RNAppState.addEventListener('change', s => { if (s === 'active') void service.syncNow(); else service.pause(); });
    const timer = setInterval(() => { if (RNAppState.currentState === 'active') void service.syncNow(); }, 60_000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [db, requestSync]);
  // A change made on the phone is sent a couple of seconds later (nothing happens unless syncing is switched on and something really changed)
  useEffect(() => {
    const service = syncRef.current;
    if (!db || !service || !service.config.enabled) return;
    let alive = true;
    void service.hasLocalChanges().then(changed => { if (alive && changed) requestSync(2000); });
    return () => { alive = false; };
  }, [db, rev, requestSync]);

  // Pocket money for finished weeks or months is paid when the app opens and whenever the day changes
  useEffect(() => {
    if (!db || !storeRef.current || !financeRef.current) return;
    settlePocketMoney(storeRef.current, financeRef.current, today, new Date().toISOString()).catch(() => undefined);
  }, [db, today]);

  // "Today" moves on at midnight, and when the app comes back from the background
  useEffect(() => {
    const refresh = () => setToday(localToday());
    const sub = RNAppState.addEventListener('change', s => { if (s === 'active') refresh(); });
    const timer = setInterval(refresh, 60_000);
    return () => { sub.remove(); clearInterval(timer); };
  }, []);

  // The phone keeps its own notifications for what is coming up, and rebuilds the list whenever the calendar, the chores or the choices change
  useEffect(() => {
    if (!db || !calendarRef.current || !storeRef.current) return;
    let alive = true;
    const timer = setTimeout(async () => {
      const plan = planReminders(calendarRef.current!.data, storeRef.current!.data, reminders, new Date());
      let state = await permission().catch(() => 'denied' as const);
      // the first time there is something to remind about, ask once
      if (state === 'undetermined' && plan.length && (await getSetting(db, 'reminders_asked')) !== '1') {
        await setSetting(db, 'reminders_asked', '1');
        state = await askPermission().catch(() => 'denied' as const);
      }
      if (alive) await applyPlan(state === 'granted' ? plan : []);
    }, 800);
    return () => { alive = false; clearTimeout(timer); };
  }, [db, rev, today, reminders]);

  // The home-screen widget shows today, so it is redrawn whenever the calendar, the chores or the day change
  useEffect(() => {
    if (!db || !calendarRef.current || !storeRef.current) return;
    const timer = setTimeout(() => {
      const cal = calendarRef.current!.data, chores = storeRef.current!.data;
      void requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => todayWidget(todaySummary(cal, chores, localToday(), 5, haEvents)) }).catch(() => undefined);
    }, 1000);
    return () => clearTimeout(timer);
  }, [db, rev, today, haEvents]);

  const setReminders = useCallback(async (prefs: ReminderPrefs) => { if (db) { setRemindersState(prefs); await setSetting(db, 'reminders', JSON.stringify(prefs)); } }, [db]);
  const setKiosk = useCallback(async (on: boolean) => { if (db) { setKioskState(on); await setSetting(db, 'kiosk', on ? '1' : '0'); } }, [db]);

  const refreshPeople = useCallback(async () => { if (repoRef.current) { setPeople(await repoRef.current.list()); setRev(r => r + 1); } }, []);
  const setTheme = useCallback(async (id: string) => { if (db) { setSettings(s => ({ ...s, theme: id })); await setSetting(db, 'theme', id); } }, [db]);
  const setMode = useCallback(async (mode: Mode) => { if (db) { setSettings(s => ({ ...s, mode })); await setSetting(db, 'mode', mode); } }, [db]);

  const setRegion = useCallback(async (region: string) => { if (db) { setSettings(s => ({ ...s, region })); await setSetting(db, 'region', region); } }, [db]);
  const catalog = useMemo(() => catalogFor(settings.region || getLocales()[0]?.regionCode || 'NZ'), [settings.region]);
  setMoneyCurrency(catalog.currency);

  const person = useMemo(() => startingPerson(people, actingId), [people, actingId]);
  const actor = useMemo<Actor | null>(() => (person ? { id: person.id, role: person.role } : null), [person]);

  const switchTo = useCallback(async (personId: string, pin?: string): Promise<Result> => {
    const target = people.find(p => p.id === personId);
    const repo = repoRef.current;
    if (!target || !repo || !db) return { ok: false, error: 'That person is not here any more' };
    const check = canSwitchTo(person, target);
    if (!check.ok) return { ok: false, error: check.reason };
    if (check.needsPin) {
      try { if (!(await repo.checkPin(target.id, pin ?? ''))) return { ok: false, error: 'That PIN is not right' }; }
      catch (e) { return wrongPin(e); }
    }
    setActingId(target.id);
    await setSetting(db, 'acting', target.id);
    return { ok: true };
  }, [people, person, db]);

  const lockKids = useCallback(async (personId: string) => { if (db) { setKidsLock(personId); await setSetting(db, 'kids_lock', personId); } }, [db]);
  const unlockKids = useCallback(async (pin?: string): Promise<Result> => {
    const repo = repoRef.current;
    if (!repo || !db) return { ok: false, error: 'Not ready' };
    const adults = people.filter(p => p.role === 'adult');
    const protectedAdults = adults.filter(p => p.hasPin);
    if (protectedAdults.length) {
      let ok = false;
      for (const a of protectedAdults) {
        try { if (await repo.checkPin(a.id, pin ?? '')) { ok = true; break; } } catch (e) { return wrongPin(e); }
      }
      if (!ok) return { ok: false, error: 'That PIN is not right' };
    }
    setKidsLock(null);
    await setSetting(db, 'kids_lock', '');
    return { ok: true };
  }, [people, db]);

  const value = useMemo<AppState | null>(
    () => (db && repoRef.current && storeRef.current && shoppingRef.current && calendarRef.current && financeRef.current && recipesRef.current && syncRef.current
      ? { db, repo: repoRef.current, people, settings, refreshPeople, setTheme, setMode, setRegion, shopping: shoppingRef.current, shoppingData: shoppingRef.current.data, catalog, calendar: calendarRef.current, calendarData: calendarRef.current.data, finance: financeRef.current, financeData: financeRef.current.data, recipes: recipesRef.current, recipesData: recipesRef.current.data, sync: syncRef.current!, syncStatus, household, haCalendars, haEvents, north: isNorth(latitude, settings.region || getLocales()[0]?.regionCode || 'NZ'), media: (u: string | null | undefined) => mediaUrl(u, syncRef.current?.config.lastGood ?? syncStatus.via), picture: (p: Pictured) => pictureOf(p, haPictures, u => mediaUrl(u, syncRef.current?.config.lastGood ?? syncStatus.via)), chores: storeRef.current, choresData: storeRef.current.data, person, actor, switchTo, kidsLock, lockKids, unlockKids, today, reminders, setReminders, kiosk, setKiosk }
      : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, people, settings, refreshPeople, setTheme, setMode, setRegion, catalog, rev, syncStatus, haPictures, household, haCalendars, haEvents, latitude, person, actor, switchTo, kidsLock, lockKids, unlockKids, today, reminders, setReminders, kiosk, setKiosk]);

  if (error) return <>{failed(error)}</>;
  if (!value) return <>{loading}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}
