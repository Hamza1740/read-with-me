import { describe, expect, it } from 'vitest';
import { weeklyStats, weekStart } from '../src/core/stats';

describe('weekly stats', () => {
  const now = new Date(2026, 11, 9, 12).getTime(); // Wed 9 Dec 2026
  it('weeks start on Monday', () => {
    expect(new Date(weekStart(now)).getDay()).toBe(1);
    expect(new Date(weekStart(now)).getDate()).toBe(7);
  });
  it('sums sessions per week and computes taps per 1000 words', () => {
    const s = [
      { startedAt: now - 3600e3, endedAt: now - 1800e3, wordsRead: 2000, taps: 10 },
      { startedAt: now - 8 * 864e5, endedAt: now - 8 * 864e5 + 600e3, wordsRead: 1000, taps: 20 },
    ];
    const w = weeklyStats(s, now, 4);
    expect(w).toHaveLength(4);
    expect(w[3]).toMatchObject({ wordsRead: 2000, taps: 10, tapsPer1000: 5, minutes: 30 });
    expect(w[2]).toMatchObject({ wordsRead: 1000, taps: 20, tapsPer1000: 20, minutes: 10 });
    expect(w[0].tapsPer1000).toBeNull();
  });
  it('caps very long sessions at 2 hours', () => {
    const w = weeklyStats([{ startedAt: now - 10 * 3600e3, endedAt: now, wordsRead: 1, taps: 0 }], now, 1);
    expect(w[0].minutes).toBe(120);
  });
});
