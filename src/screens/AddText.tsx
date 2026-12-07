import { useState } from 'react';
import { useApp } from '../app/AppContext';
import { go } from '../app/router';
import { guessTitle, splitChapters, stripGutenberg, unwrap, type RawChapter } from '../core/chapters';
import { readEpub } from '../core/epub';
import { Screen } from '../components/Layout';
import { addBook, chapterFromText, importWordList } from '../db/actions';
import type { BookSource } from '../db/schema';

/** Paste text, or import a .txt / .epub file. */
export function AddText() {
  const { pack } = useApp();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const save = async (bookTitle: string, source: BookSource, chapters: RawChapter[]) => {
    setBusy(`Counting words in ${chapters.length} ${chapters.length === 1 ? 'part' : 'chapters'}…`);
    await new Promise((r) => setTimeout(r, 30)); // let the message paint
    const prepared = chapters.map((c) => chapterFromText(c.title, c.text, pack));
    const id = await addBook(bookTitle || 'Untitled', source, prepared, pack);
    go({ name: 'book', id });
  };

  const onPaste = async () => {
    setError('');
    const t = text.trim();
    if (t.split(/\s+/).length < 20) {
      setError('Paste at least a paragraph (20 words or more).');
      return;
    }
    // long pasted texts with chapter headings are split; short ones stay one part
    const parts = t.split(/\s+/).length > 6000 ? splitChapters(t) : [{ title: title || 'Text', text: unwrapSoft(t) }];
    await save(title || guessTitle(t), 'paste', parts);
  };

  const onFile = async (f: File) => {
    setError('');
    try {
      if (/\.json$/i.test(f.name)) {
        setBusy('Reading word list…');
        const id = await importWordList(JSON.parse(await f.text()), pack);
        go({ name: 'book', id });
      } else if (/\.epub$/i.test(f.name)) {
        setBusy('Opening EPUB…');
        const book = await readEpub(await f.arrayBuffer());
        if (!book.chapters.length) throw new Error('No readable chapters found in this EPUB.');
        await save(book.title, 'epub', book.chapters);
      } else if (/\.(txt|text|md)$/i.test(f.name) || f.type.startsWith('text/')) {
        setBusy('Reading file…');
        const raw = await f.text();
        const t = stripGutenberg(raw);
        await save(guessTitle(raw) !== 'Untitled' ? guessTitle(raw) : f.name.replace(/\.\w+$/, ''), 'txt', splitChapters(t));
      } else {
        throw new Error('Choose a .txt or .epub file, or a shared word list (.json).');
      }
    } catch (e) {
      setBusy('');
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (busy) {
    return (
      <Screen title="Adding" tabs={false}>
        <div className="center-block">
          <div className="spinner" />
          <p>{busy}</p>
        </div>
      </Screen>
    );
  }

  return (
    <Screen title="Add text" back={{ name: 'home' }} tabs={false}>
      <label className="field">
        <span>Title</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Conquest of Happiness, ch. 1" />
      </label>
      <label className="field">
        <span>Text</span>
        <textarea
          className="input textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste a chapter or an article here"
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn primary block" onClick={onPaste} disabled={!text.trim()}>
        Check this text
      </button>

      <div className="divider">or</div>
      <label className="btn secondary block file-btn">
        📂 Import .txt, .epub or a shared word list
        <input type="file" accept=".txt,.epub,.json,text/plain,application/epub+zip,application/json" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} hidden />
      </label>
      <p className="muted small">
        Books stay on this phone. Free public-domain books: Project Gutenberg (check your country’s copyright rules).
      </p>
    </Screen>
  );
}

/**
 * Pasted text: with blank lines between paragraphs (e.g. from a .txt), join the
 * hard-wrapped lines; without blank lines (e.g. from a web page), each line is a paragraph.
 */
export function unwrapSoft(t: string): string {
  return /\n\s*\n/.test(t) ? unwrap(t) : t.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean).join('\n\n');
}
