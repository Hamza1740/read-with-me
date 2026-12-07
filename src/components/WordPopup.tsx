/**
 * Bottom sheet shown when a word is tapped: meanings in English and Urdu,
 * and the few actions a reader needs. Thumb-sized buttons along the bottom.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../app/AppContext';
import { speak } from '../app/speech';
import { keyLemmas } from '../core/analyze';
import { keyKnown } from '../core/coverage';
import { removeFromNotebook, saveWord, setMyMeaning, setStatus } from '../db/actions';
import { db } from '../db/schema';
import { Meaning } from './Meaning';

export interface PopupWord {
  /** the word as written in the text */
  surface: string;
  /** lemma key: candidate lemmas joined by | ('' when only a phrase was tapped, e.g. a name inside it) */
  key: string;
  /** the multi-word phrase the word is part of, if any ("put up with") */
  phrase?: string;
  example?: string;
  bookId?: number;
}

export function WordPopup({ word, onClose }: { word: PopupWord; onClose: () => void }) {
  const { isKnown, settings } = useApp();
  const lemmas = word.key ? keyLemmas(word.key) : [];
  const [lemma, setLemma] = useState(lemmas[0] ?? word.phrase ?? '');
  const user = useLiveQuery(() => (lemma ? db.words.get(lemma) : undefined), [lemma]);
  const phraseUser = useLiveQuery(() => (word.phrase ? db.words.get(word.phrase) : undefined), [word.phrase]);
  const known = word.key ? keyKnown(word.key, isKnown) : true;
  const [editing, setEditing] = useState(false);
  const [mine, setMine] = useState('');
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => setLemma(lemmas[0] ?? word.phrase ?? ''), [word.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setMine(user?.myMeaning ?? ''), [user?.myMeaning]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    sheet.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const act = async (fn: () => Promise<unknown>, close = true) => {
    await fn();
    if (close) onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-label={`Meaning of ${word.surface}`}
        tabIndex={-1}
        ref={sheet}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <div>
            <div className="sheet-word">{lemma}</div>
            {word.surface.toLowerCase() !== lemma && <div className="muted small">from “{word.surface}”</div>}
          </div>
          <button className="icon-btn" aria-label="Listen" onClick={() => speak(lemma, { voiceURI: settings.voiceURI, rate: 0.8 })}>
            🔊
          </button>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>

        {word.phrase && (
          <div className="phrase-card">
            <div className="row between">
              <div>
                <span className="tag">Phrase</span> <b>{word.phrase}</b>
              </div>
              <button className="icon-btn" aria-label="Listen to the phrase" onClick={() => speak(word.phrase!, { voiceURI: settings.voiceURI, rate: 0.8 })}>
                🔊
              </button>
            </div>
            <Meaning lemma={word.phrase} myMeaning={phraseUser?.myMeaning} maxSenses={2} />
            <div className="row gap">
              <button className="btn small primary" onClick={() => act(() => setStatus(word.phrase!, 'known'))}>
                I know this phrase
              </button>
              {phraseUser?.saved ? (
                <span className="muted small">★ Saved</span>
              ) : (
                <button className="btn small secondary" onClick={() => act(() => saveWord(word.phrase!, word.example, word.bookId), false)}>
                  ☆ Save phrase
                </button>
              )}
            </div>
          </div>
        )}

        {lemmas.length > 1 && (
          <div className="chips" aria-label="Possible base words">
            {lemmas.map((l) => (
              <button key={l} className={`chip ${l === lemma ? 'on' : ''}`} onClick={() => setLemma(l)}>
                {l}
              </button>
            ))}
          </div>
        )}

        <div className="sheet-body">
          {word.key && <Meaning lemma={lemma} myMeaning={user?.myMeaning} />}
          {word.example && <blockquote className="example">{word.example}</blockquote>}
          {editing ? (
            <div className="row">
              <input
                className="input urdu-input"
                dir="auto"
                lang="ur"
                autoFocus
                placeholder="Your meaning (Urdu or English)"
                value={mine}
                onChange={(e) => setMine(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && act(() => setMyMeaning(lemma, mine), false).then(() => setEditing(false))}
              />
              <button className="btn small" onClick={() => act(() => setMyMeaning(lemma, mine), false).then(() => setEditing(false))}>
                Save
              </button>
            </div>
          ) : (
            <button className="link-btn" onClick={() => setEditing(true)}>
              ✎ {user?.myMeaning ? 'Edit my meaning' : 'Add my own meaning'}
            </button>
          )}
        </div>

        <div className="sheet-actions">
          {known ? (
            <button className="btn secondary" onClick={() => act(() => saveWord(lemma, word.example, word.bookId))}>
              I don’t know this
            </button>
          ) : (
            <button className="btn primary" onClick={() => act(() => setStatus(lemma, 'known'))}>
              I know this
            </button>
          )}
          {user?.saved ? (
            <button className="btn secondary" onClick={() => act(() => removeFromNotebook(lemma), false)}>
              ★ Saved
            </button>
          ) : (
            <button className="btn secondary" onClick={() => act(() => saveWord(lemma, word.example, word.bookId), false)}>
              ☆ Save
            </button>
          )}
          {!known && (
            <button className="btn ghost" onClick={() => act(() => setStatus(lemma, 'ignored'))} title="Names, foreign words, typos">
              Ignore
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
