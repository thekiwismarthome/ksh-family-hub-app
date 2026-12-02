// Signing in to Home Assistant with a username and password, the way its own app does, and turning that sign-in into an
// access token of the app's own. The password is sent once, to the address the person typed, and never kept.
import { baseUrl, HaSocket, type SocketFactory } from './ha-socket.ts';
import { addressWarning } from './sync-address.ts';

/** Home Assistant asks every app to say who it is with a web address. Only its host has to match the redirect. */
export const CLIENT_ID = 'https://thekiwismarthome.github.io/';
const REDIRECT_URI = 'https://thekiwismarthome.github.io/ksh-family-hub-app/signed-in';

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export class LoginError extends Error {
  code: string;
  constructor(message: string, code = 'failed') { super(message); this.code = code; }
}

export type Step =
  | { kind: 'done'; code: string }
  | { kind: 'mfa'; flowId: string; hint: string }
  | { kind: 'wrong'; flowId: string; message: string };

const MESSAGES: Record<string, string> = {
  invalid_auth: 'That username or password is not right.',
  invalid_code: 'That code is not right. Try the next one your authenticator shows.',
  too_many_attempts: 'Too many tries. Wait a few minutes, then try again.',
  login_expired: 'That took too long. Start again.',
};

async function post(fetchFn: FetchLike, url: string, body: unknown, form = false, timeoutMs = 12_000): Promise<{ ok: boolean; status: number; data: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
      body: form ? new URLSearchParams(body as Record<string, string>).toString() : JSON.stringify(body),
    });
    let data: any = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    if (e instanceof LoginError) throw e;
    throw new LoginError(controller.signal.aborted ? 'Home Assistant took too long to answer.' : 'Could not reach that address.', 'connect');
  } finally { clearTimeout(timer); }
}

function refuseOpenAddress(address: string): string {
  const base = baseUrl(address);
  if (!base) throw new LoginError('That does not look like a web address.', 'address');
  if (addressWarning(address)) throw new LoginError('Your password would be sent without encryption. Use an https:// address, or one on your home network.', 'address');
  return base;
}

function readStep(data: any, flowId: string): Step {
  if (!data || typeof data !== 'object') throw new LoginError('Home Assistant gave an answer the app does not understand.');
  if (data.type === 'create_entry' && typeof data.result === 'string') return { kind: 'done', code: data.result };
  if (data.type === 'abort') throw new LoginError(MESSAGES[data.reason] ?? 'Home Assistant would not let you sign in.', String(data.reason ?? 'abort'));
  if (data.type === 'form') {
    const id = String(data.flow_id ?? flowId);
    const error = data.errors?.base ? String(data.errors.base) : null;
    if (data.step_id === 'mfa') {
      if (error === 'too_many_attempts') throw new LoginError(MESSAGES.too_many_attempts, error);
      return error ? { kind: 'wrong', flowId: id, message: MESSAGES[error] ?? 'That code is not right.' } : { kind: 'mfa', flowId: id, hint: String(data.description_placeholders?.mfa_module_name ?? 'authenticator') };
    }
    if (error) {
      if (error === 'too_many_attempts') throw new LoginError(MESSAGES.too_many_attempts, error);
      return { kind: 'wrong', flowId: id, message: MESSAGES[error] ?? 'That did not work.' };
    }
  }
  throw new LoginError('Home Assistant gave an answer the app does not understand.');
}

/** Start a sign-in and send the username and password. */
export async function signIn(address: string, username: string, password: string, fetchFn: FetchLike): Promise<Step> {
  const base = refuseOpenAddress(address);
  const start = await post(fetchFn, `${base}/auth/login_flow`, { client_id: CLIENT_ID, handler: ['homeassistant', null], redirect_uri: REDIRECT_URI });
  if (!start.ok || !start.data?.flow_id) throw new LoginError('That address did not answer like Home Assistant.', 'connect');
  const r = await post(fetchFn, `${base}/auth/login_flow/${start.data.flow_id}`, { client_id: CLIENT_ID, username, password });
  if (!r.ok && r.status !== 200) throw new LoginError(r.status === 404 ? 'That took too long. Start again.' : 'Home Assistant would not let you sign in.', 'failed');
  return readStep(r.data, String(start.data.flow_id));
}

/** The code from the person's authenticator, when they use two-step sign-in. */
export async function sendCode(address: string, flowId: string, code: string, fetchFn: FetchLike): Promise<Step> {
  const base = refuseOpenAddress(address);
  const r = await post(fetchFn, `${base}/auth/login_flow/${flowId}`, { client_id: CLIENT_ID, code: code.trim() });
  if (!r.ok) throw new LoginError(r.status === 404 ? 'That took too long. Start again.' : 'Home Assistant would not accept that.', 'failed');
  return readStep(r.data, flowId);
}

/**
 * Trade the sign-in for an access token that lasts, the same as one made by hand in Home Assistant's profile. The short sign-in
 * used on the way is then cancelled, so nothing of this sign-in is left but that one token, which shows in the profile.
 */
export async function tokenFor(address: string, code: string, device: string, fetchFn: FetchLike, factory: SocketFactory, today = new Date()): Promise<string> {
  const base = refuseOpenAddress(address);
  const t = await post(fetchFn, `${base}/auth/token`, { grant_type: 'authorization_code', code, client_id: CLIENT_ID }, true);
  if (!t.ok || !t.data?.access_token) throw new LoginError('Home Assistant would not finish signing in. Try again.', 'failed');
  const refresh: string | undefined = t.data.refresh_token;
  try {
    const socket = await HaSocket.open(address, t.data.access_token, factory);
    try {
      const day = today.toISOString().slice(0, 10);
      const name = `KSH Family Hub app: ${device} (${day})`;
      for (let n = 1; n <= 5; n++) {
        try { return await socket.call<string>('auth/long_lived_access_token', { client_name: n === 1 ? name : `${name} ${n}`, lifespan: 3650 }); }
        catch (e) { if (n === 5 || !/exist|already|name/i.test(e instanceof Error ? e.message : '')) throw e; }
      }
      throw new LoginError('Home Assistant would not make a token.');
    } finally { socket.close(); }
  } catch (e) {
    if (e instanceof LoginError) throw e;
    throw new LoginError(e instanceof Error && e.message ? e.message : 'Home Assistant would not make a token.', 'failed');
  } finally {
    if (refresh) await post(fetchFn, `${base}/auth/revoke`, { token: refresh, action: 'revoke' }, true).catch(() => undefined);
  }
}
