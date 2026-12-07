/**
 * Read aloud with the browser's built-in speech (Web Speech API).
 * Prefers on-device voices so it works offline (REVIEW.md B7).
 */

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getVoices(lang = 'en'): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([]);
  const pick = () =>
    speechSynthesis
      .getVoices()
      .filter((v) => v.lang.toLowerCase().startsWith(lang))
      // offline-capable voices first
      .sort((a, b) => Number(b.localService) - Number(a.localService) || a.name.localeCompare(b.name));
  const now = pick();
  if (now.length) return Promise.resolve(now);
  // voices load asynchronously on Chrome
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(pick()), 1500);
    speechSynthesis.addEventListener(
      'voiceschanged',
      () => {
        clearTimeout(t);
        resolve(pick());
      },
      { once: true },
    );
  });
}

export interface SpeakOptions {
  voiceURI?: string;
  rate?: number;
  onEnd?: () => void;
  onError?: (e: string) => void;
}

export async function speak(text: string, opts: SpeakOptions = {}): Promise<void> {
  if (!speechSupported()) {
    opts.onError?.('Read aloud is not supported in this browser.');
    return;
  }
  speechSynthesis.cancel();
  const voices = await getVoices();
  const u = new SpeechSynthesisUtterance(text);
  const v = voices.find((x) => x.voiceURI === opts.voiceURI) ?? voices[0];
  if (v) u.voice = v;
  u.lang = v?.lang ?? 'en-GB';
  u.rate = opts.rate ?? 0.9;
  u.onend = () => opts.onEnd?.();
  u.onerror = (e) => {
    if (e.error !== 'interrupted' && e.error !== 'canceled') opts.onError?.(e.error);
  };
  speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (speechSupported()) speechSynthesis.cancel();
}
