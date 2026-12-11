// Cooking timers on screen: a pill that floats over every page while a timer is set, the Timers panel (quick start,
// pause, +1 min, stop), and a "time's up" panel that buzzes until someone stops it. Rules: core/timers.ts; keeping
// and notifications: data/timers.ts.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Modal, Pressable, ScrollView, Vibration, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Field, Sheet } from '@/components/ui';
import { Text } from '@/components/text';
import { clock, finished, QUICK_MINUTES, remaining, running, sorted, type Timer } from '@/core/timers';
import { useApp } from '@/data/app-context';
import { addToTimer, chooseDevice, loadTimers, pauseTimer, refreshSatellites, resumeTimer, setHaLink, startTimer, stopTimer, useSatellites, useTimers } from '@/data/timers';
import { useWide } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

const RING = '#F5A524';

// The Timers panel can be opened from anywhere (a recipe, the More page, the pill).
let panelOpen = false;
const panelListeners = new Set<() => void>();
export function openTimers(): void { panelOpen = true; panelListeners.forEach(l => l()); }
function closeTimers(): void { panelOpen = false; panelListeners.forEach(l => l()); }
const usePanel = () => useSyncExternalStore(l => { panelListeners.add(l); return () => { panelListeners.delete(l); }; }, () => panelOpen);

/** The time now, once a second while there are timers (and not at all when there are none). */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/** Put once near the top of the app: loads the timers, keeps the screen on while one runs, and rings. */
export function TimersHost({ bottom }: { bottom: number }) {
  const { db, sync } = useApp();
  const everything = useTimers();
  const now = useNow(everything.length > 0);
  const open = usePanel();
  useEffect(() => { void loadTimers(db); }, [db]);

  // Timers on voice satellites (Home Assistant's timer lists): read now and then while the app is open. A satellite rings its
  // own timers, so one that has run out is simply dropped from the list here, and this phone stays quiet for it.
  useEffect(() => {
    setHaLink((type, payload) => sync.ask(type, payload));
    void refreshSatellites();
    const poll = setInterval(() => { if (AppState.currentState === 'active') void refreshSatellites(); }, 10_000);
    const sub = AppState.addEventListener('change', s => { if (s === 'active') void refreshSatellites(); });
    return () => { clearInterval(poll); sub.remove(); setHaLink(null); };
  }, [sync]);
  useEffect(() => { if (open) void refreshSatellites(); }, [open]);

  const timers = everything.filter(t => !(t.remote && finished(t, now)));
  const anyRunning = timers.some(t => !t.remote && running(t) && !finished(t, now));
  useEffect(() => {
    if (!anyRunning) return;
    void activateKeepAwakeAsync('timers').catch(() => undefined);
    return () => { void deactivateKeepAwake('timers').catch(() => undefined); };
  }, [anyRunning]);

  const ringing = timers.filter(t => !t.remote && finished(t, now));
  const isRinging = ringing.length > 0;
  useEffect(() => {
    if (!isRinging) return;
    Vibration.vibrate([0, 700, 500], true);
    return () => Vibration.cancel();
  }, [isRinging]);

  return (
    <>
      {timers.length && !isRinging ? <Pill timers={timers} now={now} bottom={bottom} /> : null}
      <TimersPanel visible={open && !isRinging} timers={timers} now={now} />
      <Ringing timers={ringing} />
    </>
  );
}

