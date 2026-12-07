/**
 * Coverage = known running words / all counted running words.
 * Always computed from word counts + the current known set, never stored
 * (REVIEW.md A7), so it updates live when the user marks a word.
 */
import { keyLemmas } from './analyze';

export type IsKnown = (lemma: string) => boolean;

export interface Coverage {
  known: number;
  total: number;
  /** 0-100; 100 for an empty text */
  pct: number;
}

export const keyKnown = (key: string, isKnown: IsKnown): boolean => keyLemmas(key).some(isKnown);

export function coverage(counts: Record<string, number>, isKnown: IsKnown): Coverage {
  let known = 0;
  let total = 0;
  for (const [key, n] of Object.entries(counts)) {
    total += n;
    if (keyKnown(key, isKnown)) known += n;
  }
  return { known, total, pct: total === 0 ? 100 : (known / total) * 100 };
}

export type Label = 'easy' | 'just-right' | 'hard' | 'too-hard';

export interface Thresholds {
  easy: number; // >= easy -> Easy
  justRight: number; // >= justRight -> Just right
  hard: number; // >= hard -> Hard, below -> Too hard
}

export const DEFAULT_THRESHOLDS: Thresholds = { easy: 98, justRight: 95, hard: 90 };

export function label(pct: number, t: Thresholds = DEFAULT_THRESHOLDS): Label {
  if (pct >= t.easy) return 'easy';
  if (pct >= t.justRight) return 'just-right';
  if (pct >= t.hard) return 'hard';
  return 'too-hard';
}

export const LABEL_TEXT: Record<Label, { name: string; advice: string }> = {
  easy: { name: 'Easy', advice: 'Read freely.' },
  'just-right': { name: 'Just right', advice: 'Read; tap only when stuck.' },
  hard: { name: 'Hard', advice: 'Do the word prep first, and try listen-along.' },
  'too-hard': { name: 'Too hard', advice: 'Try an easier text first, or prep more words.' },
};
