import { PhraseIndex, type PhraseEntry } from './phrases';

/**
 * A language pack: read-only data built by data-prep/build_pack.py.
 * Lives in public/packs/<id>/ and is cached by the service worker for offline use.
 *
 * Nothing here is English- or Urdu-specific; another pair only needs another pack.
 */

export interface PackMeta {
  id: string;
  source: string;
  target: string;
  version: number;
  lemmas: number;
  /** number of multi-word phrases in phrases.json (0/absent = none) */
  phrases?: number;
  /** bands covered by the level test (the pack may rank more words than that) */
  testBands?: number;
  bandSize: number;
  dictChunks: number;
  chunkSize: number;
  credits: string[];
  licence: string;
}

/** One dictionary entry. Compact keys keep the JSON small. */
export interface DictEntry {
  /** senses: [partOfSpeech, simple English meaning], most common first (max 3) */
  s: [string, string][];
  /** target-language meanings: [word, romanisation] */
  u?: [string, string][];
  /** where the target meaning came from: w direct, h via Hindi, r reversed gloss, c AI-written, b from base word */
  q?: 'w' | 'h' | 'r' | 'c' | 'b';
  /** base word the meaning was borrowed from (q === 'b') */
  b?: string;
}

export interface TestWords {
  bands: string[][];
  fake: string[];
}

export class Pack {
  readonly meta: PackMeta;
  /** lemma -> rank (1 = most common) */
  private readonly ranks: Map<string, number>;
  /** inflected form -> candidate lemmas, most common first */
  private readonly forms: Record<string, string | string[]>;
  private readonly chunks = new Map<number, Promise<Record<string, DictEntry>>>();
  private phrasePromise?: Promise<PhraseIndex | null>;

  constructor(
    meta: PackMeta,
    words: string[],
    forms: Record<string, string | string[]>,
    private readonly loadChunk: (i: number) => Promise<Record<string, DictEntry>>,
    private readonly loadPhrases: () => Promise<Record<string, PhraseEntry> | null> = async () => null,
  ) {
    this.meta = meta;
    this.ranks = new Map(words.map((w, i) => [w, i + 1]));
    this.forms = forms;
  }

  /** Rank of a lemma, or undefined if it is not in the pack (rarer than the top N). */
  rank(lemma: string): number | undefined {
    return this.ranks.get(lemma);
  }

  /** Frequency band (1-based) or undefined. */
  band(lemma: string): number | undefined {
    const r = this.ranks.get(lemma);
    return r === undefined ? undefined : Math.ceil(r / this.meta.bandSize);
  }

  /** Bands the level test covers; rarer words are never known from the test. */
  get bandCount(): number {
    return this.meta.testBands ?? Math.ceil(this.meta.lemmas / this.meta.bandSize);
  }

  has(word: string): boolean {
    return this.ranks.has(word) || word in this.forms;
  }

  /**
   * Candidate lemmas for a lowercase word form, most common first.
   * "went" -> ["go"], "saw" -> ["see", "saw"], "zest" -> ["zest"],
   * "qwzx" -> ["qwzx"] (unknown words are their own lemma).
   */
  lemmasOf(form: string): string[] {
    const f = this.forms[form];
    if (f === undefined) return [form];
    return typeof f === 'string' ? [f] : f;
  }

  /** Phrase index (loaded on first use; null if the pack has no phrases). */
  phrases(): Promise<PhraseIndex | null> {
    this.phrasePromise ??= this.loadPhrases().then(
      (p) => (p ? new PhraseIndex(p) : null),
      () => {
        this.phrasePromise = undefined;
        return null;
      },
    );
    return this.phrasePromise;
  }

  /** Dictionary entry for a lemma or a phrase (loads its chunk on first use). */
  async lookup(lemma: string): Promise<DictEntry | undefined> {
    if (lemma.includes(' ')) {
      const p = (await this.phrases())?.entries[lemma];
      return p && { s: p.s.map((g) => ['phrase', g] as [string, string]), u: p.u, q: p.u ? 'w' : undefined };
    }
    const r = this.ranks.get(lemma);
    if (r === undefined) return undefined;
    const i = Math.floor((r - 1) / this.meta.chunkSize);
    let p = this.chunks.get(i);
    if (!p) {
      p = this.loadChunk(i);
      this.chunks.set(i, p);
      p.catch(() => this.chunks.delete(i)); // allow retry after a network error
    }
    return (await p)[lemma];
  }
}

/** Load a pack over HTTP (in the app). */
export async function fetchPack(baseUrl: string): Promise<Pack> {
  const get = async <T>(name: string): Promise<T> => {
    const res = await fetch(`${baseUrl}/${name}`);
    if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`);
    return res.json() as Promise<T>;
  };
  const [meta, words, forms] = await Promise.all([
    get<PackMeta>('meta.json'),
    get<string[]>('words.json'),
    get<Record<string, string | string[]>>('lemmas.json'),
  ]);
  return new Pack(
    meta,
    words,
    forms,
    (i) => get(`dict-${String(i).padStart(2, '0')}.json`),
    () => (meta.phrases ? get<Record<string, PhraseEntry>>('phrases.json') : Promise.resolve(null)),
  );
}

export async function fetchTestWords(baseUrl: string): Promise<TestWords> {
  const res = await fetch(`${baseUrl}/test-words.json`);
  if (!res.ok) throw new Error('Could not load level test words');
  return res.json();
}
