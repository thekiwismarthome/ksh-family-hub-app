// A small client for Home Assistant's websocket API: sign in with an access token, send numbered commands, get their results,
// and listen to a subscription. It uses whatever WebSocket it is given (the phone's, or Node's in tests).

export type SocketLike = {
  send(data: string): void;
  close(): void;
  onopen: ((ev: any) => void) | null;
  onmessage: ((ev: { data: any }) => void) | null;
  onclose: ((ev: any) => void) | null;
  onerror: ((ev: any) => void) | null;
};
export type SocketFactory = (url: string) => SocketLike;

export class HaError extends Error {
  code: string;
  constructor(message: string, code = 'error') { super(message); this.code = code; }
}

/** The address of the websocket for a Home Assistant address a person typed. Only the web address itself is kept (no /lovelace/…). */
export function wsUrl(address: string): string | null {
  let t = address.trim();
  if (!t || /\s/.test(t)) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = `http://${t}`;
  let u: URL;
  try { u = new URL(t); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:' && u.protocol !== 'ws:' && u.protocol !== 'wss:') return null;
  if (!u.hostname) return null;
  const secure = u.protocol === 'https:' || u.protocol === 'wss:';
  return `${secure ? 'wss' : 'ws'}://${u.host}/api/websocket`;
}

/** The plain web address (for pictures Home Assistant serves), or null. */
export function baseUrl(address: string): string | null {
  const w = wsUrl(address);
  return w ? w.replace(/^ws/, 'http').replace(/\/api\/websocket$/, '') : null;
}

type Pending = { resolve(v: any): void; reject(e: HaError): void };

export class HaSocket {
  private socket: SocketLike;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private events = new Map<number, (event: any) => void>();
  private closeListeners = new Set<(reason: string) => void>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastSeen = Date.now();
  closed = false;
  haVersion = '';

  private constructor(socket: SocketLike) { this.socket = socket; }

  /** Connect and sign in. Rejects with a HaError whose code is 'auth_invalid', 'timeout' or 'connect'. */
  static open(address: string, token: string, factory: SocketFactory, timeoutMs = 7000): Promise<HaSocket> {
    const url = wsUrl(address);
    if (!url) return Promise.reject(new HaError('That is not a web address', 'connect'));
    return new Promise<HaSocket>((resolve, reject) => {
      let socket: SocketLike;
      try { socket = factory(url); } catch (e) { reject(new HaError('Could not start a connection', 'connect')); return; }
      const ha = new HaSocket(socket);
      let settled = false;
      const fail = (e: HaError) => { if (settled) return; settled = true; clearTimeout(timer); try { socket.close(); } catch { /* already closed */ } reject(e); };
      const timer = setTimeout(() => fail(new HaError('Took too long to answer', 'timeout')), timeoutMs);
      socket.onerror = () => fail(new HaError('Could not connect', 'connect'));
      socket.onclose = () => { if (!settled) fail(new HaError('The connection closed', 'connect')); else ha.handleClose('The connection closed'); };
      socket.onmessage = ev => {
        let msg: any;
        try { msg = JSON.parse(String(ev.data)); } catch { return; }
        if (!settled) {
          if (msg.type === 'auth_required') socket.send(JSON.stringify({ type: 'auth', access_token: token }));
          else if (msg.type === 'auth_ok') { settled = true; clearTimeout(timer); ha.haVersion = msg.ha_version ?? ''; ha.startPing(); resolve(ha); }
          else if (msg.type === 'auth_invalid') fail(new HaError('Home Assistant did not accept that access token', 'auth_invalid'));
          return;
        }
        ha.handleMessage(msg);
      };
    });
  }

  private handleMessage(msg: any): void {
    this.lastSeen = Date.now();
    if (msg.type === 'result' && this.pending.has(msg.id)) {
      const p = this.pending.get(msg.id)!;
      this.pending.delete(msg.id);
      if (msg.success) p.resolve(msg.result);
      else p.reject(new HaError(msg.error?.message ?? 'Home Assistant refused that', msg.error?.code ?? 'error'));
    } else if (msg.type === 'pong' && this.pending.has(msg.id)) {
      this.pending.get(msg.id)!.resolve(null);
      this.pending.delete(msg.id);
    } else if (msg.type === 'event') {
      this.events.get(msg.id)?.(msg.event);
    }
  }

  private startPing(): void {
    // Home Assistant answers ping with pong; if nothing at all arrives for a while, the connection is dead (a phone that lost signal never says so)
    this.pingTimer = setInterval(() => {
      if (this.closed) return;
      if (Date.now() - this.lastSeen > 70_000) { this.handleClose('No answer from Home Assistant'); try { this.socket.close(); } catch { /* ignore */ } return; }
      this.call('ping').catch(() => undefined);
    }, 25_000);
    (this.pingTimer as any)?.unref?.();       // never keeps a program alive on its own (only matters outside the phone)
  }

  private handleClose(reason: string): void {
    if (this.closed) return;
    this.closed = true;
    if (this.pingTimer) clearInterval(this.pingTimer);
    for (const p of this.pending.values()) p.reject(new HaError(reason, 'closed'));
    this.pending.clear();
    this.events.clear();
    this.closeListeners.forEach(l => l(reason));
  }

  /** Send a command and wait for its result. */
  call<T = any>(type: string, payload: Record<string, unknown> = {}, timeoutMs = 30_000): Promise<T> {
    if (this.closed) return Promise.reject(new HaError('Not connected', 'closed'));
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new HaError('Home Assistant took too long to answer', 'timeout')); }, timeoutMs);
      this.pending.set(id, { resolve: v => { clearTimeout(timer); resolve(v); }, reject: e => { clearTimeout(timer); reject(e); } });
      try { this.socket.send(JSON.stringify({ id, type, ...payload })); } catch { this.pending.delete(id); clearTimeout(timer); reject(new HaError('Not connected', 'closed')); }
    });
  }

  /** Ask for events (the command must be one that starts a subscription); `onEvent` runs for each. */
  async subscribe(type: string, onEvent: (event: any) => void): Promise<void> {
    const id = this.nextId;           // the id `call` is about to use
    this.events.set(id, onEvent);
    try { await this.call(type); } catch (e) { this.events.delete(id); throw e; }
  }

  onClose(listener: (reason: string) => void): () => void {
    this.closeListeners.add(listener);
    return () => { this.closeListeners.delete(listener); };
  }

  close(): void {
    this.handleClose('Closed');
    try { this.socket.close(); } catch { /* already closed */ }
  }
}
