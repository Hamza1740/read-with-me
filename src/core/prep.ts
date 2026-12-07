/**
 * Book prep: "learn these words first" (REVIEW.md A4).
 *
 * Unknown words are ranked by how often they occur in this text. Walking down
 * the list, each word's count is added to the known total; the list stops when
 * coverage reaches the target or the list hits maxWords.
 *
 *   target = clamp(max(minTarget, current + minGain), ..., maxTarget)
 *
 * so a text already at 95% still gets a useful list (up to 97%), and a hard text
 * gets a short list that shows its real payoff even if it can't reach 95%.
 */
import { primaryLemma } from './analyze';
import { coverage, keyKnown, type IsKnown } from './coverage';

export interface PrepOptions {
  minTarget: number; // 95
  minGain: number; // 2 percentage points
  maxTarget: number; // 98
  maxWords: number; // 15
  minCount: number; // 2: words seen once are left to context / tapping
}

export const DEFAULT_PREP: PrepOptions = { minTarget: 95, minGain: 2, maxTarget: 98, maxWords: 15, minCount: 2 };

export interface PrepWord {
  key: string;
  lemma: string;
  count: number;
  /** coverage after learning this word and all words above it */
  pctAfter: number;
}

export interface PrepList {
  before: number;
  after: number;
  target: number;
  words: PrepWord[];
  /** true when the target was reached */
  reached: boolean;
}

export function prepList(
  counts: Record<string, number>,
  isKnown: IsKnown,
  opts: PrepOptions = DEFAULT_PREP,
  rankOf: (lemma: string) => number | undefined = () => undefined,
): PrepList {
  const cov = coverage(counts, isKnown);
  const target = Math.min(opts.maxTarget, Math.max(opts.minTarget, cov.pct + opts.minGain));
  // "running" may be counted as "run" and as "run|running"; learning "run" covers both
  const grouped: Record<string, { key: string; n: number }> = {};
  for (const [key, n] of Object.entries(counts)) {
    if (keyKnown(key, isKnown)) continue;
    const g = (grouped[primaryLemma(key)] ??= { key, n: 0 });
    g.n += n;
    if (key.length < g.key.length) g.key = key; // prefer the plain lemma as the group key
  }
  const unknown = Object.values(grouped)
    .map(({ key, n }) => [key, n] as [string, number])
    .filter(([, n]) => n >= opts.minCount)
    // most frequent first; ties: the more common word in the language first (more useful later)
    .sort((a, b) => b[1] - a[1] || (rankOf(primaryLemma(a[0])) ?? 1e9) - (rankOf(primaryLemma(b[0])) ?? 1e9));

  const words: PrepWord[] = [];
  let known = cov.known;
  let pct = cov.pct;
  for (const [key, n] of unknown) {
    if (pct >= target || words.length >= opts.maxWords) break;
    known += n;
    pct = cov.total ? (known / cov.total) * 100 : 100;
    words.push({ key, lemma: primaryLemma(key), count: n, pctAfter: pct });
  }
  return { before: cov.pct, after: pct, target, words, reached: pct >= target };
}
