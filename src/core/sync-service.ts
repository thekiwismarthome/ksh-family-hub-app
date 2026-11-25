// Keeps the phone's copy of the family's data in step with Home Assistant. Works the same over the home network, Nabu Casa or a
// VPN: it just tries the addresses it was given, in order, and uses the first that answers. Nothing here needs the phone: the
// connection, the clock, the secret store and the documents are all passed in.
import type { Db } from './db.ts';
import { getSetting, setSetting } from './settings.ts';
import { HaError, HaSocket, type SocketFactory } from './ha-socket.ts';
import { mergeDoc, same, sameDoc, type Json } from './sync-merge.ts';
import { SCHEMAS, SYNC_DOCS, type SyncDoc } from './sync-schema.ts';
import type { LocalDoc } from './sync-local.ts';

export type Address = { name: string; url: string };
/** What to do the first time, when the phone and Home Assistant both already have data. */
export type FirstSync = 'merge' | 'ha' | 'phone';
export type SyncConfig = { enabled: boolean; addresses: Address[]; firstSync: FirstSync; lastGood: string | null; lastSync: string | null };
export type Phase = 'off' | 'idle' | 'syncing' | 'offline' | 'error';
export type SyncStatus = { phase: Phase; via: string | null; lastSync: string | null; message: string | null; docs: string[] };

export interface SecretStore { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void>; delete(key: string): Promise<void> }

export type SyncDeps = {
  db: Db;
  docs: Record<SyncDoc, LocalDoc>;
  secrets: SecretStore;
  socketFactory: SocketFactory;
  now(): string;
  /** Told after documents were changed by a sync (so screens that keep their own copy, like the people list, can reload). */
  onApplied?(docs: SyncDoc[]): void;
};

const CONFIG_KEY = 'ha_sync';
const TOKEN_KEY = 'ha_token';
export const DEFAULT_CONFIG: SyncConfig = { enabled: false, addresses: [], firstSync: 'merge', lastGood: null, lastSync: null };

export function parseConfig(raw: string | null): SyncConfig {
  if (!raw) return { ...DEFAULT_CONFIG };
  try {
    const c = JSON.parse(raw);
    return {
      enabled: !!c.enabled, firstSync: c.firstSync === 'ha' || c.firstSync === 'phone' ? c.firstSync : 'merge', lastGood: c.lastGood ?? null, lastSync: c.lastSync ?? null,
      addresses: Array.isArray(c.addresses) ? c.addresses.filter((a: any) => a && typeof a.url === 'string').map((a: any) => ({ name: String(a.name ?? ''), url: a.url })) : [],
    };
  } catch { return { ...DEFAULT_CONFIG }; }
}

export class SyncService {
  private d: SyncDeps;
  private cfg: SyncConfig = { ...DEFAULT_CONFIG };
  private token: string | null = null;
  private socket: HaSocket | null = null;
  private socketVia: string | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  private remoteHandler: (() => void) | null = null;
  private subscribedOn: HaSocket | null = null;
  private listeners = new Set<(s: SyncStatus) => void>();
  private state: SyncStatus = { phase: 'off', via: null, lastSync: null, message: null, docs: [] };

  constructor(deps: SyncDeps) { this.d = deps; }

  get status(): SyncStatus { return this.state; }
  get config(): SyncConfig { return this.cfg; }
  get hasToken(): boolean { return !!this.token; }
  subscribe(fn: (s: SyncStatus) => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }

  private set(patch: Partial<SyncStatus>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(l => l(this.state));
  }

  async load(): Promise<void> {
    this.cfg = parseConfig(await getSetting(this.d.db, CONFIG_KEY));
    this.token = await this.d.secrets.get(TOKEN_KEY);
    this.set({ phase: this.ready ? 'idle' : 'off', lastSync: this.cfg.lastSync, message: null });
  }

  private get ready(): boolean { return this.cfg.enabled && !!this.token && this.cfg.addresses.length > 0; }

  private async saveConfig(patch: Partial<SyncConfig>): Promise<void> {
    this.cfg = { ...this.cfg, ...patch };
    await setSetting(this.d.db, CONFIG_KEY, JSON.stringify(this.cfg));
  }

