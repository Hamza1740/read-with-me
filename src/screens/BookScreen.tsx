import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../app/AppContext';
import { go, href } from '../app/router';
import { coverage, label, LABEL_TEXT } from '../core/coverage';
import { prepList } from '../core/prep';
import { CoverageBadge, formatPct } from '../components/CoverageBadge';
import { Screen } from '../components/Layout';
import { deleteBook, exportWordList, renameBook } from '../db/actions';
import { db } from '../db/schema';
import { mergeCounts } from './Home';

export function BookScreen({ id }: { id: number }) {
  const { isKnown, settings, pack } = useApp();
  const book = useLiveQuery(() => db.books.get(id), [id]);
  const chapters = useLiveQuery(() => db.chapters.where('bookId').equals(id).sortBy('index'), [id]);

  if (book === undefined && chapters !== undefined) {
    return (
      <Screen title="Not found" back={{ name: 'home' }}>
        This book is no longer in your library.
      </Screen>
    );
  }
  if (!book || !chapters) return <Screen title="…">Loading…</Screen>;

  const total = coverage(mergeCounts(chapters), isKnown);
  const bookPrep = prepList(mergeCounts(chapters), isKnown, settings.prep, (l) => pack.rank(l));
  const l = label(total.pct, settings.thresholds);

  return (
    <Screen
      title={book.title}
      back={{ name: 'home' }}
      actions={
        <details className="menu">
          <summary aria-label="Book menu">⋯</summary>
          <div className="menu-list">
            <button
              onClick={async () => {
                const t = prompt('Book title', book.title);
                if (t?.trim()) await renameBook(id, t.trim());
              }}
            >
              Rename
            </button>
            <a href={href({ name: 'scan', id })}>Scan more pages into this book</a>
            <button
              onClick={async () => {
                const withEx = confirm(
                  'Share this book’s word list (word counts per chapter, no text)?\n\nOK = include one short example sentence per word\nCancel = counts only',
                );
                const data = await exportWordList(id, pack, withEx);
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
                a.download = `${book.title.replace(/[^\w\s-]/g, '').trim() || 'book'} - word list.json`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
              }}
            >
              Share word list (no text)
            </button>
            <button
              className="danger"
              onClick={async () => {
                if (confirm(`Delete “${book.title}”? Your known words are kept.`)) {
                  await deleteBook(id);
                  go({ name: 'home' });
                }
              }}
            >
              Delete book
            </button>
          </div>
        </details>
      }
    >
      <div className="card">
        <div className="row between">
          <div>
            <div className="muted small">Whole book</div>
            <div className="item-title">{LABEL_TEXT[l].name}</div>
          </div>
          <CoverageBadge cov={total} compact />
        </div>
        <p className="small">{LABEL_TEXT[l].advice}</p>
        {bookPrep.words.length > 0 && (
          <p className="small muted">
            The {bookPrep.words.length} most frequent new words in this book would take it from {formatPct(bookPrep.before)} to{' '}
            {formatPct(bookPrep.after)}.
          </p>
        )}
      </div>

      <h2 className="section">Chapters</h2>
      <ul className="list">
        {chapters.map((c) => {
          const cov = coverage(c.counts, isKnown);
          const prep = prepList(c.counts, isKnown, settings.prep, (x) => pack.rank(x));
          const progress = c.paraCount ? Math.min(1, ((c.maxPara ?? 0) + 1) / c.paraCount) : 0;
          return (
            <li key={c.id} className="chapter-item">
              <div className="row between">
                <div className="grow">
                  <div className="item-title">{c.title}</div>
                  <div className="muted small">
                    {cov.total.toLocaleString()} words
                    {progress > 0 && <> · {Math.round(progress * 100)}% read</>}
                    {!c.text && <> · word list only</>}
                  </div>
                </div>
                <CoverageBadge cov={cov} />
              </div>
              {progress > 0 && (
                <div className="progress thin">
                  <div style={{ width: `${progress * 100}%` }} />
                </div>
              )}
              <div className="row gap">
                {prep.words.length > 0 ? (
                  <a className={`btn small ${c.prepDoneAt ? 'secondary' : 'primary'}`} href={href({ name: 'prep', id: c.id! })}>
                    {c.prepDoneAt ? '✓ ' : ''}Prep {prep.words.length} words → {formatPct(prep.after)}
                  </a>
                ) : (
                  <span className="muted small">No prep needed</span>
                )}
                {c.text && (
                  <a className="btn small secondary" href={href({ name: 'read', id: c.id! })}>
                    {progress > 0 ? 'Continue' : 'Read'}
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Screen>
  );
}
