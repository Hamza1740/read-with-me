import { describe, expect, it } from 'vitest';
import { prepList } from '../src/core/prep';

const known = new Set(['the', 'a']);
const isKnown = (l: string) => known.has(l);

describe('book prep', () => {
  it('ranks unknown words by count and shows the payoff', () => {
    // 91 known running words out of 100
    const counts = { the: 91, zest: 4, envy: 3, boredom: 1, fatigue: 1 };
    const p = prepList(counts, isKnown);
    expect(p.before).toBe(91);
    expect(p.target).toBe(95);
    expect(p.words.map((w) => w.lemma)).toEqual(['zest']); // 91 + 4 = 95: target reached
    expect(p.words[0].pctAfter).toBe(95);
    expect(p.after).toBe(95);
    expect(p.reached).toBe(true);
  });
  it('leaves out words seen once', () => {
    const p = prepList({ the: 80, zest: 4, envy: 3, boredom: 1, fatigue: 1 }, isKnown);
    expect(p.words.map((w) => w.lemma)).toEqual(['zest', 'envy']);
  });
  it('stops at the target', () => {
    const p = prepList({ the: 90, zest: 5, envy: 3, fear: 2 }, isKnown);
    expect(p.words.map((w) => w.lemma)).toEqual(['zest']);
  });
  it('a text already at 95% still gets a list (target = current + 2)', () => {
    const p = prepList({ the: 95, zest: 3, envy: 2 }, isKnown);
    expect(p.target).toBe(97);
    expect(p.words.map((w) => w.lemma)).toEqual(['zest']);
  });
  it('caps at maxWords and reports when the target is not reached', () => {
    const counts: Record<string, number> = { the: 50 };
    for (let i = 0; i < 30; i++) counts[`w${i}`] = 2;
    const p = prepList(counts, isKnown);
    expect(p.words.length).toBe(15);
    expect(p.reached).toBe(false);
    expect(p.after).toBeCloseTo(((50 + 30) / 110) * 100);
  });
  it('candidate keys: known if any lemma known; learns the first', () => {
    const p = prepList({ the: 90, 'see|saw': 5, 'find|found': 5 }, (l) => l === 'the' || l === 'saw');
    expect(p.words.map((w) => w.lemma)).toEqual(['find']);
  });
  it('breaks ties by language frequency', () => {
    const p = prepList({ the: 80, rare: 3, common: 3 }, isKnown, undefined, (l) => (l === 'common' ? 100 : 9000));
    expect(p.words[0].lemma).toBe('common');
  });
});
