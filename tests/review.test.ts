import { describe, expect, it } from 'vitest';
import { grade, newCard, startOfDay, todaysCards } from '../src/core/review';

const DAY = 864e5;
const now = new Date(2026, 11, 7, 15, 30).getTime();
const today = startOfDay(now);

describe('Leitner review', () => {
  it('new card is due tomorrow', () => expect(newCard(now)).toEqual({ box: 1, nextReview: today + DAY }));
  it('right answers climb boxes 1,2,4,8,16 days', () => {
    let s = newCard(now);
    const gaps: number[] = [];
    for (let i = 0; i < 4; i++) {
      s = grade(s, true, now);
      gaps.push((s.nextReview - today) / DAY);
    }
    expect(gaps).toEqual([2, 4, 8, 16]);
    const g = grade(s, true, now);
    expect(g.graduated).toBe(true);
  });
  it('wrong answer goes back to box 1', () => {
    expect(grade({ box: 4, nextReview: 0 }, false, now)).toEqual({ box: 1, nextReview: today + DAY, graduated: false });
  });
  it('picks due cards, oldest first, capped', () => {
    const cards = Array.from({ length: 30 }, (_, i) => ({ id: i, box: 1, nextReview: now - i * 1000 }));
    const t = todaysCards([...cards, { id: 99, box: 1, nextReview: now + DAY }], now, 20);
    expect(t.length).toBe(20);
    expect(t[0].id).toBe(29);
    expect(t.some((c) => c.id === 99)).toBe(false);
  });
});
