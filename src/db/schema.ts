/**
 * Everything about the user lives here, in IndexedDB on the phone (Dexie).
 * The language pack is static JSON and is never copied in.
 */
import Dexie, { type Table } from 'dexie';
import type { WordStatus } from '../core/knowledge';

export type WordSource = 'test' | 'user' | 'auto' | 'review' | 'prep';

export interface UserWord {
  lemma: string; // primary key
  status: WordStatus;
  source: WordSource;
  /** in the notebook (tapped, saved, or prepped) */
  saved: 0 | 1;
  taps: number;
  /** reading sessions in which the word was highlighted, passed, and not tapped */
  seenSessions: number;
  lastSessionId?: number;
  /** Leitner review state (saved words only) */
  box?: number;
  nextReview?: number;
  /** a sentence the word was met in */
  example?: string;
  bookId?: number;
  /** the user's own meaning (wins over the pack, REVIEW.md: thin Urdu data) */
  myMeaning?: string;
  addedAt: number;
  updatedAt: number;
}

export type BookSource = 'paste' | 'txt' | 'epub' | 'scan';

export interface Book {
  id?: number;
  title: string;
  packId: string;
  source: BookSource;
  addedAt: number;
  lastChapterId?: number;
  lastOpenedAt?: number;
}

export interface Chapter {
  id?: number;
  bookId: number;
  index: number;
  title: string;
  /** full text; absent for scanned chapters when the user chose not to keep it */
  text?: string;
  /** running-word counts per lemma key (names/numbers excluded) */
  counts: Record<string, number>;
  nameCount: number;
  /** example sentence per key, only stored when text is not kept */
  examples?: Record<string, string>;
  /** reading position: index of the first paragraph on screen */
  lastPara?: number;
  /** furthest paragraph reached */
  maxPara?: number;
  paraCount?: number;
  prepDoneAt?: number;
  /** a translation the user pasted, for side-by-side reading (Phase 4); paragraphs split on blank lines */
  translation?: string;
}

export interface ReadSession {
  id?: number;
  chapterId: number;
  bookId: number;
  startedAt: number;
  endedAt: number;
  /** running words in the paragraphs passed during this session */
  wordsRead: number;
  taps: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export class ReadWithMeDB extends Dexie {
  words!: Table<UserWord, string>;
  books!: Table<Book, number>;
  chapters!: Table<Chapter, number>;
  sessions!: Table<ReadSession, number>;
  settings!: Table<SettingRow, string>;

  constructor(name = 'read-with-me') {
    super(name);
    this.version(1).stores({
      words: 'lemma, status, saved, nextReview, bookId, updatedAt',
      books: '++id, addedAt, lastOpenedAt',
      chapters: '++id, bookId, [bookId+index]',
      sessions: '++id, chapterId, bookId, startedAt',
      settings: 'key',
    });
  }
}

export const db = new ReadWithMeDB();

/** Ask the browser not to evict our data under storage pressure (REVIEW.md B1). */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
