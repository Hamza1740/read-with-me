"""Build the en-ur language pack (Steps 1-2 of the build order).

Inputs (see README in this folder):
  raw/en-min.jsonl, raw/ur-rev.json, raw/hi-ur.json  (from extract_wiktionary.py)
  wordfreq (pip), lemminflect (pip), WordNet 3.0 via nltk data

Outputs in public/packs/en-ur/:
  meta.json        pack id, languages, version, counts, credits
  words.json       [lemma, ...] ordered by rank (index + 1 = rank; band = ceil(rank/1000))
  lemmas.json      {form: lemma | [lemma, ...]} for every inflected form we know
  dict-NN.json     {lemma: {s: [[pos, english]...], u: [[urdu, roman]...], q: source}}
                   q: w direct · h via Hindi · r reversed gloss · c AI-written (urdu-ai.tsv) · b from base word
                   chunked by rank so the most common words load first
  test-words.json  level test: {bands: [[word...] x 20], fake: [pseudo-word...]}

Design notes (see docs/REVIEW.md):
  * wordfreq ranks surface forms; we sum the frequency of every form into its lemma (A2).
  * A form may have several candidate lemmas ("saw" -> see / saw). We keep them all;
    the app treats the form as known if ANY candidate is known (A3).

Run:  python -I data-prep/build_pack.py /home/user/raw public/packs/en-ur
"""
import json
import math
import random
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

import wordfreq
from lemminflect import getAllInflections, getAllLemmas
from nltk.corpus import wordnet as wn

N_LEMMAS = 50_000  # dictionary size; rarer words get no meaning
TEST_BANDS = 20  # the level test covers the 20,000 most common
BAND = 1_000
CHUNK = 2_500
WORD_RE = re.compile(r"^[a-z]+(?:['-][a-z]+)*$")
WN_POS = {"n": "noun", "v": "verb", "a": "adj", "s": "adj", "r": "adv"}
# Arabic-script diacritics (harakat) make Nastaliq rendering noisy on phones; Urdu readers don't need them.
HARAKAT = re.compile("[ً-ٰٟۖ-ۭ]")


def load_wiktionary(raw: Path):
    entries = defaultdict(list)  # word -> [entry, ...] in Wiktionary order
    with (raw / "en-min.jsonl").open(encoding="utf-8") as f:
        for line in f:
            e = json.loads(line)
            entries[e["w"]].append(e)
    return entries


def is_lemma_entry(e) -> bool:
    """A Wiktionary entry with its own meaning (not just "plural of X")."""
    return bool(e["g"])