  /** Try the addresses (the one that worked last time first) and sign in at the first that answers. */
  private async connect(addresses: Address[], token: string, lastGood: string | null): Promise<{ socket: HaSocket; via: string }> {
    const order = [...addresses].sort((a, b) => Number(b.url === lastGood) - Number(a.url === lastGood));
    let failure: HaError | null = null;
    for (const a of order) {
      try { return { socket: await HaSocket.open(a.url, token, this.d.socketFactory), via: a.url }; }
      catch (e) {
        failure = e instanceof HaError ? e : new HaError('Could not connect', 'connect');
        if (failure.code === 'auth_invalid') throw failure;        // a wrong token is wrong at every address
      }
    }
    throw failure ?? new HaError('Add an address first', 'connect');
  }

  /** Check an address list and token without saving anything. Resolves with what Home Assistant answered. */
  async test(addresses: Address[], token: string): Promise<{ via: string; version: string; docs: string[] }> {
    const { socket, via } = await this.connect(addresses, token, null);
    try {
      const info = await socket.call<{ docs: string[]; version: string; protocol: number }>('ksh_sync/info');
      return { via, version: info.version, docs: info.docs };
    } catch (e) {
      throw this.explain(e);
    } finally { socket.close(); }
  }

  /** Save the connection and start syncing. The first sync is chosen here. */
  async enable(addresses: Address[], token: string, firstSync: FirstSync): Promise<void> {
    await this.d.secrets.set(TOKEN_KEY, token);
    this.token = token;
    await this.saveConfig({ enabled: true, addresses, firstSync, lastGood: null });
    this.closeSocket();
    this.set({ phase: 'idle', message: null });
  }

  /** Stop syncing. The phone keeps its data; with `forget` it also forgets the token and what it last agreed with Home Assistant. */
  async disable(forget: boolean): Promise<void> {
    this.closeSocket();
    await this.saveConfig({ enabled: false });
    if (forget) {
      await this.d.secrets.delete(TOKEN_KEY);
      this.token = null;
      await this.d.db.run('DELETE FROM sync_base');
      await this.saveConfig({ addresses: [], lastGood: null, lastSync: null });
    }
    this.set({ phase: 'off', via: null, message: null, docs: [] });
  }

  async updateAddresses(addresses: Address[]): Promise<void> {
    await this.saveConfig({ addresses });
    this.closeSocket();
  }

  private closeSocket(): void {
    this.socket?.close();
    this.socket = null;
    this.socketVia = null;
    this.subscribedOn = null;
  }

  private explain(e: unknown): HaError {
    if (e instanceof HaError) {
      if (e.code === 'unknown_command') return new HaError('The Family Hub in Home Assistant needs updating before the app can sync with it', 'old_integration');
      if (e.code === 'unauthorized') return new HaError('That access token belongs to a user who is not an administrator', 'unauthorized');
      return e;
    }
    return new HaError('Something went wrong', 'error');
  }

  private async readState(name: SyncDoc): Promise<{ base: Json; digest: string } | null> {
    const row = await this.d.db.first<{ json: string; digest: string }>('SELECT json, digest FROM sync_base WHERE name = ?', [name]);
    return row ? { base: JSON.parse(row.json), digest: row.digest } : null;
  }

  private async writeState(name: SyncDoc, base: Json, digest: string): Promise<void> {
    await this.d.db.run('INSERT INTO sync_base (name, json, digest) VALUES (?,?,?) ON CONFLICT(name) DO UPDATE SET json=excluded.json, digest=excluded.digest', [name, JSON.stringify(base), digest]);
  }

  /** Whether the phone has something Home Assistant does not know yet (no network needed). */
  async hasLocalChanges(): Promise<boolean> {
    for (const name of SYNC_DOCS) {
      const st = await this.readState(name);
      const local = await this.d.docs[name].read();
      if (!st) { if (!same(local, this.d.docs[name].empty) && !(await this.d.docs[name].pristine?.())) return true; continue; }
      if (!sameDoc(SCHEMAS[name], local, st.base)) return true;
    }
    return false;
  }

  /** Sync now. Only one runs at a time; one asked for while another runs is done right after it. Never throws: look at `status`. */
  syncNow(): Promise<void> {
    if (!this.ready) { this.set({ phase: 'off' }); return Promise.resolve(); }
    if (this.running) { this.again = true; return this.running; }
    this.running = (async () => {
      try {
        do { this.again = false; await this.runOnce(); } while (this.again);
      } finally { this.running = null; }
    })();
    return this.running;
  }

