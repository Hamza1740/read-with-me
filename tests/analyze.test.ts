import { describe, expect, it } from 'vitest';
import { analyze, exampleSentences, sentences } from '../src/core/analyze';
import { loadPack } from './loadPack';

const pack = loadPack();

describe('analyze', () => {
  it('counts running words by lemma key', () => {
    const a = analyze('He runs. She ran. They are running.', pack);
    const run = Object.entries(a.counts).filter(([k]) => k.split('|')[0] === 'run');
    expect(run.reduce((s, [, n]) => s + n, 0)).toBe(3);
  });
  it('detects names, including at a sentence start', () => {
    const a = analyze('Russell wrote it. Later, Russell said so. Bertrand Russell was wise.', pack);
    expect(a.counts['russell']).toBeUndefined();
    expect(a.nameCount).toBe(4); // Russell x3 + Bertrand
  });
  it('does not treat a capitalised sentence start as a name', () => {
    const a = analyze('However, it works. However hard it is.', pack);
    expect(Object.keys(a.counts).some((k) => k.startsWith('however'))).toBe(true);
  });
  it('a common word used as a name mid-sentence but also in lowercase is not a name', () => {
    const a = analyze('I met Grace there. By the grace of luck we won.', pack);
    expect(a.counts['grace']).toBe(2);
  });
  it('excludes numbers and counts contraction parts', () => {
    // "don't" is in the pack as a word; an unlisted contraction is split
    const a = analyze("In 1930 I don't know what you'd've said.", pack);
    expect(a.counts["don't"] ?? a.counts['do']).toBe(1);
    expect(Object.keys(a.counts)).toContain('have');
    expect(Object.keys(a.counts).some((k) => k.includes('1930'))).toBe(false);
  });
});

describe('sentences', () => {
  it('splits on sentence ends', () => {
    expect(sentences('One two. Three four! "Five?" Six.')).toEqual(['One two.', 'Three four!', '"Five?"', 'Six.']);
  });
  it('finds an example sentence per wanted key', () => {
    const text = 'Zest is good. A man with zest for life enjoys every single day he has. Envy is bad.';
    const ex = exampleSentences(text, new Set(['zest', 'envy']), pack);
    expect(ex['zest']).toBe('A man with zest for life enjoys every single day he has.');
    expect(ex['envy']).toBe('Envy is bad.');
  });
});
