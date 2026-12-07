/** All writes to the database go through here, so the rules live in one place. */
import { analyze, exampleSentences, keyLemmas, primaryLemma } from '../core/analyze';
import { keyKnown, type IsKnown } from '../core/coverage';
import type { WordStatus } from '../core/knowledge';
import type { LevelResult } from '../core/levelTest';
import type { Pack } from '../core/pack';
import { grade, newCard } from '../core/review';
import { isWordList, pickExamples, validateWordList, type WordListFile } from '../core/wordlist';
import { db, type Book, type BookSource, type Chapter, type UserWord, type WordSource } from './schema';
import { saveSetting, type LevelInfo } from './settings';

const now = () => Date.now();

function blank(lemma: string, status: WordStatus, source: WordSource): UserWord {
  return { lemma, status, source, saved: 0, taps: 0, seenSessions: 0, addedAt: now(), updatedAt: now() };
}

/** Set a word's status ("I know this", "Ignore", undo auto-known, ...). */
export async function setStatus(lemma: string, status: WordStatus, source: WordSource = 'user'): Promise<void> {
  await db.transaction('rw', db.words, async () => {
    const w = (await db.words.get(lemma)) ?? blank(lemma, status, source);
    w.status = status;
    w.source = source;
    w.updatedAt = now();
    if (status === 'known' || status === 'ignored') {
      w.box = undefined;
      w.nextReview = undefined;
    }
    await db.words.put(w);
  });
}

/** Set the status of the word a key stands for: its shown (first) lemma. */
export async function setKeyStatus(key: string, status: WordStatus): Promise<void> {
  await setStatus(primaryLemma(key), status);
}

/** Tap on a word while reading: learning + notebook + example sentence. Known words are left as they are. */
export async function tapWord(
  lemma: string,
  opts: { known: boolean; example?: string; bookId?: number; sessionTaps?: () => void },
): Promise<void> {
  opts.sessionTaps?.();
  await db.transaction('rw', db.words, async () => {
    const w = (await db.words.get(lemma)) ?? blank(lemma, 'learning', 'user');
    w.taps += 1;
    w.updatedAt = now();
    if (!opts.known && w.status !== 'learning') {
      w.status = 'learning';
      w.source = 'user';
    }
    if (!opts.known) addToNotebook(w, opts.example, opts.bookId);
    await db.words.put(w);
  });
}

function addToNotebook(w: UserWord, example?: string, bookId?: number) {
  if (!w.saved) {
    w.saved = 1;
    const c = newCard(now());
    w.box = c.box;
    w.nextReview = c.nextReview;
  }
  if (example && !w.example) w.example = example;
  if (bookId !== undefined && w.bookId === undefined) w.bookId = bookId;
}

/** Save explicitly (from the popup or prep), without changing a known status. */
export async function saveWord(lemma: string, example?: string, bookId?: number, source: WordSource = 'user') {
  await db.transaction('rw', db.words, async () => {
    const w = (await db.words.get(lemma)) ?? blank(lemma, 'learning', source);
    if (w.status === 'unknown' || w.status === 'ignored') w.status = 'learning';
    addToNotebook(w, example, bookId);
    w.updatedAt = now();
    await db.words.put(w);
  });
}

/** "I don't know this" (also undoes auto-known): back to learning, into the notebook and review. */
export async function markNotKnown(lemma: string, example?: string, bookId?: number) {
  await setStatus(lemma, 'learning');
  await saveWord(lemma, example, bookId);
}

export async function removeFromNotebook(lemma: string) {
  await db.words.update(lemma, { saved: 0, box: undefined, nextReview: undefined, updatedAt: now() });
}

export async function setMyMeaning(lemma: string, meaning: string) {
  await db.transaction('rw', db.words, async () => {
    const w = (await db.words.get(lemma)) ?? blank(lemma, 'learning', 'user');
    w.myMeaning = meaning.trim() || undefined;
    w.updatedAt = now();
    await db.words.put(w);
  });
}

/** Review answer: Leitner step; a word that graduates becomes known. */
export async function reviewAnswer(lemma: string, correct: boolean) {
  await db.transaction('rw', db.words, async () => {
    const w = await db.words.get(lemma);
    if (!w) return;
    const g = grade({ box: w.box ?? 1, nextReview: w.nextReview ?? 0 }, correct, now());
    w.box = g.box;
    w.nextReview = g.graduated ? undefined : g.nextReview;
    if (g.graduated) {
      w.status = 'known';
      w.source = 'review';
    }
    w.updatedAt = now();
    await db.words.put(w);
  });
}

