# Read With Me — App Plan

Dec 6, 2026 · @Hamza

## Goal

Read With Me lets a learner enjoy real books in a language they are
still learning, without translating every word.

**The problem.** When a reader knows less than about 95% of the words on
a page, reading turns into decoding and becomes exhausting. Research on
second-language reading (Paul Nation and colleagues) puts comfortable
reading without help at about 98% known words.

**The core idea.** The app learns which words you know and measures
every text against that. It keeps you near 95–98% known words three
ways: it tells you which texts fit your level, marks only the few rare
words, and gives help in one tap.

**First user.** An Urdu speaker reading English nonfiction, starting
with Bertrand Russell's *The Conquest of Happiness*. Other language
pairs come later.

**Success looks like:**

- A chapter read with no more than about 5 lookups per page

- The known-word count rising week by week

- Reading feels tiring less often

## Principles

The app is free to run, works offline and uses no LLM API.

- **No LLM API.** All help comes from word lists, dictionaries and
  on-device tools.

- **Free to run.** Static hosting, no paid server.

- **Offline after first load.** Built as a PWA; on Android it can
  install like an app.

- **Phone first.** Large text, one-thumb use, works on a cheap Android
  phone.

- **Private.** Reading history and word lists stay on the device.

- **Simple.** Few screens. Use each phase for a week before adding the
  next.

- **Language pack design.** English→Urdu is the first pack, not
  hard-coded, so other pairs can be added later.

**How this differs from existing apps.** Google Translate translates
text but does not know which words you already know, and its Practice
mode is conversation practice, not reading. LingQ is the closest
existing app: it tracks known words, colours new words and shows % new
words per lesson. LingQ is paid (free tier is limited), online and
cloud-based. Read With Me aims to be free, offline, Urdu-first, with a
quick level test so the first book is already marked correctly.

## Features by phase

Phase 1 is the smallest useful app: paste text, see how hard it is for
you, learn the key words first, and get one-tap help on the rest. Phase
2 adds books, including paper books scanned one chapter at a time.

| Phase          | What it adds                                                                                                                                                                                                                | Done when                                                                                                       |
|----------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------|
| 1\. MVP (web)  | Paste text; 3-minute level test; coverage %; **Book prep: "learn these words first" list**; highlight only unknown words; tap a word for simple English + Urdu meaning; "I know this"; word notebook; read aloud            | A pasted Russell chapter shows its coverage %, a prep list of its key words, and each tap updates coverage live |
| 2\. Books      | Import .txt and .epub; **scan a paper chapter with the camera (OCR)**; Book prep per chapter; "easy / just right / hard / too hard" labels; saved reading position                                                          | A whole book (or 15 photographed pages) loads and every chapter shows its label and prep list                   |
| 3\. Practice   | Daily review of notebook words (simple spaced repetition); stats: known words, pages read, taps per page                                                                                                                    | Review takes under 5 minutes a day and stats show a trend                                                       |
| 4\. Help modes | Side-by-side mode for books that come with a prepared translation; live camera view that marks unknown words on a paper page; a phrase list for multi-word phrases ("put up with"); sharing book word lists between readers | Pointing the camera at a page marks its unknown words                                                           |
| 5\. Native app | Android app (Capacitor wrapper or OutSystems ODC); ML Kit on-device text recognition and sentence translation; more language packs                                                                                          | The app installs from an APK and works with no internet                                                         |

## How the level and coverage work

Every word gets a frequency rank; a short test estimates how far up the
ranks you know; reading then corrects the estimate word by word.

1.  **Frequency bands.** Base words (lemmas) are ranked by how common
    they are and grouped into bands of 1,000: band 1 = the 1,000 most
    common words, band 2 = the next 1,000, up to band 20.

2.  **Level test (about 3 minutes).** For each band, show about 10
    sample words. The user taps "Know it", "Not sure" or "Don't know".

    - Mix in about 10 made-up words that look real (for example
      "plonter"). Saying "Know it" to these lowers the score, which is
      how yes/no vocabulary tests catch guessing.

    - A band where 90% or more of the sample is known starts as "known";
      other bands start as "unknown". Words answered in the test keep
      their answers.

