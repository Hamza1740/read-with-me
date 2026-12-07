/**
 * On-device text recognition for photographed book pages (Tesseract.js).
 * All files are served from our own origin (public/tesseract) and cached by the
 * service worker after first use, so scanning works offline afterwards.
 */
import type { Worker } from 'tesseract.js';

let workerPromise: Promise<Worker> | null = null;

export interface OcrProgress {
  status: string;
  progress: number; // 0..1
}

async function getWorker(onProgress?: (p: OcrProgress) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM } = await import('tesseract.js');
      // BASE_URL is "./" (relative), so resolve it against the page to get an absolute URL
      const base = new URL(`${import.meta.env.BASE_URL}tesseract`, document.baseURI).href;
      return createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: `${base}/worker.min.js`,
        corePath: `${base}/core`,
        langPath: `${base}/lang`,
        gzip: true,
        // logger is fixed at creation; route through a mutable callback
        logger: (m: { status: string; progress: number }) => progressCb?.({ status: m.status, progress: m.progress }),
      });
    })();
    workerPromise.catch(() => (workerPromise = null));
  }
  progressCb = onProgress;
  return workerPromise;
}
let progressCb: ((p: OcrProgress) => void) | undefined;

/**
 * Downscale a photo before OCR: phone cameras give 12+ MP images that make
 * Tesseract slow on cheap phones; ~1800 px on the long side is plenty for book text.
 */
export async function prepareImage(file: Blob, maxSide = 1800): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d')!;
  ctx.filter = 'grayscale(1) contrast(1.2)';
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

export interface OcrResult {
  text: string;
  confidence: number; // 0..100
}

export async function recognise(file: Blob, onProgress?: (p: OcrProgress) => void): Promise<OcrResult> {
  const worker = await getWorker(onProgress);
  const canvas = await prepareImage(file);
  const { data } = await worker.recognize(canvas);
  return { text: cleanOcrText(data.text), confidence: data.confidence };
}

/**
 * Tidy OCR output: join hyphenated line breaks, join lines inside paragraphs,
 * drop lines that are only page numbers or running heads in capitals.
 */
export function cleanOcrText(t: string): string {
  const lines = t.replace(/\r/g, '').split('\n');
  const kept = lines.filter((l) => !/^\s*\d{1,4}\s*$/.test(l)); // page numbers
  return kept
    .join('\n')
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2')
        .replace(/\s*\n\s*/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim(),
    )
    .filter((p) => p.length > 0)
    .join('\n\n');
}
