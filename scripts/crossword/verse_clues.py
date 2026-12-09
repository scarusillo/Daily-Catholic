"""Bible Mini helper: proposes Scripture fill-in clues for everyday words, for a person to review.

  python3 scripts/crossword/verse_clues.py > /tmp/candidates.txt

Everyday words (a, the, and are left out) are what let small grids fill. Each one here gets a clue taken
word for word from the app's Bible (World English Bible, Catholic Edition): a short clause around the word,
from a passage read at Mass where there is one. The output is only a draft. Lines worth keeping were
checked and edited by hand into verses_en.txt, which build.py reads like the other lists.
"""
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
DATA = ROOT / "public" / "data"
BOOKS = json.loads((DATA / "bible.json").read_text(encoding="utf-8"))["books"]
NAME = {b["id"]: b["name"] for b in BOOKS}
READ = json.loads((DATA / "readings.json").read_text(encoding="utf-8"))
REF = re.compile(r"^([1-3]?[a-z]{2,3}) (\d+)(?::(\d+))?(?:-(?:(\d+):)?(\d+))?")
# passages read at Mass: the verses everyone has heard
HEARD = set()
for day in READ.values():
    refs = [day.get(k) for k in ("first", "psalm", "second", "gospel")] + [x.get("ref") for x in day.get("extra", []) or []]
    for r in filter(None, refs):
        for piece in str(r).split(","):
            m = REF.match(piece.strip())
            if not m:
                continue
            b, c1, v1, c2, v2 = m.groups()
            if not v1:
                continue
            c1, v1 = int(c1), int(v1)
            c2 = int(c2) if c2 else c1
            v2 = int(v2) if v2 else v1
            for c in range(c1, c2 + 1):
                for v in range(v1 if c == c1 else 1, (v2 if c == c2 else 200) + 1):
                    HEARD.add((b, c, v))
GOSPELS = {"mat", "mrk", "luk", "jhn"}
FAVOURED = {"mat", "mrk", "luk", "jhn", "psa", "gen", "exo", "pro", "isa", "act", "rom", "1co", "rut", "1sa", "jon", "dan", "ecc", "php", "eph", "jas", "1jn", "heb", "gal", "col"}
STOP = set("""the and for but not was his her him she they them their that this with from have had has who whom what when then than also unto were are you your yours our ours its into upon shall will would could should which there these those been being being out off one two any all some such each very just only even over under onto were did does done doing said says saying went came come comes goes gone made make makes took take takes gave give gives got get gets let lets may might must can cannot can't don won't isn't aren't wasn't let's why how who's whose where here now yet nor neither either both among about above after again against before below between down during further more most other same than too while thus thee thou thy thine hath doth art ye whoso whosoever wherefore therefore according also whether toward towards around upon until unto men man""".split())
MATURE = re.compile(r"concubin|harlot|prostitut|adulter|\brap(e|ed)\b|violat|seduc|incest|naked|nakedness|bathing|dismember|circumcis|whore|foreskin|kill|slay|slain|blood|sword|murder|smite|struck|dead body|corpse|behead|stoned|slaughter|burn|womb|breast|lust|loins|genital|dung|vomit|urine|leprous|devour|curse|fornicat|sodom|bowels|eunuch|virgin|lay with|lie with|went in to|conceived|bear a son", re.I)


def main():
    have = set()
    for f in ("en.txt", "verses_en.txt"):
        p = Path(__file__).resolve().parent / f
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                if "|" in line and not line.startswith("#"):
                    have.add(line.split("|")[0].strip().upper())
    lower, upper = Counter(), Counter()
    where = {}
    for bk in BOOKS:
        for ci, ch in enumerate(bk["chapters"], 1):
            for vi, v in enumerate(ch, 1):
                for m in re.finditer(r"[A-Za-z]+", v):
                    w = m.group(0)
                    (upper if w[0].isupper() else lower)[w.lower()] += 1
                    where.setdefault(w.lower(), []).append((bk["id"], ci, vi, v))
    out = []
    for w, n in lower.most_common():
        if w in ("didn", "doesn", "isn", "won", "wasn", "aren", "don", "couldn", "wouldn", "shouldn", "haven", "hasn", "weren") or not 3 <= len(w) <= 5 or n < 8 or upper[w] > n or w in STOP or w.upper() in have:
            continue
        best = None
        for b, c, v, text in where[w]:
            text2 = text.replace("Yahweh", "the Lord")
            for clause in re.split(r"(?<=[.;:!?])\s+|[“”]", text2):
                clause = clause.strip(" ,;:‘’'\"")
                if not re.search(rf"\b{w}\b", clause, re.I) or MATURE.search(clause):
                    continue
                k = len(clause.split())
                if not 4 <= k <= 13:
                    continue
                # the Gospels first, then the books people know best; a passage read at Mass before one that is not
                score = (0 if b in GOSPELS else 1.5 if b in FAVOURED else 4) + (0 if (b, c, v) in HEARD else 1.5) + abs(k - 8) / 4
                clause = re.sub(r"^(and|but|for|so|then|or|because|that)\s+", "", clause, flags=re.I)
                clause = clause[0].upper() + clause[1:]
                if best is None or score < best[0]:
                    best = (score, b, c, v, clause)
        if not best:
            continue
        _, b, c, v, clause = best
        blank = re.sub(rf"\b{w}\b", "___", clause, count=1, flags=re.I)
        name = NAME[b] if b != "psa" else "Psalm"
        out.append(f"{w.upper()} | '{blank}' ({name} {c}:{v}) | {b} {c}:{v}")
    print("\n".join(out))


if __name__ == "__main__":
    main()
