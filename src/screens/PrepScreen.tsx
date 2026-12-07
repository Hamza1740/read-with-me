/**
 * Book prep for one chapter: "Learn these N words: 91% -> 95%".
 * Step 1: list with meanings and a sentence from the chapter (tick off words you already know).
 * Step 2: quick flashcard round. Step 3: start reading.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useApp } from '../app/AppContext';
import { href } from '../app/router';
import { speak } from '../app/speech';
import { exampleSentences } from '../core/analyze';
import { prepList, type PrepWord } from '../core/prep';
import { formatPct } from '../components/CoverageBadge';
import { Screen } from '../components/Layout';
import { Meaning } from '../components/Meaning';
import { saveWord, setStatus } from '../db/actions';
import { db } from '../db/schema';

export function PrepScreen({ id }: { id: number }) {
  const { isKnown, settings, pack } = useApp();
  const chapter = useLiveQuery(() => db.chapters.get(id), [id]);
  // freeze the list when the screen opens, so ticking "I know it" doesn't reshuffle it
  const [frozen, setFrozen] = useState<{ list: ReturnType<typeof prepList>; examples: Record<string, string> } | null>(null);
  const [stage, setStage] = useState<'list' | 'cards' | 'done'>('list');

  useEffect(() => {
    if (!chapter || frozen) return;
    const list = prepList(chapter.counts, isKnown, settings.prep, (l) => pack.rank(l));
    const wanted = new Set(list.words.map((w) => w.key));
    const examples = chapter.text ? exampleSentences(chapter.text, wanted, pack) : (chapter.examples ?? {});
    setFrozen({ list, examples });
  }, [chapter, frozen, isKnown, settings.prep, pack]);
  const data = frozen;

  if (!chapter || !data) return <Screen title="Prep">Loading…</Screen>;
  const { list, examples } = data;
  const remaining = list.words.filter((w) => !isKnown(w.lemma));

  const startCards = async () => {
    for (const w of remaining) await saveWord(w.lemma, examples[w.key], chapter.bookId, 'prep');
    setStage(remaining.length ? 'cards' : 'done');
  };
  const finish = async () => {
    await db.chapters.update(id, { prepDoneAt: Date.now() });
    setStage('done');
  };

  if (list.words.length === 0) {
    return (
      <Screen title="Prep" back={{ name: 'book', id: chapter.bookId }}>
        <p>No words to prep: every word used twice or more in this chapter is already known.</p>
        {chapter.text && (
          <a className="btn primary block" href={href({ name: 'read', id })}>
            Start reading
          </a>
        )}
      </Screen>
    );
  }

  if (stage === 'cards') return <Flashcards words={remaining} examples={examples} onDone={finish} />;

  if (stage === 'done') {
    return (
      <Screen title="Ready" back={{ name: 'book', id: chapter.bookId }} tabs={false}>
        <div className="center-block">
          <p className="big-number">✓</p>
          <p>
            {remaining.length} words are in your notebook and will be underlined in a lighter colour while you read.
          </p>
        </div>
        {chapter.text ? (
          <a className="btn primary block" href={href({ name: 'read', id })}>
            Start reading
          </a>
        ) : (
          <a className="btn primary block" href={href({ name: 'book', id: chapter.bookId })}>
            Back to the book
          </a>
        )}
      </Screen>
    );
  }

  return (
    <Screen title={`Prep: ${chapter.title}`} back={{ name: 'book', id: chapter.bookId }} tabs={false}>
      <div className="card payoff">
        <div>
          Learn these <b>{list.words.length}</b> words
        </div>
        <div className="payoff-line">
          {formatPct(list.before)} <span aria-hidden>→</span> <b>{formatPct(list.after)}</b>
        </div>
        {!list.reached && <div className="small muted">Target {formatPct(list.target)} needs more words; this is the best short list.</div>}
      </div>
      <p className="small muted">Tap “I know it” for words you already know. The rest go into a quick card round.</p>
      <ul className="list">
        {list.words.map((w) => {
          const known = isKnown(w.lemma);
          return (
            <li key={w.key} className={`prep-item ${known ? 'struck' : ''}`}>
              <div className="row between">
                <div>
                  <span className="item-title">{w.lemma}</span> <span className="muted small">×{w.count}</span>
                </div>
                <div className="row gap-s">
                  <button className="icon-btn" aria-label={`Listen to ${w.lemma}`} onClick={() => speak(w.lemma, { voiceURI: settings.voiceURI, rate: 0.8 })}>
                    🔊
                  </button>
                  {known ? (
                    <button className="btn small ghost" onClick={() => setStatus(w.lemma, 'unknown')}>
                      Undo
                    </button>
                  ) : (
                    <button className="btn small secondary" onClick={() => setStatus(w.lemma, 'known')}>
                      I know it
                    </button>
                  )}
                </div>
              </div>
              {!known && (
                <>
                  <Meaning lemma={w.lemma} maxSenses={2} />
                  {examples[w.key] && <blockquote className="example">{highlight(examples[w.key], w)}</blockquote>}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <button className="btn primary block sticky-bottom" onClick={startCards}>
        {remaining.length ? `Practise ${remaining.length} words` : 'Done'}
      </button>
    </Screen>
  );
}

/** Bold the word inside its example sentence (any form starting with the lemma's first 4 letters). */
function highlight(sentence: string, w: PrepWord) {
  const stem = w.lemma.slice(0, Math.max(3, Math.min(5, w.lemma.length - 1)));
  const re = new RegExp(`\\b(${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*)`, 'i');
  const m = sentence.match(re);
  if (!m || m.index === undefined) return sentence;
  return (
    <>
      {sentence.slice(0, m.index)}
      <b>{m[0]}</b>
      {sentence.slice(m.index + m[0].length)}
    </>
  );
}

function Flashcards({ words, examples, onDone }: { words: PrepWord[]; examples: Record<string, string>; onDone: () => void }) {
  const [queue, setQueue] = useState(words);
  const [flipped, setFlipped] = useState(false);
  const w = queue[0];
  useEffect(() => {
    if (!w) onDone();
  }, [w, onDone]);
  if (!w) return null;
  const next = (again: boolean) => {
    setFlipped(false);
    // "Again" puts the card 3 places back so it comes round soon
    setQueue((q) => (again ? [...q.slice(1, 4), q[0], ...q.slice(4)] : q.slice(1)));
  };
  return (
    <Screen title="Practise" tabs={false} actions={<span className="muted small">{queue.length} left</span>}>
      <button className={`flashcard ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped(true)} aria-live="polite">
        <div className="flash-word">{w.lemma}</div>
        {!flipped && examples[w.key] && <div className="example small">{examples[w.key]}</div>}
        {!flipped && <div className="muted small">Tap to see the meaning</div>}
        {flipped && <Meaning lemma={w.lemma} maxSenses={2} />}
      </button>
      {flipped && (
        <div className="row gap">
          <button className="btn secondary grow" onClick={() => next(true)}>
            Again
          </button>
          <button className="btn primary grow" onClick={() => next(false)}>
            Got it
          </button>
        </div>
      )}
    </Screen>
  );
}