/** Store level test results: bands + explicit answers for the tested words. */
export async function applyLevelResult(r: LevelResult, pack: Pack): Promise<LevelInfo> {
  const info: LevelInfo = {
    knownBands: r.knownBands,
    bandRates: r.bandRates,
    estimate: r.estimate,
    doneAt: now(),
    asked: r.asked,
  };
  await db.transaction('rw', db.words, db.settings, async () => {
    for (const [word, a] of Object.entries(r.answers)) {
      const existing = await db.words.get(word);
      if (existing && existing.source !== 'test') continue; // reading beats the test
      const status: WordStatus = a === 'know' ? 'known' : 'unknown';
      // only store answers that differ from what the band says, to keep the table small
      const b = pack.band(word);
      const bandKnown = b !== undefined && r.knownBands.includes(b);
      if ((status === 'known') === bandKnown) {
        if (existing) await db.words.delete(word);
        continue;
      }
      await db.words.put({ ...(existing ?? blank(word, status, 'test')), status, source: 'test', updatedAt: now() });
    }
    await saveSetting('level', info);
  });
  return info;
}

// ---------------------------------------------------------------- books

export interface NewChapter {
  title: string;
  text?: string;
  /** for scans where text is not kept */
  counts?: Record<string, number>;
  nameCount?: number;
  examples?: Record<string, string>;
}

export function chapterFromText(title: string, text: string, pack: Pack, keepText = true): NewChapter {
  const a = analyze(text, pack);
  const ch: NewChapter = { title, counts: a.counts, nameCount: a.nameCount };
  if (keepText) ch.text = text;
  else {
    const wanted = new Set(Object.entries(a.counts).filter(([, n]) => n >= 2).map(([k]) => k));
    ch.examples = exampleSentences(text, wanted, pack);
  }
  return ch;
}

export async function addBook(
  title: string,
  source: BookSource,
  chapters: NewChapter[],
  pack: Pack,
): Promise<number> {
  return db.transaction('rw', db.books, db.chapters, async () => {
    const bookId = await db.books.add({ title, packId: pack.meta.id, source, addedAt: now() } as Book);
    await db.chapters.bulkAdd(
      chapters.map(
        (c, index): Chapter => ({
          bookId,
          index,
          title: c.title,
          text: c.text,
          counts: c.counts ?? analyze(c.text ?? '', pack).counts,
          nameCount: c.nameCount ?? 0,
          examples: c.examples,
        }),
      ),
    );
    return bookId;
  });
}

/** Append scanned/pasted chapters to an existing book. */
export async function addChapters(bookId: number, chapters: NewChapter[], pack: Pack) {
  const last = await db.chapters.where('bookId').equals(bookId).last();
  let index = (last?.index ?? -1) + 1;
  await db.chapters.bulkAdd(
    chapters.map((c) => ({
      bookId,
      index: index++,
      title: c.title,
      text: c.text,
      counts: c.counts ?? analyze(c.text ?? '', pack).counts,
      nameCount: c.nameCount ?? 0,
      examples: c.examples,
    })),
  );
}

export async function deleteBook(bookId: number) {
  await db.transaction('rw', db.books, db.chapters, db.sessions, async () => {
    await db.chapters.where('bookId').equals(bookId).delete();
    await db.sessions.where('bookId').equals(bookId).delete();
    await db.books.delete(bookId);
  });
}

export async function renameBook(bookId: number, title: string) {
  await db.books.update(bookId, { title });
}

// ---------------------------------------------------------------- reading sessions

export interface SessionEnd {
  chapterId: number;
  bookId: number;
  startedAt: number;
  taps: number;
  /** counts of the paragraphs the reader passed in this session */
  passedCounts: Record<string, number>;
  /** keys tapped in this session (never auto-promoted from this session) */
  tappedKeys: Set<string>;
  lastPara: number;
  maxPara: number;
  paraCount: number;
}

/**
 * End of a reading session: save the position and session stats, and count a
 * "seen without a tap" for every highlighted word the reader passed (REVIEW.md B10).
 * Words reaching the threshold become known with source "auto" (undo in Notebook).
 */
