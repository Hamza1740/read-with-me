# Read With Me: Improved Plan (v2)

This is the original plan (`docs/PLAN-original.md`) with the fixes from `docs/REVIEW.md` applied, and a pros/cons analysis of each phase.

## Goal (unchanged)

Let a learner enjoy real books in a language they are still learning by keeping them near **95–98% known running words**. The app tells them which texts fit, marks only the rare words, and gives one-tap help. The first user is an Urdu speaker reading English nonfiction (Russell, *The Conquest of Happiness*).

## Principles (unchanged, two additions)

No LLM API · free to run (static hosting) · offline after first load (PWA) · phone first · private · simple · language packs.
**Added:** *Backups are the user's*: an export/import file, because private data on one phone is fragile. *Credit the data*: CC BY-SA attribution ships with the pack.

## How level and coverage work (corrected)

1. **Lemma ranks.** Sum the wordfreq frequencies of every form of a lemma, then rank. Bands of 1,000, bands 1–20.
2. **Adaptive level test (~3 min).** Bands go from easy to hard, 6 real words per band, with 1 made-up word mixed into every 2 bands. Stop after 2 consecutive bands under 50%, or after band 20. "Not sure" scores 0.5. Each band's known rate is corrected for guessing: `(h − f) / (1 − f)`, where f = share of made-up words answered "Know it". A band at ≥ 85% (a setting) starts as *known*. Words answered in the test keep their answer.
3. **Learning from reading.** Tap → *learning* + notebook. "I know this" → *known*. A highlighted word seen in ≥ 5 separate sessions without a tap → *known (auto)*, which can be undone.
4. **Coverage** = known running words ÷ countable running words. Names, numbers and punctuation are excluded. "Learning" words count as unknown. "Ignored" words count as known.
5. **Labels:** ≥ 98 Easy · 95–98 Just right · 90–95 Hard · < 90 Too hard (thresholds are settings). The help text notes these are lemma-based and run slightly harsher than Nation's word-family figures.
6. **Word forms:** form → candidate lemmas (precomputed). A form is known if any candidate is known.
7. **Names:** a capitalised word that isn't in the word list, or that this text never writes in lowercase, is treated as a name. The user can also tap "Ignore".

## Book prep (corrected)

Count the unknown lemmas in the chapter → drop names, numbers and one-off words → sort by count → walk the list until the target is reached: **target = max(95%, current + 2), capped at 98%; at most 15 words** (settings). Show "Learn these N words: 91.2% → 94.8%". Each word shows its English and Urdu meanings and one sentence from the text. Then a quick flashcard round → Start reading.

## Phases: pros and cons

### Phase 1: MVP web app
**Adds:** paste text · adaptive level test · live coverage % · book prep · highlight only unknown words · tap for English + Urdu meaning · I know this / Ignore · notebook · read aloud · **JSON backup export/import** · About/credits.

| Pros | Cons / risks | Decision |
|---|---|---|
| Smallest thing that tests the whole idea on the real book | Paste-only is clumsy for a whole book | Accept. Phase 2 fixes it, and a pasted chapter is enough to judge the idea |
| PWA = no app store, free hosting, installs on Android | iOS Safari can evict storage; Web Speech voices vary | Android-first user; `storage.persist()` + backup |
| All logic is pure TypeScript and unit-testable | Data quality (Urdu coverage) is unknown until built | Data is built and measured **first** (Step 1–2 report) |
| No server, no accounts | No sync between devices | Backup file covers moving devices |

### Phase 2: Books
**Adds:** .txt and .epub import, split into chapters · scan a paper chapter with camera photos (Tesseract.js OCR) · per-chapter prep and labels · saved reading position.

| Pros | Cons / risks | Decision |
|---|---|---|
| Real books, real chapters: the core use case | EPUB parsing edge cases (nav, odd HTML) | Use a spine-order parse with JSZip + DOMParser. No heavy epub library |
| OCR makes paper books usable, which is the user's actual situation | Tesseract.js is slow on cheap phones (2–6 s/page); needs ~4 MB of language data | Process photos one at a time with progress, cache the language data, and keep only the counts + sentences unless the user chooses to keep the text |
| Per-chapter labels make "what to read next" obvious | Storage grows with full texts | Store chapter text compressed as plain strings; it is small (a book is ~0.5 MB) |

