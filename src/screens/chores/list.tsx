import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { View } from 'react-native';
import type { Chore } from '@/core/chores-logic';
import { recurrenceText } from '@/core/chores-view';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';
import { ChoreForm } from './forms';
import { SeasonalSheet, AddChore } from './templates';
import { Empty, GOLD, H3, LinkButton, ListCard, Muted, Primary, Row, WhoFaces } from './hub-bits';

/** Every chore there is, whenever it is due. Adults tap one to change it. */
export function ChoreListTab() {
  const t = useTheme();
  const { choresData, people, person } = useApp();
  const [editing, setEditing] = useState<Chore | null | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  const [seasonal, setSeasonal] = useState(false);
  const isAdult = person?.role === 'adult';
  const chores = choresData.chores.filter(c => c.active !== false);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <H3>All chores</H3>
        {isAdult ? <Primary icon="plus" label="Add chore" onPress={() => setAdding(true)} style={{ marginTop: 10 }} /> : null}
      </View>
      {chores.length ? (
        <ListCard>
          {chores.map((c, n) => {
            const who = people.filter(p => c.assignees.includes(p.id));
            return (
              <Row key={c.id} last={n === chores.length - 1} who={who[0] ?? null} lead={<WhoFaces people={who} />} emoji={c.emoji} title={c.name}
                sub={`${who.length ? who.map(displayName).join(', ') : 'Anyone'} · ${recurrenceText(c.recurrence)}${c.due_time ? ` · ${c.due_time}` : ''}`}
                onPress={isAdult ? () => setEditing(c) : undefined} label={isAdult ? `Edit ${c.name}` : undefined}
                right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ color: GOLD, fontWeight: '800' }}>{c.points} ★</Text>
                  {isAdult ? <MaterialCommunityIcons name="chevron-right" size={22} color={t.muted} /> : null}
                </View>} />
            );
          })}
        </ListCard>
      ) : (
        <Empty emoji="🧹" text="No chores yet." action={isAdult ? <Primary label="Add the first one" onPress={() => setAdding(true)} /> : undefined} />
      )}
      {isAdult ? <LinkButton icon="sprout-outline" label="Seasonal jobs" onPress={() => setSeasonal(true)} /> : <Muted>Only an adult can add or change chores.</Muted>}
      <AddChore open={adding} onClose={() => setAdding(false)} />
      <SeasonalSheet visible={seasonal} onClose={() => setSeasonal(false)} />
      <ChoreForm chore={editing} onClose={() => setEditing(undefined)} />
    </View>
  );
}
