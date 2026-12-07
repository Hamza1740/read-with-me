/** User settings with defaults, stored as key/value rows. */
import { DEFAULT_THRESHOLDS, type Thresholds } from '../core/coverage';
import { DEFAULT_PREP, type PrepOptions } from '../core/prep';
import { db } from './schema';

export interface LevelInfo {
  knownBands: number[];
  bandRates: number[];
  estimate: number;
  doneAt: number;
  asked: number;
}

export interface Settings {
  packId: string;
  meaningLanguage: 'both' | 'en' | 'ur';
  fontSize: number; // px
  highlight: boolean;
  /** mark idioms whose words you all know ("put up with") */
  markPhrases: boolean;
  /** show the pasted translation under each paragraph */
  sideBySide: boolean;
  showRoman: boolean;
  voiceURI: string;
  speechRate: number;
  thresholds: Thresholds;
  prep: PrepOptions;
  /** promote a highlighted word to known after this many sessions without a tap */
  autoKnownSessions: number;
  knownBandRate: number;
  level: LevelInfo | null;
  reviewCap: number;
  lastBackupAt: number;
  /** one snapshot of the known-word count per day (for the Progress trend) */
  knownHistory: { day: string; n: number }[];
}

export const DEFAULT_SETTINGS: Settings = {
  packId: 'en-ur',
  meaningLanguage: 'both',
  fontSize: 20,
  highlight: true,
  markPhrases: true,
  sideBySide: true,
  showRoman: true,
  voiceURI: '',
  speechRate: 0.9,
  thresholds: DEFAULT_THRESHOLDS,
  prep: DEFAULT_PREP,
  autoKnownSessions: 5,
  knownBandRate: 0.85,
  level: null,
  reviewCap: 20,
  lastBackupAt: 0,
  knownHistory: [],
};

export async function loadSettings(): Promise<Settings> {
  const rows = await db.settings.toArray();
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in DEFAULT_SETTINGS) s[r.key] = r.value;
  return s as unknown as Settings;
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await db.settings.put({ key, value });
}
