import { EMOJI } from './emoji-data.ts';

export const MAX_RESULTS = 120;
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Emoji whose words contain every word typed ("swim" finds 🏊), whole-word matches first. */
export function searchEmoji(query: string, limit = MAX_RESULTS): string[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const whole = terms.map(t => new RegExp(`(^| )${escape(t)}( |$)`));
  const score = (words: string) => whole.filter(r => r.test(words)).length;
  return EMOJI.filter(([, words]) => terms.every(t => words.includes(t)))
    .map((h, i) => ({ h, i, s: score(h[1]) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map(x => x.h[0]);
}
