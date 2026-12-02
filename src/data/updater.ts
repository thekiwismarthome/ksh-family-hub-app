// Looks for a newer release, downloads it and hands it to Android's installer. Android asks the person to confirm, and only
// installs it if it was signed with the same key as the app that is already there.
import { useSyncExternalStore } from 'react';
import Constants from 'expo-constants';
import { Directory, File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { RELEASES_API, updateFor, type Release } from '@/core/update';

export const APP_VERSION: string = Constants.expoConfig?.version ?? '0.0.0';
const RECHECK = 6 * 60 * 60 * 1000;

export type UpdateState = {
  phase: 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready';
  release: Release | null;
  /** How much of the download has arrived, 0 to 1. */
  progress: number;
  /** Something that went wrong, in words to show. */
  error: string | null;
};

let state: UpdateState = { phase: 'idle', release: null, progress: 0, error: null };
let checkedAt = 0;
const listeners = new Set<() => void>();
const set = (patch: Partial<UpdateState>) => { state = { ...state, ...patch }; listeners.forEach(l => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const useUpdate = (): UpdateState => useSyncExternalStore(subscribe, () => state);
/** For code outside a screen: has the app just heard that it is the newest? */
export const updateIsCurrent = (): boolean => state.phase === 'current';

/** Look for a newer release. Unless asked for by the person (`asked`), it stays quiet about failures and looks only now and then. */
export async function checkForUpdate(asked = false): Promise<void> {
  if (state.phase === 'checking' || state.phase === 'downloading') return;
  if (!asked && Date.now() - checkedAt < RECHECK) return;
  const before = state;
  set({ phase: 'checking', error: null });
  try {
    const reply = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!reply.ok) throw new Error(reply.status === 404 ? 'No downloads have been published yet.' : `GitHub did not answer properly (${reply.status}). Try again later.`);
    const release = updateFor(APP_VERSION, await reply.json());
    checkedAt = Date.now();
    set(release ? { phase: 'available', release, progress: 0 } : { phase: 'current', release: null });
  } catch (e) {
    const message = e instanceof TypeError ? 'Could not reach GitHub. Check the internet connection.' : e instanceof Error ? e.message : 'Could not check for updates.';
    set({ ...before, error: asked ? message : null });
  }
}

/** Download the release (once) and open Android's installer on it. */
export async function installUpdate(): Promise<void> {
  const release = state.release;
  if (!release || state.phase === 'downloading') return;
  try {
    const folder = new Directory(Paths.cache, 'updates');
    folder.create({ idempotent: true, intermediates: true });
    const file = new File(folder, `ksh-family-hub-${release.version}.apk`);
    if (!file.exists || (release.size && file.size !== release.size)) {
      // earlier downloads are no use any more
      for (const old of folder.list()) old.delete();
      set({ phase: 'downloading', progress: 0, error: null });
      let shown = 0;
      await File.createDownloadTask(release.url, file, {
        onProgress: ({ bytesWritten, totalBytes }) => {
          const total = totalBytes > 0 ? totalBytes : release.size;
          const progress = total ? Math.min(1, bytesWritten / total) : 0;
          if (progress - shown >= 0.02 || progress === 1) { shown = progress; set({ progress }); }
        },
      }).downloadAsync();
      if (release.size && file.size !== release.size) { file.delete(); throw new Error('The download did not arrive complete. Try again.'); }
    }
    set({ phase: 'ready', progress: 1, error: null });
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: file.contentUri, type: 'application/vnd.android.package-archive', flags: 1 /* may read the file */,
    });
  } catch (e) {
    set({ phase: state.phase === 'ready' ? 'ready' : 'available', error: e instanceof Error ? e.message : 'The update could not be installed.' });
  }
}
