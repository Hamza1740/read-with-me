/**
 * App-wide state: the language pack, settings, and the user's word statuses.
 * Word statuses come from IndexedDB through a live query, so any screen that
 * marks a word updates every coverage badge immediately.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { knownCount, makeIsKnown, type WordStatus } from '../core/knowledge';
import { fetchPack, type Pack } from '../core/pack';
import { db, requestPersistence } from '../db/schema';
import { DEFAULT_SETTINGS, loadSettings, saveSetting, type Settings } from '../db/settings';

export interface AppState {
  pack: Pack;
  settings: Settings;
  setSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => Promise<void>;
  statuses: Map<string, WordStatus>;
  isKnown: (lemma: string) => boolean;
  knownBands: Set<number>;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
}

export const packUrl = (id: string) => `${import.meta.env.BASE_URL}packs/${id}`;

export function AppProvider({ children }: { children: ReactNode }) {
  const [pack, setPack] = useState<Pack | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const s = await loadSettings();
        setSettings(s);
        setPack(await fetchPack(packUrl(s.packId)));
        void requestPersistence();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  const words = useLiveQuery(() => db.words.toArray(), []);
  const statuses = useMemo(() => new Map((words ?? []).map((w) => [w.lemma, w.status])), [words]);

  const setSetting = useCallback(async <K extends keyof Settings>(key: K, value: Settings[K]) => {
    await saveSetting(key, value);
    setSettings((s) => ({ ...(s ?? DEFAULT_SETTINGS), [key]: value }));
  }, []);

  const knownBands = useMemo(() => new Set(settings?.level?.knownBands ?? []), [settings?.level]);
  const isKnown = useMemo(
    () => (pack ? makeIsKnown(pack, knownBands, statuses) : () => false),
    [pack, knownBands, statuses],
  );

  // daily snapshot of the known-word count, for the Progress trend
  useEffect(() => {
    if (!pack || !settings?.level || !words) return;
    const t = setTimeout(() => {
      const day = new Date().toLocaleDateString('en-CA'); // local YYYY-MM-DD
      const n = knownCount(pack, knownBands, statuses);
      const h = settings.knownHistory ?? [];
      const last = h[h.length - 1];
      if (last?.day === day && last.n === n) return;
      const next = last?.day === day ? [...h.slice(0, -1), { day, n }] : [...h, { day, n }].slice(-365);
      void setSetting('knownHistory', next);
    }, 2000);
    return () => clearTimeout(t);
  }, [pack, settings?.level, settings?.knownHistory, words, knownBands, statuses, setSetting]);

  if (error) {
    return (
      <div className="screen center">
        <h1>Could not start</h1>
        <p>{error}</p>
        <p className="muted">If this is the first visit, the app needs the internet once to download its word data.</p>
        <button className="btn" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    );
  }
  if (!pack || !settings || !words) {
    return (
      <div className="screen center">
        <div className="spinner" aria-label="Loading" />
        <p className="muted">Loading word data…</p>
      </div>
    );
  }
  return (
    <Ctx.Provider value={{ pack, settings, setSetting, statuses, isKnown, knownBands }}>{children}</Ctx.Provider>
  );
}