### Phase 3: Practice
**Adds:** daily review (Leitner boxes 1–5: 1, 2, 4, 8, 16 days) · stats: known words, words read, taps per 1,000 words, weekly trend.

| Pros | Cons / risks | Decision |
|---|---|---|
| Turns lookups into retained vocabulary | Spaced repetition can become a chore | Cap at 20 cards/day, under 5 minutes |
| Stats show the success metrics from the goal | Auto-known promotion inflates the count | Stats split known into "you said" and "auto" |
| Leitner is simple and testable | Less optimal than SM-2/FSRS | Good enough. Swap later behind the `review.ts` interface |

### Phase 4: Help modes
**Adds:** side-by-side parallel text (user supplies the translation) · phrase list ("put up with") · share word lists as files.

| Pros | Cons / risks | Decision |
|---|---|---|
| Phrases fix a real blind spot of word-level coverage | Phrase detection needs a curated list (Wiktionary has multi-word entries) | Build from Wiktionary multi-word English entries that have Urdu translations |
| Word-list sharing needs no server (a file / QR) | Sharing word counts of copyrighted books: the counts aren't readable text, so low risk | Share counts only, never text |
| ~~Live camera~~ | Too slow without native OCR | **Moved to Phase 5** |

### Phase 5: Native Android
**Adds:** Capacitor wrapper · ML Kit on-device OCR + live camera marking · ML Kit sentence translation (Urdu) · more language packs.

| Pros | Cons / risks | Decision |
|---|---|---|
| Fast native OCR, live camera, sentence translation | Needs Android build tooling, Play policies; ML Kit is "casual" quality | Only after Phases 1–3 prove the habit |
| Same web code inside | ~~OutSystems ODC~~ is paid | Capacitor only |

## Data sources (as built)

| Need | Source | Licence |
|---|---|---|
| Frequency | wordfreq 3.x | data CC BY-SA 4.0 |
| Lemmas | lemminflect + Wiktionary forms | MIT / CC BY-SA |
| English meanings | Princeton WordNet 3.0 (NLTK data), with Wiktionary glosses as fallback | WordNet licence (BSD-style) / CC BY-SA |
| Urdu meanings | Wiktionary translations (kaikki.org) + reversed Urdu→English glosses | CC BY-SA |
| Urdu font | Noto Nastaliq Urdu (bundled) | OFL |
| OCR | Tesseract.js + eng data | Apache 2.0 |

**The language pack is CC BY-SA 4.0. The app code is MIT.**

## Tech stack

Python data prep (run once) → `public/packs/en-ur/*.json` · Vite + React + TypeScript · vite-plugin-pwa · Dexie (IndexedDB) · Vitest · GitHub Pages.

## Data model (corrected)

- `Word` (static pack): lemma, rank, band, senses `{pos,en}[]` (≤3), ur `string[]`, urRoman? (optional)
- `UserWord`: lemma, status (unknown/learning/known/ignored), source (test/user/auto), tapCount, seenSessions, lastSeenSession, box, nextReview, addedAt, example?, bookId?
- `Book`: id, title, source (paste/txt/epub/scan), addedAt, lastChapter
- `Chapter`: id, bookId, index, title, text?, counts `Record<lemma, n>` + nameCount/totals, lastPosition
- `Session`: id, chapterId, startedAt, wordsRead, taps
- `Settings` (key-value)

Coverage is **always computed** from `counts` + the current known set, never stored.

## Build order (renumbered)

0. *(User, in parallel)* Try LingQ for a week and note what helps.
1. Frequency + lemma data. Check: went→go; 20,000 ranked lemmas.
2. EN→UR dictionary pack + coverage report. Check: report printed.
3. App shell (PWA, Dexie). Check: works offline.
4. Tokenizer + coverage (unit tests).
5. Adaptive level test (unit tests on scoring).
6. Book prep (unit tests on ranking/target).
7. Reader + popup + I know this. Check: live badge, Urdu RTL in Nastaliq.
8. Notebook + read aloud + backup export/import.
9. Phase 2: txt/epub import, chapters, labels, position, OCR scan.
10. Phase 3: review + stats.
11. Use it for a week on Russell; fix the top 3 annoyances.

**Status (Dec 7, 2026):** steps 1–10 and Phase 4 are built and tested; step 11 and Phase 5 are next. See [`docs/REPORT.md`](docs/REPORT.md).
