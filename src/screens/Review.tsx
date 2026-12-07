/** Daily review: word on the front; meaning and the sentence on the back. */
import { useEffect, useState } from 'react';
import { useApp } from '../app/AppContext';
import { href } from '../app/router';
import { speak } from '../app/speech';
import { INTERVAL_DAYS, todaysCards } from '../core/review';
import { Screen } from '../components/Layout';
import { Meaning } from '../components/Meaning';
import { reviewAnswer } from '../db/actions';
import { db, type UserWord } from '../db/schema';

export function Review() {
  const { settings } = useApp();
  // load the day's stack once; answering moves cards out of it
  const [stack, setStack] = useState<UserWord[] | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState({ right: 0, wrong: 0 });

  useEffect(() => {
    (async () => {
      const saved = await db.words.where('saved').equals(1).toArray();
      const cards = saved
        .filter((w) => w.status === 'learning' && w.nextReview !== undefined)
        .map((w) => ({ ...w, box: w.box ?? 1, nextReview: w.nextReview! }));
      setStack(todaysCards(cards, Date.now(), settings.reviewCap));
    })();
  }, [settings.reviewCap]);

  if (!stack) return <Screen title="Review" current="review">Loading…</Screen>;

  const card = stack[0];
  const answer = async (right: boolean) => {
    await reviewAnswer(card.lemma, right);
    setFlipped(false);
    setDone((d) => (right ? { ...d, right: d.right + 1 } : { ...d, wrong: d.wrong + 1 }));
    setStack((s) => s!.slice(1));
  };

  if (!card) {
    const total = done.right + done.wrong;
    return (
      <Screen title="Review" current="review">
        <div className="center-block">
          <p className="big-number">{total ? '✓' : '☕'}</p>
          {total ? (
            <p>
              Done for today: {done.right} right, {done.wrong} to see again tomorrow.
            </p>
          ) : (
            <p>Nothing to review today.</p>
          )}
          <p className="muted small">
            Words come back after {INTERVAL_DAYS.join(', ')} days. Right in the last box = learned.
          </p>
          <a className="btn primary" href={href({ name: 'home' })}>
            Back to reading
          </a>
        </div>
      </Screen>
    );
  }

  return (
    <Screen title="Review" current="review" actions={<span className="muted small">{stack.length} left</span>}>
      <button className="flashcard" onClick={() => setFlipped(true)} aria-live="polite">
        <div className="flash-word">{card.lemma}</div>
        <div className="muted small">box {card.box ?? 1}</div>
        {!flipped && <div className="muted small">Do you remember it? Tap to check.</div>}
        {flipped && (
          <>
            <Meaning lemma={card.lemma} myMeaning={card.myMeaning} maxSenses={2} />
            {card.example && <blockquote className="example">{card.example}</blockquote>}
          </>
        )}
      </button>
      <div className="row gap">
        <button className="btn secondary" onClick={() => speak(card.lemma, { voiceURI: settings.voiceURI, rate: 0.8 })} aria-label="Listen">
          🔊
        </button>
        {flipped && (
          <>
            <button className="btn dont grow" onClick={() => answer(false)}>
              Forgot
            </button>
            <button className="btn know grow" onClick={() => answer(true)}>
              Remembered
            </button>
          </>
        )}
      </div>
    </Screen>
  );
}
