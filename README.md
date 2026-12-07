# Read With Me

Read real books in a language you are still learning, without translating every word.

Read With Me learns which words you know and measures every text against that, to keep you near
**95–98% known words**: the range where reading stops being decoding. It tells you which texts fit your level,
underlines only the few rare words, and gives help in one tap. The first language pack is **English → Urdu**.

- **Free to run:** a static web app (PWA); no server, no account
- **Offline** after the first visit, and installable on Android from Chrome ("Add to Home screen")
- **Private:** your words and books stay on your phone (with a backup file you control)
- **No AI service:** all help comes from word lists and dictionaries built into the app

## Get the app

- **Web (any phone):** https://hamza1740.github.io/read-with-me/ → *Add to Home screen*
- **Android:** [ReadWithMe.apk](https://github.com/Hamza1740/read-with-me/raw/downloads/ReadWithMe.apk) (allow "Install unknown apps" once)
- **iPhone:** use the web app in Safari (*Share → Add to Home Screen*), or sideload
  [ReadWithMe-unsigned.ipa](https://github.com/Hamza1740/read-with-me/raw/downloads/ReadWithMe-unsigned.ipa) with Sideloadly/AltStore

The Android and iOS apps are the same web app wrapped with Capacitor (`android/`, `ios/`); `.github/workflows/mobile.yml`
builds both on every push.

## Screenshots

| Library | Book | Reader | Word popup | Progress |
|---|---|---|---|---|
| ![](docs/screenshots/01-home.png) | ![](docs/screenshots/04-book.png) | ![](docs/screenshots/07-reader.png) | ![](docs/screenshots/08-word-popup.png) | ![](docs/screenshots/10-progress.png) |

More in [`docs/screenshots/`](docs/screenshots/). Report on the first build: [`docs/REPORT.md`](docs/REPORT.md).

## Features

| | |
|---|---|
| **Level test** | Adaptive yes/no test (~3 min) with made-up words to catch guessing. Estimates how many of the 20,000 most common words you know (the dictionary covers 50,000) |
| **Add texts** | Paste text, import `.txt` / `.epub`, or **photograph paper pages** (on-device OCR, Tesseract.js) |
| **Coverage & labels** | Every chapter shows its % of known words: Easy · Just right · Hard · Too hard |
| **Book prep** | "Learn these 15 words: 91% → 95%": the most frequent unknown words in a chapter, with Urdu + English meanings, a sentence from the book, and a quick card round |
| **Reader** | Large text, unknown words underlined, live coverage badge, tap for meaning (Urdu in Nastaliq, right-to-left), *I know this* / *Save* / *Ignore*, your own meaning, read aloud |
| **Notebook** | Saved words with the sentence they came from; auto-known words can be undone |
| **Review** | Daily Leitner review (1, 2, 4, 8, 16 days), capped at 20 cards |
| **Progress** | Known words over time, words read per week, lookups per page (goal ≤ 5) |
| **Phrases** | Idioms (*put up with*, *by and large*) are marked when you know every word but not the phrase; tap any phrase for its meaning |
| **Side-by-side** | Paste a translation of a chapter and read it paragraph by paragraph under the English |
| **Share a word list** | Send a friend a book's word counts (no text) so they can see its level and prep for it |
| **Backup** | Export/import a JSON file |

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest)
npm run build      # -> dist/, deployable to any static host
```

The repo includes `.github/workflows/deploy.yml`, which tests, builds and publishes to GitHub Pages on every
push to `main`. The site is pushed to the `gh-pages` branch; Pages serves it at https://hamza1740.github.io/read-with-me/.

Browser checks (Playwright): `npm run build && npx vite preview --port 4173 &` then
`node scripts/e2e-check.cjs`, `node scripts/e2e-phase2.cjs`; `node scripts/screenshots.cjs` redraws the screenshots.

## How it works

- `data-prep/` (Python, run once) builds the language pack in `public/packs/en-ur/`: 50,000 lemmas ranked by
  frequency (wordfreq, summed over word forms), a form→lemma table, English meanings (WordNet) and Urdu meanings
  (Wiktionary, direct or via Hindi entries' Urdu spellings, plus ~4,000 AI-written meanings for frequent words no
  dictionary covers, labelled in the app), and ~15,900 phrases. See `data-prep/README.md` for the coverage report.
- `src/core/` holds the logic, all pure TypeScript and unit-tested: tokenizer, name detection, coverage,
  adaptive level test, prep ranking, review scheduling, chapter splitting, EPUB reading.
- `src/db/` is IndexedDB through Dexie: user words, books, chapters, reading sessions, settings.
- `src/screens/` holds the React screens.

Plans: [`PLAN.md`](PLAN.md) (improved plan) · [`docs/REVIEW.md`](docs/REVIEW.md) (review of the original plan) ·
[`docs/PLAN-original.md`](docs/PLAN-original.md).

## Licences

App code: MIT. Language pack: CC BY-SA 4.0 (see `public/packs/en-ur/LICENSE-DATA.md`). Urdu font: Noto Nastaliq
Urdu (OFL). OCR: Tesseract.js (Apache 2.0).
