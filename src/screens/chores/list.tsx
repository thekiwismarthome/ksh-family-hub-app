import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Body, Button, Card, Faces, Title } from '@/components/ui';
import type { Chore } from '@/core/chores-logic';
import { choreIsFor, repeatText } from '@/core/chores-view';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { ChoreForm } from './forms';
import { AddChore } from './templates';
import { Text } from '@/components/text';

/** Every chore there is, whenever it is due. Adults tap one to change it. */
export function ChoreListTab({ filter }: { filter: string | null }) {
  const t = useTheme();
  const { choresData, people, person } = useApp();
  const [editing, setEditing] = useState<Chore | null | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  const isAdult = person?.role === 'adult';
  const chores = choresData.chores.filter(c => c.active !== false && choreIsFor(c, filter)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <View style={{ gap: 10 }}>
      {isAdult ? <Button label="Add a chore" onPress={() => setAdding(true)} /> : null}
      <AddChore open={adding} onClose={() => setAdding(false)} />
      {chores.map(c => {
        const who = people.filter(p => c.assignees.includes(p.id));
        return (
          <Pressable key={c.id} disabled={!isAdult} onPress={() => setEditing(c)} accessibilityRole={isAdult ? 'button' : undefined} accessibilityLabel={isAdult ? `Edit ${c.name}` : c.name}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
              <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 22 }}>{c.emoji}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{c.name}</Text>
                <Text style={{ color: t.muted, fontSize: 12.5 }}>{[who.length ? who.map(displayName).join(', ') : 'Anyone', repeatText(c.recurrence), c.due_time ? `by ${c.due_time}` : null, c.points ? `+${c.points} ★` : null].filter(Boolean).join(' · ')}</Text>
              </View>
              {who.length ? <Faces people={who} size={28} /> : null}
            </Card>
          </Pressable>
        );
      })}
      {!chores.length ? <Card style={{ gap: 6 }}><Title>No chores yet</Title><Body muted>{isAdult ? 'Add the first chore to get started.' : 'A grown-up has not added any chores yet.'}</Body></Card> : null}
      <ChoreForm chore={editing} onClose={() => setEditing(undefined)} />
    </View>
  );
}
