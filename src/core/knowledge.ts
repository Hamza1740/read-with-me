/**
 * What the user knows. Combines:
 *  1. explicit per-word statuses (from the level test, taps, "I know this", auto-promotion)
 *  2. the level test's known bands for every other word in the pack.
 * Words outside the pack (rarer than the top 20,000) are unknown unless marked.
 */
import type { Pack } from './pack';

export type WordStatus = 'unknown' | 'learning' | 'known' | 'ignored';

/** Statuses that count as "known" for coverage (ignored words are not shown, so they count as known). */
export const COUNTS_AS_KNOWN: ReadonlySet<WordStatus> = new Set(['known', 'ignored']);

export function makeIsKnown(
  pack: Pick<Pack, 'band'>,
  knownBands: ReadonlySet<number>,
  statuses: ReadonlyMap<string, WordStatus>,
): (lemma: string) => boolean {
  return (lemma: string) => {
    const s = statuses.get(lemma);
    if (s !== undefined) return COUNTS_AS_KNOWN.has(s);
    const b = pack.band(lemma);
    return b !== undefined && knownBands.has(b);
  };
}

/** Estimated known lemmas: known bands x band size, adjusted by explicit statuses. */
export function knownCount(
  pack: Pick<Pack, 'band'> & { meta: { bandSize: number } },
  knownBands: ReadonlySet<number>,
  statuses: ReadonlyMap<string, WordStatus>,
): number {
  let n = knownBands.size * pack.meta.bandSize;
  for (const [lemma, s] of statuses) {
    const b = pack.band(lemma);
    const bandKnown = b !== undefined && knownBands.has(b);
    if (s === 'known' && !bandKnown) n++;
    else if ((s === 'unknown' || s === 'learning') && bandKnown) n--;
  }
  return n;
}
