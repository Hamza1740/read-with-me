import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { coverage } from '../src/core/coverage';
import { makeIsKnown } from '../src/core/knowledge';
import {
  addBook,
  applyLevelResult,
  chapterFromText,
  endSession,
  exportBackup,
  importBackup,
  reviewAnswer,
  saveWord,
  setStatus,
  tapWord,
} from '../src/db/actions';
import { db } from '../src/db/schema';
import { loadSettings } from '../src/db/settings';
import { loadPack } from './loadPack';

const pack = loadPack();

async function isKnownNow(bands = [1, 2, 3]) {
  const words = await db.words.toArray();
  return makeIsKnown(pack, new Set(bands), new Map(words.map((w) => [w.lemma, w.status])));
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('word actions', () => {
  it('tap on an unknown word: learning + notebook + example + review card', async () => {
    await tapWord('zest', { known: false, example: 'A man with zest.', bookId: 1 });
    const w = await db.words.get('zest');
    expect(w).toMatchObject({ status: 'learning', saved: 1, taps: 1, example: 'A man with zest.', bookId: 1, box: 1 });
    expect(w!.nextReview).toBeGreaterThan(Date.now());
  });
  it('tap on a known word only counts the tap', async () => {
    await tapWord('house', { known: true });
    expect(await db.words.get('house')).toMatchObject({ status: 'learning', saved: 0, taps: 1 });
  });
  it('"I know this" makes a word count as known', async () => {
    await setStatus('zest', 'known');
    expect((await isKnownNow())('zest')).toBe(true);
  });
  it('review: right 5 times from box 1 graduates the word to known', async () => {
    await saveWord('zest');
    for (let i = 0; i < 5; i++) await reviewAnswer('zest', true);
    expect(await db.words.get('zest')).toMatchObject({ status: 'known', source: 'review' });
  });
  it('review: wrong sends back to box 1', async () => {
    await saveWord('zest');
    await reviewAnswer('zest', true);
    await reviewAnswer('zest', true);
    await reviewAnswer('zest', false);
    expect((await db.words.get('zest'))!.box).toBe(1);
  });
});

describe('level result', () => {
  it('stores bands and only the answers that differ from the bands', async () => {
    const r = {
      bandRates: [1, 1, 0.3],
      knownBands: [1, 2],
      estimate: 2300,
      falseAlarm: 0,
      asked: 20,
      answers: { the: 'know' as const, zest: 'know' as const, people: 'dont' as const },
    };
    await applyLevelResult(r, pack);
    expect((await loadSettings()).level?.knownBands).toEqual([1, 2]);
    expect(await db.words.get('the')).toBeUndefined(); // band 1 says known already
    expect(await db.words.get('zest')).toMatchObject({ status: 'known', source: 'test' });
    expect(await db.words.get('people')).toMatchObject({ status: 'unknown', source: 'test' });
  });
});

describe('sessions and auto-known', () => {
  it('a word read past in N sessions without a tap becomes known (auto)', async () => {
    const text = 'The zest of life is a thing of joy. Zest is good.';
    const ch = chapterFromText('One', text, pack);
    const bookId = await addBook('Test', 'paste', [ch], pack);
    const chapter = (await db.chapters.where('bookId').equals(bookId).first())!;
    let promoted: string[] = [];
    for (let i = 0; i < 3; i++) {
      promoted = await endSession(
        {
          chapterId: chapter.id!,
          bookId,
          startedAt: Date.now() - 60000,
          taps: 0,
          passedCounts: chapter.counts,
          tappedKeys: new Set(),
          lastPara: 0,
          maxPara: 0,
          paraCount: 1,
        },
        await isKnownNow([1]),
        3,
      );
    }
    expect(promoted).toContain('zest');
    expect(await db.words.get('zest')).toMatchObject({ status: 'known', source: 'auto', seenSessions: 3 });
    expect(await db.sessions.count()).toBe(3);
  });
  it('tapped words are not promoted', async () => {
    const ch = chapterFromText('One', 'Zest zest zest.', pack);
    const bookId = await addBook('Test', 'paste', [ch], pack);
    const chapter = (await db.chapters.where('bookId').equals(bookId).first())!;
    for (let i = 0; i < 3; i++) {
      await endSession(
        { chapterId: chapter.id!, bookId, startedAt: 0, taps: 1, passedCounts: chapter.counts, tappedKeys: new Set(['zest']), lastPara: 0, maxPara: 0, paraCount: 1 },
        await isKnownNow([1]),
        3,
      );
    }
    expect(await db.words.get('zest')).toBeUndefined();
  });
});

describe('books', () => {
  it('scanned chapter without text keeps counts and example sentences', async () => {
    const text = 'A man with zest for living enjoys almost every single day. Zest is a rare gift for anyone.';
    const ch = chapterFromText('Scan', text, pack, false);
    expect(ch.text).toBeUndefined();
    expect(ch.examples?.['zest']).toMatch(/zest/i);
    expect(ch.counts!['zest']).toBe(2);
  });
  it('coverage of a stored chapter changes live with statuses', async () => {
    const ch = chapterFromText('One', 'The zest of life. Zest!', pack);
    const before = coverage(ch.counts!, await isKnownNow([1]));
    await setStatus('zest', 'known');
    const after = coverage(ch.counts!, await isKnownNow([1]));
    expect(after.pct).toBeGreaterThan(before.pct);
    expect(after.pct).toBe(100);
  });
});

describe('backup', () => {
  it('export -> wipe -> import restores everything', async () => {
    await saveWord('zest', 'ex');
    await addBook('B', 'paste', [chapterFromText('One', 'The zest of life.', pack)], pack);
    const data = JSON.parse(JSON.stringify(await exportBackup()));
    await db.words.clear();
    await db.books.clear();
    const r = await importBackup(data);
    expect(r).toEqual({ words: 1, books: 1 });
    expect(await db.words.get('zest')).toMatchObject({ example: 'ex' });
    expect(await db.chapters.count()).toBe(1);
  });
  it('rejects other files', async () => {
    await expect(importBackup({ hello: 1 })).rejects.toThrow(/not a Read With Me backup/);
  });
});

import { exportWordList, importWordList } from '../src/db/actions';

describe('shared word lists', () => {
  it('export has counts and examples but no text; import creates a word-list-only book', async () => {
    const text = 'A man with zest for living enjoys almost every single day. Zest is a rare gift for anyone.';
    const bookId = await addBook('Shared', 'paste', [chapterFromText('One', text, pack)], pack);
    const wl = JSON.parse(JSON.stringify(await exportWordList(bookId, pack, true)));
    expect(JSON.stringify(wl)).not.toContain('enjoys almost every single day. Zest is a rare');
    expect(wl.chapters[0].counts['zest']).toBe(2);
    expect(wl.chapters[0].examples['zest']).toMatch(/zest/i);
    const id = await importWordList(wl, pack);
    const ch = (await db.chapters.where('bookId').equals(id).first())!;
    expect(ch.text).toBeUndefined();
    expect(ch.counts['zest']).toBe(2);
  });
  it('rejects damaged files', async () => {
    const bad = { app: 'read-with-me-wordlist', version: 1, packId: 'en-ur', title: 'x', chapters: [{ title: 'c', counts: { zest: -1 }, nameCount: 0 }] };
    await expect(importWordList(bad, pack)).rejects.toThrow(/damaged/);
    await expect(importWordList({ app: 'x' }, pack)).rejects.toThrow(/not a Read With Me word list/);
  });
});

import { markNotKnown } from '../src/db/actions';

describe('I don’t know this', () => {
  it('turns a known (even auto-known) word back into a notebook word to learn', async () => {
    await setStatus('zest', 'known', 'auto');
    await markNotKnown('zest', 'ex');
    expect(await db.words.get('zest')).toMatchObject({ status: 'learning', saved: 1, box: 1, example: 'ex' });
  });
});
