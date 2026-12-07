# Review of "Read With Me — App Plan" (Dec 6, 2026)

The idea is sound. Nation's coverage findings, a known-word model, book prep ranked by frequency, and offline-first with no LLM all hold together. LingQ is the nearest competitor, and the plan's differences from it (free, offline, Urdu-first, a quick level test so the first book is marked correctly) are real.

Below are the mistakes and gaps I found, each with its fix. The fixes are folded into `PLAN.md`.

## A. Mistakes (things that are wrong as written)

| # | Where | Problem | Fix |
|---|---|---|---|
| A1 | Level test | 20 bands × 10 words + 10 made-up words = **210 answers**. At ~2–3 s each that is 7–10 minutes, not 3. | Make it **adaptive**: test bands 1–20 from easy to hard, 6 words per band, and stop after two bands in a row score under 50%. Most users answer 60–100 words, about 3 minutes. |
| A2 | Frequency bands | wordfreq ranks **surface forms** ("went", "runs"), not lemmas. The plan says lemmas are ranked but gives no way to do it. | Rank a lemma by the **sum of the frequencies of all its forms** (`build_frequency.py` does this after lemmatising). |
| A3 | Word forms | spaCy lemmatises well *in a sentence* but poorly on isolated words, and a context-free table can't resolve "saw" (see/saw), "left" (leave/left) or "found" (find/found). | Use **lemminflect** (built for single-word lookup) plus WordNet. Ambiguous forms map to a list of candidate lemmas. A form counts as known if **any** candidate is known, and it is highlighted only if **all** are unknown. Avoiding false alarms matters more here. |
| A4 | Book prep, step 4 | "Stop the list where coverage reaches 95%." A text already at 95% gets an empty list. Because one-off words are excluded, a hard text may never reach 95%, so the list runs to hundreds of words. That contradicts "10–15 words per chapter". | Target = **max(95%, current + 2 points), capped at 98%**, and **cap the list at 15 words per chapter** (a setting). Show the real payoff even when it falls short of the target. |
| A5 | Build order | It says "eight steps" but lists steps 0–9 (ten). The risk table says RTL is tested in "Step 6", but Urdu popups arrive in Step 7. | Renumbered, with RTL checked in the Reader step. |
| A6 | Native app | "OutSystems ODC" conflicts with "free to run": ODC is a paid low-code platform. | Use Capacitor only. |
| A7 | Data model | `Book.coverage` and `Chapter.coverage` are stored, but coverage changes every time a word becomes known, so stored values go stale. | **Compute coverage when displayed** from the stored word counts (cheap). Store only the counts. |
| A8 | Data model | `Word.enMeaning (short)` is one string, but the risk table promises "2–3 senses, most common first". | `Word.senses: {pos, en}[]` (up to 3), plus `ur: string[]`. |
| A9 | Phase 4 | "Live camera view that marks unknown words" doesn't fit a cheap phone. Tesseract.js takes seconds per frame. | Move it to **Phase 5 (native, ML Kit)**. In Phase 2 the photo-a-page flow works with Tesseract. |

## B. Gaps (missing from the plan)

| # | Gap | Why it matters | Fix |
|---|---|---|---|
| B1 | **No backup.** Everything is in IndexedDB on one phone. | Clearing browser data or losing the phone wipes months of known words. Android can also evict PWA storage. | **Export/Import a JSON backup** (Phase 1) and request `navigator.storage.persist()`. |
| B2 | **Licence obligations.** wordfreq data and Wiktionary are CC BY-SA. | The language pack must carry attribution and stay CC BY-SA. App code can be MIT. | An About/Credits screen, plus `LICENSE-DATA.md` in the pack. |
| B3 | **"Not sure" answers** aren't defined in the scoring. | Ambiguous scoring. | "Not sure" = 0.5 for the band estimate, and the word is seeded as *unknown* (it gets highlighted, which is the safe side). |
| B4 | **Guessing correction** isn't defined, only "lowers the score". | Needs a formula. | Standard yes/no correction: `adjusted = (hits − falseAlarms) / (1 − falseAlarms)` applied to each band's known rate, where falseAlarms = share of made-up words answered "Know it". |
| B5 | **Names rule is weak.** The capitalised-mid-sentence rule misses names at the start of a sentence ("Russell argues…") and gets confused by headings in capitals. | Noise. | A capitalised token counts as a name if (a) it is not in the word list, or (b) in this text it appears capitalised mid-sentence at least as often as lowercase and never in lowercase. Plus "Ignore". |
| B6 | **Contractions, hyphens, possessives** ("don't", "self-respect", "Russell's"). | Tokens counted wrongly. | Tokenizer: strip `'s`, split contractions into known parts, split hyphenated compounds when the whole isn't in the list. |
| B7 | **Read aloud offline.** Android Chrome voices can be network voices. | "Offline" quietly fails. | Prefer `localService` voices, and tell the user if none are installed. |
| B8 | **OCR data size.** Tesseract needs ~4–10 MB of language data. | It must be cached for offline use. | Bundle `eng.traineddata` from npm into the app's assets and pre-cache it on first OCR use. |
| B9 | **Word families vs lemmas.** Nation's 95/98% thresholds use *word families* (happy, happiness, unhappy = one family). Lemma counting reports lower coverage for the same reader. | Labels come out ~1–2 points harsh. | Accept it for now and say so in the UI help. The thresholds are settings. Phase 3 can add derivational links. |
| B10 | **Promotion after 5 sessions** can mark words "known" that the user skipped over. | Silent drift. | Keep it, but show promoted words in the notebook under "Auto-known (undo)". |
| B11 | **Success metric** "≤ 5 lookups per page" needs taps per page tracked. | It can't be measured otherwise. | Log taps per reading session (Phase 1, minimal). |

## C. Judgement calls I made overnight (you said to decide)

- **Open question: web or Android first?** Web PWA first. It installs on Android from Chrome, costs nothing, and Capacitor can wrap the same code later.
- **Open question: default meaning language?** **Both** (English first, Urdu under it in Nastaliq), switchable in Settings.
- **Open question: Roman Urdu?** Not in Phase 1. Wiktionary gives Urdu script, and some entries include a romanisation, which is stored when present and shown in small text.
- **Step 0 (try LingQ for a week)** is a user task, so I can't do it. It runs in parallel and doesn't block the build.
- **English meanings:** Princeton **WordNet 3.0** (via the NLTK data package) instead of Open English WordNet. OEWN's release files are on GitHub Releases, which this build machine couldn't reach. WordNet 3.0's licence is permissive (BSD-style), and its senses are ordered by frequency. Switching to OEWN later only changes `build_dictionary.py`.
- **Lemmatiser:** lemminflect instead of spaCy (see A3).
