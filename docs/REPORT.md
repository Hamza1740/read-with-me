# Morning report: Read With Me, first build (Dec 7, 2026)

## In one paragraph

The idea holds up. I found 9 mistakes and 11 gaps in the plan, fixed them in a revised plan, and then built
**Phases 1 to 4** as an offline web app (PWA) with an English→Urdu language pack. On Russell's *The Problems of
Philosophy*, a reader who knows the 5,000 most common words sees Chapter I at **96.2% (Just right)**. Learning
the 15 suggested prep words takes it to **97.9%**. Every word has an English meaning. Urdu first covered only two
thirds of rare-word taps; after an update (section 4) it covers **99%** on this book. The code is on GitHub and the app is live (section 7).

## 1. Review of the plan

Full write-up: [`REVIEW.md`](REVIEW.md). The most important fixes:

| Problem in the plan | Fix |
|---|---|
| The level test was 210 answers (7–10 min), not 3 min | Adaptive: 6 words per band, stops after two failed bands. **47 answers** in testing |
| wordfreq ranks word forms (*went*, *runs*), not lemmas | Frequency is credited to the base word (*went → go*) |
| "Prep until 95%" gives an empty list at 95% and hundreds of words for hard texts | Target = current + 2 points (at least 95%, at most 98%), **capped at 15 words** |
| Coverage stored on Book/Chapter goes stale | Computed when shown, from stored word counts |
| One English meaning per word, but the risk table promised 2–3 senses | Up to 3 senses, most common first |
| OutSystems ODC is paid | Capacitor only (Phase 5) |
| Live camera marking is too slow on a cheap phone in a web app | Moved to Phase 5 (native, ML Kit). Photo-a-page OCR is in Phase 2 |
| No backup, no licence credits, no guessing formula, weak name rule | All added (JSON backup, About screen, `(hits − false alarms)/(1 − false alarms)`, better name rule) |

Revised plan with pros and cons for every phase: [`PLAN.md`](../PLAN.md).

## 2. What was built

| Phase | Built | Status |
|---|---|---|
| Data (steps 1–2) | 50,000 lemmas, ~75,000 word forms, English meanings (WordNet), Urdu meanings (Wiktionary + Hindi bridge), 20-band level-test words, ~15,900 phrases | ✅ |
| 1. MVP | Level test, paste text, live coverage, book prep with flashcards, reader with word popup (Urdu in Nastaliq, right-to-left), *I know this / Save / Ignore*, your own meaning, notebook, read aloud, backup, About | ✅ |
| 2. Books | `.txt` and `.epub` import, chapter splitting, labels per chapter, saved position, **photo-a-page OCR** (offline, Tesseract) | ✅ |
| 3. Practice | Daily review (Leitner: 1, 2, 4, 8, 16 days, max 20 cards), progress screen (known words over time, words/week, lookups per page), auto-known after 5 sessions with undo | ✅ |
| 4. Help modes | Idiom marking (*put up with*), side-by-side reading with a pasted translation, share a book's word list (counts only, never the text) | ✅ |
| 5. Native Android | Not started: needs Capacitor and Android build tools | ⏳ |

Screenshots: [`screenshots/`](screenshots/).

## 3. Testing

- **76 unit tests**, all passing: tokenizer, coverage, level test, prep, review, chapters, EPUB, phrases, database actions.
- **Browser checks** (Playwright, phone-size screen), all passing with no console errors:
  - **Level test:** answering as someone who knows the top 5,000 words gives an estimate of 5,000 after 47 answers.
  - **Russell `.txt`:** 15 chapters. Chapter I is 96.2% (Just right), and prep takes it to 97.9%.
  - **Reading:** tapping words, the notebook, stats and offline reload all work.
  - **OCR:** a page image is read in 2.8 s with 98.1% of words recognised, and the page number is dropped.
  - **EPUB:** imports as 16 chapters.
  - **Review:** a word comes back on day +2 as scheduled.
