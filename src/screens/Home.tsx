import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../app/AppContext';
import { href } from '../app/router';
import { coverage, type Coverage } from '../core/coverage';
import { knownCount } from '../core/knowledge';
import { todaysCards } from '../core/review';
import { CoverageBadge } from '../components/CoverageBadge';
import { Screen } from '../components/Layout';
import { db, type Chapter } from '../db/schema';

/** Merge chapter counts into one book-level count list. */
export function mergeCounts(chs: Pick<Chapter, 'counts'>[]): Record<string, number> {
  const all: Record<string, number> = {};
  for (const c of chs) for (const [k, n] of Object.entries(c.counts)) all[k] = (all[k] ?? 0) + n;
  return all;
}

export function Home() {
  const { settings, isKnown, pack, knownBands, statuses } = useApp();
  const books = useLiveQuery(() => db.books.orderBy('addedAt').reverse().toArray(), []);
  const chapters = useLiveQuery(() => db.chapters.toArray(), []);
  const due = useLiveQuery(async () => {
    const saved = await db.words.where('saved').equals(1).toArray();
    return todaysCards(
      saved.filter((w) => w.status === 'learning' && w.nextReview !== undefined).map((w) => ({ ...w, box: w.box ?? 1, nextReview: w.nextReview! })),
      Date.now(),
      settings.reviewCap,
    ).length;
  }, [settings.reviewCap]);

  const covByBook = new Map<number, Coverage>();
  const chapterCount = new Map<number, number>();
  if (books && chapters) {
    for (const b of books) {
      const chs = chapters.filter((c) => c.bookId === b.id);
      chapterCount.set(b.id!, chs.length);
      covByBook.set(b.id!, coverage(mergeCounts(chs), isKnown));
    }
  }
  const lastBook = books?.slice().sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0];

  return (
    <Screen title="Read With Me" current="home">
      {!settings.level && (
        <a className="card callout" href={href({ name: 'test' })}>
          <strong>Start with the 3-minute level test</strong>
          <span>So the app knows which words to mark. Tap a word to start.</span>
        </a>
      )}
      {settings.level && (
        <div className="stat-strip">
          <div>
            <b>{knownCount(pack, knownBands, statuses).toLocaleString()}</b>
            <span>words known</span>
          </div>
          <a href={href({ name: 'review' })}>
            <b>{due ?? 0}</b>
            <span>to review</span>
          </a>
        </div>
      )}

      {lastBook?.lastChapterId && (
        <a className="card continue" href={href({ name: 'read', id: lastBook.lastChapterId })}>
          <span className="muted small">Continue reading</span>
          <strong>{lastBook.title}</strong>
        </a>
      )}

      <div className="row gap">
        <a className="btn primary grow" href={href({ name: 'add' })}>
          ＋ Paste or import text
        </a>
        <a className="btn secondary" href={href({ name: 'scan' })}>
          📷 Scan pages
        </a>
      </div>

      <h2 className="section">Library</h2>
      {books && books.length === 0 && (
        <p className="muted">
          No texts yet. Paste a chapter, import a .txt or .epub file, or photograph the pages of a paper book.
        </p>
      )}
      <ul className="list">
        {books?.map((b) => {
          const cov = covByBook.get(b.id!);
          return (
            <li key={b.id}>
              <a className="list-item" href={href({ name: 'book', id: b.id! })}>
                <div className="grow">
                  <div className="item-title">{b.title}</div>
                  <div className="muted small">
                    {chapterCount.get(b.id!) ?? 0} {chapterCount.get(b.id!) === 1 ? 'part' : 'chapters'} ·{' '}
                    {(cov?.total ?? 0).toLocaleString()} words · {sourceName(b.source)}
                  </div>
                </div>
                {cov && <CoverageBadge cov={cov} />}
              </a>
            </li>
          );
        })}
      </ul>
    </Screen>
  );
}

const sourceName = (s: string) => ({ paste: 'pasted', txt: 'text file', epub: 'EPUB', scan: 'scanned' })[s] ?? s;
