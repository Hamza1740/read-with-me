/**
 * The Reader. Large text; only unknown words are underlined; a live coverage
 * badge at the top; tap any word for its meaning; read aloud by paragraph.
 *
 * Reading sessions (REVIEW.md B10/B11): a paragraph counts as read when it
 * scrolls off the top of the screen (or the chapter end is reached). When the
 * reader is left or the app goes to the background, the session is saved:
 * words read, taps, position, and a "seen without a tap" for every highlighted
 * word in the paragraphs read (5 such sessions -> known, undo in Notebook).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app/AppContext';
import { href } from '../app/router';
import { speak, stopSpeaking } from '../app/speech';
import { analyze, type Analysis } from '../core/analyze';
import { alignParagraphs } from '../core/chapters';
import { coverage, keyKnown } from '../core/coverage';
import type { PhraseIndex, PhraseMatch } from '../core/phrases';
import { prepList } from '../core/prep';
import { CoverageBadge, formatPct } from '../components/CoverageBadge';
import { WordPopup, type PopupWord } from '../components/WordPopup';
import { endSession, tapWord } from '../db/actions';
import { db, type Chapter } from '../db/schema';

type WordState = 'k' | 'u' | 'l' | 'n'; // known, unknown, learning, name/none

export function Reader({ id }: { id: number }) {
  const chapter = useLiveQuery(() => db.chapters.get(id), [id]);
  if (chapter === undefined) return <div className="screen center">Loading…</div>;
  if (!chapter.text) {
    return (
      <div className="screen center">
        <p>This chapter was scanned as a word list only, so there is no text to read here.</p>
        <a className="btn" href={href({ name: 'book', id: chapter.bookId })}>
          Back
        </a>
      </div>
    );
  }
  return <ReaderView key={id} chapter={chapter as Chapter & { text: string }} />;
}

function ReaderView({ chapter }: { chapter: Chapter & { text: string } }) {
  const { pack, isKnown, statuses, settings, setSetting } = useApp();
  const book = useLiveQuery(() => db.books.get(chapter.bookId), [chapter.bookId]);
  const siblings = useLiveQuery(() => db.chapters.where('bookId').equals(chapter.bookId).sortBy('index'), [chapter.bookId]);
  // analyse once per chapter text (counts in the DB are the same numbers)
  const a: Analysis = useMemo(() => analyze(chapter.text, pack), [chapter.text, pack]);
  const paras = useMemo(() => groupParagraphs(a), [a]);
  const cov = coverage(chapter.counts, isKnown);

  // ---- phrases (Phase 4) ---------------------------------------------------------
  const [phraseIdx, setPhraseIdx] = useState<PhraseIndex | null>(null);
  useEffect(() => {
    let live = true;
    pack.phrases().then((p) => live && setPhraseIdx(p));
    return () => {
      live = false;
    };
  }, [pack]);
  const matches = useMemo(() => (phraseIdx ? phraseIdx.find(a, (n) => pack.lemmasOf(n)) : []), [phraseIdx, a, pack]);
  const phraseAt = useMemo(() => {
    const m = new Map<number, PhraseMatch>();
    for (const x of matches) for (let i = x.start; i <= x.end; i++) m.set(i, x);
    return m;
  }, [matches]);
  /** A phrase is marked when every word in it is known but the phrase itself is not (the blind spot). */
  const flagged = (m: PhraseMatch) => {
    // only idioms are marked: literal phrases ("look at") would be noise; any phrase still shows when tapped
    if (!settings.markPhrases || !phraseIdx?.entries[m.phrase]?.i) return false;
    const st = statuses.get(m.phrase);
    if (st === 'known' || st === 'ignored') return false;
    return m.words.every((ti) => {
      const inf = a.info[ti];
      return !inf || inf.name || inf.keys.every((k) => keyKnown(k, isKnown));
    });
  };
  // ---- side-by-side translation (Phase 4) ----------------------------------------------
  const aligned = useMemo(
    () => (chapter.translation ? alignParagraphs(paras.length, chapter.translation) : []),
    [chapter.translation, paras.length],
  );
  const showTr = settings.sideBySide && aligned.length > 0;
  const [editTr, setEditTr] = useState(false);

  const [popup, setPopup] = useState<PopupWord | null>(null);
  const [speaking, setSpeaking] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const container = useRef<HTMLDivElement>(null);

  // ---- session tracking -------------------------------------------------------
  const session = useRef(newSession());
  // where the chapter opened; kept in a ref because saving a session updates chapter.lastPara,
  // which must not re-run the effects below (that would jump the page back and log empty sessions)
  const openedAt = useRef(chapter.lastPara ?? 0);
  const savedPara = useRef(chapter.lastPara ?? 0);
  const topPara = useRef(chapter.lastPara ?? 0);
  const isKnownRef = useRef(isKnown);
  isKnownRef.current = isKnown;

  const flush = useCallback(async () => {
    const s = session.current;
    session.current = newSession();
    if (s.passed.size === 0 && s.taps === 0 && topPara.current === savedPara.current) return;
    savedPara.current = topPara.current;
    const passedCounts: Record<string, number> = {};
    for (const p of s.passed) {
      for (const ti of paras[p] ?? []) {
        for (const k of a.info[ti]?.keys ?? []) passedCounts[k] = (passedCounts[k] ?? 0) + 1;
      }
    }
    const promoted = await endSession(
      {
        chapterId: chapter.id!,
        bookId: chapter.bookId,
        startedAt: s.startedAt,
        taps: s.taps,
        passedCounts,
        tappedKeys: s.tappedKeys,
        lastPara: topPara.current,
        maxPara: Math.max(topPara.current, ...s.passed),
        paraCount: paras.length,
      },
      isKnownRef.current,
      settings.autoKnownSessions,
    );
    if (promoted.length) setToast(`${promoted.length} word${promoted.length > 1 ? 's' : ''} you kept reading past now count as known.`);
  }, [a, paras, chapter.id, chapter.bookId, settings.autoKnownSessions]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flush);
      void flush();
      stopSpeaking();
    };
  }, [flush]);

  // restore position, then observe paragraphs
  useEffect(() => {
    const root = container.current;
    if (!root) return;
    const start = openedAt.current;
    if (start > 0) root.querySelector(`[data-p="${start}"]`)?.scrollIntoView({ block: 'start' });
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const p = Number((e.target as HTMLElement).dataset.p);
          if (e.target.id === 'chapter-end') {
            if (e.isIntersecting) for (let i = topPara.current; i < paras.length; i++) session.current.passed.add(i);
            continue;
          }
          // scrolled off the top = read
          if (!e.isIntersecting && e.boundingClientRect.bottom < 80) session.current.passed.add(p);
        }
        // top paragraph = first one whose bottom is below the top bar
        const ps = root.querySelectorAll<HTMLElement>('[data-p]');
        for (const el of ps) {
          if (el.getBoundingClientRect().bottom > 80) {
            topPara.current = Number(el.dataset.p);
            break;
          }
        }
      },
      { threshold: [0, 1] },
    );
    root.querySelectorAll('[data-p]').forEach((el) => io.observe(el));
    const end = document.getElementById('chapter-end');
    if (end) io.observe(end);
    return () => io.disconnect();
  }, [paras]);

  // ---- tap handling -------------------------------------------------------------
  const onTap = useCallback(
    (e: React.MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-t]');
      if (!el) return;
      const ti = Number(el.dataset.t);
      const info = a.info[ti];
      const tok = a.tokens[ti];
      if (!info || !tok) return;
      const m = phraseAt.get(ti);
      const phrase = m && statuses.get(m.phrase) !== 'known' ? m.phrase : undefined;
      if ((info.name || info.keys.length === 0) && phrase) {
        setPopup({ surface: tok.text, key: '', phrase, example: sentenceAround(a, ti), bookId: chapter.bookId });
        return;
      }
      if (info.name || info.keys.length === 0) {
        setToast('Treated as a name, so it is not counted.');
        return;
      }
      // contractions: show the first unknown part
      const key = info.keys.find((k) => !keyKnown(k, isKnown)) ?? info.keys[0];
      const example = sentenceAround(a, ti);
      const known = keyKnown(key, isKnown);
      session.current.taps++;
      session.current.tappedKeys.add(key);
      void tapWord(key.split('|')[0], { known, example, bookId: chapter.bookId });
      setPopup({ surface: tok.text, key, phrase, example, bookId: chapter.bookId });
    },
    [a, isKnown, chapter.bookId, phraseAt, statuses],
  );

  // ---- read aloud ----------------------------------------------------------------
  const speakingRef = useRef<number | null>(null);
  const readFrom = useCallback(
    (p: number) => {
      if (p >= paras.length) {
        speakingRef.current = null;
        setSpeaking(null);
        return;
      }
      speakingRef.current = p;
      setSpeaking(p);
      const el = container.current?.querySelector(`[data-p="${p}"]`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const text = paras[p].map((ti) => a.tokens[ti].text).join('');
      void speak(text, {
        voiceURI: settings.voiceURI,
        rate: settings.speechRate,
        // continue with the next paragraph unless the user stopped or jumped
        onEnd: () => speakingRef.current === p && readFromRef.current(p + 1),
        onError: (m) => {
          setToast(`Read aloud stopped: ${m}`);
          speakingRef.current = null;
          setSpeaking(null);
        },
      });
    },
    [paras, a, settings.voiceURI, settings.speechRate],
  );
  const readFromRef = useRef(readFrom);
  readFromRef.current = readFrom;
  const toggleSpeech = () => {
    if (speaking !== null) {
      speakingRef.current = null;
      stopSpeaking();
      setSpeaking(null);
    } else readFrom(topPara.current);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const idx = siblings?.findIndex((c) => c.id === chapter.id) ?? -1;
  const next = idx >= 0 ? siblings?.[idx + 1] : undefined;
  const prev = idx > 0 ? siblings?.[idx - 1] : undefined;
  const nextPrep = next ? prepList(next.counts, isKnown, settings.prep, (l) => pack.rank(l)) : null;

  const stateOf = (keys: string[], name: boolean): WordState => {
    if (name || keys.length === 0) return 'n';
    if (keys.every((k) => keyKnown(k, isKnown))) return 'k';
    const learning = keys.some((k) => k.split('|').some((l) => statuses.get(l) === 'learning'));
    return learning ? 'l' : 'u';
  };

  return (
    <div className="screen reader" style={{ ['--reader-font' as string]: `${settings.fontSize}px` }}>
      <header className="topbar reader-bar">
        <a className="icon-btn" href={href({ name: 'book', id: chapter.bookId })} aria-label="Back to book">
          ←
        </a>
        <div className="title reader-title">
          <div className="small muted ellipsis">{book?.title}</div>
          <div className="ellipsis">{chapter.title}</div>
        </div>
        <CoverageBadge cov={cov} compact />
        <button className="icon-btn" onClick={toggleSpeech} aria-label={speaking !== null ? 'Stop reading aloud' : 'Read aloud'}>
          {speaking !== null ? '⏸' : '▶'}
        </button>
        <details className="menu">
          <summary aria-label="Reading options">Aa</summary>
          <div className="menu-list">
            <div className="row between">
              <button onClick={() => setSetting('fontSize', Math.max(14, settings.fontSize - 2))}>A−</button>
              <span>{settings.fontSize}px</span>
              <button onClick={() => setSetting('fontSize', Math.min(34, settings.fontSize + 2))}>A+</button>
            </div>
            {chapter.translation && (
              <label className="row between">
                Show translation
                <input type="checkbox" checked={settings.sideBySide} onChange={(e) => setSetting('sideBySide', e.target.checked)} />
              </label>
            )}
            <button
              onClick={(e) => {
                (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                setEditTr(true);
              }}
            >{chapter.translation ? 'Edit translation…' : 'Add a translation (side by side)…'}</button>
            <label className="row between">
              Mark idioms
              <input type="checkbox" checked={settings.markPhrases} onChange={(e) => setSetting('markPhrases', e.target.checked)} />
            </label>
            <label className="row between">
              Underline new words
              <input type="checkbox" checked={settings.highlight} onChange={(e) => setSetting('highlight', e.target.checked)} />
            </label>
          </div>
        </details>
      </header>

      <div ref={container} className={`reader-text ${settings.highlight ? 'hl' : ''}`} onClick={onTap} lang="en">
        {paras.map((tis, p) => (
          <ParagraphWithTranslation key={p} translation={showTr ? aligned[p] : undefined}>
          <Paragraph
            p={p}
            tis={tis}
            a={a}
            speaking={speaking === p}
            sig={tis
              .map((ti) => {
                if (!a.info[ti]) return '';
                const st = stateOf(a.info[ti]!.keys, a.info[ti]!.name);
                const m = phraseAt.get(ti);
                // upper case = part of a marked phrase
                return m && flagged(m) ? st.toUpperCase() : st;
              })
              .join('')}
          />
          </ParagraphWithTranslation>
        ))}
        <div id="chapter-end" className="chapter-end">
          <p className="muted">End of “{chapter.title}”</p>
          {next ? (
            <div className="card">
              <div className="muted small">Next</div>
              <div className="item-title">{next.title}</div>
              <div className="row gap">
                {nextPrep && nextPrep.words.length > 0 && (
                  <a className="btn small primary" href={href({ name: 'prep', id: next.id! })}>
                    Prep {nextPrep.words.length} words → {formatPct(nextPrep.after)}
                  </a>
                )}
                {next.text && (
                  <a className="btn small secondary" href={href({ name: 'read', id: next.id! })}>
                    Read next
                  </a>
                )}
              </div>
            </div>
          ) : (
            <a className="btn secondary" href={href({ name: 'book', id: chapter.bookId })}>
              Back to the book
            </a>
          )}
          {prev && (
            <a className="link-btn" href={href({ name: 'read', id: prev.id! })}>
              ← Previous: {prev.title}
            </a>
          )}
        </div>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {popup && <WordPopup word={popup} onClose={() => setPopup(null)} />}
      {editTr && <TranslationSheet chapter={chapter} onClose={() => setEditTr(false)} />}
    </div>
  );
}

function ParagraphWithTranslation({ translation, children }: { translation?: string; children: React.ReactNode }) {
  if (!translation) return <>{children}</>;
  return (
    <div className="pair">
      {children}
      <div className="translation urdu-auto" dir="auto" lang="ur">
        {translation}
      </div>
    </div>
  );
}

/** Paste or edit a translation of this chapter (e.g. an Urdu edition the reader owns). */
function TranslationSheet({ chapter, onClose }: { chapter: Chapter; onClose: () => void }) {
  const [text, setText] = useState(chapter.translation ?? '');
  const save = async (value: string | undefined) => {
    await db.chapters.update(chapter.id!, { translation: value });
    onClose();
  };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Translation" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="sheet-word">Translation</div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="small muted">
          Paste a translation of “{chapter.title}”. Keep a blank line between paragraphs; each one is shown under the matching
          English paragraph.
        </p>
        <textarea className="input textarea urdu-auto" dir="auto" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row gap">
          <button className="btn primary grow" onClick={() => save(text.trim() || undefined)}>
            Save
          </button>
          {chapter.translation && (
            <button className="btn ghost" onClick={() => save(undefined)}>
              Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** One paragraph; re-renders only when the states of its words change (sig). */
const Paragraph = memo(
  function Paragraph({ p, tis, a, speaking, sig }: { p: number; tis: number[]; a: Analysis; speaking: boolean; sig: string }) {
    let wi = 0;
    return (
      <p data-p={p} className={speaking ? 'speaking' : undefined}>
        {tis.map((ti) => {
          const t = a.tokens[ti];
          if (t.kind !== 'word') return t.text;
          const st = sig[wi++];
          const lower = st.toLowerCase();
          return (
            <span key={ti} data-t={ti} className={`w ${lower}${st !== lower ? ' ph' : ''}`}>
              {t.text}
            </span>
          );
        })}
      </p>
    );
  },
  (x, y) => x.sig === y.sig && x.speaking === y.speaking && x.a === y.a,
);

function newSession() {
  return { startedAt: Date.now(), taps: 0, tappedKeys: new Set<string>(), passed: new Set<number>() };
}

/** Token indices grouped by paragraph, with the blank-line separators dropped. */
export function groupParagraphs(a: Analysis): number[][] {
  const out: number[][] = [];
  a.tokens.forEach((t, i) => {
    if (t.kind === 'space' && /\n\s*\n/.test(t.text)) return;
    (out[t.para] ??= []).push(i);
  });
  return out.filter((p) => p && p.some((i) => a.tokens[i].kind !== 'space'));
}

/** The sentence a token is in, for the notebook and the popup. */
export function sentenceAround(a: Analysis, ti: number): string {
  let s = ti;
  while (s > 0 && !a.tokens[s].sentenceStart && a.tokens[s - 1].para === a.tokens[ti].para) s--;
  let e = ti;
  while (e < a.tokens.length - 1 && a.tokens[e + 1].para === a.tokens[ti].para && !a.tokens[e + 1].sentenceStart) e++;
  const text = a.tokens
    .slice(s, e + 1)
    .map((t) => t.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > 300 ? text.slice(0, 297) + '…' : text;
}
