// The phone side of reminders: asks permission, and keeps the phone's scheduled notifications equal to the plan.
import * as Notifications from 'expo-notifications';
import { diffSchedule, type Planned } from '@/core/reminders';

export const CHANNEL = 'reminders';
const TEST_PREFIX = 'test|';
/** Cooking timers keep their own notifications (data/timers.ts); reminders leave them alone. */
const OTHERS = [TEST_PREFIX, 'timer|'];
export type Permission = 'granted' | 'denied' | 'undetermined';

/** Show a reminder even while the app is open. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let channelReady = false;
async function ensureChannel(): Promise<void> {
  if (channelReady) return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250], lightColor: '#659FFF',
  });
  channelReady = true;
}

export async function permission(): Promise<Permission> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

/** Shows Android's own "allow notifications?" question (only the first time it is asked). */
export async function askPermission(): Promise<Permission> {
  await ensureChannel();
  const p = await Notifications.requestPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

let running: Promise<void> = Promise.resolve();
/** Makes the scheduled notifications match the plan. Calls queue up, so two never run at once. */
export function applyPlan(plan: Planned[]): Promise<void> {
  running = running.then(async () => {
    await ensureChannel();
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    const { cancel, add } = diffSchedule(plan, existing.map(n => n.identifier).filter(id => !OTHERS.some(p => id.startsWith(p))));
    await Promise.all(cancel.map(id => Notifications.cancelScheduledNotificationAsync(id)));
    for (const p of add) {
      await Notifications.scheduleNotificationAsync({
        identifier: p.id,
        content: { title: p.title, body: p.body, data: { screen: p.screen }, sound: 'default' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(p.at), channelId: CHANNEL },
      });
    }
  }).catch(() => undefined);
  return running;
}

/** For the settings screen: a reminder that goes off in a few seconds, to show it works. */
export async function sendTest(): Promise<void> {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: `${TEST_PREFIX}${Date.now()}`,
    content: { title: '🔔 Reminders work', body: 'This is what a reminder looks like.', data: { screen: 'calendar' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: CHANNEL },
  });
}
