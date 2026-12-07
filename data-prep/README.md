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
.venv/bin/python -I data-prep/extract_wiktionary.py raw                       # -> raw/en-min.jsonl, ur-rev.json, hi-ur.json
.venv/bin/python -I data-prep/build_pack.py raw public/packs/en-ur           # -> the pack
.venv/bin/python -I data-prep/report_coverage.py public/packs/en-ur book.txt # -> Step 2 report
```

## Where Urdu meanings come from (field `q` in dict-NN.json)

| q | Source | Quality |
|---|---|---|
| `w` | English Wiktionary translation table, Urdu row | Best |
| `h` | English→Hindi translation, then that Hindi entry's listed Urdu spelling | Good (same spoken word) |
| `r` | An Urdu Wiktionary entry whose English gloss is this word | OK, sense may be off |
| `b` | Borrowed from a base word (`b` field), e.g. *logically* from *logical* | Approximate; the app shows "from logical" |

## Coverage report (Dec 7, 2026 build)

```
   top N  English     Urdu   direct   via hi  reverse
    1000   100.0%    89.7%    72.0%     8.6%     8.5%
    5000   100.0%    76.9%    48.1%    10.1%    14.9%
   10000   100.0%    62.5%    33.8%     8.5%    15.1%
   20000   100.0%    45.2%    20.3%     6.3%    12.5%

The Problems of Philosophy (Russell): 906 distinct rare lemmas (rank > 3000)
  with Urdu meaning: 62.3% of distinct, 68.8% of occurrences
```

So about 7 in 10 taps on rare words show Urdu; every tap shows English. The app lets the
user type their own Urdu meaning, which is stored with the word and wins over the pack.
