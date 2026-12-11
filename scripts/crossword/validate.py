"""Bible Mini: checks every puzzle in public/data/crossword.json and crossword_es.json.

  python3 scripts/crossword/validate.py

For each puzzle: a 5x5 grid of capitals and black squares (#); the black squares in half-turn symmetry; every
run of white squares one square long (a square in one answer only) or three or more (an answer); every white
square in an answer; all white squares connected; no answer twice, none inside another; every answer in the
word lists (scripts/crossword/*.txt) and in the file's own words, with a clue and a valid link; the same grid
never twice in a pool. The feast grids (keys f and fk, one per feast id) the same way, their answers from the
feast's own list or the everyday one, each with its clue and link inline, no verse quoted twice in a grid, and
no clue naming another answer of its grid, none the same as an everyday grid. Exits 1 on any problem.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build as B  # noqa: E402

LETTERS = {"en": re.compile(r"^[A-Z#]{5}$"), "es": re.compile(r"^[A-ZÑ#]{5}$")}


def check_grid(rows, lang):
    bad = []
    if len(rows) != 5 or not all(LETTERS[lang].match(r) for r in rows):
        return ["not a 5x5 grid of capitals"]
    n = 5
    black = {(r, c) for r in range(n) for c in range(n) if rows[r][c] == "#"}
    if any((n - 1 - r, n - 1 - c) not in black for r, c in black):
        bad.append("black squares not symmetric")
    for line in [[rows[r][c] != "#" for c in range(n)] for r in range(n)] + [[rows[r][c] != "#" for r in range(n)] for c in range(n)]:
        if any(x == 2 for x in B.runs(line)):
            bad.append("a two-letter run")
            break
    shape = tuple("".join("#" if ch == "#" else "." for ch in r) for r in rows)
    sl = B.slots(shape)
    whites = [(r, c) for r in range(n) for c in range(n) if (r, c) not in black]
    covered = {rc for s in sl for rc in s}
    if set(whites) - covered:
        bad.append("a white square outside every answer")
    seen, stack = {whites[0]}, [whites[0]]
    while stack:
        r, c = stack.pop()
        for nb in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if nb in set(whites) and nb not in seen:
                seen.add(nb)
                stack.append(nb)
    if len(seen) != len(whites):
        bad.append("white squares not connected")
    return bad


def main():
    problems = 0
    lists = {}
    for lang in ("en", "es"):
        main_words, _ = B.load(f"{lang}.txt", lang)
        extra = B.HERE / f"verses_{lang}.txt"
        if extra.exists():
            for k, v in B.load(extra.name, lang)[0].items():
                main_words.setdefault(k, v)
        kids = B.load(f"kids_{lang}.txt", lang)[0] if (B.HERE / f"kids_{lang}.txt").exists() else {}
        feasts = B.load_feasts(lang)[0]
        lists[lang] = (main_words, kids, feasts)
    for lang, name in (("en", "crossword.json"), ("es", "crossword_es.json")):
        path = B.DATA / name
        if not path.exists():
            print(f"{name}: missing")
            problems += 1
            continue
        d = json.loads(path.read_text(encoding="utf-8"))
        main_words, kids, feasts = lists[lang]
        counts = {}
        for pool in ("l1", "l2", "l3", "k"):
            words, source = (d.get("kwords", {}), kids) if pool == "k" else (d["words"], main_words)
            seen = set()
            items = d.get(pool, [])
            counts[pool] = len(items)
            for i, item in enumerate(items):
                where = f"{name} {pool}[{i}]"
                grid, _, ci = item.partition("/")
                rows = grid.split("|")
                errs = check_grid(rows, lang)
                if grid in seen:
                    errs.append("the same grid twice in the pool")
                seen.add(grid)
                if not errs:
                    es = B.entries(tuple(rows))
                    if len(set(es)) != len(es):
                        errs.append("an answer twice")
                    if any(a != b and a in b for a in es for b in es):
                        errs.append("an answer inside another")
                    if len(ci) != len(es) or not ci.isdigit():
                        errs.append("clue choice does not match the answers")
                    else:
                        for w, k in zip(es, ci):
                            if w not in source:
                                errs.append(f"{w} not in the word list")
                            e = words.get(w)
                            if not e or int(k) >= len(e["c"]):
                                errs.append(f"{w}: no clue")
                                continue
                            clue, link = e["c"][int(k)]
                            if not clue.strip():
                                errs.append(f"{w}: empty clue")
                            if link and not link.startswith("@") and B.verses(link) is None:
                                errs.append(f"{w}: bad reference {link}")
                            if link.startswith("@") and link[1:] not in B.PEOPLE:
                                errs.append(f"{w}: unknown person {link}")
                            if B.board(e["s"]) != w:
                                errs.append(f"{w}: shown form {e['s']} does not match")
                for e in errs:
                    print(f"{where}: {e}")
                problems += len(errs)
        everyday = {item.partition("/")[0] for pool in ("l1", "l2", "l3", "k") for item in d.get(pool, [])}
        for pool, kind in (("f", ""), ("fk", "kids")):
            fd = d.get(pool, {})
            counts[pool] = len(fd)
            for feast, item in fd.items():
                where = f"{name} {pool}.{feast}"
                errs = []
                if feast not in B.FEASTS:
                    errs.append("not one of the feasts")
                rows = item.get("g", "").split("|")
                errs += check_grid(rows, lang)
                if item.get("g") in everyday:
                    errs.append("the same grid as an everyday puzzle")
                if not errs:
                    es = B.entries(tuple(rows))
                    theme = feasts.get((feast, kind), {})
                    source = kids if kind else main_words
                    if len(set(es)) != len(es):
                        errs.append("an answer twice")
                    if any(a != b and a in b for a in es for b in es):
                        errs.append("an answer inside another")
                    ans = item.get("a", [])
                    if len(ans) != len(es):
                        errs.append("clues do not match the answers")
                    else:
                        refs = []
                        for w, (shown, clue, link) in zip(es, ans):
                            if w not in theme and w not in source:
                                errs.append(f"{w} not in the word lists")
                            if B.board(shown) != w:
                                errs.append(f"{w}: shown form {shown} does not match")
                            if not clue.strip():
                                errs.append(f"{w}: empty clue")
                            if any(B.mentions(clue, o) for o in es if o != w):
                                errs.append(f"{w}: the clue names another answer")
                            if link and not link.startswith("@"):
                                if B.verses(link) is None:
                                    errs.append(f"{w}: bad reference {link}")
                                refs.append(link)
                            if link.startswith("@") and link[1:] not in B.PEOPLE:
                                errs.append(f"{w}: unknown person {link}")
                        if len(set(refs)) != len(refs):
                            errs.append("a verse quoted twice")
                        if sum(1 for w in es if w in theme) < 3:
                            errs.append("fewer than three theme answers")
                for e in errs:
                    print(f"{where}: {e}")
                problems += len(errs)
        print(f"{name}: " + ", ".join(f"{k} {v}" for k, v in counts.items()))
    print("OK" if not problems else f"{problems} problems")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
