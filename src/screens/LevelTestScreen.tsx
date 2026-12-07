import { useEffect, useMemo, useState } from 'react';
import { packUrl, useApp } from '../app/AppContext';
import { go, href } from '../app/router';
import { LevelTest, type Answer, type LevelResult } from '../core/levelTest';
import { fetchTestWords, type TestWords } from '../core/pack';
import { Screen } from '../components/Layout';
import { applyLevelResult } from '../db/actions';

export function LevelTestScreen() {
  const { pack, settings, setSetting } = useApp();
  const [words, setWords] = useState<TestWords | null>(null);
  const [error, setError] = useState('');
  const [started, setStarted] = useState(false);
  const [, force] = useState(0);
  const [result, setResult] = useState<LevelResult | null>(null);

  useEffect(() => {
    fetchTestWords(packUrl(pack.meta.id)).then(setWords, (e) => setError(String(e)));
  }, [pack]);

  const test = useMemo(() => (words ? new LevelTest(words.bands, words.fake) : null), [words]);

  const answer = async (a: Answer) => {
    if (!test) return;
    test.answer(a);
    if (test.done) {
      const r = test.result(settings.knownBandRate);
      const info = await applyLevelResult(r, pack);
      await setSetting('level', info);
      setResult(r);
    }
    force((x) => x + 1);
  };

  // keyboard: 1/2/3 or y/?/n, backspace = undo (handy on desktop)
  useEffect(() => {
    if (!started || result) return;
    const onKey = (e: KeyboardEvent) => {
      const m: Record<string, Answer> = { '1': 'know', y: 'know', '2': 'unsure', '?': 'unsure', '3': 'dont', n: 'dont' };
      if (m[e.key]) void answer(m[e.key]);
      if (e.key === 'Backspace') {
        test?.undo();
        force((x) => x + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (error) return <Screen title="Level test" back={{ name: 'home' }}>{error}</Screen>;
  if (!test) return <Screen title="Level test" back={{ name: 'home' }}>Loading…</Screen>;

  if (result) {
    return (
      <Screen title="Your level" back={{ name: 'home' }} tabs={false}>
        <div className="center-block">
          <p className="muted">You know about</p>
          <p className="big-number">{result.estimate.toLocaleString()}</p>
          <p className="muted">English words (of the 20,000 most common)</p>
        </div>
        <BandChart rates={result.bandRates} known={result.knownBands} />
        {result.falseAlarm > 0.25 && (
          <p className="warn">
            You said “Know it” to some made-up words, so the score was lowered. Take the test again and answer “Don’t know”
            when unsure.
          </p>
        )}
        <p className="small muted">
          {result.asked} answers. Words in the dark bands start as known; reading corrects the rest word by word.
        </p>
        <div className="row gap">
          <a className="btn primary grow" href={href({ name: 'add' })}>
            Add something to read
          </a>
          <button className="btn secondary" onClick={() => location.reload()}>
            Retake
          </button>
        </div>
      </Screen>
    );
  }

  if (!started) {
    return (
      <Screen title="Level test" back={{ name: 'home' }} tabs={false}>
        <h2>About 3 minutes</h2>
        <p>You will see one English word at a time, starting easy and getting harder.</p>
        <ul className="bullets">
          <li>
            <b>Know it</b> – you could say what it means.
          </li>
          <li>
            <b>Not sure</b> – it looks familiar.
          </li>
          <li>
            <b>Don’t know</b> – no idea.
          </li>
        </ul>
        <p className="muted small">
          A few words are made up (like “plonter”) to check for guessing. The test stops by itself when the words get too
          hard.
        </p>
        {settings.level && (
          <p className="warn small">Taking it again replaces your level, but keeps every word you have marked while reading.</p>
        )}
        <button className="btn primary block" onClick={() => setStarted(true)}>
          Start
        </button>
      </Screen>
    );
  }

  const item = test.current();
  // the last answer was given and results are being saved
  if (!item) return <Screen title="Level test" tabs={false}>Working out your level…</Screen>;
  const progress = Math.min(1, (test.currentBand - 1) / test.totalBands);
  return (
    <Screen title="Level test" back={{ name: 'home' }} tabs={false} actions={<span className="muted small">{test.asked} done</span>}>
      <div className="progress" aria-label="Progress">
        <div style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="test-word" aria-live="polite">
        {item.word}
      </div>
      <div className="test-buttons">
        <button className="btn know" onClick={() => answer('know')}>
          Know it
        </button>
        <button className="btn unsure" onClick={() => answer('unsure')}>
          Not sure
        </button>
        <button className="btn dont" onClick={() => answer('dont')}>
          Don’t know
        </button>
      </div>
      <button
        className="link-btn"
        disabled={test.asked === 0}
        onClick={() => {
          test.undo();
          force((x) => x + 1);
        }}
      >
        ↶ Undo last answer
      </button>
      <button className="link-btn" onClick={() => go({ name: 'home' })}>
        Stop
      </button>
    </Screen>
  );
}

export function BandChart({ rates, known }: { rates: number[]; known: number[] }) {
  return (
    <div className="bandchart" aria-label="Known share per band of 1,000 words">
      {rates.map((r, i) => (
        <div key={i} className="band-col" title={`Words ${i * 1000 + 1}–${(i + 1) * 1000}: ${Math.round(r * 100)}%`}>
          <div className={`band-bar ${known.includes(i + 1) ? 'known' : ''}`} style={{ height: `${Math.max(2, r * 100)}%` }} />
          <span>{i % 5 === 0 ? `${i + 1}k` : ''}</span>
        </div>
      ))}
    </div>
  );
}
