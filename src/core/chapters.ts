/**
 * Split a plain-text book into chapters, and clean up common text noise.
 */

export interface RawChapter {
  title: string;
  text: string;
}

/** Remove Project Gutenberg header/footer if present. */
export function stripGutenberg(text: string): string {
  const start = text.search(/\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i);
  if (start >= 0) text = text.slice(text.indexOf('\n', start) + 1);
  const end = text.search(/\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG/i);
  if (end >= 0) text = text.slice(0, end);
  return text;
}

/**
 * Normalise line endings and join hard-wrapped lines into paragraphs.
 * Paragraphs stay separated by a blank line; single newlines inside a paragraph
 * become spaces. Hyphenated line breaks ("happi-\nness") are joined.
 */
export function unwrap(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) =>
      p
        .replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2')
        .replace(/\s*\n\s*/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('\n\n');
}

// "CHAPTER I", "Chapter 12. Title", "PART TWO", or a standalone Roman numeral heading ("IV.")
const HEADING = /^(?:(?:chapter|part|book|section)\s+(?:[0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b[^\n]{0,80}|[IVXLC]{1,7}\.?(?:\s+[^\n]{0,80})?)$/i;

/** Very short lines that are all caps are often headings too (e.g. "THE VALUE OF PHILOSOPHY"). */
function isHeading(p: string): boolean {
  if (p.length > 90) return false;
  if (HEADING.test(p)) return true;
  return p.length >= 4 && p === p.toUpperCase() && /\p{Lu}{3}/u.test(p) && !/[.!?,;]$/.test(p);
}

/**
 * Split into chapters at heading paragraphs. Consecutive heading lines
 * ("CHAPTER I" + "THE APPEARANCE OF REALITY") are merged into one title.
 * Front matter before the first heading becomes a chapter only if it is long.
 * If no headings are found, the text is cut into parts of ~maxWords words.
 */
export function splitChapters(text: string, maxWords = 4000): RawChapter[] {
  const paras = unwrap(text).split('\n\n');
  const chapters: { title: string; paras: string[] }[] = [];
  let cur: { title: string; paras: string[] } | null = null;
  let front: string[] = [];
  for (const p of paras) {
    if (isHeading(p)) {
      if (cur && cur.paras.length === 0) {
        cur.title = `${cur.title} — ${titleCase(p)}`; // merge consecutive heading lines
        continue;
      }
      cur = { title: titleCase(p), paras: [] };
      chapters.push(cur);
    } else if (cur) cur.paras.push(p);
    else front.push(p);
  }
  const words = (ps: string[]) => ps.join(' ').split(/\s+/).length;
  const real = chapters.filter((c) => words(c.paras) >= 150); // drop table-of-contents entries
  if (real.length < 2) return byLength(paras, maxWords);
  const out: RawChapter[] = [];
  if (words(front) >= 300) out.push({ title: 'Opening', text: front.join('\n\n') });
  for (const c of real) out.push({ title: c.title, text: c.paras.join('\n\n') });
  return out;
}

function byLength(paras: string[], maxWords: number): RawChapter[] {
  const out: RawChapter[] = [];
  let buf: string[] = [];
  let n = 0;
  for (const p of paras) {
    buf.push(p);
    n += p.split(/\s+/).length;
    if (n >= maxWords) {
      out.push({ title: `Part ${out.length + 1}`, text: buf.join('\n\n') });
      buf = [];
      n = 0;
    }
  }
  if (buf.length) out.push({ title: out.length ? `Part ${out.length + 1}` : 'Text', text: buf.join('\n\n') });
  return out;
}

function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Of|The|And|In|On|A|An|To|For)\b/g, (m, _w, i, str: string) =>
      // keep the capital at the start and after "Chapter II." / ":" / "—"
      i === 0 || /[.:—-]\s*$/.test(str.slice(0, i)) ? m : m.toLowerCase(),
    )
    .replace(/\b([ivxlc]+)\b/gi, (m) => (/^[ivxlc]+$/i.test(m) && m.length <= 6 ? m.toUpperCase() : m));
}

/** Guess a title from the first lines of a text. */
export function guessTitle(text: string): string {
  const m = text.match(/^\s*Title:\s*(.+)$/m);
  if (m) return m[1].trim();
  const first = text.trim().split('\n')[0]?.trim() ?? '';
  return first.length > 0 && first.length < 80 ? first : 'Untitled';
}

/**
 * Side-by-side reading: which translated paragraph goes with source paragraph i.
 * Same count: 1-to-1. Different counts (a translator merged or split paragraphs):
 * proportional position, which keeps the two texts roughly level on screen.
 */
export function alignParagraphs(sourceCount: number, translation: string): (string | undefined)[] {
  const tr = translation
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n|\n(?=\S)/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (sourceCount === 0 || tr.length === 0) return Array(sourceCount).fill(undefined);
  if (tr.length === sourceCount) return tr;
  const out: (string | undefined)[] = Array(sourceCount).fill(undefined);
  // each translated paragraph is shown under the source paragraph at the same relative position
  tr.forEach((p, j) => {
    const i = Math.min(sourceCount - 1, Math.floor((j / tr.length) * sourceCount));
    out[i] = out[i] ? `${out[i]}\n\n${p}` : p;
  });
  return out;
}
