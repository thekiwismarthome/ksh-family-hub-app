// Is there a newer release of the app? The app file and its notes are published as releases of a
// public GitHub repository (the app's own), so a phone can look without signing in.

export const RELEASES_REPO = 'thekiwismarthome/ksh-family-hub-app';
export const RELEASES_API = `https://api.github.com/repos/${RELEASES_REPO}/releases?per_page=15`;
const DOWNLOADS = `https://github.com/${RELEASES_REPO}/releases/download/`;

export type Release = { version: string; notes: string; url: string; size: number };

/** "v0.7.1" → [0, 7, 1]; null for anything that is not a plain version number. */
export function versionParts(version: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function isNewer(version: string, than: string): boolean {
  const a = versionParts(version), b = versionParts(than);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** The highest release that has an app file. Drafts and pre-releases are left out, so a test build can be published quietly. */
export function latestRelease(releases: unknown): Release | null {
  let best: Release | null = null;
  if (!Array.isArray(releases)) return null;
  for (const r of releases as any[]) {
    if (!r || r.draft || r.prerelease || !versionParts(String(r.tag_name ?? ''))) continue;
    const file = (Array.isArray(r.assets) ? r.assets : []).find((a: any) => String(a?.name ?? '').endsWith('.apk') && String(a?.browser_download_url ?? '').startsWith(DOWNLOADS));
    if (!file) continue;
    const version = String(r.tag_name).replace(/^v/, '').trim();
    if (!best || isNewer(version, best.version)) best = { version, notes: String(r.body ?? '').trim(), url: file.browser_download_url, size: Number(file.size) || 0 };
  }
  return best;
}

/** The release to offer someone running `current`, or null when there is nothing newer. */
export function updateFor(current: string, releases: unknown): Release | null {
  const latest = latestRelease(releases);
  return latest && isNewer(latest.version, current) ? latest : null;
}

/** The release to tell the person about with a notification: a newer one than they were last told of, so each version is announced once. */
export function worthTellingAbout(release: Release | null, lastTold: string | null): Release | null {
  if (!release) return null;
  return !lastTold || isNewer(release.version, lastTold) ? release : null;
}
