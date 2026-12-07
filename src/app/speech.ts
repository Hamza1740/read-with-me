/**
 * Read aloud. On the web: the browser's built-in speech (Web Speech API), preferring
 * on-device voices so it works offline (REVIEW.md B7). In the Android/iOS app: the
 * phone's own text-to-speech engine, because Android's WebView has no Web Speech API.
 */
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

export interface Voice {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
}

const native = () => Capacitor.isNativePlatform();

export function speechSupported(): boolean {
  if (native()) return true;
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

let nativeVoices: { voices: Voice[]; index: Map<string, number> } | null = null;

async function loadNativeVoices(lang: string): Promise<Voice[]> {
  if (!nativeVoices) {
    const { voices } = await TextToSpeech.getSupportedVoices().catch(() => ({ voices: [] as SpeechSynthesisVoice[] }));
    const index = new Map<string, number>();
    const list: Voice[] = voices.map((v, i) => {
      index.set(v.voiceURI, i);
      return { voiceURI: v.voiceURI, name: v.name, lang: v.lang, localService: v.localService };
    });
    nativeVoices = { voices: list, index };
  }
  return nativeVoices.voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
}

export function getVoices(lang = 'en'): Promise<Voice[]> {
  if (native()) return loadNativeVoices(lang);
  if (!speechSupported()) return Promise.resolve([]);
  const pick = (): Voice[] =>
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

/** Bumped by every speak/stop, so a stopped native utterance doesn't fire onEnd. */
let nativeTurn = 0;

export async function speak(text: string, opts: SpeakOptions = {}): Promise<void> {
  if (native()) {
    const turn = ++nativeTurn;
    await TextToSpeech.stop().catch(() => {});
    await loadNativeVoices('en');
    const voice = opts.voiceURI ? nativeVoices?.index.get(opts.voiceURI) : undefined;
    try {
      // the web rate scale (0.8–1.1 around 1) matches the plugin's
      await TextToSpeech.speak({ text, lang: 'en-GB', rate: opts.rate ?? 0.9, voice, category: 'playback' });
      if (turn === nativeTurn) opts.onEnd?.();
    } catch (e) {
      if (turn === nativeTurn) opts.onError?.(e instanceof Error ? e.message : String(e));
    }
    return;
  }
  if (!speechSupported()) {
    opts.onError?.('Read aloud is not supported in this browser.');
    return;
  }
  speechSynthesis.cancel();
  const all = speechSynthesis.getVoices();
  const voices = await getVoices();
  const chosen = voices.find((x) => x.voiceURI === opts.voiceURI) ?? voices[0];
  const v = all.find((x) => x.voiceURI === chosen?.voiceURI);
  const u = new SpeechSynthesisUtterance(text);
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
  if (native()) {
    nativeTurn++;
    void TextToSpeech.stop().catch(() => {});
    return;
  }
  if (speechSupported()) speechSynthesis.cancel();
}
