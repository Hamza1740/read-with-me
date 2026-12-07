import { describe, expect, it } from 'vitest';
import { normalise, tokenize, wordParts } from '../src/core/tokenize';

describe('tokenize', () => {
  it('keeps every character (round trip)', () => {
    const text = 'Hello, world!  It’s 3.5 times—self-respect.\n\nNew para?';
    expect(tokenize(text).map((t) => t.text).join('')).toBe(text);
  });
  it('marks sentence starts and paragraphs', () => {
    const t = tokenize('The cat sat. A dog ran!\n\nHeading\n\nNext one').filter((x) => x.kind === 'word');
    expect(t.filter((x) => x.sentenceStart).map((x) => x.text)).toEqual(['The', 'A', 'Heading', 'Next']);
    expect(t.map((x) => x.para)).toEqual([0, 0, 0, 0, 0, 0, 1, 2, 2]);
  });
  it('keeps contractions, hyphens and accents inside one word', () => {
    const words = tokenize("don't self-respect naïve Russell’s").filter((x) => x.kind === 'word');
    expect(words.map((w) => w.norm)).toEqual(["don't", 'self-respect', 'naïve', 'russell']);
  });
  it('treats Roman numerals as numbers, but not the pronoun I or real words', () => {
    const t = tokenize('CHAPTER IV. I said XII, LID and DIM.'); // MIX would be 1009
    expect(t.filter((x) => x.kind === 'number').map((x) => x.text)).toEqual(['IV', 'XII']);
    expect(t.filter((x) => x.kind === 'word').map((x) => x.text)).toEqual(['CHAPTER', 'I', 'said', 'LID', 'and', 'DIM']);
  });
  it('treats numbers separately', () => {
    expect(tokenize('In 1930, 2nd ed.').filter((x) => x.kind === 'number').map((x) => x.text)).toEqual(['1930', '2nd']);
  });
});

describe('normalise / wordParts', () => {
  it('strips possessives', () => {
    expect(normalise('Russell’s')).toBe('russell');
    expect(normalise("Workers'")).toBe('workers');
  });
  const has = (w: string) => ['self-respect', "o'clock"].includes(w);
  it('splits contractions', () => {
    expect(wordParts("don't", has)).toEqual(['do', 'not']);
    expect(wordParts("won't", has)).toEqual(['will', 'not']);
    expect(wordParts("they're", has)).toEqual(['they', 'be']);
  });
  it('keeps known compounds whole, splits unknown ones', () => {
    expect(wordParts('self-respect', has)).toEqual(['self-respect']);
    expect(wordParts('well-meaning', has)).toEqual(['well', 'meaning']);
    expect(wordParts("o'clock", has)).toEqual(["o'clock"]);
  });
});
