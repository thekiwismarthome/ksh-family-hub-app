// The phone side of cooking timers (rules in core/timers.ts): keeps them in the app's settings so they survive a
// restart, and keeps one scheduled notification per running timer, so a timer goes off with sound even when the app
// is closed or the screen is off.
import { useSyncExternalStore } from 'react';
import * as Notifications from 'expo-notifications';
import type { Db } from '@/core/db';
import { getSetting, setSetting } from '@/core/settings';
import { addTime, devicesFrom, hms, newTimer, pause, resume, satelliteTimers, type Device, type Timer } from '@/core/timers';
import { askPermission, permission } from './reminder-scheduler';

export const TIMER_PREFIX = 'timer|';
const CHANNEL = 'timers';
const KEY = 'timers';
const DEVICE_KEY = 'timer_device';
const DEVICES_KEY = 'timer_devices';

let timers: Timer[] = [];            // the ones on this phone
let satellite: Timer[] = [];         // the ones on voice satellites (Home Assistant timer lists), read from Home Assistant
let devices: Device[] = [];
let chosen = '';                     // the timer list new timers start on, '' = this phone
let all: Timer[] = [];
let db: Db | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The command line to Home Assistant (null when the phone is not connected); set by the timers host. */
type Ask = <T = any>(type: string, payload?: Record<string, unknown>) => Promise<T | null>;
let ask: Ask | null = null;
export const setHaLink = (fn: Ask | null) => { ask = fn; if (!fn && satellite.length) { satellite = []; emit(); } };

const emit = () => { all = [...timers, ...satellite]; listeners.forEach(l => l()); };

/** Timers on this phone and on voice satellites, together. */
export const useTimers = (): Timer[] => useSyncExternalStore(subscribe, () => all);

// What the panel needs to offer "start on": the satellites Home Assistant has, and which one is picked.
type Satellites = { devices: Device[]; chosen: string };
let sat: Satellites = { devices: [], chosen: '' };
export const useSatellites = (): Satellites => useSyncExternalStore(subscribe, () => sat);
const publishSat = () => { sat = { devices, chosen: devices.some(d => d.entity === chosen) ? chosen : '' }; emit(); };

function set(next: Timer[]): void {
  timers = next;
  emit();
  if (db) void setSetting(db, KEY, JSON.stringify(timers)).catch(() => undefined);
  void schedule();
}

/** Read the timers kept from last time (once, when the app opens). */
export async function loadTimers(from: Db): Promise<void> {
  db = from;
  try {
    const raw = JSON.parse((await getSetting(from, KEY)) ?? '[]');
    if (Array.isArray(raw)) {
      timers = raw.filter(t => t && typeof t.id === 'string' && typeof t.total === 'number' && !t.remote);
      emit();
    }
  } catch { /* nothing usable kept */ }
  try {
    chosen = (await getSetting(from, DEVICE_KEY)) ?? '';
    devices = parseDevices(await getSetting(from, DEVICES_KEY));
    publishSat();
  } catch { /* nothing kept */ }
  void schedule();
}

const parseDevices = (raw: string | null): Device[] => {
  try { const v = JSON.parse(raw ?? '[]'); return Array.isArray(v) ? v.filter(d => d && typeof d.entity === 'string' && typeof d.name === 'string') : []; } catch { return []; }
};

const change = (id: string, fn: (t: Timer, now: number) => Timer) =>
  set(timers.map(t => (t.id === id ? fn(t, Date.now()) : t)));

// ---- voice satellites ------------------------------------------------------------------------------------------

let devicesAt = 0;
/** Read the satellites' timers (running and paused) from Home Assistant. Quiet when there is no connection. */
export async function refreshSatellites(): Promise<void> {
  const link = ask;
  if (!link) return;
  if (Date.now() - devicesAt > 10 * 60_000) {
    const states = await link('get_states');
    if (states) {
      devicesAt = Date.now();
      devices = devicesFrom(states);
      if (db) void setSetting(db, DEVICES_KEY, JSON.stringify(devices)).catch(() => undefined);
      publishSat();
    }
  }
  if (!devices.length) { if (satellite.length) { satellite = []; emit(); } return; }
  const res = await link<{ response?: unknown }>('call_service', {
    domain: 'timer_list', service: 'get_timers', target: { entity_id: devices.map(d => d.entity) },
    service_data: { status: ['active', 'paused'] }, return_response: true,
  });
  if (!res) return;
  satellite = satelliteTimers(res.response, devices);
  emit();
}