function Pill({ timers, now, bottom }: { timers: Timer[]; now: number; bottom: number }) {
  const t = useTheme();
  const first = sorted(timers, now)[0];
  const more = timers.length - 1;
  const paused = !running(first);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom, alignItems: 'center' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Timers: ${first.label}, ${clock(remaining(first, now), true)} left${paused ? ', paused' : ''}. Open timers`}
        onPress={openTimers}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 999,
          backgroundColor: t.accent, opacity: pressed ? 0.85 : 1, elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } })}>
        <MaterialCommunityIcons name={paused ? 'timer-pause-outline' : 'timer-sand'} size={22} color={t.accentInk} />
        <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 18, fontVariant: ['tabular-nums'] }}>{clock(remaining(first, now))}</Text>
        <Text numberOfLines={1} style={{ color: t.accentInk, fontWeight: '600', fontSize: 15, maxWidth: 160 }}>{first.label}</Text>
        {more > 0 ? <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 13, opacity: 0.85 }}>+{more}</Text> : null}
      </Pressable>
    </View>
  );
}

function TimerRow({ timer, now }: { timer: Timer; now: number }) {
  const t = useTheme();
  const left = remaining(timer, now);
  const on = running(timer);
  const share = Math.max(0, Math.min(1, left / Math.max(1, timer.total)));
  const round = (icon: keyof typeof MaterialCommunityIcons.glyphMap, label: string, onPress: () => void, filled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${timer.label}`} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
        backgroundColor: filled ? t.accent : t.surface2, opacity: pressed ? 0.7 : 1 })}>
      <MaterialCommunityIcons name={icon} size={24} color={filled ? t.accentInk : t.text} />
    </Pressable>
  );
  return (
    <View style={{ backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{timer.label}</Text>
          <Text style={{ color: on ? t.text : t.muted, fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{clock(left)}</Text>
          {timer.remote || !on ? (
            <Text style={{ color: t.muted, fontSize: 13 }}>{[timer.remote ? `On ${timer.remote.device}` : '', !on ? 'Paused' : ''].filter(Boolean).join(' · ')}</Text>
          ) : null}
        </View>
        {round('plus', 'Add a minute to', () => addToTimer(timer.id, 60))}
        {round(on ? 'pause' : 'play', on ? 'Pause' : 'Carry on with', () => (on ? pauseTimer(timer.id) : resumeTimer(timer.id)), true)}
        {round('close', 'Stop', () => stopTimer(timer.id))}
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: t.surface2, overflow: 'hidden' }}>
        <View style={{ width: `${share * 100}%`, height: 6, borderRadius: 3, backgroundColor: on ? t.accent : t.muted }} />
      </View>
    </View>
  );
}

function TimersPanel({ visible, timers, now }: { visible: boolean; timers: Timer[]; now: number }) {
  const t = useTheme();
  const { devices, chosen } = useSatellites();
  const [minutes, setMinutes] = useState('');
  const [label, setLabel] = useState('');
  const custom = Number(minutes.replace(',', '.'));
  const startCustom = () => {
    if (!(custom > 0)) return;
    startTimer(label, custom * 60);
    setMinutes('');
    setLabel('');
  };
  return (
    <Sheet visible={visible} onClose={closeTimers} title="Timers">
      {sorted(timers, now).map(timer => <TimerRow key={timer.id} timer={timer} now={now} />)}
      {!timers.length ? <Text style={{ color: t.muted, fontSize: 14 }}>Start one below, or tap a time in a recipe’s method. A timer goes off even when the app is closed.{devices.length ? ' Timers set by voice show here too.' : ''}</Text> : null}
      {devices.length ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: t.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 }}>Start on</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[{ entity: '', name: 'This phone' }, ...devices].map(d => {
              const on = chosen === d.entity;
              return (
                <Pressable key={d.entity || 'phone'} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Start timers on ${d.name}`}
                  onPress={() => void chooseDevice(d.entity)}
                  style={({ pressed }) => ({ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: on ? t.accent : t.surface2, opacity: pressed ? 0.7 : 1 })}>
                  <Text style={{ color: on ? t.accentInk : t.text, fontWeight: '700', fontSize: 15 }}>{d.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: t.muted, fontSize: 12 }}>{chosen ? 'A timer started on a device rings there, like one set by voice.' : 'Timers start on this phone.'}</Text>
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        <Text style={{ color: t.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 }}>Quick start</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {QUICK_MINUTES.map(m => (
            <Pressable key={m} accessibilityRole="button" accessibilityLabel={`Start a ${m} minute timer`} onPress={() => startTimer('', m * 60)}
              style={({ pressed }) => ({ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: t.surface2, opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{m < 60 ? `${m} min` : `${m / 60} hr`}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <Text style={{ color: t.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 }}>Your own</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ width: 110 }}><Field label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" placeholder="12" /></View>
          <View style={{ flex: 1 }}><Field label="Name (optional)" value={label} onChangeText={setLabel} placeholder="Potatoes" returnKeyType="go" onSubmitEditing={startCustom} /></View>
        </View>
        <Button label="Start" onPress={startCustom} disabled={!(custom > 0)} />
      </View>
    </Sheet>
  );
}

/** The Timers page inside Meals (the hub's Timers tab): quick starts, what is running, and a timer of your own. */
export function TimersTab() {
  const t = useTheme();
  const everything = useTimers();
  const now = useNow(everything.length > 0);
  const timers = everything.filter(x => !(x.remote && finished(x, now)));
  const { devices, chosen } = useSatellites();
  const [minutes, setMinutes] = useState('');
  const [label, setLabel] = useState('');
  const custom = Number(minutes.replace(',', '.'));
  const startCustom = () => {
    if (!(custom > 0)) return;
    startTimer(label, custom * 60);
    setMinutes('');
    setLabel('');
  };
  const pill = (text: string, on: boolean, onPress: () => void, icon?: keyof typeof MaterialCommunityIcons.glyphMap, a11y?: string) => (
    <Pressable key={text} accessibilityRole="button" accessibilityLabel={a11y ?? text} accessibilityState={{ selected: on }} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 16, borderRadius: 999, backgroundColor: on ? t.accent : t.surface2, opacity: pressed ? 0.7 : 1 })}>
      {icon ? <MaterialCommunityIcons name={icon} size={16} color={on ? t.accentInk : t.text} /> : null}
      <Text style={{ color: on ? t.accentInk : t.text, fontWeight: '800', fontSize: 14 }}>{text}</Text>
    </Pressable>
  );
  const label12 = (text: string) => <Text style={{ color: t.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>{text}</Text>;
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {QUICK_MINUTES.map(m => pill(m < 60 ? `${m} min` : `${m / 60} hr`, false, () => startTimer('', m * 60), 'plus', `Start a ${m} minute timer`))}
      </View>
      {devices.length ? (
        <View style={{ gap: 8 }}>
          {label12('Start on')}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[{ entity: '', name: 'This phone' }, ...devices].map(d => pill(d.name, chosen === d.entity, () => void chooseDevice(d.entity), undefined, `Start timers on ${d.name}`))}
          </View>
        </View>
      ) : null}
      {timers.length ? sorted(timers, now).map(timer => <TimerRow key={timer.id} timer={timer} now={now} />) : (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 36 }}>
          <MaterialCommunityIcons name="timer-off-outline" size={54} color={t.muted} style={{ opacity: 0.5 }} />
          <Text style={{ color: t.text, fontSize: 16 }}>No timers running</Text>
          <Text style={{ color: t.muted, fontSize: 13, textAlign: 'center' }}>Start one from a recipe step, a quick timer above{devices.length ? ', or by voice' : ''}. A timer goes off even when the app is closed.</Text>
        </View>
      )}
      <View style={{ backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, padding: 16, gap: 12 }}>
        {label12('Add timer')}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Label (optional)" value={label} onChangeText={setLabel} placeholder="Potatoes" returnKeyType="go" onSubmitEditing={startCustom} /></View>
          <View style={{ width: 96 }}><Field label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" placeholder="12" /></View>
        </View>
        <Button label="Start" onPress={startCustom} disabled={!(custom > 0)} />
      </View>
    </ScrollView>
  );
}

/** Time's up: big, buzzing, and one tap to stop (or a minute more). */
function Ringing({ timers }: { timers: Timer[] }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  if (!timers.length) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => timers.forEach(x => stopTimer(x.id))} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 20, paddingBottom: insets.bottom + 20 }}>
        <View style={{ width: '100%', maxWidth: 480, backgroundColor: t.sheet, borderRadius: 28, padding: 22, gap: 18, borderWidth: 3, borderColor: RING }}>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <MaterialCommunityIcons name="alarm" size={56} color={RING} />
            <Text style={{ color: t.text, fontSize: 26, fontWeight: '800', textAlign: 'center' }}>Time’s up</Text>
          </View>
          {timers.map(timer => (
            <View key={timer.id} style={{ gap: 10 }}>
              <Text style={{ color: t.text, fontSize: 20, fontWeight: '700', textAlign: 'center' }}>{timer.label}</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button kind="quiet" style={{ flex: 1 }} label="+1 min" onPress={() => addToTimer(timer.id, 60)} />
                <Button style={{ flex: 2 }} label="Stop" onPress={() => stopTimer(timer.id)} />
              </View>
            </View>
          ))}
        </View>
      </View>
    </Modal>
  );
}

/** Where the pill floats: above the bottom tabs on a phone, near the bottom edge on a tablet. */
export function usePillBottom(): number {
  const insets = useSafeAreaInsets();
  return useWide() ? insets.bottom + 20 : insets.bottom + 78;
}
