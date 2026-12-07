import { describe, expect, it } from 'vitest';
import { coverage, label } from '../src/core/coverage';
import { makeIsKnown, knownCount } from '../src/core/knowledge';
import { loadPack } from './loadPack';

describe('coverage', () => {
  it('counts running words, any candidate lemma known = known', () => {
    const counts = { the: 10, 'see|saw': 5, zest: 5 };
    const isKnown = (l: string) => l === 'the' || l === 'saw';
    expect(coverage(counts, isKnown)).toEqual({ known: 15, total: 20, pct: 75 });
  });
  it('empty text is 100%', () => expect(coverage({}, () => false).pct).toBe(100));
  it('labels', () => {
    expect(label(99)).toBe('easy');
    expect(label(98)).toBe('easy');
    expect(label(96)).toBe('just-right');
    expect(label(92)).toBe('hard');
    expect(label(80)).toBe('too-hard');
  });
});

describe('knowledge', () => {
  const pack = loadPack();
  it('uses bands, then explicit statuses', () => {
    const statuses = new Map([
      ['the', 'unknown' as const],
      ['zest', 'known' as const],
      ['envy', 'ignored' as const],
    ]);
    const isKnown = makeIsKnown(pack, new Set([1, 2]), statuses);
    expect(isKnown('the')).toBe(false);
    expect(isKnown('people')).toBe(true); // band 1
    expect(isKnown('zest')).toBe(true);
    expect(isKnown('envy')).toBe(true);
    expect(isKnown('notaword')).toBe(false);
    expect(knownCount(pack, new Set([1, 2]), statuses)).toBe(2000 - 1 + 1);
  });
});
