/**
 * Turn a text into what the app needs: which lemma each word is, which words
 * are names, and how often each lemma occurs (the "word count list").
 *
 * A "key" identifies a counted word: its candidate lemmas joined by "|",
 * most common first ("see|saw"). A key is known if ANY of its lemmas is known
 * (see docs/REVIEW.md A3). The first lemma is the one shown and learned.
 */
import type { Pack } from './pack';
import { tokenize, wordParts, type Token } from './tokenize';

export interface WordInfo {
  /** keys of the word's parts (usually one; "don't" has two) */
  keys: string[];
  /** treated as a proper name: not counted, never highlighted */
  name: boolean;
}

export interface Analysis {
  tokens: Token[];
  /** parallel to tokens; undefined for non-words */
  info: (WordInfo | undefined)[];
  /** running-word counts per key (names and numbers excluded) */
  counts: Record<string, number>;
  /** number of name tokens left out of counts */
  nameCount: number;
}

export const keyLemmas = (key: string): string[] => key.split('|');
export const primaryLemma = (key: string): string => key.split('|', 1)[0];

/**
 * Name detection (REVIEW.md B5). A capitalised word is a name when:
 *  (a) its lowercase form is not a word the pack knows, or
 *  (b) this text never writes it in lowercase, and writes it capitalised at least
 *      once in the middle of a sentence ("Russell", "Plato" even at a sentence start).
 * "I" is never a name. Shouting/ALL-CAPS headings are not names.
 */
export function findNames(tokens: Token[], has: (w: string) => boolean): Set<string> {
  const lower = new Set<string>();
  const capMid = new Set<string>();
  const capAny = new Set<string>();
  for (const t of tokens) {
    if (t.kind !== 'word' || !t.norm) continue;
    const first = t.text[0];
    const isCap = first !== first.toLowerCase();
    const allCaps = t.text.length > 1 && t.text === t.text.toUpperCase();
    if (!isCap) lower.add(t.norm);
    else if (!allCaps) {
      capAny.add(t.norm);
      if (!t.sentenceStart) capMid.add(t.norm);
    }
  }
  const names = new Set<string>();
  for (const w of capAny) {
    if (w === 'i') continue;
    if (!has(w) && !w.includes('-') && !w.includes("'")) names.add(w);
    else if (!lower.has(w) && capMid.has(w)) names.add(w);
  }
  return names;
}

export function analyze(text: string, pack: Pick<Pack, 'has' | 'lemmasOf'>): Analysis {
  const tokens = tokenize(text);
  const has = (w: string) => pack.has(w);
  const names = findNames(tokens, has);
  const counts: Record<string, number> = {};
  let nameCount = 0;
  const info = tokens.map((t): WordInfo | undefined => {
    if (t.kind !== 'word' || !t.norm) return undefined;
    const first = t.text[0];
    const isCap = first !== first.toLowerCase();
    if (isCap && names.has(t.norm)) {
      nameCount++;
      return { keys: [], name: true };
    }
    const keys = wordParts(t.norm, has)
      .filter((p) => p.length > 0)
      .map((p) => pack.lemmasOf(p).join('|'));
    for (const k of keys) counts[k] = (counts[k] ?? 0) + 1;
    return { keys, name: false };
  });
  return { tokens, info, counts, nameCount };
}

/** Split text into sentences (for example sentences in prep and the notebook). */
export function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?…]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * For each wanted key, find one example sentence from the text that contains it.
 * Prefers sentences of 6-30 words (long enough for context, short enough to read).
 */
export function exampleSentences(
  text: string,
  wanted: Set<string>,
  pack: Pick<Pack, 'has' | 'lemmasOf'>,
): Record<string, string> {
  const found: Record<string, string> = {};
  const fallback: Record<string, string> = {};
  for (const s of sentences(text)) {
    const n = s.split(' ').length;
    const good = n >= 6 && n <= 30;
    for (const t of tokenize(s)) {
      if (t.kind !== 'word' || !t.norm) continue;
      for (const p of wordParts(t.norm, (w) => pack.has(w))) {
        const k = pack.lemmasOf(p).join('|');
        if (!wanted.has(k) || found[k]) continue;
        if (good) found[k] = s;
        else fallback[k] ??= s.length > 300 ? s.slice(0, 297) + '…' : s;
      }
    }
  }
  return { ...fallback, ...found };
}
