// Connecting by scanning the QR code on the hub's settings page. The code in it works once, for five minutes, and is traded
// for the app's own access token. See pairing.py in the integration.
import { baseUrl } from './ha-socket.ts';
import type { FetchLike } from './ha-login.ts';
import { addressWarning, isPrivateHost } from './sync-address.ts';

export type Pairing = { code: string; addresses: string[] };

/** What a scanned QR code says, or null when it is not one of ours. */
export function parsePairing(text: string): Pairing | null {
  const m = /^kshhub:\/\/pair\?(.*)$/.exec(text.trim());
  if (!m) return null;
  let code = '';
  const addresses: string[] = [];
  for (const part of m[1].split('&')) {
    const eq = part.indexOf('=');
    if (eq < 1) continue;
    let value: string;
    try { value = decodeURIComponent(part.slice(eq + 1)); } catch { return null; }
    const key = part.slice(0, eq);
    if (key === 'c') code = value;
    else if (key === 'a' && baseUrl(value) && addresses.length < 4) addresses.push(baseUrl(value)!);
  }
  return code.length >= 16 && addresses.length ? { code, addresses } : null;
}

/** A name for each address the app will keep: the first on the home network is "Home", others "Away" (a web address with a lock). */
export function namedAddresses(addresses: string[]): { name: string; url: string }[] {
  const seen = new Set<string>();
  const out: { name: string; url: string }[] = [];
  for (const url of addresses) {
    const host = new URL(url).hostname;
    const name = isPrivateHost(host) ? 'Home' : 'Away';
    if (seen.has(name)) continue;
    seen.add(name);
    out.push({ name, url });
  }
  return out;
}

export class PairError extends Error {
  constructor(message: string) { super(message); }
}

/** Trade the code for a token at the first address that answers. */
export async function redeem(p: Pairing, device: string, fetchFn: FetchLike): Promise<{ token: string; via: string }> {
  let lastError = 'Could not reach Home Assistant at any address in the QR code.';
  for (const base of p.addresses) {
    if (addressWarning(base)) continue;                       // never trade over an open connection away from home
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetchFn(`${base}/api/ksh_family_hub/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: p.code, device }), signal: controller.signal });
      let data: any = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.ok && typeof data?.token === 'string') return { token: data.token, via: base };
      if (res.status === 429) throw new PairError('Too many wrong codes. Wait a minute and scan a new code.');
      if (res.status === 403) throw new PairError('That QR code has been used or has run out. Show a new one in the hub and scan again.');
      if (res.status === 404) lastError = 'Home Assistant does not have the QR code feature yet. Update the KSH Family Hub integration.';
      else lastError = typeof data?.message === 'string' ? data.message : lastError;
    } catch (e) {
      if (e instanceof PairError) throw e;
    } finally { clearTimeout(timer); }
  }
  throw new PairError(lastError);
}