3.  **Learning from reading.**

    - Tapping a word sets it to "learning" and adds it to the notebook.

    - "I know this" sets it to "known".

    - A highlighted word seen in 5 or more separate reading sessions
      without a tap is promoted to "known" (the threshold is a setting).

4.  **Coverage %** = known running words ÷ all running words × 100.
    Running words count every occurrence, not unique words. Names,
    numbers and punctuation are left out.

5.  **Difficulty labels.**

| Coverage    | Label      | What the app suggests                |
|-------------|------------|--------------------------------------|
| 98% or more | Easy       | Read freely                          |
| 95–98%      | Just right | Read; tap only when stuck            |
| 90–95%      | Hard       | Turn on listen-along or side-by-side |
| Below 90%   | Too hard   | Try an easier text first             |

6.  **Word forms.** "ran", "runs" and "running" all count as "run". A
    form→lemma lookup table is built once on a laptop during data prep,
    so the phone does no heavy language processing.

7.  **Names.** A capitalised word in the middle of a sentence is treated
    as a name and not highlighted; the user can also tap "Ignore".

## Book prep

Before starting a book or chapter, the app lists the few unknown words
that appear most often in it, so learning about 30 words can move a book
from hard to just right.

1.  **Get the text.** From pasted text, an imported .txt or .epub, or
    photos of a paper chapter read with on-device OCR.

2.  **Count.** Lemmatise every word, drop known words, names and
    numbers, and count how often each unknown lemma appears in this book
    or chapter.

3.  **Rank by impact.** Sort unknown lemmas by count, highest first.
    Words used only once are left out of the list; they are guessed from
    context or tapped while reading.

4.  **Show the payoff.** Walk down the list adding each word's count to
    the known total, and show the result: "Learn these 30 words: 91% →
    95%." Stop the list where coverage reaches 95% (a setting).

5.  **Learn.** Each word shows its Urdu and English meaning plus one
    real sentence from the book. A short flashcard round follows, then
    "Start reading".

6.  **Per chapter by default.** 10–15 words before each chapter instead
    of hundreds up front.

**Paper books.** Photograph the chapter's pages (about 10–15 photos)
before reading it. OCR runs on the phone. The app keeps only the
chapter's word counts and the example sentences it needs, not the full
text, unless the user chooses to keep it for the reader.

**Word lists, not books.** A book's word count list ("zest: 31, envy: 24
…") is small and holds no readable text. Later these lists can be
shared, so the next reader of the same book can prep without scanning
anything.

## Data sources and libraries

Everything the app needs exists as free data or free libraries. Licences
below are from memory, so check each one before a public release. The ML
Kit row was checked against Google's docs.

