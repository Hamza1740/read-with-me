/**
 * Minimal EPUB reader: unzip, read the spine in order, turn each XHTML file
 * into plain text paragraphs. No layout, images or styles: the app only needs text.
 *
 * Works in the browser (DOMParser). Tests pass a parser in.
 */
import JSZip from 'jszip';
import { splitChapters, type RawChapter } from './chapters';

export interface EpubBook {
  title: string;
  chapters: RawChapter[];
}

type ParseXml = (xml: string, type: DOMParserSupportedType) => Document;
const defaultParse: ParseXml = (xml, type) => new DOMParser().parseFromString(xml, type);

const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre', 'tr', 'section', 'article', 'br']);

/** Plain text of an XHTML document, one paragraph per block element. */
export function xhtmlToText(doc: Document): { title: string; text: string } {
  const body = doc.getElementsByTagName('body')[0] ?? doc.documentElement;
  const paras: string[] = [];
  let buf = '';
  const flush = () => {
    const t = buf.replace(/\s+/g, ' ').trim();
    if (t) paras.push(t);
    buf = '';
  };
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      buf += n.nodeValue ?? '';
      return;
    }
    if (n.nodeType !== 1) return;
    const tag = (n as Element).localName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'head') return;
    const block = BLOCK.has(tag);
    if (block) flush();
    for (const c of Array.from(n.childNodes)) walk(c);
    if (block) flush();
  };
  walk(body);
  flush();
  let title = '';
  for (const h of ['h1', 'h2', 'h3']) {
    const el = doc.getElementsByTagName(h)[0];
    if (el?.textContent?.trim()) {
      title = el.textContent.replace(/\s+/g, ' ').trim();
      break;
    }
  }
  return { title, text: paras.join('\n\n') };
}

function resolve(base: string, href: string): string {
  const parts = (base.includes('/') ? base.slice(0, base.lastIndexOf('/') + 1) : '').concat(href.split('#')[0]).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p !== '.' && p !== '') out.push(p);
  }
  return decodeURIComponent(out.join('/'));
}

export async function readEpub(data: ArrayBuffer | Uint8Array, parse: ParseXml = defaultParse): Promise<EpubBook> {
  const zip = await JSZip.loadAsync(data);
  const file = async (path: string) => {
    const f = zip.file(path);
    if (!f) throw new Error(`EPUB is missing ${path}`);
    return f.async('string');
  };
  const container = parse(await file('META-INF/container.xml'), 'application/xml');
  const opfPath = container.getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
  if (!opfPath) throw new Error('Not a valid EPUB (no package file).');
  const opf = parse(await file(opfPath), 'application/xml');
  const title = opf.getElementsByTagName('dc:title')[0]?.textContent?.trim() || 'Untitled';
  const manifest = new Map<string, string>();
  for (const item of Array.from(opf.getElementsByTagName('item'))) {
    manifest.set(item.getAttribute('id') ?? '', item.getAttribute('href') ?? '');
  }
  const chapters: RawChapter[] = [];
  for (const ref of Array.from(opf.getElementsByTagName('itemref'))) {
    if (ref.getAttribute('linear') === 'no') continue;
    const href = manifest.get(ref.getAttribute('idref') ?? '');
    if (!href) continue;
    const path = resolve(opfPath, href);
    const f = zip.file(path);
    if (!f) continue;
    const doc = parse(await f.async('string'), 'application/xhtml+xml');
    const { title: t, text } = xhtmlToText(doc);
    const words = text.split(/\s+/).length;
    if (words < 120) continue; // cover, title page, contents, licence stubs
    // a short licence-only section (Gutenberg's footer); long files that merely start with the header are kept
    if (words < 3000 && /project gutenberg/i.test(text.slice(0, 400)) && /license/i.test(text)) continue;
    if (words > 6000) {
      // some EPUBs (Gutenberg) put many chapters in one file: split at headings
      const parts = splitChapters(text);
      if (parts.length > 1) {
        chapters.push(...parts);
        continue;
      }
    }
    chapters.push({ title: t || `Section ${chapters.length + 1}`, text });
  }
  return { title, chapters };
}
