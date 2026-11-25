// Who is using the app. A phone can be shared (a child borrows a parent's phone), so switching to someone with a PIN asks
// for it, and a child cannot become an adult who has no PIN. This matches the Home Assistant integration's rule that an
// adult profile on a shared device must be protected by a PIN.
import type { Person } from './people.ts';

export type SwitchCheck = { ok: true; needsPin: boolean } | { ok: false; reason: string };

export function canSwitchTo(current: Person | null, target: Person): SwitchCheck {
  if (current?.id === target.id) return { ok: true, needsPin: false };
  if (target.hasPin) return { ok: true, needsPin: true };
  if (target.role === 'adult' && current && current.role !== 'adult') {
    return { ok: false, reason: `Ask an adult to set a PIN for ${target.preferredName || target.name} first` };
  }
  return { ok: true, needsPin: false };
}

/** Who the app starts as: the person used last, or else the first adult, or else the first person. */
export function startingPerson(people: Person[], savedId: string | null): Person | null {
  return people.find(p => p.id === savedId) ?? people.find(p => p.role === 'adult') ?? people[0] ?? null;
}

/** Only adults can leave the kids' screen. */
export const canLeaveKidsScreen = (person: Person | null): boolean => person?.role === 'adult';
