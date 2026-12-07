import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useApp } from '../app/AppContext';
import { speak } from '../app/speech';
import { Screen } from '../components/Layout';
import { Meaning } from '../components/Meaning';
import { markNotKnown, removeFromNotebook, setStatus } from '../db/actions';
import { db, type UserWord } from '../db/schema';

type Tab = 'learning' | 'known' | 'auto';

export function Notebook() {
  const { settings } = useApp();
  const [tab, setTab] = useState<Tab>('learning');
  const [bookId, setBookId] = useState<number | 'all'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const books = useLiveQuery(() => db.books.toArray(), []);
  const words = useLiveQuery(async () => {
    let list: UserWord[];
    if (tab === 'auto') list = await db.words.where('status').equals('known').filter((w) => w.source === 'auto').toArray();
    else if (tab === 'known') list = await db.words.where('saved').equals(1).filter((w) => w.status === 'known').toArray();
    else list = await db.words.where('saved').equals(1).filter((w) => w.status === 'learning').toArray();
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  }, [tab]);

  const shown = (words ?? []).filter(
    (w) => (bookId === 'all' || w.bookId === bookId) && (!q || w.lemma.includes(q.toLowerCase().trim())),
  );

  return (
    <Screen title="Notebook" current="notebook">
      <div className="segmented" role="tablist">
        {(
          [
            ['learning', 'Learning'],
            ['known', 'Learned'],
            ['auto', 'Auto-known'],
          ] as const
        ).map(([t, l]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'auto' && (
        <p className="small muted">
          Words you read past in {settings.autoKnownSessions} sessions without tapping. If one is wrong, tap “I don’t know it”.
        </p>
      )}
      <div className="row gap">
        <input className="input grow" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={bookId} onChange={(e) => setBookId(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
          <option value="all">All books</option>
          {books?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title}
            </option>
          ))}
        </select>
      </div>
      <p className="small muted">{shown.length} words</p>
      {shown.length === 0 && (
        <p className="muted">{tab === 'learning' ? 'Words you tap while reading appear here, with the sentence you met them in.' : 'Nothing here yet.'}</p>
      )}
      <ul className="list">
        {shown.map((w) => (
          <li key={w.lemma} className="note-item">
            <button className="note-head" onClick={() => setOpen(open === w.lemma ? null : w.lemma)} aria-expanded={open === w.lemma}>
              <span className="item-title">{w.lemma}</span>
              {w.box && tab === 'learning' && <span className="muted small">box {w.box}</span>}
              <span aria-hidden>{open === w.lemma ? '▾' : '▸'}</span>
            </button>
            {w.example && <div className="example small">{w.example}</div>}
            {open === w.lemma && (
              <div className="note-body">
                <Meaning lemma={w.lemma} myMeaning={w.myMeaning} />
                <div className="row gap">
                  <button className="btn small secondary" onClick={() => speak(w.lemma, { voiceURI: settings.voiceURI, rate: 0.8 })}>
                    🔊 Listen
                  </button>
                  {w.status === 'learning' ? (
                    <button className="btn small secondary" onClick={() => setStatus(w.lemma, 'known')}>
                      I know it now
                    </button>
                  ) : (
                    <button className="btn small secondary" onClick={() => markNotKnown(w.lemma)}>
                      I don’t know it
                    </button>
                  )}
                  {w.saved === 1 && (
                    <button className="btn small ghost" onClick={() => removeFromNotebook(w.lemma)}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Screen>
  );
}
