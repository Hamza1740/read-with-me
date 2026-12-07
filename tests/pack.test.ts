import { describe, expect, it } from 'vitest';
import { loadPack } from './loadPack';

describe('en-ur pack (Step 1 check)', () => {
  const pack = loadPack();
  it('maps forms to lemmas', () => {
    expect(pack.lemmasOf('went')).toEqual(['go']);
    expect(pack.lemmasOf('children')).toEqual(['child']);
    expect(pack.lemmasOf('saw')).toContain('see');
    expect(pack.lemmasOf('qwzx')).toEqual(['qwzx']);
  });
  it('ranks 20,000 lemmas in bands of 1,000', () => {
    expect(pack.meta.lemmas).toBe(20000);
    expect(pack.rank('the')).toBe(1);
    expect(pack.band('the')).toBe(1);
    expect(pack.bandCount).toBe(20);
    expect(pack.band('zest')).toBeGreaterThan(5);
  });
  it('looks up English and Urdu meanings', async () => {
    const e = await pack.lookup('happy');
    expect(e?.s[0][1]).toMatch(/joy|pleasure/);
    expect(e?.u?.[0][0]).toBe('خوش');
  });
});
