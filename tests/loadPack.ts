// Load the real en-ur pack from disk for tests.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pack, type PackMeta, type TestWords } from '../src/core/pack';

const dir = join(__dirname, '..', 'public', 'packs', 'en-ur');
const read = <T>(f: string): T => JSON.parse(readFileSync(join(dir, f), 'utf-8'));

let cached: Pack | undefined;
export function loadPack(): Pack {
  cached ??= new Pack(
    read<PackMeta>('meta.json'),
    read<string[]>('words.json'),
    read('lemmas.json'),
    async (i) => read(`dict-${String(i).padStart(2, '0')}.json`),
    async () => read('phrases.json'),
  );
  return cached;
}
export const loadTestWords = () => read<TestWords>('test-words.json');
