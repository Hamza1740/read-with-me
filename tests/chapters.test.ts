import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { guessTitle, splitChapters, stripGutenberg, unwrap } from '../src/core/chapters';

const raw = readFileSync(join(__dirname, 'fixtures', 'pg5827.txt'), 'utf-8');

describe('plain text books', () => {
  it('unwraps hard-wrapped lines and joins hyphenated breaks', () => {
    expect(unwrap('one two\nthree happi-\nness\n\n\nnext para\r\n')).toBe('one two three happiness\n\nnext para');
  });
  it('strips the Gutenberg header and footer', () => {
    const t = stripGutenberg(raw);
    expect(t).not.toMatch(/START OF THE PROJECT GUTENBERG/);
    expect(t).not.toMatch(/END OF THE PROJECT GUTENBERG/);
  });
  it('guesses the title', () => expect(guessTitle(raw)).toBe('The Problems of Philosophy'));
  it('splits Russell into its 15 chapters', () => {
    const ch = splitChapters(stripGutenberg(raw));
    const titles = ch.map((c) => c.title);
    expect(titles.some((t) => /Appearance and Reality/i.test(t))).toBe(true);
    expect(titles.some((t) => /Value of Philosophy/i.test(t))).toBe(true);
    expect(ch.length).toBeGreaterThanOrEqual(15);
    expect(ch.length).toBeLessThanOrEqual(17);
  });
  it('falls back to fixed-size parts without headings', () => {
    const text = Array.from({ length: 50 }, () => 'word '.repeat(200)).join('\n\n');
    const ch = splitChapters(text, 4000);
    expect(ch.length).toBe(3);
    expect(ch[0].title).toBe('Part 1');
  });
});

import { alignParagraphs } from '../src/core/chapters';

describe('side-by-side alignment', () => {
  it('matches paragraphs 1-to-1 when counts agree', () => {
    expect(alignParagraphs(3, 'الف\n\nب\n\nج')).toEqual(['الف', 'ب', 'ج']);
  });
  it('spreads a shorter translation proportionally, never losing text', () => {
    const out = alignParagraphs(6, 'a\n\nb\n\nc');
    expect(out.filter(Boolean)).toEqual(['a', 'b', 'c']);
    expect(out[0]).toBe('a');
  });
  it('merges extra translated paragraphs into the nearest source paragraph', () => {
    const out = alignParagraphs(2, 'a\n\nb\n\nc\n\nd');
    expect(out.join('|')).toBe('a\n\nb|c\n\nd');
  });
  it('empty translation gives nothing', () => expect(alignParagraphs(2, '  ')).toEqual([undefined, undefined]));
});

describe('chapter titles', () => {
  it('keeps "The" capitalised after a chapter number', () => {
    const body = Array(200).fill('word').join(' ');
    const text = `CHAPTER I. THE APPEARANCE OF REALITY\n\n${body}\n\nCHAPTER II. THE EXISTENCE OF MATTER\n\n${body}`;
    const ch = splitChapters(text);
    expect(ch.map((c) => c.title)).toEqual(['Chapter I. The Appearance of Reality', 'Chapter II. The Existence of Matter']);
  });
});