| Need                    | Source                                                                                                                        | Licence (verify)                   | Notes                                                                                    |
|-------------------------|-------------------------------------------------------------------------------------------------------------------------------|------------------------------------|------------------------------------------------------------------------------------------|
| Word frequency ranks    | wordfreq (Python library)                                                                                                     | Code Apache 2.0; data CC BY-SA 4.0 | Used only in data prep; no longer updated, but fine for ranks                            |
| Simple English meanings | Open English WordNet                                                                                                          | CC BY 4.0                          | Short definitions; trim to the first 1–2 senses                                          |
| English→Urdu meanings   | Wiktionary extracts from kaikki.org                                                                                           | CC BY-SA                           | Coverage of Urdu translations is uneven; measure it                                      |
| Word forms → lemma      | spaCy (Python) during data prep                                                                                               | MIT                                | Output saved as a lookup table                                                           |
| Read aloud              | Browser Web Speech API                                                                                                        | Built in                           | Voice quality depends on the phone                                                       |
| Camera reading (OCR)    | Tesseract.js                                                                                                                  | Apache 2.0                         | Phase 2 (scan chapter); photos of a page, good light needed                              |
| Sentence translation    | [Google ML Kit on-device translation](https://developers.google.com/ml-kit/language/translation/translation-language-support) | Free; attribution rules apply      | Urdu (ur) is supported; native app only; Google says it is meant for casual translations |
| Urdu font               | Noto Nastaliq Urdu                                                                                                            | SIL Open Font Licence              | Needs right-to-left layout                                                               |
| Free books              | Project Gutenberg                                                                                                             | Public domain (per country)        | Good for testing the coverage maths                                                      |

## Tech stack and project structure

It has two parts: Python scripts that build the data once on a laptop,
and a static web app that runs on the phone.

- **Data prep:** Python 3, run once per language pack. It outputs small
  JSON files.

- **App:** Vite + React + TypeScript, built as a PWA (vite-plugin-pwa)
  so it works offline.

- **Storage on the phone:** IndexedDB through Dexie.

- **Tests:** Vitest for the core logic (tokenizer, coverage, level test,
  review scheduling).

- **Hosting:** any free static host, such as GitHub Pages or Netlify.

- **Later, native:** Capacitor to wrap the same web app for Android, or
  a rebuild in OutSystems ODC.

read-with-me/  
PLAN.md \# this plan  
data-prep/ \# Python, run once  
build_frequency.py \# lemma ranks and bands  
build_lemmas.py \# word form -\> lemma table  
build_dictionary.py \# WordNet + Wiktionary -\> en-ur pack  
report_coverage.py \# % of top words that have an Urdu meaning  
raw/ \# downloaded source files (not committed)  
public/packs/en-ur/  
words.json \# lemma, rank, band  
lemmas.json \# form -\> lemma  
dict-00.json ... \# dictionary split into chunks, loaded on demand  
test-words.json \# level-test samples + made-up words  
src/  
core/ \# tokenize.ts, coverage.ts, levelTest.ts, review.ts  
db/ \# schema.ts (Dexie)  
screens/ \# Home, LevelTest, Reader, Notebook, Review, Settings  
components/ \# WordPopup, CoverageBadge  
tests/

## Data model

The language data is read-only JSON; everything about the user lives in
IndexedDB on the phone.

| Entity          | Fields                                                                                                         | Where       |
|-----------------|----------------------------------------------------------------------------------------------------------------|-------------|
| LanguagePack    | id ("en-ur"), sourceLang, targetLang, version                                                                  | Static JSON |
| Word            | lemma, rank, band, partOfSpeech, enMeaning (short), urMeanings\[\]                                             | Static JSON |
| UserWord        | lemma, status (unknown / learning / known / ignored), tapCount, seenSessions, lastSeen, reviewBox, nextReview  | IndexedDB   |
| Book            | id, title, packId, source (paste / file / scan), addedAt, coverage                                             | IndexedDB   |
| Chapter         | bookId, index, title, text (optional for scans), coverage, lastPosition                                        | IndexedDB   |
| ChapterWordList | chapterId, lemma, count, exampleSentence                                                                       | IndexedDB   |
| Settings        | meaningLanguage (English / Urdu / both), fontSize, highlightOn, voice, levelTestDone, prepTarget (default 95%) | IndexedDB   |

## Screens

Seven screens cover phases 1–3; the Reader is the one that matters most.

1.  **Home / Library.** Books and pasted texts, each with its coverage
    label. A large "Paste text" button.

2.  **Level test.** One word at a time with three buttons and a progress
    bar. Ends with "You know about N words".

3.  **Reader.** Large text with only unknown words underlined. A
    coverage badge at the top updates live. A play button reads the page
    aloud.

4.  **Word popup.** The word, a short English meaning, the Urdu meaning
    (right-to-left, Nastaliq font), and buttons for "I know this",
    "Save" and "Listen".

5.  **Notebook.** Saved words with the sentence they came from,
    filterable by book.

6.  **Review.** A short daily card stack: word on the front; meaning and
    example sentence on the back.

7.  **Settings.** Font size, meaning language, highlight on/off, voice,
    "Redo level test".

## Build order

Build Phase 1 in eight steps, each with a check that proves it works
before moving on.

- [ ] **Step 0: Try LingQ for one week** with a few chapters of the
  book. Write down what helps and what is missing; that list shapes
  everything below.

- [ ] **Step 1: English frequency + lemma data.** Check: "went" → "go",
  and rank lookups work for the top 20,000 lemmas.

- [ ] **Step 2: English→Urdu dictionary pack.** Check: a report prints
  how many of the top 10,000 lemmas have an Urdu meaning and an English
  meaning.

- [ ] **Step 3: App shell.** Vite + React + PWA + Dexie. Check: opens on
  the phone with airplane mode on.

- [ ] **Step 4: Tokenizer + coverage.** Check: unit tests pass, and a
  pasted Russell paragraph shows a coverage %.

- [ ] **Step 5: Level test.** Check: finishes in about 3 minutes and
  seeds known words.

- [ ] **Step 6: Book prep.** Check: a pasted chapter gives a ranked word
  list with the "91% → 95%" payoff line and one example sentence per
  word; unit tests cover the ranking.

- [ ] **Step 7: Reader + word popup + "I know this".** Check: tapping
  updates the coverage badge live, and Urdu shows right-to-left.

- [ ] **Step 8: Notebook + read aloud.** Check: saved words keep their
  sentence; play reads the page.

- [ ] **Step 9: Use it for one week** on *The Conquest of Happiness*:
  prep each chapter, then read it. List what annoys you, fix the top
  three, then start Phase 2 (with chapter scanning first).

## Risks and open questions

The biggest risk is thin Urdu dictionary data; Step 2 measures it before
any app code is written.

| Risk                                               | Effect                                  | Plan                                                                                     |
|----------------------------------------------------|-----------------------------------------|------------------------------------------------------------------------------------------|
| Urdu meanings missing for many words               | Popups show only English                | Measure in Step 2; fall back to the English meaning; let the user type their own meaning |
| Wrong sense ("bank" of a river vs money)           | Confusing meaning                       | Show 2–3 senses, most common first, plus the sentence                                    |
| Multi-word phrases ("put up with", "by and large") | Each word looks easy, the phrase is not | Phrase list in Phase 4                                                                   |
| Old, formal words in 1930s books                   | Many words flagged rare                 | Accurate, not a bug; listen-along helps                                                  |
| Names flagged as unknown                           | Noise on the page                       | Capitalised-word rule + "Ignore"                                                         |
| Right-to-left Urdu inside English layout           | Broken display                          | Test on a real Android phone in Step 6                                                   |
| Book copyright                                     | Legal risk if books are shared          | The app only opens books the user already has; it ships none                             |
| ML Kit quality for Urdu                            | Poor sentence translations              | Google says it is for casual use; test before relying on it                              |

**Open questions**

- Web app first, or straight to an Android app?

- Default meaning language: English, Urdu or both?

- Offer Roman Urdu as well as Urdu script?

- Build this at all, or is LingQ good enough? Step 0 answers this.

## Starting in Claude Code

Export this doc as Markdown, save it as PLAN.md in an empty project
folder, then send Claude Code this message:

Read PLAN.md in this folder. It is the full plan for "Read With Me", an
offline reading-helper app (no LLM API) for an Urdu speaker reading
English books.  
  
Work on Phase 1 only, following the Build order section, starting at
Step 1.  
  
Rules:  
- Do one step at a time. After each step, run its check, show me the
result, and wait for my OK.  
- Keep the code simple and well commented; I am an experienced developer
but new to this stack.  
- Language data must stay in language packs (public/packs/en-ur), not
hard-coded.  
- Write unit tests for everything in src/core.  
- If a data source or licence in PLAN.md turns out to be wrong or
unavailable, stop and tell me before choosing a replacement.  
  
Start by proposing the exact data files you will download for Steps 1-2
and how big they are.
