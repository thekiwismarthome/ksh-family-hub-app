import { View } from 'react-native';
import { Body, Button, Card, Title } from '@/components/ui';
import { APP_VERSION, checkForUpdate, installUpdate, useUpdate } from '@/data/updater';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

/** "A new version is here", with the button that installs it. With `always` (in Settings) it also shows the version and a check button. */
export function UpdateCard({ always }: { always?: boolean }) {
  const t = useTheme();
  const u = useUpdate();
  const waiting = u.phase === 'available' || u.phase === 'downloading' || u.phase === 'ready' || (u.phase === 'checking' && !!u.release);
  if (!always && !waiting) return null;
  const notes = u.release?.notes.replace(/\*\*|^#+\s*/gm, '').trim();
  return (
    <Card style={{ gap: 10 }}>
      <Title>{waiting && u.release ? `Version ${u.release.version} is ready` : 'App version'}</Title>
      <Body muted>You have version {APP_VERSION}.{u.phase === 'current' ? ' That is the newest.' : ''}</Body>
      {waiting && notes ? <Text style={{ color: t.text, fontSize: 13 }} numberOfLines={always ? 20 : 4}>{notes}</Text> : null}
      {u.phase === 'downloading' ? (
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(u.progress * 100) }} style={{ gap: 6 }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: t.surface2, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(u.progress * 100)}%`, height: 8, backgroundColor: t.accent }} />
          </View>
          <Body muted>Downloading… {Math.round(u.progress * 100)}%</Body>
        </View>
      ) : waiting ? <Button label={u.phase === 'ready' ? 'Install' : 'Update'} onPress={() => void installUpdate()} /> : null}
      {waiting && u.phase !== 'downloading' ? <Body muted style={{ fontSize: 12 }}>Android asks you to confirm. The first time it also asks you to allow installs from this app: switch that on, come back and press Install.</Body> : null}
      {u.error ? <Text accessibilityLiveRegion="polite" style={{ color: '#e5484d', fontWeight: '700' }}>{u.error}</Text> : null}
      {always && u.phase !== 'downloading' ? <Button kind="quiet" label={u.phase === 'checking' ? 'Checking…' : 'Check for updates'} disabled={u.phase === 'checking'} onPress={() => void checkForUpdate(true)} /> : null}
    </Card>
  );
}
