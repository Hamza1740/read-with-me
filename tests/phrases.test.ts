import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { PhraseIndex } from '../src/core/phrases';
import { loadPack } from './loadPack';

const pack = loadPack();
const forms = (n: string) => pack.lemmasOf(n);

describe('phrases', async () => {
  const idx = (await pack.phrases())!;
  const find = (text: string) => idx.find(analyze(text, pack), forms).map((m) => m.phrase);

  it('loads the phrase list', () => expect(idx.size).toBeGreaterThan(1000));
  it('finds idioms whose words are all common', () => {
    expect(find('I cannot put up with this noise.')).toContain('put up with');
    expect(find('By and large, people are kind.')).toContain('by and large');
  });
  it('matches inflected verbs by lemma', () => {
    expect(find('The meeting took place in May.')).toContain('take place');
    expect(find('She puts up with a lot.')).toContain('put up with');
  });
  it('finds phrases with words outside the word list', () => {
    expect(find('Such knowledge is a priori and certain.')).toContain('a priori');
  });
  it('does not match across punctuation or flag plain word pairs', () => {
    expect(find('Put it up. With care.')).not.toContain('put up with');
    expect(find('He went to the shop.')).not.toContain('to the');
  });
  it('prefers the longest match and does not overlap', () => {
    const m = idx.find(analyze('In spite of the rain we went.', pack), forms);
    expect(m[0].phrase).toBe('in spite of');
    expect(m[0].words).toHaveLength(3);
  });
  it('looks up a phrase like a word', async () => {
    const e = await pack.lookup('put up with');
    expect(e?.s[0][1]).toMatch(/tolerate/);
  });
  it('a custom index works without the pack file', () => {
    const small = new PhraseIndex({ 'kick the bucket': { s: ['to die'], r: 1 } });
    expect(small.find(analyze('He kicked the bucket.', pack), forms).map((m) => m.phrase)).toEqual(['kick the bucket']);
  });
});
