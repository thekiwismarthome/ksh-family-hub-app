import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Chip, Field, Sheet } from '@/components/ui';
import type { CalEvent } from '@/core/calendar-logic';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { EventForm } from '@/screens/calendar/forms';
import { AddChore } from '@/screens/chores/templates';
import { MoneySheet, type Target } from '@/screens/finance/forms';
import { RecipeForm } from '@/screens/meals/recipe-form';
import { useShoppingActions } from '@/screens/shopping/actions';
import { useTheme } from '@/theme/theme';
import { useGoTo } from './rail';
import { Text } from '@/components/text';
import { openTimers } from '@/components/timers';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
type Open = null | 'menu' | 'item' | 'chore' | 'event' | 'recipe' | 'money' | 'timer';

function RoundButton({ icon, label, onPress, accent }: { icon: IconName; label: string; onPress(): void; accent?: boolean }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <MaterialCommunityIcons name={icon} size={22} color={accent ? t.accent : t.muted} />
    </Pressable>
  );
}

/** The two round buttons at the top right of a page, as in the hub: quick add, and the menu. */
export function ShellButtons() {
  const t = useTheme();
  const router = useRouter();
  const goTo = useGoTo();
  const { person, people, today } = useApp();
  const { add, list } = useShoppingActions();
  const [open, setOpen] = useState<Open>(null);
  const [text, setText] = useState('');
  const [added, setAdded] = useState<string | null>(null);
  const [money, setMoney] = useState<Target>(null);
  const isAdult = person?.role === 'adult';
  const children = people.filter(p => p.role === 'child');
  const close = () => { setOpen(null); setText(''); setAdded(null); };

  const choices: { id: Open; label: string; icon: IconName; show: boolean }[] = [
    { id: 'item', label: 'Shopping item', icon: 'cart-plus', show: person?.role !== 'guest' },
    { id: 'chore', label: 'Chore', icon: 'check-circle-outline', show: isAdult },
    { id: 'event', label: 'Event', icon: 'calendar-plus', show: isAdult },
    { id: 'recipe', label: 'Recipe', icon: 'silverware-fork-knife', show: isAdult },
    { id: 'money', label: 'Money', icon: 'piggy-bank-outline', show: isAdult && children.length > 0 },
    { id: 'timer', label: 'Timer', icon: 'timer-outline', show: true },
  ];
  // the Timers panel is its own sheet: close this one first, then open it once this one has gone
  const choose = (id: Open) => (id === 'timer' ? (close(), setTimeout(openTimers, 350)) : setOpen(id));

  const addItem = async () => {
    const name = text.trim();
    if (name && await add({ name })) { setText(''); setAdded(name); }
  };

  return (
    <>
      <RoundButton icon="lightning-bolt" label="Quick add" accent onPress={() => setOpen('menu')} />
      <RoundButton icon="menu" label="Menu" onPress={() => goTo('/more')} />
      <Sheet visible={open === 'menu'} onClose={close} title="Quick add">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {choices.filter(c => c.show).map(c => (
            <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`Add: ${c.label}`} onPress={() => choose(c.id)}
              style={({ pressed }) => ({ width: 106, alignItems: 'center', gap: 8, paddingVertical: 14, borderRadius: 18, backgroundColor: t.surface, opacity: pressed ? 0.7 : 1 })}>
              <MaterialCommunityIcons name={c.icon} size={30} color={t.accent} />
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 13 }}>{c.label}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
      <Sheet visible={open === 'item'} onClose={close} title={list ? `Add to ${list.name}` : 'Add an item'}>
        <Field label="What to buy" value={text} onChangeText={setText} onSubmitEditing={addItem} blurOnSubmit={false} autoFocus maxLength={80} />
        {added ? <Text accessibilityLiveRegion="polite" style={{ color: t.muted }}>Added {added}.</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="quiet" label="Done" onPress={close} style={{ flex: 1 }} />
          <Button label="Add" onPress={addItem} disabled={!text.trim()} style={{ flex: 1 }} />
        </View>
      </Sheet>
      <Sheet visible={open === 'money' && !money} onClose={close} title="Money for">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {children.map(c => <Chip key={c.id} label={displayName(c)} person={c} onPress={() => setMoney({ mode: 'in', personId: c.id })} />)}
        </View>
      </Sheet>
      <MoneySheet target={money} onClose={() => { setMoney(null); close(); }} />
      <AddChore open={open === 'chore'} onClose={close} />
      <EventForm event={(open === 'event' ? null : undefined) as CalEvent | null | undefined} day={today} onClose={close} />
      <RecipeForm recipe={open === 'recipe' ? null : undefined} onClose={close} onSaved={r => router.navigate({ pathname: '/meals', params: { recipe: r.id } })} />
    </>
  );
}
