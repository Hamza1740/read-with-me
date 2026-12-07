"""Step 2 check: how much of the pack has meanings?

Prints, for the top 1k/5k/10k/20k lemmas, the share with an English meaning and
with an Urdu meaning (by source). If a book text is given, it also prints the share
of *rare-word lookups* (words outside band 1-3, which is where a reader actually taps)
that would show an Urdu meaning.

Run:  python -I data-prep/report_coverage.py public/packs/en-ur [book.txt]
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path


def main(pack: Path, book: Path | None):
    meta = json.loads((pack / "meta.json").read_text())
    words = json.loads((pack / "words.json").read_text())
    lemmas = json.loads((pack / "lemmas.json").read_text())
    d = {}
    for i in range(meta["dictChunks"]):
        d.update(json.loads((pack / f"dict-{i:02d}.json").read_text(encoding="utf-8")))

    print(f"{'top N':>8} {'English':>8} {'Urdu':>8} {'direct':>8} {'via hi':>8} {'reverse':>8}")
    for n in (1000, 5000, 10000, 20000):
        top = words[:n]
        en = sum(1 for w in top if d[w]["s"]) / n
        ur = Counter(d[w].get("q", "-") for w in top)
        print(f"{n:>8} {en:>8.1%} {(n - ur['-']) / n:>8.1%} {ur['w'] / n:>8.1%} {ur['h'] / n:>8.1%} {ur['r'] / n:>8.1%}")

    if book:
        text = book.read_text(encoding="utf-8", errors="ignore")
        rank = {w: i + 1 for i, w in enumerate(words)}
        lookups = Counter()
        for tok in re.findall(r"[A-Za-z]+(?:'[a-z]+)?", text):
            if tok[0].isupper():
                continue  # crude: skip capitalised words (names, sentence starts)
            t = tok.lower()
            c = lemmas.get(t, t)
            lem = c[0] if isinstance(c, list) else c
            if lem in rank and rank[lem] > 3000:
                lookups[lem] += 1
        tot = sum(lookups.values())
        with_ur = sum(n for w, n in lookups.items() if "u" in d[w])
        uniq_ur = sum(1 for w in lookups if "u" in d[w])
        print(f"\n{book.name}: {len(lookups):,} distinct rare lemmas (rank > 3000), {tot:,} occurrences")
        print(f"  with Urdu meaning: {uniq_ur / max(1, len(lookups)):.1%} of distinct, {with_ur / max(1, tot):.1%} of occurrences")
        missing = [w for w, _ in lookups.most_common() if "u" not in d[w]][:25]
        print("  most frequent rare words with NO Urdu:", ", ".join(missing))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None)
