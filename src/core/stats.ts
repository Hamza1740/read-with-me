/** Weekly reading statistics for the Progress screen (Phase 3). */

export interface SessionLike {
  startedAt: number;
  endedAt: number;
  wordsRead: number;
  taps: number;
}

export interface WeekStat {
  /** Monday 00:00 local time */
  weekStart: number;
  wordsRead: number;
  taps: number;
  minutes: number;
  /** taps per 1,000 words read; null when nothing was read */
  tapsPer1000: number | null;
}

export function weekStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d.getTime();
}

/** Last `weeks` weeks, oldest first, including empty weeks. */
export function weeklyStats(sessions: SessionLike[], now: number, weeks = 8): WeekStat[] {
  const thisWeek = weekStart(now);
  const out: WeekStat[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date(thisWeek);
    d.setDate(d.getDate() - 7 * i);
    out.push({ weekStart: d.getTime(), wordsRead: 0, taps: 0, minutes: 0, tapsPer1000: null });
  }
  for (const s of sessions) {
    const w = out.find((x) => x.weekStart === weekStart(s.startedAt));
    if (!w) continue;
    w.wordsRead += s.wordsRead;
    w.taps += s.taps;
    // cap a session at 2 hours: a reader left open overnight shouldn't count
    w.minutes += Math.min(120, Math.max(0, (s.endedAt - s.startedAt) / 60000));
  }
  for (const w of out) w.tapsPer1000 = w.wordsRead > 0 ? (w.taps / w.wordsRead) * 1000 : null;
  return out;
}
