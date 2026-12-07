/**
 * Shareable book word lists (Phase 4): per-chapter word counts and a few example
 * sentences, but never the book's text. The next reader of the same book can prep
 * every chapter without scanning anything.
 *
 * Example sentences are short quotations used for vocabulary study; the sender
 * chooses whether to include them.
 */

export interface WordListFile {
  app: 'read-with-me-wordlist';
  version: 1;
  packId: string;
  title: string;
  chapters: {
    title: string;
    counts: Record<string, number>;
    nameCount: number;
    examples?: Record<string, string>;
  }[];
}

export function isWordList(x: unknown): x is WordListFile {
  const w = x as WordListFile;
  return !!w && w.app === 'read-with-me-wordlist' && w.version === 1 && Array.isArray(w.chapters);
}

/** Keep examples only for words that appear at least `minCount` times (the ones prep can show). */
export function pickExamples(examples: Record<string, string>, counts: Record<string, number>, minCount = 2): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, s] of Object.entries(examples)) if ((counts[k] ?? 0) >= minCount) out[k] = s;
  return out;
}

/**
 * Check a received file: counts must be positive integers and examples short,
 * so a malformed or hostile file can't put large blobs into the database.
 */
export function validateWordList(w: WordListFile): string | null {
  if (typeof w.title !== 'string' || w.title.length > 300) return 'Bad title';
  if (w.chapters.length > 500) return 'Too many chapters';
  for (const c of w.chapters) {
    if (typeof c.title !== 'string' || c.title.length > 300) return 'Bad chapter title';
    const entries = Object.entries(c.counts ?? {});
    if (entries.length > 100_000) return 'Too many words';
    for (const [k, n] of entries) {
      if (k.length > 100 || !Number.isInteger(n) || n < 1 || n > 1_000_000) return 'Bad word count';
    }
    for (const s of Object.values(c.examples ?? {})) if (typeof s !== 'string' || s.length > 400) return 'Bad example';
  }
  return null;
}
