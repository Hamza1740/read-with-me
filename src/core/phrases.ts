/**
 * Multi-word phrases (Phase 4): "put up with", "by and large", "a priori".
 *
 * Word-level coverage has a blind spot: every word of "put up with" is known,
 * so nothing is underlined, yet the meaning is not the sum of the words.
 * The reader marks a phrase when all its words are known but the phrase is not.
 *
 * Matching works on lemmas, so "took place" matches "take place" and "puts up with"
 * matches "put up with". Only spaces may separate the words (no punctuation).
 */
import type { Analysis } from './analyze';

export interface PhraseEntry {
  /** English meanings (max 2) */
  s: string[];
  /** Urdu meanings: [word, romanisation] */
  u?: [string, string][];
  /** rank by estimated frequency */
  r: number;
  /** marked idiomatic in Wiktionary */
  i?: 1;
}

export interface PhraseMatch {
  phrase: string;
  /** first and last token index (inclusive) */
  start: number;
  end: number;
  /** token indices of the words in the phrase */
  words: number[];
}

export class PhraseIndex {
  /** first word -> phrases starting with it, longest first */
  private readonly byFirst = new Map<string, string[][]>();

  constructor(readonly entries: Record<string, PhraseEntry>) {
    for (const p of Object.keys(entries)) {
      const words = p.split(' ');
      const list = this.byFirst.get(words[0]) ?? [];
      list.push(words);
      this.byFirst.set(words[0], list);
    }
    for (const list of this.byFirst.values()) list.sort((a, b) => b.length - a.length);
  }

  get size(): number {
    return this.byFirst.size;
  }

  /**
   * Find non-overlapping phrase matches, longest first, left to right.
   * `formsOf(norm)` gives a token's candidate lemmas (pack.lemmasOf).
   */
  find(a: Analysis, formsOf: (norm: string) => string[]): PhraseMatch[] {
    const out: PhraseMatch[] = [];
    const t = a.tokens;
    const matchesWord = (ti: number, w: string) => {
      const n = t[ti].norm;
      if (!n) return false;
      return n === w || formsOf(n).includes(w);
    };
    // next word token after ti, if only spaces lie between (and the same paragraph)
    const nextWord = (ti: number): number | undefined => {
      let j = ti + 1;
      while (j < t.length && t[j].kind === 'space' && !t[j].text.includes('\n')) j++;
      return j < t.length && t[j].kind === 'word' && t[j].para === t[ti].para ? j : undefined;
    };
    for (let i = 0; i < t.length; i++) {
      if (t[i].kind !== 'word' || !t[i].norm) continue;
      const firsts = new Set([t[i].norm!, ...formsOf(t[i].norm!)]);
      let best: PhraseMatch | undefined;
      for (const f of firsts) {
        for (const words of this.byFirst.get(f) ?? []) {
          if (best && words.length <= best.words.length) continue;
          const idx = [i];
          let ok = true;
          for (let k = 1; k < words.length && ok; k++) {
            const j = nextWord(idx[k - 1]);
            if (j === undefined || !matchesWord(j, words[k])) ok = false;
            else idx.push(j);
          }
          if (ok) best = { phrase: words.join(' '), start: i, end: idx[idx.length - 1], words: idx };
        }
      }
      if (best) {
        out.push(best);
        i = best.end; // no overlaps
      }
    }
    return out;
  }
}
