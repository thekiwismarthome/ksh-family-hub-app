import { Alert } from 'react-native';
import { celebrate } from '@/components/celebrate';
import * as L from '@/core/chores-logic';
import { useApp } from '@/data/app-context';

/** Run a rule against the saved chores as the person using the app, and say so plainly if it is not allowed. */
/** `as` makes the actions be done by someone else, as the kids' screen does for the child it is showing. */
export function useActions(as?: L.Actor | null) {
  const app = useApp();
  const { chores, today } = app;
  const actor = as ?? app.actor;

  async function act<T>(fn: (data: L.ChoresData, actor: L.Actor, now: string) => T): Promise<T | null> {
    if (!actor) { Alert.alert('Add a person first', 'Go to More → People & guests.'); return null; }
    try {
      return await chores.mutate(d => fn(d, actor, new Date().toISOString()));
    } catch (e) {
      Alert.alert('That did not work', e instanceof L.ChoreError ? e.message : 'Something went wrong. Please try again.');
      return null;
    }
  }

  return {
    act, today, actor,
    complete: async (choreId: string, day: string) => {
      const res = await act((d, a, now) => ({ ...L.complete(d, choreId, day, a, now), style: L.celebrationFor(d, a.id), points: d.chores.find(c => c.id === choreId)?.points ?? 0 }));
      if (res) celebrate(res.style, res.awarded ? `+${res.points} points` : 'Waiting for a grown-up to check');
      return res;
    },
    approve: (choreId: string, day: string) => act((d, a, now) => L.approve(d, choreId, day, a, now)),
    reject: (choreId: string, day: string, note = '') => act((d, a) => L.reject(d, choreId, day, a, note)),
    reopen: (choreId: string, day: string) => act((d, a, now) => L.reopen(d, choreId, day, a, now)),
    step: async (routineId: string, day: string, stepId: string, done: boolean, target: L.Actor | null) => {
      const res = await act((d, a, now) => {
        const r = L.routineStep(d, routineId, day, a, stepId, done, now, target);
        return { ...r, style: L.celebrationFor(d, r.person_id), points: d.routines.find(x => x.id === routineId)?.points ?? 0 };
      });
      if (res?.awarded) celebrate(res.style, `Routine done! +${res.points} points`);
      else if (res?.completed && done) celebrate(res.style, 'Routine done!');
      return res;
    },
  };
}

export const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