export async function endSession(e: SessionEnd, isKnown: IsKnown, autoKnownSessions: number): Promise<string[]> {
  const promoted: string[] = [];
  const wordsRead = Object.values(e.passedCounts).reduce((s, n) => s + n, 0);
  await db.transaction('rw', db.words, db.sessions, db.chapters, db.books, async () => {
    const sessionId = await db.sessions.add({
      chapterId: e.chapterId,
      bookId: e.bookId,
      startedAt: e.startedAt,
      endedAt: now(),
      wordsRead,
      taps: e.taps,
    });
    const ch = await db.chapters.get(e.chapterId);
    if (ch) {
      await db.chapters.update(e.chapterId, {
        lastPara: e.lastPara,
        maxPara: Math.max(ch.maxPara ?? 0, e.maxPara),
        paraCount: e.paraCount,
      });
    }
    await db.books.update(e.bookId, { lastChapterId: e.chapterId, lastOpenedAt: now() });
    if (autoKnownSessions <= 0) return;
    for (const key of Object.keys(e.passedCounts)) {
      if (e.tappedKeys.has(key) || keyKnown(key, isKnown)) continue;
      const lemma = keyLemmas(key)[0];
      const w = (await db.words.get(lemma)) ?? blank(lemma, 'unknown', 'auto');
      if (w.status === 'learning') continue; // words being learned are promoted by review
      if (w.lastSessionId === sessionId) continue;
      w.seenSessions += 1;
      w.lastSessionId = sessionId;
      w.updatedAt = now();
      if (w.seenSessions >= autoKnownSessions) {
        w.status = 'known';
        w.source = 'auto';
        promoted.push(lemma);
      }
      await db.words.put(w);
    }
  });
  return promoted;
}

// ---------------------------------------------------------------- backup (REVIEW.md B1)

export interface Backup {
  app: 'read-with-me';
  version: 1;
  exportedAt: string;
  words: UserWord[];
  books: Book[];
  chapters: Chapter[];
  sessions: unknown[];
  settings: { key: string; value: unknown }[];
}

export async function exportBackup(): Promise<Backup> {
  const [words, books, chapters, sessions, settings] = await Promise.all([
    db.words.toArray(),
    db.books.toArray(),
    db.chapters.toArray(),
    db.sessions.toArray(),
    db.settings.toArray(),
  ]);
  return { app: 'read-with-me', version: 1, exportedAt: new Date().toISOString(), words, books, chapters, sessions, settings };
}

export async function importBackup(data: unknown): Promise<{ words: number; books: number }> {
  const b = data as Backup;
  if (!b || b.app !== 'read-with-me' || b.version !== 1) throw new Error('This is not a Read With Me backup file.');
  await db.transaction('rw', [db.words, db.books, db.chapters, db.sessions, db.settings], async () => {
    await Promise.all([db.words.clear(), db.books.clear(), db.chapters.clear(), db.sessions.clear(), db.settings.clear()]);
    await db.words.bulkPut(b.words);
    await db.books.bulkPut(b.books);
    await db.chapters.bulkPut(b.chapters);
    await db.sessions.bulkPut(b.sessions as never[]);
    await db.settings.bulkPut(b.settings);
  });
  return { words: b.words.length, books: b.books.length };
}

// ---------------------------------------------------------------- shared word lists (Phase 4)

/** Word list for a whole book: counts (+ optional example sentences), never the text. */
export async function exportWordList(bookId: number, pack: Pack, withExamples: boolean): Promise<WordListFile> {
  const book = await db.books.get(bookId);
  if (!book) throw new Error('Book not found');
  const chapters = await db.chapters.where('bookId').equals(bookId).sortBy('index');
  return {
    app: 'read-with-me-wordlist',
    version: 1,
    packId: book.packId,
    title: book.title,
    chapters: chapters.map((c) => {
      let examples: Record<string, string> | undefined;
      if (withExamples) {
        const wanted = new Set(Object.entries(c.counts).filter(([, n]) => n >= 2).map(([k]) => k));
        examples = c.text ? exampleSentences(c.text, wanted, pack) : pickExamples(c.examples ?? {}, c.counts);
      }
      return { title: c.title, counts: c.counts, nameCount: c.nameCount, ...(examples ? { examples } : {}) };
    }),
  };
}

export async function importWordList(data: unknown, pack: Pack): Promise<number> {
  if (!isWordList(data)) throw new Error('This is not a Read With Me word list.');
  const err = validateWordList(data);
  if (err) throw new Error(`The word list file is damaged (${err}).`);
  if (data.packId !== pack.meta.id) throw new Error(`This word list is for the ${data.packId} language pack.`);
  return addBook(
    data.title,
    'scan',
    data.chapters.map((c) => ({ title: c.title, counts: c.counts, nameCount: c.nameCount, examples: c.examples ?? {} })),
    pack,
  );
}
