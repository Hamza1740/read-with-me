/** English senses + Urdu meanings for a lemma, loaded from the pack. */
import { useEffect, useState } from 'react';
import { useApp } from '../app/AppContext';
import type { DictEntry } from '../core/pack';

const Q_NOTE: Record<string, string> = {
  h: 'via Hindi',
  r: 'approximate',
  c: 'AI-written, not checked',
};

export function useEntry(lemma: string | undefined): DictEntry | undefined | null {
  const { pack } = useApp();
  // null = loading, undefined = not in the pack
  const [entry, setEntry] = useState<DictEntry | undefined | null>(null);
  useEffect(() => {
    let live = true;
    setEntry(null);
    if (!lemma) return;
    pack.lookup(lemma).then(
      (e) => live && setEntry(e),
      () => live && setEntry(undefined),
    );
    return () => {
      live = false;
    };
  }, [lemma, pack]);
  return entry;
}

export function Meaning({
  lemma,
  myMeaning,
  maxSenses = 3,
}: {
  lemma: string;
  myMeaning?: string;
  maxSenses?: number;
}) {
  const { settings } = useApp();
  const entry = useEntry(lemma);
  const lang = settings.meaningLanguage;
  if (entry === null) return <div className="muted">Looking up…</div>;
  const showEn = lang !== 'ur' || !entry?.u?.length;
  const showUr = lang !== 'en';
  return (
    <div className="meaning">
      {myMeaning && (
        <div className="my-meaning">
          <span className="tag">My meaning</span> <span dir="auto" className="urdu-auto">{myMeaning}</span>
        </div>
      )}
      {showUr && entry?.u && entry.u.length > 0 && (
        <div className="urdu-block">
          <div className="urdu" dir="rtl" lang="ur">
            {entry.u.map(([u]) => u).join('، ')}
          </div>
          {settings.showRoman && <div className="roman muted">{entry.u.map(([, r]) => r).filter(Boolean).join(', ')}</div>}
          {(entry.q === 'b' || (entry.q && Q_NOTE[entry.q])) && (
            <div className="muted small">{entry.q === 'b' ? `from “${entry.b}”` : Q_NOTE[entry.q!]}</div>
          )}
        </div>
      )}
      {showUr && !entry?.u?.length && !myMeaning && <div className="muted small">No Urdu meaning in the word list yet. You can add your own.</div>}
      {showEn &&
        (entry?.s.length ? (
          <ol className="senses">
            {entry.s.slice(0, maxSenses).map(([pos, en], i) => (
              <li key={i}>
                <span className="pos">{pos}</span> {en}
              </li>
            ))}
          </ol>
        ) : (
          <div className="muted small">This word is rarer than the 50,000 in the word list.</div>
        ))}
    </div>
  );
}
