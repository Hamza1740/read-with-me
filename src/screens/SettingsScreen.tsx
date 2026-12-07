import { useEffect, useState } from 'react';
import { useApp } from '../app/AppContext';
import { href } from '../app/router';
import { getVoices, speak, speechSupported } from '../app/speech';
import { Screen } from '../components/Layout';
import { exportBackup, importBackup } from '../db/actions';

export function SettingsScreen() {
  const { settings, setSetting } = useApp();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    getVoices().then(setVoices);
  }, []);

  const doExport = async () => {
    const data = await exportBackup();
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `read-with-me-backup-${new Date().toLocaleDateString('en-CA')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    await setSetting('lastBackupAt', Date.now());
    setMsg(`Backup saved: ${data.words.length} words, ${data.books.length} books.`);
  };

  const doImport = async (f: File) => {
    if (!confirm('Replace everything on this phone with the backup?')) return;
    try {
      const r = await importBackup(JSON.parse(await f.text()));
      setMsg(`Restored ${r.words} words and ${r.books} books. Reloading…`);
      setTimeout(() => location.reload(), 1200);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const daysSinceBackup = settings.lastBackupAt ? Math.floor((Date.now() - settings.lastBackupAt) / 864e5) : null;

  return (
    <Screen title="Settings" current="settings">
      <h2 className="section">Reading</h2>
      <label className="field row between">
        <span>Text size</span>
        <span className="row gap-s">
          <button className="btn small secondary" onClick={() => setSetting('fontSize', Math.max(14, settings.fontSize - 2))}>
            A−
          </button>
          <span>{settings.fontSize}px</span>
          <button className="btn small secondary" onClick={() => setSetting('fontSize', Math.min(34, settings.fontSize + 2))}>
            A+
          </button>
        </span>
      </label>
      <p style={{ fontSize: settings.fontSize }} className="preview-text">
        A man without <u>zest</u> is a man without happiness.
      </p>
      <label className="field row between">
        <span>Underline new words</span>
        <input type="checkbox" checked={settings.highlight} onChange={(e) => setSetting('highlight', e.target.checked)} />
      </label>
      <label className="field row between">
        <span>
          Mark idioms
          <br />
          <span className="small muted">Phrases like “put up with” whose words you know but whose meaning is different</span>
        </span>
        <input type="checkbox" checked={settings.markPhrases} onChange={(e) => setSetting('markPhrases', e.target.checked)} />
      </label>
      <label className="field">
        <span>Meanings in</span>
        <select className="input" value={settings.meaningLanguage} onChange={(e) => setSetting('meaningLanguage', e.target.value as never)}>
          <option value="both">Urdu and English</option>
          <option value="ur">Urdu (English if no Urdu)</option>
          <option value="en">English only</option>
        </select>
      </label>
      <label className="field row between">
        <span>Show Roman Urdu under Urdu</span>
        <input type="checkbox" checked={settings.showRoman} onChange={(e) => setSetting('showRoman', e.target.checked)} />
      </label>

      <h2 className="section">Read aloud</h2>
      {!speechSupported() && <p className="warn small">This browser has no speech support.</p>}
      {speechSupported() && (
        <>
          <label className="field">
            <span>Voice</span>
            <select className="input" value={settings.voiceURI} onChange={(e) => setSetting('voiceURI', e.target.value)}>
              <option value="">Default</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang}){v.localService ? ' · offline' : ' · needs internet'}
                </option>
              ))}
            </select>
          </label>
          {voices.length > 0 && !voices.some((v) => v.localService) && (
            <p className="warn small">No offline English voice found. On Android, install one in Settings → Text-to-speech.</p>
          )}
          <label className="field">
            <span>Speed {settings.speechRate.toFixed(2)}×</span>
            <input type="range" min="0.6" max="1.3" step="0.05" value={settings.speechRate} onChange={(e) => setSetting('speechRate', Number(e.target.value))} />
          </label>
          <button
            className="btn small secondary"
            onClick={() => speak('The happy man lives objectively, with free affections and wide interests.', { voiceURI: settings.voiceURI, rate: settings.speechRate })}
          >
            🔊 Test voice
          </button>
        </>
      )}

      <h2 className="section">Word prep</h2>
      <label className="field row between">
        <span>Aim for coverage of</span>
        <select
          className="input"
          value={settings.prep.minTarget}
          onChange={(e) => setSetting('prep', { ...settings.prep, minTarget: Number(e.target.value) })}
        >
          {[93, 94, 95, 96, 97, 98].map((n) => (
            <option key={n} value={n}>
              {n}%
            </option>
          ))}
        </select>
      </label>
      <label className="field row between">
        <span>Most words per chapter</span>
        <select
          className="input"
          value={settings.prep.maxWords}
          onChange={(e) => setSetting('prep', { ...settings.prep, maxWords: Number(e.target.value) })}
        >
          {[5, 10, 15, 20, 30, 50].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label className="field row between">
        <span>Mark a word known after reading past it</span>
        <select className="input" value={settings.autoKnownSessions} onChange={(e) => setSetting('autoKnownSessions', Number(e.target.value))}>
          <option value={0}>Never</option>
          {[3, 5, 8, 12].map((n) => (
            <option key={n} value={n}>
              {n} times
            </option>
          ))}
        </select>
      </label>

      <h2 className="section">Your level</h2>
      <a className="btn secondary block" href={href({ name: 'test' })}>
        {settings.level ? 'Redo the level test' : 'Take the level test'}
      </a>

      <h2 className="section">Backup</h2>
      <p className="small muted">
        Everything is stored only on this phone. Save a backup file now and then (for example to Google Drive), so a new phone
        or a cleared browser doesn’t lose your words.
        {daysSinceBackup !== null && <> Last backup: {daysSinceBackup === 0 ? 'today' : `${daysSinceBackup} days ago`}.</>}
      </p>
      <div className="row gap">
        <button className="btn secondary grow" onClick={doExport}>
          ⬇ Save backup
        </button>
        <label className="btn secondary grow file-btn">
          ⬆ Restore
          <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </label>
      </div>
      {msg && <p className="small">{msg}</p>}

      <h2 className="section">About</h2>
      <a className="btn ghost block" href={href({ name: 'about' })}>
        About Read With Me and data credits
      </a>
    </Screen>
  );
}
