"""Step 0 of data prep: shrink the 3.4 GB kaikki.org English Wiktionary dump
into a small intermediate file with only what we need.

Input : raw/en.jsonl  (https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl)
        raw/ur.jsonl  (https://kaikki.org/dictionary/Urdu/kaikki.org-dictionary-Urdu.jsonl)
        raw/hi.jsonl  (https://kaikki.org/dictionary/Hindi/kaikki.org-dictionary-Hindi.jsonl)
Output: raw/en-min.jsonl  one line per (word, pos) with forms, glosses, Urdu translations
        raw/ur-rev.json   English gloss word -> Urdu words (from Urdu entries)

Wiktionary content is CC BY-SA 4.0 (credit: Wiktionary contributors, via kaikki.org / wiktextract).

Run:  python data-prep/extract_wiktionary.py raw/
"""
import json
import re
import sys
from pathlib import Path

WORD_RE = re.compile(r"^[a-z][a-z'-]*$")  # single lowercase English word
SKIP_POS = {"name", "character", "symbol", "prefix", "suffix", "infix", "interfix", "affix", "punct", "abbrev"}
SKIP_SENSE_TAGS = {"obsolete", "archaic", "rare", "dialectal", "nonstandard", "misspelling"}


def clean_gloss(g: str) -> str:
    g = re.sub(r"\s+", " ", g).strip()
    return g[:160]


def extract_en(src: Path, dst: Path) -> None:
    n_in = n_out = 0
    with src.open(encoding="utf-8") as f, dst.open("w", encoding="utf-8") as out:
        for line in f:
            n_in += 1
            # cheap pre-filter before json.loads (the file is huge)
            if '"lang_code": "en"' not in line:
                continue
            e = json.loads(line)
            word = e.get("word", "")
            pos = e.get("pos", "")
            if pos in SKIP_POS or not WORD_RE.match(word):
                continue
            glosses, form_of = [], []
            for s in e.get("senses", []):
                tags = set(s.get("tags", []))
                if s.get("form_of"):
                    form_of += [x["word"] for x in s["form_of"] if "word" in x]
                    continue
                if tags & SKIP_SENSE_TAGS:
                    continue
                for g in s.get("glosses", [])[:1]:
                    glosses.append(clean_gloss(g))
            ur = []
            # translations sit either on the entry or (newer wiktextract) on each sense
            trans = list(e.get("translations", []))
            for s in e.get("senses", []):
                trans += s.get("translations", [])
            hi = []
            for t in trans:
                if t.get("lang_code") == "ur" and t.get("word"):
                    ur.append({"w": t["word"], "r": t.get("roman", ""), "s": t.get("sense", "")[:80]})
                elif t.get("lang_code") == "hi" and t.get("word"):
                    hi.append({"w": t["word"], "r": t.get("roman", ""), "s": t.get("sense", "")[:80]})
            forms = sorted({x["form"] for x in e.get("forms", [])
                            if WORD_RE.match(x.get("form", "")) and not
                            set(x.get("tags", [])) & {"alternative", "obsolete", "archaic", "dialectal", "rare", "table-tags", "inflection-template"}})
            if not (glosses or form_of or ur or hi):
                continue
            out.write(json.dumps({"w": word, "p": pos, "g": glosses[:4], "fo": form_of[:3],
                                  "f": forms, "ur": ur[:8], "hi": hi[:8]}, ensure_ascii=False) + "\n")
            n_out += 1
    print(f"en: read {n_in:,} lines, kept {n_out:,} entries -> {dst}")


def extract_ur_reverse(src: Path, dst: Path) -> None:
    """Urdu-language entries have English glosses ("envy, jealousy").
    Reverse them: if a gloss is a single English word (or a short list of
    words), map that English word to the Urdu headword. Used only as a
    fallback when the English entry has no Urdu translation."""
    rev: dict[str, list] = {}
    with src.open(encoding="utf-8") as f:
        for line in f:
            e = json.loads(line)
            if e.get("pos") in SKIP_POS:
                continue
            ur_word = e.get("word", "")
            roman = next((x["form"] for x in e.get("forms", []) if "romanization" in x.get("tags", [])), "")
            for s in e.get("senses", [])[:3]:
                if s.get("form_of") or set(s.get("tags", [])) & SKIP_SENSE_TAGS:
                    continue
                for g in s.get("glosses", [])[:1]:
                    g = re.sub(r"\(.*?\)", "", g).strip().lower()
                    parts = [p.strip() for p in re.split(r"[;,]", g)]
                    for p in parts[:4]:
                        p = re.sub(r"^(to|a|an|the) ", "", p)
                        if WORD_RE.match(p):
                            lst = rev.setdefault(p, [])
                            if ur_word not in [x["w"] for x in lst] and len(lst) < 6:
                                lst.append({"w": ur_word, "r": roman})
    dst.write_text(json.dumps(rev, ensure_ascii=False), encoding="utf-8")
    print(f"ur: {len(rev):,} English words have reverse Urdu glosses -> {dst}")


def extract_hi_to_ur(src: Path, dst: Path) -> None:
    """Hindi and Urdu are one spoken language (Hindustani) in two scripts.
    Hindi Wiktionary entries often list their Urdu spelling as a form tagged
    "Urdu". English entries have far more Hindi translations than Urdu ones,
    so English -> Hindi -> Urdu spelling recovers many Urdu meanings using
    real data, not machine transliteration."""
    m: dict[str, list] = {}
    with src.open(encoding="utf-8") as f:
        for line in f:
            if '"Urdu"' not in line:
                continue
            e = json.loads(line)
            for x in e.get("forms", []):
                if "Urdu" in x.get("tags", []) and x.get("form"):
                    lst = m.setdefault(e["word"], [])
                    if x["form"] not in lst:
                        lst.append(x["form"])
    dst.write_text(json.dumps(m, ensure_ascii=False), encoding="utf-8")
    print(f"hi: {len(m):,} Hindi words have an Urdu spelling -> {dst}")


if __name__ == "__main__":
    raw = Path(sys.argv[1] if len(sys.argv) > 1 else "raw")
    extract_ur_reverse(raw / "ur.jsonl", raw / "ur-rev.json")
    extract_hi_to_ur(raw / "hi.jsonl", raw / "hi-ur.json")
    extract_en(raw / "en.jsonl", raw / "en-min.jsonl")
