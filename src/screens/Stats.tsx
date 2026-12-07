import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../app/AppContext';
import { href } from '../app/router';
import { knownCount } from '../core/knowledge';
import { weeklyStats } from '../core/stats';
import { Screen } from '../components/Layout';
import { db } from '../db/schema';
import { BandChart } from './LevelTestScreen';

const WORDS_PER_PAGE = 300;

export function Stats() {
  const { pack, knownBands, statuses, settings } = useApp();
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const words = useLiveQuery(() => db.words.toArray(), []);
  const weeks = weeklyStats(sessions ?? [], Date.now(), 8);
  const thisWeek = weeks[weeks.length - 1];
  const maxWords = Math.max(1, ...weeks.map((w) => w.wordsRead));
  const total = knownCount(pack, knownBands, statuses);
  const by = (src: string) => (words ?? []).filter((w) => w.status === 'known' && w.source === src).length;
  const history = settings.knownHistory ?? [];

  return (
    <Screen title="Progress" current="stats">
      <div className="stat-grid">
        <div className="card stat">
          <b>{total.toLocaleString()}</b>
          <span>words known</span>
        </div>
        <div className="card stat">
          <b>{thisWeek.wordsRead.toLocaleString()}</b>
          <span>words read this week</span>
        </div>
        <div className="card stat">
          <b>{thisWeek.tapsPer1000 === null ? '–' : ((thisWeek.tapsPer1000 * WORDS_PER_PAGE) / 1000).toFixed(1)}</b>
          <span>lookups per page (goal ≤ 5)</span>
        </div>
        <div className="card stat">
          <b>{Math.round(thisWeek.minutes)}</b>
          <span>minutes reading this week</span>
        </div>
      </div>

      <h2 className="section">Words read per week</h2>
      <div className="weekchart">
        {weeks.map((w) => (
          <div key={w.weekStart} className="week-col" title={`${w.wordsRead} words, ${w.taps} lookups`}>
            <div className="week-bar" style={{ height: `${(w.wordsRead / maxWords) * 100}%` }} />
            <span>{new Date(w.weekStart).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
          </div>
        ))}
      </div>
      <p className="small muted">
        Lookups per page by week:{' '}
        {weeks
          .filter((w) => w.tapsPer1000 !== null)
          .map((w) => ((w.tapsPer1000! * WORDS_PER_PAGE) / 1000).toFixed(1))
          .join(' → ') || 'no reading yet'}
      </p>

      {history.length > 1 && (
        <>
          <h2 className="section">Known words over time</h2>
          <Sparkline points={history.map((h) => h.n)} />
          <p className="small muted">
            {history[0].day} → {history[history.length - 1].day}: {history[0].n.toLocaleString()} →{' '}
            {history[history.length - 1].n.toLocaleString()}
          </p>
        </>
      )}

      <h2 className="section">Where your known words come from</h2>
      <ul className="kv">
        <li>
          <span>Level test bands</span>
          <b>{(knownBands.size * pack.meta.bandSize).toLocaleString()}</b>
        </li>
        <li>
          <span>“I know this”</span>
          <b>{by('user')}</b>
        </li>
        <li>
          <span>Learned in review</span>
          <b>{by('review')}</b>
        </li>
        <li>
          <span>Auto-known (read past {settings.autoKnownSessions}×)</span>
          <b>{by('auto')}</b>
        </li>
      </ul>

      {settings.level && (
        <>
          <h2 className="section">Level test</h2>
          <BandChart rates={settings.level.bandRates} known={settings.level.knownBands} />
          <p className="small muted">
            {new Date(settings.level.doneAt).toLocaleDateString()} · <a href={href({ name: 'test' })}>Retake</a>
          </p>
        </>
      )}
    </Screen>
  );
}

function Sparkline({ points }: { points: number[] }) {
  const w = 300;
  const h = 60;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1, max - min);
  const d = points
    .map((p, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, points.length - 1)) * w).toFixed(1)},${(h - ((p - min) / span) * (h - 6) - 3).toFixed(1)}`)
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="sparkline" role="img" aria-label="Known words trend">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}
