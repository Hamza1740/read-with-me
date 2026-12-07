/**
 * Adaptive yes/no vocabulary test (REVIEW.md A1, B3, B4).
 *
 * Bands are tested from easy (1) to hard (20), WORDS_PER_BAND real words each,
 * with one made-up word mixed in every second band. The test stops early after
 * STOP_AFTER bands in a row score under STOP_BELOW. That keeps it to ~3 minutes:
 * a learner who knows ~6,000 words answers ~60 questions.
 *
 * Scoring:
 *  - "know" = 1, "unsure" = 0.5, "dont" = 0 for the band rate.
 *  - Guessing correction: f = share of made-up words answered "know" (unsure = 0.5).
 *    adjusted = (h - f) / (1 - f), clamped to 0..1.
 *  - A band whose adjusted rate >= knownBandRate starts as known.
 *  - Bands after the stop point count as 0.
 */

export type Answer = 'know' | 'unsure' | 'dont';

export interface TestItem {
  word: string;
  /** 1-based band; 0 for made-up words */
  band: number;
  fake: boolean;
}

export interface LevelResult {
  /** adjusted known rate per band (index 0 = band 1) */
  bandRates: number[];
  /** 1-based bands that start as known */
  knownBands: number[];
  /** rough estimate of known lemmas = sum of rate x band size */
  estimate: number;
  falseAlarm: number;
  /** answers for real words: the user's words keep these (word -> answer) */
  answers: Record<string, Answer>;
  /** number of questions asked */
  asked: number;
}

export const WORDS_PER_BAND = 6;
export const STOP_BELOW = 0.5;
export const STOP_AFTER = 2;

const score = (a: Answer) => (a === 'know' ? 1 : a === 'unsure' ? 0.5 : 0);

/** Deterministic shuffle helper so tests are repeatable. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sample<T>(arr: T[], n: number, rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

export class LevelTest {
  private queue: TestItem[] = [];
  private band = 0; // last band queued (1-based)
  private answers: { item: TestItem; answer: Answer }[] = [];
  private lowStreak = 0;
  private stopped = false;
  private fakes: string[];
  private history: { queue: TestItem[]; band: number; lowStreak: number; stopped: boolean; fakes: string[] }[] = [];

  constructor(
    private readonly bands: string[][],
    fakes: string[],
    private readonly rnd: () => number = Math.random,
    private readonly bandSize = 1000,
  ) {
    this.fakes = sample(fakes, fakes.length, rnd);
    this.queueNextBand();
  }

  get totalBands(): number {
    return this.bands.length;
  }

  /** Band currently being tested (1-based), for the progress bar. */
  get currentBand(): number {
    return this.band;
  }

  get asked(): number {
    return this.answers.length;
  }

  get done(): boolean {
    return this.stopped || (this.queue.length === 0 && this.band >= this.bands.length);
  }

  current(): TestItem | undefined {
    return this.done ? undefined : this.queue[0];
  }

  answer(a: Answer): void {
    if (this.done || !this.queue.length) return;
    this.history.push({
      queue: [...this.queue],
      band: this.band,
      lowStreak: this.lowStreak,
      stopped: this.stopped,
      fakes: [...this.fakes],
    });
    const item = this.queue.shift()!;
    this.answers.push({ item, answer: a });
    if (this.queue.length === 0) {
      // band finished: decide whether to go on
      const rate = this.rawRate(this.band);
      this.lowStreak = rate < STOP_BELOW ? this.lowStreak + 1 : 0;
      if (this.lowStreak >= STOP_AFTER) this.stopped = true;
      else this.queueNextBand();
    }
  }

  /** Undo the last answer (a mis-tap). */
  undo(): void {
    const snap = this.history.pop();
    if (!snap) return;
    this.answers.pop();
    this.queue = snap.queue;
    this.band = snap.band;
    this.lowStreak = snap.lowStreak;
    this.stopped = snap.stopped;
    this.fakes = snap.fakes;
  }

  private queueNextBand(): void {
    if (this.band >= this.bands.length) return;
    this.band++;
    const items: TestItem[] = sample(this.bands[this.band - 1], WORDS_PER_BAND, this.rnd).map((word) => ({
      word,
      band: this.band,
      fake: false,
    }));
    if (this.band % 2 === 1 && this.fakes.length) {
      const fake = this.fakes.pop()!;
      items.splice(Math.floor(this.rnd() * (items.length + 1)), 0, { word: fake, band: 0, fake: true });
    }
    this.queue.push(...items);
  }

  private rawRate(band: number): number {
    const a = this.answers.filter((x) => x.item.band === band && !x.item.fake);
    return a.length ? a.reduce((s, x) => s + score(x.answer), 0) / a.length : 0;
  }

  result(knownBandRate = 0.85): LevelResult {
    const fakes = this.answers.filter((x) => x.item.fake);
    const f = fakes.length ? fakes.reduce((s, x) => s + score(x.answer), 0) / fakes.length : 0;
    const bandRates = this.bands.map((_, i) => {
      const b = i + 1;
      const tested = this.answers.some((x) => x.item.band === b);
      if (!tested) return 0;
      const h = this.rawRate(b);
      if (f >= 1) return 0;
      return Math.min(1, Math.max(0, (h - f) / (1 - f)));
    });
    const answers: Record<string, Answer> = {};
    for (const x of this.answers) if (!x.item.fake) answers[x.item.word] = x.answer;
    return {
      bandRates,
      knownBands: bandRates.flatMap((r, i) => (r >= knownBandRate ? [i + 1] : [])),
      estimate: Math.round(bandRates.reduce((s, r) => s + r * this.bandSize, 0)),
      falseAlarm: f,
      answers,
      asked: this.answers.length,
    };
  }
}
