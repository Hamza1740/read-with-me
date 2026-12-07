import { describe, expect, it } from 'vitest';
import { LevelTest, WORDS_PER_BAND, mulberry32 } from '../src/core/levelTest';
import { loadTestWords } from './loadPack';

const tw = loadTestWords();

/** Simulate a learner who knows bands 1..k and answers fakes with `fakeAnswer`. */
function run(k: number, fakeAnswer: 'know' | 'dont' = 'dont') {
  const t = new LevelTest(tw.bands, tw.fake, mulberry32(1));
  while (!t.done) {
    const item = t.current()!;
    t.answer(item.fake ? fakeAnswer : item.band <= k ? 'know' : 'dont');
  }
  return t;
}

describe('adaptive level test', () => {
  it('stops two bands after the learner stops knowing words (stays short)', () => {
    const t = run(6);
    const r = t.result();
    expect(r.knownBands).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.estimate).toBe(6000);
    // 8 bands x 6 words + 4 fakes
    expect(t.asked).toBe(8 * WORDS_PER_BAND + 4);
    expect(t.asked).toBeLessThan(100); // ~3 minutes at 2 s/answer
  });
  it('an advanced learner reaches band 20', () => {
    const r = run(20).result();
    expect(r.knownBands.length).toBe(20);
  });
  it('guessing "know" on made-up words lowers the score', () => {
    // a guesser who says "know" to everything
    const t = new LevelTest(tw.bands, tw.fake, mulberry32(2));
    while (!t.done) t.answer('know');
    const r = t.result();
    expect(r.falseAlarm).toBe(1);
    expect(r.knownBands).toEqual([]);
  });
  it('"unsure" counts half', () => {
    const t = new LevelTest(tw.bands, tw.fake, mulberry32(3));
    while (!t.done) {
      const it = t.current()!;
      t.answer(it.fake ? 'dont' : it.band <= 2 ? 'know' : it.band === 3 ? 'unsure' : 'dont');
    }
    const r = t.result();
    expect(r.bandRates[2]).toBe(0.5);
    expect(r.knownBands).toEqual([1, 2]);
  });
  it('undo restores the previous question', () => {
    const t = new LevelTest(tw.bands, tw.fake, mulberry32(4));
    const first = t.current();
    t.answer('know');
    const second = t.current();
    t.undo();
    expect(t.current()).toEqual(first);
    t.answer('dont');
    expect(t.current()).toEqual(second);
    expect(t.result().answers[first!.word] ?? 'fake').not.toBe('know');
  });
  it('keeps answers for real words only', () => {
    const r = run(3).result();
    expect(Object.keys(r.answers).every((w) => !tw.fake.includes(w))).toBe(true);
  });
});