def build(raw: Path, out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    wk = load_wiktionary(raw)
    print(f"wiktionary words: {len(wk):,}")

    # ---- 1. candidate lemmas for every frequent form -----------------------------
    forms = [w for w in wordfreq.top_n_list("en", 300_000) if WORD_RE.match(w)]
    freq = {w: wordfreq.word_frequency(w, "en") for w in forms}

    def candidates(form: str) -> list[str]:
        c = []
        for lems in getAllLemmas(form).values():
            c += list(lems)
        for e in wk.get(form, []):
            c += e["fo"]
            if is_lemma_entry(e):
                c.append(form)
        # follow one more link: premisses -> premiss (alt spelling) -> premise
        for x in list(c):
            if not any(is_lemma_entry(e) for e in wk.get(x, [])):
                for e in wk.get(x, []):
                    c += e["fo"]
        # single letters as lemmas are noise ("is" = plural of "i")
        c = [x for x in c if len(x) > 1 or len(form) == 1]
        # keep only lemmas Wiktionary knows as real words with meanings
        seen, res = set(), []
        for x in c:
            x = x.lower()
            if x not in seen and any(is_lemma_entry(e) for e in wk.get(x, [])):
                seen.add(x)
                res.append(x)
        return res

    lemma_freq = defaultdict(float)
    form_cands = {}
    for w in forms:
        c = candidates(w)
        if not c:
            continue
        form_cands[w] = c
        # give the whole frequency to the most frequent candidate (by its own frequency);
        # an inflected form credits its base word, not itself ("is" -> be, "saw" -> see)
        # Prefer the grammatical base (lemminflect: is -> be, saw -> see); else the word itself if it
        # is a real entry ("with", not its spelling link "withe"); else whatever it links to.
        gram = [x for lems in getAllLemmas(w).values() for x in lems if x != w and x in c]
        pool = gram or ([w] if w in c else c)
        best = max(pool, key=lambda x: wordfreq.word_frequency(x, "en"))
        lemma_freq[best] += freq[w]

    ranked = sorted(lemma_freq, key=lambda x: -lemma_freq[x])[:N_LEMMAS]
    rank = {w: i + 1 for i, w in enumerate(ranked)}
    print(f"ranked lemmas: {len(ranked):,}; top 15: {ranked[:15]}")

    # ---- 2. form -> lemma table ---------------------------------------------------
    lemmas = {}

    def own_meaning(form):
        """The form is a word in its own right in WordNet ("saw" the tool, "found" a company), not only an inflection ("went")."""
        return any(l.name().lower() == form for syn in wn.synsets(form) for l in syn.lemmas())

    def add_form(form, lems):
        lems = [l for l in lems if l in rank and (len(l) > 1 or len(form) == 1)]
        prev = lemmas.get(form)
        if prev:
            lems = lems + (prev if isinstance(prev, list) else [prev])
        lems = sorted(set(lems), key=lambda x: rank[x])
        if lems:  # drop far-fetched candidates ("ran" -> "rin"), but a form is always a candidate for itself ("saw")
            best = rank[lems[0]]
            lems = [l for l in lems if rank[l] <= 10 * best + 1000 or (l == form and own_meaning(form))]
        if not lems or (len(lems) == 1 and lems[0] == form):
            lemmas.pop(form, None)
            return
        lemmas[form] = lems[0] if len(lems) == 1 else lems

    for w, c in form_cands.items():
        add_form(w, c)
    # also add every inflection of every ranked lemma (covers rare forms)
    for lem in ranked:
        infl = set()
        for vals in getAllInflections(lem).values():
            infl |= set(vals)
        for e in wk.get(lem, []):
            infl |= set(e["f"])
        for f in infl:
            f = f.lower()
            if WORD_RE.match(f) and f != lem:
                # the form is also a lemma on its own ("saw", "left")? keep both
                own = [f] if f in rank else []
                add_form(f, [lem] + own)

    # ---- 3. dictionary ------------------------------------------------------------
    ur_rev = json.loads((raw / "ur-rev.json").read_text(encoding="utf-8"))
    hi_ur = json.loads((raw / "hi-ur.json").read_text(encoding="utf-8"))

    def strip(u: str) -> str:
        return unicodedata.normalize("NFC", HARAKAT.sub("", u)).strip()

    def english_senses(lem):
        out_s, seen = [], set()
        # WordNet lists nouns before verbs; reorder by how often this word was
        # tagged with each sense in the SemCor corpus (lemma.count()), most common first
        scored = []
        for i, syn in enumerate(wn.synsets(lem)):
            ls = [l for l in syn.lemmas() if l.name().lower() == lem]
            if not ls:  # the word is only a rare member of this synset
                continue
            scored.append((-sum(l.count() for l in ls), i, syn))
        for _, _, syn in sorted(scored, key=lambda t: (t[0], t[1])):
            d = syn.definition().split(";")[0].strip()
            if d in seen:
                continue
            seen.add(d)
            out_s.append([WN_POS[syn.pos()], d])
            if len(out_s) == 3:
                break
        if not out_s:  # function words etc.: use Wiktionary glosses
            for e in wk.get(lem, []):
                for g in e["g"][:2]:
                    if len(out_s) < 3 and g not in seen:
                        seen.add(g)
                        out_s.append([e["p"], g])
        return out_s

    # AI-written Urdu meanings for frequent words no dictionary covers (q = "c").
    # One line per lemma: "word<TAB>meaning، meaning" ("-" = left blank on purpose).
    ai_ur = {}
    ai_file = Path(__file__).with_name("urdu-ai.tsv")
    if ai_file.exists():
        for line in ai_file.read_text(encoding="utf-8").splitlines():
            if line and not line.startswith("#"):
                w, _, m = line.partition("\t")
                if m and m != "-":
                    ai_ur[w] = [x.strip() for x in m.split("،") if x.strip()]

    def urdu(lem):
        res, seen, q = [], set(), ""
        for e in wk.get(lem, []):  # direct Urdu translations
            for t in e["ur"]:
                u = strip(t["w"])
                if u and u not in seen:
                    seen.add(u)
                    res.append([u, t["r"]])
        if res:
            q = "w"
        if len(res) < 2:  # English -> Hindi -> Urdu spelling
            for e in wk.get(lem, []):
                for t in e.get("hi", []):
                    for u in hi_ur.get(t["w"], [])[:1]:
                        u = strip(u)
                        if u and u not in seen:
                            seen.add(u)
                            res.append([u, t["r"]])
                            q = q or "h"
        if not res:  # reversed Urdu->English glosses
            for t in ur_rev.get(lem, []):
                u = strip(t["w"])
                if u and u not in seen:
                    seen.add(u)
                    res.append([u, t["r"]])
                    q = "r"
        if not res and lem in ai_ur:
            res, q = [[u, ""] for u in ai_ur[lem]], "c"
        return res[:4], q

    # derivational fallback: "logically" has no Urdu but "logical" does
    SUFFIXES_DERIV = [("ically", "ic"), ("ically", "ical"), ("ily", "y"), ("ly", ""), ("ness", ""), ("iness", "y"),
                      ("ment", ""), ("ity", ""), ("ity", "e"), ("ion", ""), ("ion", "e"), ("ation", ""), ("ation", "e"),
                      ("ance", ""), ("ance", "e"), ("ence", ""), ("ent", ""), ("ive", ""), ("ive", "e"), ("al", ""),
                      ("ed", ""), ("ed", "e"), ("ing", ""), ("ing", "e"), ("er", ""), ("able", ""), ("able", "e"),
                      ("ous", ""), ("ful", ""), ("less", ""), ("ism", ""), ("ist", ""), ("ize", ""), ("ise", "")]

    def base_words(lem):
        res = []
        for suf, rep in SUFFIXES_DERIV:
            if lem.endswith(suf) and len(lem) - len(suf) >= 3:
                b = lem[: -len(suf)] + rep
                if b in rank and b != lem and b not in res:
                    res.append(b)
        for prefix in ("un", "in", "im", "dis", "non", "mis", "re"):
            if lem.startswith(prefix) and lem[len(prefix):] in rank:
                pass  # a negated base would give the opposite meaning; skip on purpose
        return res

    for old in out.glob("dict-*.json"):
        old.unlink()
    n_chunks = math.ceil(len(ranked) / CHUNK)
    stats = defaultdict(int)
    for ci in range(n_chunks):
        chunk = {}
        for lem in ranked[ci * CHUNK:(ci + 1) * CHUNK]:
            s = english_senses(lem)
            u, q = urdu(lem)
            entry = {"s": s}
            if not u:
                for b in base_words(lem):
                    u, q = urdu(b)
                    if u:
                        q = "b"
                        entry["b"] = b  # shown as "from <b>"
                        break
            if u:
                entry["u"] = u
                entry["q"] = q
                stats["ur_" + q] += 1
            if s:
                stats["en"] += 1
            chunk[lem] = entry
        (out / f"dict-{ci:02d}.json").write_text(json.dumps(chunk, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # ---- 4. level-test words ------------------------------------------------------
    rnd = random.Random(42)
    bands = []
    for b in range(TEST_BANDS):
        pool = [w for w in ranked[b * BAND:(b + 1) * BAND]
                if len(w) >= 3 and "-" not in w and "'" not in w and wn.synsets(w)
                # avoid words that are mostly names ("bill", "mark" are fine; pure names never got here)
                and not any(e["p"] == "name" for e in wk.get(w, []))]
        bands.append(sorted(rnd.sample(pool, min(14, len(pool)))))
    fake = make_pseudowords(rnd, set(wk) | set(forms), 40)
    (out / "test-words.json").write_text(json.dumps({"bands": bands, "fake": fake}, indent=0), encoding="utf-8")

    # ---- 5. phrases (Phase 4) -------------------------------------------------------
    n_phrases = build_phrases(raw, out, rank, hi_ur, strip)

    # ---- 6. write words/lemmas/meta -----------------------------------------------
    (out / "words.json").write_text(json.dumps(ranked, separators=(",", ":")), encoding="utf-8")
    (out / "lemmas.json").write_text(json.dumps(lemmas, separators=(",", ":"), sort_keys=True), encoding="utf-8")
    meta = {
        "id": "en-ur", "source": "en", "target": "ur", "version": 1,
        "lemmas": len(ranked), "phrases": n_phrases, "testBands": TEST_BANDS, "bandSize": BAND, "dictChunks": n_chunks, "chunkSize": CHUNK,
        "stats": dict(stats),
        "credits": [
            "Word frequencies: wordfreq by Robyn Speer et al. (data CC BY-SA 4.0)",
            "Lemmas: lemminflect (MIT) and Wiktionary",
            "English meanings: Princeton WordNet 3.0 (WordNet licence)",
            "Urdu meanings and word forms: Wiktionary contributors via kaikki.org / wiktextract (CC BY-SA 4.0)",
        ],
        "licence": "CC BY-SA 4.0",
    }
    (out / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"lemmas.json forms: {len(lemmas):,}")
    print("dictionary:", dict(stats))


POS_ORDER = {"adv": 0, "prep": 1, "prep_phrase": 1, "conj": 2, "verb": 3, "phrase": 4, "adj": 6}
SLOT_WORDS = {"one's", "someone", "somebody", "something", "oneself", "someone's", "anyone", "anything", "sb", "sth"}
N_PHRASES = 20000
JUNK_GLOSS = ("Used other than", "An emphatic particle", "Elaboration of", "Misspelling of", "Alternative form of")


def build_phrases(raw: Path, out: Path, rank: dict, hi_ur: dict, strip) -> int:
    """phrases.json: {"put up with": {"s": [english...], "u": [[urdu, roman]...], "r": rank}}.
    Only phrases whose words are all in the pack, without slots like "someone", ranked by
    wordfreq's estimate of the phrase frequency. The app marks a phrase in the reader when
    every word in it is known but the phrase is not: the blind spot of word-level coverage."""
    merged: dict[str, dict] = {}
    with (raw / "en-phrases.jsonl").open(encoding="utf-8") as f:
        for line in f:
            e = json.loads(line)
            words = e["w"].split()
            if any(w in SLOT_WORDS for w in words):
                continue
            if any(g.startswith(JUNK_GLOSS) for g in e["g"][:1]):
                continue  # "Used other than figuratively...", "An emphatic particle."
            # two very common words ("to the", "in it") would be flagged all over every page;
            # keep such pairs only when they are idioms, adverbs or conjunctions ("of course", "in that")
            if len(words) == 2 and all(rank.get(w, 1e9) <= 60 for w in words) and not (
                    e["idiom"] or e["p"] in ("adv", "conj")):
                continue
            m = merged.setdefault(e["w"], {"s": [], "u": [], "idiom": False})
            m["idiom"] |= e["idiom"]
            for g in e["g"][:2]:
                g = g if len(g) <= 120 else g[:117].rsplit(" ", 1)[0] + "…"
                if g not in [x for _, x in m["s"]]:
                    m["s"].append((POS_ORDER.get(e["p"], 5), g))
            seen = {u for u, _ in m["u"]}
            for t in e["ur"]:
                u = strip(t["w"])
                if u and u not in seen and len(m["u"]) < 3:
                    seen.add(u)
                    m["u"].append([u, t["r"]])
            if not e["ur"]:
                for t in e["hi"]:
                    for u in hi_ur.get(t["w"], [])[:1]:
                        u = strip(u)
                        if u and u not in seen and len(m["u"]) < 3:
                            seen.add(u)
                            m["u"].append([u, t["r"]])
    scored = sorted(merged, key=lambda p: -wordfreq.word_frequency(p, "en"))
    keep = scored[:N_PHRASES]
    no_mark = {l.strip() for l in (Path(__file__).parent / "phrase-no-mark.txt").read_text().splitlines()
               if l.strip() and not l.startswith("#")}
    res = {}
    for i, p in enumerate(keep):
        m = merged[p]
        if p in no_mark:
            m["idiom"] = False
        # adverb/preposition meanings first ("of course" = naturally, not the rare adjective)
        entry = {"s": [g for _, g in sorted(m["s"], key=lambda t: t[0])][:2], "r": i + 1}
        if m["u"]:
            entry["u"] = m["u"]
        if m["idiom"]:
            entry["i"] = 1
        res[p] = entry
    (out / "phrases.json").write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"phrases: {len(res):,} (of {len(merged):,}); top 20: {keep[:20]}")
    return len(res)


ONSETS = ["b", "bl", "br", "c", "cl", "cr", "d", "dr", "f", "fl", "fr", "g", "gl", "gr", "h", "j", "l", "m",
          "n", "p", "pl", "pr", "r", "s", "sc", "sl", "sp", "st", "str", "t", "tr", "v", "w"]
VOWELS = ["a", "e", "i", "o", "u", "ea", "ai", "oo"]
CODAS = ["", "b", "ck", "d", "dge", "ft", "g", "l", "m", "n", "nd", "nt", "p", "r", "rk", "sh", "st", "t", "ve"]
SUFFIXES = ["", "", "er", "ish", "ent", "ance", "ous", "ate", "ment", "ive"]


def make_pseudowords(rnd, real: set, n: int) -> list[str]:
    """Pronounceable English-looking non-words (like "plonter") for the guessing check.
    A candidate is kept only if every letter trigram in it is common in real English words."""
    tri = defaultdict(int)
    for w in wordfreq.top_n_list("en", 20_000):
        w = f"^{w}$"
        for i in range(len(w) - 2):
            tri[w[i:i + 3]] += 1
    common = set(wordfreq.top_n_list("en", 30_000))

    def near_real(w):  # one letter away from a real word looks like a typo, not a non-word
        abc = "abcdefghijklmnopqrstuvwxyz"
        for i in range(len(w) + 1):
            for c in abc:
                if w[:i] + c + w[i:] in common or (i < len(w) and w[:i] + c + w[i + 1:] in common):
                    return True
            if i < len(w) and w[:i] + w[i + 1:] in common:
                return True
        return False

    res = set()
    while len(res) < n:
        w = rnd.choice(ONSETS) + rnd.choice(VOWELS) + rnd.choice(CODAS)
        if rnd.random() < 0.5:
            w += rnd.choice(ONSETS[:20]) + rnd.choice(VOWELS[:5])
        w += rnd.choice(SUFFIXES)
        ww = f"^{w}$"
        plausible = all(tri[ww[i:i + 3]] >= 8 for i in range(len(ww) - 2))
        if 5 <= len(w) <= 9 and plausible and w not in real and wordfreq.zipf_frequency(w, "en") == 0 and not near_real(w):
            res.add(w)
    return sorted(res)


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
