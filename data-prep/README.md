# Data prep (run once per language pack, on a laptop)

Builds `public/packs/en-ur/`. Takes ~1 minute after downloads.

```bash
python3 -m venv .venv && .venv/bin/pip install -r data-prep/requirements.txt
mkdir -p raw && cd raw
curl -O https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl   # 3.4 GB
curl -O https://kaikki.org/dictionary/Urdu/kaikki.org-dictionary-Urdu.jsonl         # 39 MB
curl -O https://kaikki.org/dictionary/Hindi/kaikki.org-dictionary-Hindi.jsonl       # 168 MB
mv kaikki.org-dictionary-English.jsonl en.jsonl; mv kaikki.org-dictionary-Urdu.jsonl ur.jsonl; mv kaikki.org-dictionary-Hindi.jsonl hi.jsonl
# WordNet 3.0 for NLTK (nltk.download('wordnet') also works where its downloader is allowed)
mkdir -p ~/nltk_data/corpora && curl -L -o ~/nltk_data/corpora/wordnet.zip \
  https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/wordnet.zip && (cd ~/nltk_data/corpora && unzip -o wordnet.zip)
cd ..
.venv/bin/python -I data-prep/extract_wiktionary.py raw                       # -> raw/en-min.jsonl, ur-rev.json, hi-ur.json, en-phrases.jsonl
.venv/bin/python -I data-prep/build_pack.py raw public/packs/en-ur           # -> the pack
.venv/bin/python -I data-prep/report_coverage.py public/packs/en-ur book.txt # -> Step 2 report
```

## Where Urdu meanings come from (field `q` in dict-NN.json)

| q | Source | Quality |
|---|---|---|
| `w` | English Wiktionary translation table, Urdu row | Best |
| `h` | English→Hindi translation, then that Hindi entry's listed Urdu spelling | Good (same spoken word) |
| `r` | An Urdu Wiktionary entry whose English gloss is this word | OK, sense may be off |
| `c` | Written by Claude (AI) in `urdu-ai.tsv`, for frequent words no dictionary covers | Good for common senses; not yet checked by a native speaker. The app shows "AI-written, not checked" |
| `b` | Borrowed from a base word (`b` field), e.g. *logically* from *logical* | Approximate; the app shows "from logical" |

## Coverage report (Dec 7, 2026 build, with `urdu-ai.tsv`)

```
   top N  English     Urdu   direct   via hi  reverse
    1000   100.0%    95.6%    73.4%     8.9%     8.1%
    5000   100.0%    93.9%    48.9%    10.5%    14.3%
   10000   100.0%    88.8%    34.1%     8.7%    14.7%
   20000   100.0%    65.9%    20.4%     6.4%    12.0%

The Problems of Philosophy (Russell): 980 distinct rare lemmas (rank > 3000), 3,372 occurrences
  with Urdu meaning: 98.7% of distinct, 99.3% of occurrences   (65.7% before urdu-ai.tsv)
```

The rest of "Urdu" in the table above (beyond direct / via hi / reverse) is AI-written (`c`) or borrowed
from a base word (`b`). `urdu-ai.tsv` covers every word in the top 15,000 that had no Urdu, plus the rare
words of the Russell test book: 4,067 meanings; names, abbreviations and slang are left blank on purpose.
Every tap shows English. The app lets the
user type their own Urdu meaning, which is stored with the word and wins over the pack.

## Pack contents

- 50,000 lemmas (frequency from wordfreq, credited to the grammatical base via lemminflect), ~75,000 word forms
- English meanings: WordNet 3.0, senses ordered by corpus frequency
- ~15,900 phrases from Wiktionary multi-word entries (~4,100 idioms). Only idioms are marked in the reader,
  and `phrase-no-mark.txt` lists idioms that are too often literal to mark
- Level-test words: 20 frequency bands of 1,000, plus pseudowords (trigram-filtered, not near a real word)
