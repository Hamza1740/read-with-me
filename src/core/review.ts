/**
 * Daily review with Leitner boxes (Phase 3).
 *
 * Box 1..5 with intervals 1, 2, 4, 8, 16 days. Right answer moves a card up one box;
 * wrong answer sends it back to box 1. A card answered right in box 5 graduates to
 * "known". Kept deliberately simple; swap for FSRS behind this interface later.
 */

export const INTERVAL_DAYS = [1, 2, 4, 8, 16] as const;
export const MAX_BOX = INTERVAL_DAYS.length;
const DAY = 24 * 60 * 60 * 1000;

export interface ReviewState {
  box: number; // 1..MAX_BOX
  nextReview: number; // epoch ms
}

export interface ReviewOutcome extends ReviewState {
  graduated: boolean;
}

/** Start of the local day, so "due today" doesn't depend on the time of the answer. */
export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function newCard(now: number): ReviewState {
  // first review tomorrow-ish; new words were just seen in context
  return { box: 1, nextReview: startOfDay(now) + INTERVAL_DAYS[0] * DAY };
}

export function grade(state: ReviewState, correct: boolean, now: number): ReviewOutcome {
  if (!correct) return { box: 1, nextReview: startOfDay(now) + INTERVAL_DAYS[0] * DAY, graduated: false };
  if (state.box >= MAX_BOX) return { box: MAX_BOX, nextReview: Infinity, graduated: true };
  const box = state.box + 1;
  return { box, nextReview: startOfDay(now) + INTERVAL_DAYS[box - 1] * DAY, graduated: false };
}

export function isDue(state: ReviewState, now: number): boolean {
  return state.nextReview <= now;
}

/** Pick today's cards: due ones, oldest first, capped so review stays under ~5 minutes. */
export function todaysCards<T extends ReviewState>(cards: T[], now: number, cap = 20): T[] {
  return cards
    .filter((c) => isDue(c, now))
    .sort((a, b) => a.nextReview - b.nextReview)
    .slice(0, cap);
}
