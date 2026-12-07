// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readEpub } from '../src/core/epub';

describe('epub import', () => {
  it('reads title and chapters from a Gutenberg EPUB', async () => {
    const data = readFileSync(join(__dirname, 'fixtures', 'pg5827.epub'));
    const book = await readEpub(new Uint8Array(data));
    expect(book.title).toMatch(/Problems of Philosophy/);
    expect(book.chapters.length).toBeGreaterThanOrEqual(1);
    const all = book.chapters.map((c) => c.text).join('\n');
    expect(all).toMatch(/Is there any knowledge in the world which is so\s+certain/);
    expect(book.chapters.some((c) => /World of Universals/i.test(c.title))).toBe(true);
    expect(book.chapters.length).toBeGreaterThanOrEqual(15);
  });
});