- **Not tested on a real phone.** All checks used a desktop browser emulating a Pixel 7.

## 4. Data quality (the honest part)

| Top N words | Has English | Has Urdu |
|---|---|---|
| 1,000 | 100% | 95.6% (was 90.6%) |
| 5,000 | 100% | 93.9% (was 76.9%) |
| 10,000 | 100% | 88.8% (was 62.2%) |
| 20,000 | 100% | 65.9% (was 44.9%) |

**Update:** the first build had Urdu for only 65.7% of rare-word taps in Russell's book. Common academic words
had none, because Wiktionary has no Urdu translation for them (*acquaint, deduce, probable, premise, assert,
infer, cease, valid*). I then wrote Urdu meanings for every word in the top 15,000 that lacked one, plus the
book's rare words: **4,067 AI-written meanings** in `data-prep/urdu-ai.tsv`. Rare-word taps in the book now show
Urdu **99.3%** of the time. The app labels these meanings **"AI-written, not checked"**: they give the common
sense of a word and have not been checked by a native speaker. You can type your own Urdu meaning, which always wins.

## 5. Decisions I made without you

- **Web app first, not Android.** It installs from Chrome, costs nothing to run, and the same code can be wrapped later.
- **Meanings in both languages:** English first, Urdu under it. Switchable in Settings.
- **WordNet 3.0 instead of Open English WordNet.** The OEWN download host was blocked here. Swapping later only changes the data script.
- **lemminflect instead of spaCy.** It is better at single words without a sentence.
- **Hindi bridge for Urdu.** Many English words have a Hindi translation whose Wiktionary entry lists the Urdu spelling of the same spoken word. This added about 9–10 points of Urdu coverage.
- **Test book:** *The Problems of Philosophy* instead of *The Conquest of Happiness*. Conquest (1930) is not on Project Gutenberg in the US. Import your own copy (txt/epub or photos) to see its numbers.
- **Idioms only:** only idioms are marked in the reader, to avoid false alarms. Ordinary phrases still show their meaning when tapped.
- **Update banner:** a new version shows a banner instead of reloading the page while you read.

## 6. Known limitations

1. About 4,000 Urdu meanings are **AI-written** and not yet checked by a native speaker (see section 4).
2. Some idioms are marked where the text uses the words literally. You can turn idiom marking off in Settings.
3. The first visit downloads about **11 MB** (about 4 MB compressed). The OCR data downloads only on first scan.
4. Coverage counts lemmas, not word families, so labels are about 1–2 points stricter than Nation's figures.
5. Step 0 (try LingQ for a week) is yours to do.

## 7. GitHub and the live app

- Code: https://github.com/Hamza1740/read-with-me
- App: **https://hamza1740.github.io/read-with-me/** (open in Chrome on your phone, then "Add to Home screen")
- Every push to `main` runs the tests, builds the app and publishes it to the `gh-pages` branch, which
  GitHub Pages serves. Nothing else needs setting up.
- **Android app:** [ReadWithMe.apk](https://github.com/Hamza1740/read-with-me/raw/downloads/ReadWithMe.apk), rebuilt on
  every push. Updates install over the old version and keep your data.
- **iPhone:** an unsigned `.ipa` is built too, but Apple only installs signed apps: sideload it with your Apple ID
  (Sideloadly/AltStore, re-sign every 7 days), or use the web app from Safari (*Share → Add to Home Screen*).
  A proper iPhone install needs an Apple Developer account ($99/year).

## 8. Suggested next steps

1. Install it on your phone, take the level test, and read one chapter of your Russell book.
2. Fix the top 3 annoyances from that week (build step 11).
3. Correct any AI-written Urdu meanings you spot (edit `data-prep/urdu-ai.tsv`, or use *Add my own meaning* in the app).
4. Rest of Phase 5 (native ML Kit OCR, live camera) only once the reading habit sticks; the Capacitor wrapper is done.
