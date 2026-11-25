// Helpers for the addresses a person types to reach Home Assistant.
import { baseUrl } from './ha-socket.ts';

/** A web address with the lock (https) is safe anywhere; a plain http one is only sensible on the home network or a VPN. */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.lan') || h.endsWith('.home') || h.endsWith('.internal') || !h.includes('.')) return true;
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (!m) return false;
  const [a, b] = [+m[1], +m[2]];
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) /* tailscale / CGNAT VPN */ || (a === 169 && b === 254);
}

/** A warning to show next to an address, or null. The access token travels with every connection. */
export function addressWarning(address: string): string | null {
  const url = baseUrl(address);
  if (!url) return address.trim() ? 'That does not look like a web address' : null;
  const u = new URL(url);
  if (u.protocol === 'http:' && !isPrivateHost(u.hostname)) return 'This address is not encrypted. Use https:// (Nabu Casa gives you one) so your access token is not sent in the open.';
  return null;
}

/** "5 minutes ago", "just now", "yesterday". */
export function ago(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'never';
  const secs = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
  if (secs < 45) return 'just now';
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** A picture address from Home Assistant ("/local/images/…") made whole using the address the phone is connected to. */
export function mediaUrl(url: string | null | undefined, via: string | null): string | null {
  if (!url) return null;
  if (!url.startsWith('/') || url.startsWith('//')) return url;
  const base = via ? baseUrl(via) : null;
  return base ? `${base}${url}` : null;
}
