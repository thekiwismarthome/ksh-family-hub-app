import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Body, Button, Card, PersonRow, Screen, Title } from '@/components/ui';
import { useApp } from '@/data/app-context';
import { dayView } from '@/core/chores-view';
import { listTotals } from '@/core/shopping-logic';
import { planWeek } from '@/core/recipes-logic';
import { agenda, timeText } from '@/core/calendar-view';
import { dayLabel } from '@/core/chores-view';
import { useTheme } from '@/theme/theme';
import { Text } from 'react-native';

export default function Home() {
  const t = useTheme();
  const { people, person, choresData, shoppingData, calendarData, recipesData, today } = useApp();
  const meals = planWeek(recipesData, today)[0].meals;
  const comingUp = agenda(calendarData, today, 7, person ? { id: person.id, role: person.role } : null).flatMap(d => d.entries).slice(0, 3);
  const activeList = shoppingData.lists.find(l => l.active);
  const toBuy = activeList ? listTotals(shoppingData, activeList.id).left : 0;
  const mine = person ? dayView(choresData, today, today, person.role === 'adult' ? null : person.id, { id: person.id, role: person.role }) : null;
  const router = useRouter();
  return (
    <Screen title="Family Hub">
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        {mine && (mine.todo.length + mine.waiting.length + mine.done.length + mine.overdue.length) > 0 ? (
          <Card style={{ gap: 4 }}>
            <Title>Today</Title>
            <Text style={{ color: t.text, fontSize: 16 }}>
              {mine.todo.length + mine.overdue.length ? `${mine.todo.length + mine.overdue.length} chore${mine.todo.length + mine.overdue.length === 1 ? '' : 's'} to do` : 'All chores done'}
              {mine.waiting.length ? ` · ${mine.waiting.length} waiting to be checked` : ''}
            </Text>
            <View style={{ marginTop: 8 }}><Button kind="quiet" label="Open chores" onPress={() => router.push('/chores')} /></View>
          </Card>
        ) : null}
        {comingUp.length ? (
          <Card style={{ gap: 4 }}>
            <Title>Coming up</Title>
            {comingUp.map((e, i) => e.kind === 'event' ? (
              <Text key={i} style={{ color: t.text, fontSize: 16 }}>{e.occ.emoji} {e.occ.title} <Text style={{ color: t.muted, fontSize: 13 }}>· {dayLabel(e.occ.occurs, today)}{e.occ.all_day ? '' : ` · ${timeText(e.occ)}`}</Text></Text>
            ) : null)}
            <View style={{ marginTop: 8 }}><Button kind="quiet" label="Open calendar" onPress={() => router.push('/calendar')} /></View>
          </Card>
        ) : null}
        {meals.length ? (
          <Card style={{ gap: 4 }}>
            <Title>On the menu today</Title>
            {meals.map(m => <Text key={m.entry.id} style={{ color: t.text, fontSize: 16 }}>{m.recipe.name} <Text style={{ color: t.muted, fontSize: 13 }}>· {m.entry.meal_type}</Text></Text>)}
            <View style={{ marginTop: 8 }}><Button kind="quiet" label="Open meals" onPress={() => router.push('/meals')} /></View>
          </Card>
        ) : null}
        {activeList && toBuy > 0 ? (
          <Card style={{ gap: 4 }}>
            <Title>Shopping</Title>
            <Text style={{ color: t.text, fontSize: 16 }}>{toBuy} item{toBuy === 1 ? '' : 's'} to buy on {activeList.icon} {activeList.name}</Text>
            <View style={{ marginTop: 8 }}><Button kind="quiet" label="Open shopping" onPress={() => router.push('/shopping')} /></View>
          </Card>
        ) : null}
        {people.length === 0 ? (
          <Card style={{ gap: 10 }}>
            <Title>Welcome</Title>
            <Body muted>Start by adding your family. Nobody is added for you, and nothing needs Home Assistant.</Body>
            <Button label="Add the family" onPress={() => router.push('/people')} />
          </Card>
        ) : (
          <Card style={{ gap: 4 }}>
            <Title>Your family</Title>
            {people.map(p => <PersonRow key={p.id} person={p} />)}
            <View style={{ marginTop: 8 }}><Button kind="quiet" label="People & guests" onPress={() => router.push('/people')} /></View>
          </Card>
        )}
      </ScrollView>
    </Screen>
  );
}
