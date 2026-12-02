// A quiet notification when a new version is out, even if the app has not been opened for days (a wall tablet, say).
// Android runs this check by itself now and then (at best every few hours, when it suits the battery and the network).
// Each version is announced once, with no sound. A tap opens the app on Home, where the Update button is.
import * as BackgroundTask from 'expo-background-task';
import { Directory, File, Paths } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { RELEASES_API, updateFor, worthTellingAbout } from '@/core/update';
import { APP_VERSION } from './updater';

const TASK = 'ksh-update-check';
const CHANNEL = 'updates';
const ID = (version: string) => `update-${version}`;
const EVERY_MINUTES = 6 * 60;

const toldFile = () => new File(new Directory(Paths.document), 'update-told.txt');
function lastTold(): string | null {
  try { const f = toldFile(); return f.exists ? f.textSync().trim() || null : null; } catch { return null; }
}
function remember(version: string): void {
  try { const f = toldFile(); f.create({ overwrite: true, intermediates: true }); f.write(version); } catch { /* it will simply tell again */ }
}

/** Look for a newer version and, if the person has not been told of it, tell them. Returns whether it did. */
export async function checkAndTell(): Promise<boolean> {
  const reply = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } });
  if (!reply.ok) return false;
  const release = worthTellingAbout(updateFor(APP_VERSION, await reply.json()), lastTold());
  if (!release) return false;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return false;
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'App updates', importance: Notifications.AndroidImportance.LOW, showBadge: false, lightColor: '#659FFF' });
  await Notifications.scheduleNotificationAsync({
    identifier: ID(release.version),
    content: { title: `Version ${release.version} is ready`, body: 'Open KSH Family Hub and press Update.', data: { screen: 'update' }, sound: false },
    trigger: { channelId: CHANNEL },
  });
  remember(release.version);
  return true;
}

// Must be defined when the app's code loads, so Android can wake it up with no screen showing.
TaskManager.defineTask(TASK, async () => {
  try { await checkAndTell(); return BackgroundTask.BackgroundTaskResult.Success; }
  catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});

/** Ask Android to run the check now and then. Safe to call every time the app opens. */
export async function watchForUpdates(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(TASK)) return;
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: EVERY_MINUTES });
  } catch { /* the app still shows the update when it is opened */ }
}

/** Once the app is up to date, the notice has done its job. */
export async function clearUpdateNotices(): Promise<void> {
  try {
    for (const n of await Notifications.getPresentedNotificationsAsync()) {
      if (n.request.identifier.startsWith('update-')) await Notifications.dismissNotificationAsync(n.request.identifier);
    }
  } catch { /* nothing to clear */ }
}
