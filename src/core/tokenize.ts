/**
 * Split text into tokens for display and counting.
 *
 * Every character of the input belongs to exactly one token, so joining
 * token.text gives back the original text; the reader renders tokens in order.
 */

export type TokenKind = 'word' | 'number' | 'space' | 'punct';

export interface Token {
  text: string;
  kind: TokenKind;
  /** for words: lowercase form with curly apostrophes normalised and possessive 's removed */
  norm?: string;
  /** for words: true when this is the first word of a sentence (or of the text) */
  sentenceStart?: boolean;
  /** index of the paragraph this token is in (paragraphs are split on blank lines) */
  para: number;
}

// A word: letters, optionally joined by apostrophes or hyphens ("don't", "self-respect").
// \p{L} keeps accented letters ("naïve", "café") inside one word.
const TOKEN_RE = /(\p{L}+(?:['’\-]\p{L}+)*)|(\d+(?:[.,:]\d+)*(?:st|nd|rd|th|s)?)|(\s+)|([^\s\p{L}\d]+)/gu;

/** Upper-case Roman numerals of two or more letters ("I" alone is the pronoun). */
const ROMAN = /^(?=[MDCLXVI]{2,}$)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

const SENTENCE_END = /[.!?…]["'”’)\]]*$/;

export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let para = 0;
  let atSentenceStart = true;
  for (const m of text.matchAll(TOKEN_RE)) {
    const [s, word, num, space] = m;
    if (word !== undefined && ROMAN.test(s)) {
      // chapter numbers like "IV", "XII": not words to learn
      out.push({ text: s, kind: 'number', para });
      atSentenceStart = false;
    } else if (word !== undefined) {
      out.push({ text: s, kind: 'word', norm: normalise(s), sentenceStart: atSentenceStart, para });
      atSentenceStart = false;
    } else if (num !== undefined) {
      out.push({ text: s, kind: 'number', para });
      atSentenceStart = false;
    } else if (space !== undefined) {
      // A blank line starts a new paragraph (and a new sentence, e.g. after a heading).
      if (/\n\s*\n/.test(s)) {
        out.push({ text: s, kind: 'space', para });
        para++;
        atSentenceStart = true;
      } else {
        out.push({ text: s, kind: 'space', para });
      }
    } else {
      out.push({ text: s, kind: 'punct', para });
      if (SENTENCE_END.test(s)) atSentenceStart = true;
    }
  }
  return out;
}

/** Lowercase, straight apostrophes, drop possessive 's / s'. */
export function normalise(word: string): string {
  let w = word.toLowerCase().replace(/’/g, "'");
  if (w.endsWith("'s")) w = w.slice(0, -2);
  else if (w.endsWith("s'")) w = w.slice(0, -1);
  return w;
}

/** Contractions are split into parts that are each looked up: "don't" -> ["do", "not"]. */
const CONTRACTION_PARTS: Record<string, string[]> = {
  "n't": ['not'],
  "'re": ['be'],
  "'ve": ['have'],
  "'ll": ['will'],
  "'d": ['would'],
  "'m": ['be'],
};
const IRREGULAR: Record<string, string[]> = {
  "won't": ['will', 'not'],
  "can't": ['can', 'not'],
  "shan't": ['shall', 'not'],
  "ain't": ['be', 'not'],
  "let's": ['let', 'we'],
};

/**
 * The lookup parts of a normalised word. Usually just [word]. Contractions give
 * their parts; hyphenated compounds give their parts when the whole compound is
 * not a known word ("self-respect" stays whole if the pack has it).
 */
export function wordParts(norm: string, has: (w: string) => boolean): string[] {
  if (IRREGULAR[norm]) return IRREGULAR[norm];
  if (has(norm)) return [norm]; // the pack knows it whole ("o'clock", "self-respect")
  for (const [suf, parts] of Object.entries(CONTRACTION_PARTS)) {
    if (norm.endsWith(suf) && norm.length > suf.length) {
      return [norm.slice(0, -suf.length), ...parts];
    }
  }
  if (norm.includes("'")) norm = norm.replace(/'/g, ''); // o'clock -> oclock (rare)
  if (norm.includes('-')) return norm.split('-').filter(Boolean);
  return [norm];
}