  private async runOnce(): Promise<void> {
    this.set({ phase: 'syncing', message: null });
    try {
      if (!this.socket || this.socket.closed) {
        const c = await this.connect(this.cfg.addresses, this.token!, this.cfg.lastGood);
        this.socket = c.socket;
        this.socketVia = c.via;
        c.socket.onClose(() => { if (this.socket === c.socket) { this.socket = null; this.set({ phase: 'offline', message: 'Not connected to Home Assistant' }); } });
        if (this.cfg.lastGood !== c.via) await this.saveConfig({ lastGood: c.via });
      }
      const socket = this.socket!;
      const info = await socket.call<{ docs: string[]; protocol: number }>('ksh_sync/info').catch(e => { throw this.explain(e); });
      const names = SYNC_DOCS.filter(n => info.docs.includes(n));
      const { digests } = await socket.call<{ digests: Record<string, string> }>('ksh_sync/digests');
      const applied: SyncDoc[] = [];
      for (const name of names) {
        const st = await this.readState(name);
        const local = await this.d.docs[name].read();
        const unchanged = st && st.digest === digests[name] && sameDoc(SCHEMAS[name], local, st.base);
        if (unchanged) continue;
        if (await this.syncDoc(socket, name, st)) applied.push(name);
      }
      const at = this.d.now();
      await this.saveConfig({ lastSync: at });
      if (applied.length) this.d.onApplied?.(applied);
      this.set({ phase: 'idle', via: this.socketVia, lastSync: at, message: null, docs: names });
      void this.listen();
    } catch (e) {
      const err = this.explain(e);
      this.closeSocket();
      this.set({
        phase: err.code === 'auth_invalid' || err.code === 'old_integration' || err.code === 'unauthorized' ? 'error' : 'offline', via: null,
        message: err.code === 'connect' || err.code === 'timeout' || err.code === 'closed' ? 'Cannot reach Home Assistant right now. Changes are kept on this phone and sent when it is back.' : err.message,
      });
    }
  }

  /** Returns true if the phone's copy changed. */
  private async syncDoc(socket: HaSocket, name: SyncDoc, st: { base: Json; digest: string } | null): Promise<boolean> {
    const doc = this.d.docs[name];
    const schema = SCHEMAS[name];
    for (let attempt = 0; attempt < 5; attempt++) {
      const started = await doc.read();
      const pulled = (await socket.call<{ docs: Record<string, { doc: Json; digest: string }> }>('ksh_sync/pull', { docs: [name] })).docs[name];
      let merged: Json;
      if (st) merged = mergeDoc(schema, st.base, started, pulled.doc);
      else if (this.cfg.firstSync === 'ha') merged = pulled.doc;
      else if (this.cfg.firstSync === 'phone') merged = started;
      else {
        // a phone that only has what the app made for itself should not add that to what is already at home
        const fresh = !same(pulled.doc, doc.empty) && (await doc.pristine?.());
        merged = mergeDoc(schema, null, fresh ? doc.empty : started, pulled.doc);
      }
      let finalDoc = pulled.doc, finalDigest = pulled.digest;
      if (!same(merged, pulled.doc)) {
        try {
          const r = await socket.call<{ doc: Json; digest: string }>('ksh_sync/push', { doc: name, data: merged, expect: pulled.digest });
          finalDoc = r.doc; finalDigest = r.digest;
        } catch (e) {
          if (e instanceof HaError && e.code === 'conflict') continue;           // it changed at home while we were merging: look again
          throw e;
        }
      }
      const before = await doc.read();
      await doc.write(finalDoc, started);
      await this.writeState(name, finalDoc, finalDigest);
      return !sameDoc(schema, before, finalDoc);
    }
    throw new HaError('Home Assistant kept changing. Try again in a moment.', 'busy');
  }

  /** Run `onChange` whenever Home Assistant says something changed (while connected). Set it once. */
  onRemoteChange(onChange: (() => void) | null): void { this.remoteHandler = onChange; }

  /** Ask Home Assistant for change events on the open connection, if that has not been done yet. */
  async listen(onChange?: () => void): Promise<void> {
    if (onChange) this.remoteHandler = onChange;
    const socket = this.socket;
    if (!this.ready || !socket || socket.closed || this.subscribedOn === socket || !this.remoteHandler) return;
    this.subscribedOn = socket;
    try { await socket.subscribe('ksh_sync/subscribe', () => this.remoteHandler?.()); } catch { this.subscribedOn = null; /* sync still works on its own timer */ }
  }

  get connected(): boolean { return !!this.socket && !this.socket.closed; }

  /** Let go of the connection (the app went to the background). */
  pause(): void { this.closeSocket(); }
}
