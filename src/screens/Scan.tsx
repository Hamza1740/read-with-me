/**
 * Scan a paper chapter: photograph its pages (10-15 photos), read them with
 * on-device OCR, check the text, save it as a chapter (Phase 2).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useApp } from '../app/AppContext';
import { go } from '../app/router';
import { recognise } from '../app/ocr';
import { Screen } from '../components/Layout';
import { addBook, addChapters, chapterFromText } from '../db/actions';
import { db } from '../db/schema';

interface Page {
  name: string;
  url: string;
  text: string;
  confidence: number;
  status: 'waiting' | 'reading' | 'done' | 'error';
}

export function Scan({ bookId }: { bookId?: number }) {
  const { pack } = useApp();
  const books = useLiveQuery(() => db.books.toArray(), []);
  const [target, setTarget] = useState<number | 'new'>(bookId ?? 'new');
  const [bookTitle, setBookTitle] = useState('');
  const [chapterTitle, setChapterTitle] = useState('');
  const [pages, setPages] = useState<Page[]>([]);
  const [progress, setProgress] = useState('');
  const [keepText, setKeepText] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const addPhotos = async (files: FileList) => {
    setError('');
    const start = pages.length;
    const added: Page[] = Array.from(files).map((f) => ({ name: f.name, url: URL.createObjectURL(f), text: '', confidence: 0, status: 'waiting' }));
    setPages((p) => [...p, ...added]);
    setBusy(true);
    // one page at a time: keeps memory low on cheap phones
    for (let i = 0; i < files.length; i++) {
      const idx = start + i;
      setPages((p) => p.map((x, j) => (j === idx ? { ...x, status: 'reading' } : x)));
      try {
        const r = await recognise(files[i], (pr) =>
          setProgress(`Page ${idx + 1}: ${pr.status.startsWith('recogni') ? 'reading' : 'loading reader'} ${Math.round(pr.progress * 100)}%`),
        );
        setPages((p) => p.map((x, j) => (j === idx ? { ...x, status: 'done', text: r.text, confidence: r.confidence } : x)));
      } catch (e) {
        setPages((p) => p.map((x, j) => (j === idx ? { ...x, status: 'error' } : x)));
        setError(`Could not read page ${idx + 1}: ${e instanceof Error ? e.message : e}`);
      }
    }
    setProgress('');
    setBusy(false);
  };

  const fullText = pages
    .filter((p) => p.status === 'done')
    .map((p) => p.text)
    .join('\n\n');

  const save = async () => {
    if (fullText.split(/\s+/).length < 20) {
      setError('Not enough text was recognised. Try photos in good light, straight above the page.');
      return;
    }
    const title = chapterTitle.trim() || 'Scanned chapter';
    const ch = chapterFromText(title, fullText, pack, keepText);
    if (target === 'new') {
      const id = await addBook(bookTitle.trim() || 'Scanned book', 'scan', [ch], pack);
      go({ name: 'book', id });
    } else {
      await addChapters(target, [ch], pack);
      go({ name: 'book', id: target });
    }
  };

  return (
    <Screen title="Scan pages" back={bookId ? { name: 'book', id: bookId } : { name: 'home' }} tabs={false}>
      <p className="small muted">
        Photograph each page of one chapter, straight from above, in good light. Text is read on this phone; photos are not
        stored.
      </p>
      <label className="field">
        <span>Book</span>
        <select className="input" value={target} onChange={(e) => setTarget(e.target.value === 'new' ? 'new' : Number(e.target.value))}>
          <option value="new">New book…</option>
          {books?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title}
            </option>
          ))}
        </select>
      </label>
      {target === 'new' && (
        <label className="field">
          <span>Book title</span>
          <input className="input" value={bookTitle} onChange={(e) => setBookTitle(e.target.value)} placeholder="The Conquest of Happiness" />
        </label>
      )}
      <label className="field">
        <span>Chapter title</span>
        <input className="input" value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} placeholder="Chapter 1: What makes people unhappy?" />
      </label>

      <label className={`btn primary block file-btn ${busy ? 'disabled' : ''}`}>
        📷 {pages.length ? 'Add more pages' : 'Take or choose photos'}
        <input type="file" accept="image/*" capture="environment" multiple hidden disabled={busy} onChange={(e) => e.target.files?.length && addPhotos(e.target.files)} />
      </label>
      {progress && <p className="small">{progress}</p>}
      {error && <p className="error">{error}</p>}

      {pages.length > 0 && (
        <ul className="pages">
          {pages.map((p, i) => (
            <li key={p.url} className="page-item">
              <img src={p.url} alt={`Page ${i + 1}`} />
              <div className="grow">
                <div className="small">
                  Page {i + 1} · {p.status === 'done' ? `${p.text.split(/\s+/).filter(Boolean).length} words` : p.status}
                  {p.status === 'done' && p.confidence < 70 && <span className="warn"> · unclear photo ({Math.round(p.confidence)}%)</span>}
                </div>
                {p.status === 'done' && (
                  <textarea
                    className="input textarea small-text"
                    value={p.text}
                    aria-label={`Text of page ${i + 1}`}
                    onChange={(e) => setPages((ps) => ps.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                  />
                )}
              </div>
              <button className="icon-btn" aria-label={`Remove page ${i + 1}`} onClick={() => setPages((ps) => ps.filter((_, j) => j !== i))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      {pages.some((p) => p.status === 'done') && (
        <>
          <label className="field row between">
            <span>
              Keep the text so I can read it in the app
              <br />
              <span className="small muted">Off: keep only the word counts and example sentences.</span>
            </span>
            <input type="checkbox" checked={keepText} onChange={(e) => setKeepText(e.target.checked)} />
          </label>
          <button className="btn primary block" disabled={busy} onClick={save}>
            Save chapter ({fullText.split(/\s+/).filter(Boolean).length} words)
          </button>
        </>
      )}
    </Screen>
  );
}