export async function chooseDevice(entity: string): Promise<void> {
  chosen = entity;
  publishSat();
  if (db) await setSetting(db, DEVICE_KEY, entity).catch(() => undefined);
}

const callTimer = async (t: Timer, service: string, data: Record<string, unknown> = {}) => {
  if (!t.remote || !ask) return;
  await ask('call_service', { domain: 'timer_list', service, target: { entity_id: t.remote.entity }, service_data: { timer_id: t.remote.id, ...data } });
  await refreshSatellites();
};
const remote = (id: string) => satellite.find(t => t.id === id);

/** Start a timer. On the satellite picked in the Timers panel (so it rings there like one set by voice); on this phone otherwise,
 *  or when Home Assistant cannot be reached, so a timer never fails to start. */
export function startTimer(label: string, seconds: number, recipeId?: string): void {
  const device = sat.chosen;
  if (device && ask) {
    void (async () => {
      const res = await ask!('call_service', {
        domain: 'timer_list', service: 'create_timer', target: { entity_id: device },
        service_data: { duration: hms(seconds), ...(label.trim() ? { name: label.trim().slice(0, 80) } : {}) }, return_response: true,
      });
      if (res) await refreshSatellites(); else startHere(label, seconds, recipeId);
    })();
    return;
  }
  startHere(label, seconds, recipeId);
}

function startHere(label: string, seconds: number, recipeId?: string): void {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  set([...timers, newTimer(id, label, seconds, Date.now(), recipeId)]);
  void (async () => { if ((await permission()) === 'undetermined') await askPermission(); })();
}
export const pauseTimer = (id: string) => { const r = remote(id); if (r) void callTimer(r, 'pause_timer'); else change(id, pause); };
export const resumeTimer = (id: string) => { const r = remote(id); if (r) void callTimer(r, 'unpause_timer'); else change(id, resume); };
export const addToTimer = (id: string, seconds: number) => { const r = remote(id); if (r) void callTimer(r, 'add_time', { duration: hms(seconds) }); else change(id, (t, now) => addTime(t, seconds, now)); };
export const stopTimer = (id: string) => { const r = remote(id); if (r) void callTimer(r, 'cancel_timer'); else set(timers.filter(t => t.id !== id)); };

// ---- notifications --------------------------------------------------------------------------------------------

let channelReady = false;
async function ensureChannel(): Promise<void> {
  if (channelReady) return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Cooking timers', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 600, 300, 600, 300, 600],
    lightColor: '#F5A524', sound: 'default', bypassDnd: false,
  });
  channelReady = true;
}

let queue: Promise<void> = Promise.resolve();
/** One notification per running timer, at the moment it ends; none for paused or stopped ones. */
function schedule(): Promise<void> {
  queue = queue.then(async () => {
    await ensureChannel();
    const now = Date.now();
    const wanted = new Map(timers.filter(t => t.endsAt != null && t.endsAt > now).map(t => [`${TIMER_PREFIX}${t.id}|${t.endsAt}`, t]));
    const existing = (await Notifications.getAllScheduledNotificationsAsync()).map(n => n.identifier).filter(id => id.startsWith(TIMER_PREFIX));
    await Promise.all(existing.filter(id => !wanted.has(id)).map(id => Notifications.cancelScheduledNotificationAsync(id)));
    for (const [identifier, t] of wanted) {
      if (existing.includes(identifier)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title: `⏰ ${t.label}`, body: 'Time is up.', data: { screen: 'timers' }, sound: 'default', priority: 'max' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(t.endsAt!), channelId: CHANNEL },
      });
    }
  }).catch(() => undefined);
  return queue;
}
