"""Bible Mini: builds the pools of daily mini crosswords from the hand-written word lists.

  python3 scripts/crossword/build.py            build public/data/crossword.json and crossword_es.json
  python3 scripts/crossword/build.py --check    only check the word lists (links, quotes)
  python3 scripts/crossword/build.py --propose en nativity [kids]
                                                the best grids for one feast, to choose one and pin it

Word lists (scripts/crossword/*.txt), one clue per line:  WORD | clue | link | flags
  link   a Bible reference ("mat 5:13") or a person ("@peter"); checked against public/data
  flags  h = a harder word (kept off the gentle days); k = also good for the Kids level
  Spanish lines write the word with its accents (BELÉN); the grid drops them and keeps Ñ.
Kids lists (kids_en.txt, kids_es.txt) have their own, very easy clues.

Quality rules for every puzzle (scripts/crossword/validate.py checks the output): a 5x5 grid; each answer
has at least three letters and is a word from the list; every white square belongs to an answer, and a
run of white squares is either an answer or a single square (no two-letter runs); the black squares are
symmetric (turned half way round, the grid looks the same); the white squares are all connected; no answer
appears twice, or inside another answer; no two clues quote the same verse. Saturday grids interlock fully
(every square in two answers); the other days and Kids use more open grids, where a few squares belong to
one answer only. Puzzles are filled by backtracking (the slot with the fewest candidates first), each
starting from a little-used five-letter word, and each word is used only a limited number of times.
The output is deterministic: the same lists always give the same pools.
"""
import json
import random
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DATA = ROOT / "public" / "data"

# ---------- the app's own data, for checking links and quotes ----------
BIBLE = {b["id"]: b for b in json.loads((DATA / "bible.json").read_text(encoding="utf-8"))["books"]}
PEOPLE = {p["id"] for p in json.loads((DATA / "people.json").read_text(encoding="utf-8"))["people"]}
REF = re.compile(r"^([1-3]?[a-z]{2,3}) (\d+)(?::(\d+))?(?:-(?:(\d+):)?(\d+))?$")


def verses(ref):
    m = REF.match(ref)
    if not m or m.group(1) not in BIBLE:
        return None
    b, c1, v1, c2, v2 = m.groups()
    chs = BIBLE[b]["chapters"]
    c1 = int(c1)
    if not 0 < c1 <= len(chs):
        return None
    if v1 is None:
        return chs[c1 - 1]
    v1 = int(v1)
    c2 = int(c2) if c2 else c1
    v2 = int(v2) if v2 else v1
    out = []
    for c in range(c1, c2 + 1):
        if not 0 < c <= len(chs):
            return None
        ch = chs[c - 1]
        lo = v1 if c == c1 else 1
        hi = v2 if c == c2 else len(ch)
        if not (0 < lo <= len(ch)) or hi > len(ch):
            return None
        out += ch[lo - 1:hi]
    return out


def norm(t):
    t = t.replace("Yahweh", "the Lord").replace("’", "'").replace("‘", "'")
    t = unicodedata.normalize("NFD", t.lower())
    t = re.sub(r"[̀-ͯ]", "", t)
    return " ".join(re.sub(r"[^a-z0-9]+", " ", t).split())


def board(word):
    """A word as the grid spells it: capitals without accents, Ñ kept as its own letter."""
    w = word.upper().replace("Ñ", "\x01")
    w = unicodedata.normalize("NFD", w)
    w = re.sub(r"[̀-ͯ]", "", w).replace("\x01", "Ñ")
    return re.sub(r"[^A-ZÑ]", "", w)


QUOTE = re.compile(r"(?:^|(?<=[\s(]))'(.+?)'(?=[\s),.:;!?]|$)")


def load(name, lang, lines=None):
    """word -> {"shown", "clues": [[clue, link]], "hard", "kids"}; problems are collected, not raised.
    lines: [(line number, text)] when the words are one section of a file (the feast lists), else the whole file."""
    words, problems = {}, []
    if lines is None:
        lines = list(enumerate((HERE / name).read_text(encoding="utf-8").splitlines(), 1))
    for n, line in lines:
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        while len(parts) < 4:
            parts.append("")
        shown, clue, link, flags = parts[:4]
        w = board(shown)
        where = f"{name}:{n} {shown}"
        if not 3 <= len(w) <= 7:
            problems.append(f"{where}: length {len(w)}")
            continue
        if not clue or "..." == clue:
            problems.append(f"{where}: no clue")
            continue
        if link.startswith("@"):
            if link[1:] not in PEOPLE:
                problems.append(f"{where}: unknown person {link}")
        elif link:
            vs = verses(link)
            if vs is None:
                problems.append(f"{where}: bad reference {link}")
            elif lang == "en":
                text = norm(" ".join(vs))
                for q in QUOTE.findall(clue):
                    filled = re.sub(r"___", shown.lower(), q)
                    for piece in re.split(r"\.\.\.|…", filled):
                        if norm(piece) and norm(piece) not in text:
                            problems.append(f"{where}: quote not in {link}: {piece!r}")
        # the answer, or a plural or other form of it, must not appear in its own clue
        a = norm(w)
        for cw in norm(clue.replace("___", " ")).split():
            if cw in (a, a + "s", a + "es") or (len(a) >= 4 and cw.startswith(a)):
                problems.append(f"{where}: the clue gives the answer away ({cw})")
                break
        e = words.setdefault(w, {"shown": shown.upper() if lang == "en" else shown.upper(), "clues": [], "hard": False, "kids": False})
        e["clues"].append([clue, link])
        e["hard"] |= "h" in flags
        e["kids"] |= "k" in flags
        if "c" in flags:  # a feast's core word (feasts_<lang>.txt): the ones that make the grid read as that feast's
            e["core"] = True
    return words, problems


# ---------- grid shapes ----------
def runs(cells):
    """The lengths of the white runs in a row of True (white) / False (black) cells."""
    out, n = [], 0
    for c in cells + [False]:
        if c:
            n += 1
        elif n:
            out.append(n)
            n = 0
    return out


def shapes(size, min_black, max_black):
    """Every pattern of black squares with half-turn symmetry whose entries are all three letters or more,
    whose white squares are connected, and that keeps the four corners' look tidy (no black square fully
    surrounded by white in the middle of a 5x5, which would split it into short words anyway)."""
    cells = [(r, c) for r in range(size) for c in range(size)]
    pairs, seen = [], set()
    for r, c in cells:
        o = (size - 1 - r, size - 1 - c)
        if (r, c) in seen:
            continue
        seen.add((r, c)); seen.add(o)
        pairs.append({(r, c), o})
    out = []
    for mask in range(1 << len(pairs)):
        black = set()
        for i, p in enumerate(pairs):
            if mask >> i & 1:
                black |= p
        if not min_black <= len(black) <= max_black:
            continue
        g = [[(r, c) not in black for c in range(size)] for r in range(size)]
        ok = all(all(x >= 3 for x in runs(row)) for row in g) and all(all(x >= 3 for x in runs([g[r][c] for r in range(size)])) for c in range(size))
        if not ok:
            continue
        whites = [(r, c) for r, c in cells if g[r][c]]
        stack, reach = [whites[0]], {whites[0]}
        while stack:
            r, c = stack.pop()
            for nb in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if nb in reach or not (0 <= nb[0] < size and 0 <= nb[1] < size) or not g[nb[0]][nb[1]]:
                    continue
                reach.add(nb); stack.append(nb)
        if len(reach) != len(whites):
            continue
        out.append(tuple("".join("." if g[r][c] else "#" for c in range(size)) for r in range(size)))
    return out


# Kids grids: open, friendly shapes where some squares belong to one word only, so a child never needs every
# crossing to finish. Chosen from every symmetric 5x5 pattern of that kind because they fill reliably from the
# Kids list.
KIDS_SHAPES = [
    "##.#. #.... ..... ....# .#.##", "#...# .#... ..... ...#. #...#", ".##.# .#... ..... ...#. #.##.",
    "###.# .#... ..... ...#. #.###", "#.... ##... ..... ...## ....#", "#.##. ...#. ..... .#... .##.#",
    "#.### ...#. ..... .#... ###.#", ".#### ....# ..... #.... ####.", "##... #...# ..... #...# ...##",
    "....# ##... #...# ...## #....", "#...# ##... #...# ...## #...#", "#.... ...## #...# ##... ....#",
    "#...# ...## #...# ##... #...#", "##... .#... ..... ...#. ...##", "...## #...# #...# #...# ##...",
    "#.#.# ..... #...# ..... #.#.#", "##.## ..... #...# ..... ##.##", "###.# #...# ..... #...# #.###",
    "#.#.# #...# ..... #...# #.#.#", "##.## #...# ..... #...# ##.##", "#.#.# #.... #...# ....# #.#.#",
]


# Everyday grids: ten answers, with two to four squares that belong to one answer only. Fully interlocking
# 5x5 grids (every square in two answers) need more five-letter words than a list of Bible and church words holds,
# so those are kept for Saturday, the hardest day; this lighter, open look is the game's own.
OPEN_SHAPES = [
    "...#. #.... ..... ....# .#...", "#.... .#... ..... ...#. ....#", ".#... .#... ..... ...#. ...#.",
    "##... .#... ..... ...#. ...##", "#...# .#... ..... ...#. #...#", "..... ##... ..... ...## .....",
    "#.... ##... ..... ...## ....#", "...#. ...#. ..... .#... .#...", "#...# ...#. ..... .#... #...#",
    "...## ...#. ..... .#... ##...", ".#... ....# ..... #.... ...#.", "..... ...## ..... ##... .....",
    "....# ...## ..... ##... #....",
]
# Eight answers, more of them five letters long: these lean less on the short words, which run out first.
OPEN8_SHAPES = [
    "#.#.# ..... ..... ..... #.#.#", "##.#. ..... ..... ..... .#.##", "#.##. ..... ..... ..... .##.#",
    "##.#. #.... ..... ....# .#.##", "#.##. #.... ..... ....# .##.#", "###.# .#... ..... ...#. #.###",
    ".##.# .#... ..... ...#. #.##.", "#.##. ...#. ..... .#... .##.#", ".#.## ....# ..... #.... ##.#.",
    "##... #...# ..... #...# ...##", "...## #...# ..... #...# ##...", "#...# ..... #...# ..... #...#",
    "....# ##... #...# ...## #....", "#...# ##... #...# ...## #...#", "##... ....# #...# #.... ...##",
]


def variants(shape_list):
    """Each shape, mirrored and turned on its side as well (all keep the half-turn symmetry)."""
    out = []
    for s in shape_list:
        rows = tuple(s.split())
        for v in (rows, tuple(r[::-1] for r in rows), tuple("".join(r[c] for r in rows) for c in range(len(rows)))):
            if v not in out:
                out.append(v)
    return out


def slots(shape):
    size = len(shape)
    out = []
    for r in range(size):
        c = 0
        while c < size:
            if shape[r][c] == ".":
                s = c
                while c < size and shape[r][c] == ".":
                    c += 1
                if c - s >= 3:
                    out.append(tuple((r, x) for x in range(s, c)))
            else:
                c += 1
    for c in range(size):
        r = 0
        while r < size:
            if shape[r][c] == ".":
                s = r
                while r < size and shape[r][c] == ".":
                    r += 1
                if r - s >= 3:
                    out.append(tuple((y, c) for y in range(s, r)))
            else:
                r += 1
    return out


# ---------- filling ----------
class Filler:
    """Backtracking fill: the slot with the fewest candidate words first; candidates found through an index of
    (length, position, letter). A word that has been used up is taken out of the index (drop)."""

    def __init__(self, words):
        self.by_len = defaultdict(set)
        self.index = defaultdict(set)  # (length, position, letter) -> words
        for w in words:
            self.by_len[len(w)].add(w)
            for i, ch in enumerate(w):
                self.index[(len(w), i, ch)].add(w)

    def drop(self, w):
        self.by_len[len(w)].discard(w)
        for i, ch in enumerate(w):
            self.index[(len(w), i, ch)].discard(w)

    def candidates(self, slot, grid):
        sets = [self.index.get((len(slot), i, grid[rc]), ()) for i, rc in enumerate(slot) if rc in grid]
        if not sets:
            return self.by_len[len(slot)]
        sets.sort(key=len)
        out = set(sets[0])
        for s in sets[1:]:
            out &= s
            if not out:
                break
        return out

    def fill(self, shape, R, weight, budget=3000, branch=60, pre=None):
        """pre: letters already placed (a seed word), so that the fills start from many different places."""
        sl = slots(shape)
        grid, used, steps = dict(pre or {}), [], [0]
        for s in sl:
            if all(rc in grid for rc in s):
                w = "".join(grid[rc] for rc in s)
                if w not in self.by_len[len(w)]:
                    return None
                used.append(w)
        sl = [s for s in sl if not all(rc in grid for rc in s)]

        def go(left):
            if not left:
                return True
            steps[0] += 1
            if steps[0] > budget:
                return False
            best, bc = None, None
            for s in left:
                c = self.candidates(s, grid)
                n = len(c) - sum(1 for u in used if u in c)
                if n <= 0:
                    return False
                if best is None or n < bc[0]:
                    best, bc = s, (n, c)
            # a weighted shuffle: favoured words first, with some chance for the rest
            ws = sorted(sorted(bc[1]), key=lambda w: -weight(w) * R.random())
            rest = [s for s in left if s is not best]
            tried = 0
            for w in ws:
                # no answer twice, and none inside another ("ASH" and "ASHES")
                if any(w in u or u in w for u in used):
                    continue
                tried += 1
                if tried > branch:
                    break
                placed = [rc for rc in best if rc not in grid]
                for rc, ch in zip(best, w):
                    grid[rc] = ch
                used.append(w)
                if go(rest):
                    return True
                used.pop()
                for rc in placed:
                    del grid[rc]
            return False

        if not go(sl):
            return None
        return tuple("".join(grid.get((r, c), "#") for c in range(len(shape))) for r in range(len(shape)))


def entries(rows):
    shape = tuple("".join("#" if ch == "#" else "." for ch in row) for row in rows)
    return ["".join(rows[r][c] for r, c in s) for s in slots(shape)]


def acceptable(rows, words):
    es = entries(rows)
    if len(set(es)) != len(es):
        return False
    for a in es:
        for b in es:
            if a != b and a in b:
                return False
    return True


def mentions(clue, w):
    """Whether a clue names the answer w (or a plural or longer form of it), as the word lists' own check reads it."""
    a = norm(w)
    return any(cw in (a, a + "s", a + "es") or (len(a) >= 4 and cw.startswith(a)) for cw in norm(clue.replace("___", " ")).split())


def choose_clues(rows, words, salt, strict=False):
    """One clue for each answer; where a word has several, the choice keeps two clues from quoting one verse.
    strict (the feast grids): no clue may name another answer of the same grid either."""
    es = entries(rows)
    R = random.Random(salt)
    for _ in range(30):
        pick, refs, ok = {}, set(), True
        for w in es:
            opts = words[w]["clues"][:]
            R.shuffle(opts)
            got = None
            for c in opts:
                ref = c[1]
                if ref and not ref.startswith("@") and ref in refs:
                    continue
                if strict and any(mentions(c[0], o) for o in es if o != w):
                    continue
                got = c
                break
            if got is None:
                ok = False
                break
            pick[w] = got
            if got[1] and not got[1].startswith("@"):
                refs.add(got[1])
        if ok:
            return pick
    return None


def build_pool(words, shape_list, want, seed, max_use, allow_hard=True, tries=80000, prior=None):
    """Fills grids until there are `want` good, different puzzles, each word used at most max_use times
    (max_use: a number, or a {length: number} map, as short words must come round more often than long ones)."""
    R = random.Random(seed)
    cap = (lambda w: max_use.get(len(w), max(max_use.values()))) if isinstance(max_use, dict) else (lambda w: max_use)
    usable = [w for w in words if allow_hard or not words[w]["hard"]]
    use = prior if prior is not None else defaultdict(int)
    F = Filler([w for w in usable if use[w] < cap(w)])
    out, seen = [], set()
    # words from the hand list (people, places, liturgy) are favoured over the everyday Scripture fill-ins,
    # and every word less the more it has been used already
    weight = lambda w: (0.45 if words[w].get("verse") else 1.0) / (1 + use[w]) ** 2
    for t in range(tries):
        if len(out) >= want:
            break
        shape = shape_list[t % len(shape_list)]
        # start from one of the least-used five-letter words across the middle (or down the middle), so that the
        # fills spread over the whole list instead of settling on the few words that cross most easily
        fives = sorted(sorted(F.by_len[5]), key=lambda w: (use[w], R.random()))[:40]
        pre = None
        if fives and "".join(r[len(shape) // 2] for r in shape) == "." * len(shape) and shape[len(shape) // 2] == "." * len(shape):
            sw, m = R.choice(fives), len(shape) // 2
            pre = {((m, i) if t % 2 else (i, m)): ch for i, ch in enumerate(sw)}
        rows = F.fill(shape, R, weight, budget=1500, branch=40, pre=pre)
        if not rows or rows in seen:
            continue
        es = entries(rows)
        if not acceptable(rows, words):
            continue
        clues = choose_clues(rows, words, f"{seed}:{len(out)}")
        if not clues:
            continue
        seen.add(rows)
        for w in es:
            use[w] += 1
            if use[w] >= cap(w):
                F.drop(w)
        # each answer's clue, as its place in the word's list of clues
        out.append((rows, "".join(str(words[w]["clues"].index(clues[w])) for w in es)))
        if len(out) % 50 == 0:
            print(f"   {seed}: {len(out)}", flush=True)
    return out, use


def spread(pool, seed):
    """Orders the pool so that a puzzle shares as few answers as possible with the six before it."""
    R = random.Random(seed)
    left = pool[:]
    R.shuffle(left)
    out = []
    while left:
        recent = set()
        for p in out[-6:]:
            recent |= set(entries(p[0]))
        best = min(range(min(len(left), 60)), key=lambda i: len(set(entries(left[i][0])) & recent))
        out.append(left.pop(best))
    return out


def pack(words, pools):
    """The JSON the game reads: the puzzles as rows, and each used word's clues (only the words used)."""
    used = set()
    for p in pools.values():
        for rows, _ in p:
            used |= set(entries(rows))
    return {
        "v": 1,
        "words": {w: {"s": words[w]["shown"], "c": words[w]["clues"]} for w in sorted(used)},
        **{k: ["|".join(rows) + "/" + ci for rows, ci in p] for k, p in pools.items()},
    }


KIDS_WANT = 380

# ---------- the great feasts ----------
# On these days (the calendar's ids: public/data/calendar.json decides the dates, every year) the game shows a grid
# of its own, built from the feast's theme words (feasts_<lang>.txt) and filled out with the everyday list.
FEASTS = ("nativity", "holy_family", "mother_of_god", "epiphany", "baptism_of_lord", "bvm_guadalupe", "bvm_immaculate",
          "easter_sunday", "pentecost", "assumption", "all_saints")
FEAST_MIN = {"": 4, "kids": 3}  # at least this many theme answers in a found grid (3 in one chosen by hand)


PINNED = {}  # (file, feast, kind) -> the grid chosen by hand from the proposals (a line "= ROWS" in the section)


def pinned_grid(rows, theme, fill, seed):
    """A grid chosen by hand: every answer must be a theme or everyday word, and the clues are chosen as for the others."""
    words = {w: v for w, v in fill.items() if not v["hard"]}
    for w, v in theme.items():
        words[w] = {**v, "theme": True}
    shape = tuple("".join("#" if ch == "#" else "." for ch in r) for r in rows)
    if shape not in [tuple(s.split()) for s in OPEN_SHAPES + OPEN8_SHAPES + KIDS_SHAPES] and shape not in variants(OPEN_SHAPES + OPEN8_SHAPES + KIDS_SHAPES):
        return None, "not one of the open shapes"
    missing = [w for w in entries(rows) if w not in words]
    if missing:
        return None, f"not in the word lists: {missing}"
    if not acceptable(rows, words):
        return None, "an answer twice, or inside another"
    clues = choose_clues(rows, words, seed, strict=True)
    if not clues:
        return None, "no clues that keep clear of each other"
    es = entries(rows)
    return {"g": "|".join(rows), "a": [[words[w]["shown"], *clues[w]] for w in es]}, sum(1 for w in es if words[w].get("theme"))


def load_feasts(lang):
    """feasts_<lang>.txt: sections [feast] and [feast kids] -> {(feast, "" | "kids"): words}, problems."""
    name = f"feasts_{lang}.txt"
    path = HERE / name
    if not path.exists():
        return {}, []
    sections, cur = {}, None
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        m = re.match(r"^\[(\w+)(?: (kids))?\]$", line.strip())
        if m:
            cur = (m.group(1), m.group(2) or "")
            sections.setdefault(cur, [])
        elif cur and line.startswith("="):
            PINNED[(path.name, *cur)] = tuple(line[1:].strip().split("|"))
        elif cur:
            sections[cur].append((n, line))
    out, problems = {}, []
    for key, lines in sections.items():
        if key[0] not in FEASTS:
            problems.append(f"{name}: unknown feast [{key[0]}]")
            continue
        out[key], p = load(name, lang, lines)
        problems += p
    return out, problems


def feast_grid(theme, fill, shape_list, seed, budget=1500, keep=0):
    """The feast's grid: theme words are placed first, as many as fit (a small search over each shape that keeps
    every other slot fillable), then the rest is filled from the everyday list. Theme clues win over the everyday
    ones. Returns ({"g": rows, "a": [[shown, clue, link], ...]} with the answers in build order, theme count)."""
    words = {w: v for w, v in fill.items() if not v["hard"]}
    for w, v in theme.items():
        words[w] = {**v, "theme": True}
    R = random.Random(seed)
    F = Filler(sorted(words))
    weight = lambda w: 60.0 if words[w].get("theme") else (0.2 if words[w].get("verse") else 1.0)
    by_len = defaultdict(list)
    for w in sorted(theme):
        by_len[len(w)].append(w)
    best, best_score = None, None
    found, seen = [], set()
    for si, shape in enumerate(shape_list):
        sl = sorted(slots(shape), key=lambda s: -len(s))
        grid, used, nodes = {}, [], [0]
        pool = {k: sorted(v, key=lambda w: (not theme[w].get("core"), R.random())) for k, v in by_len.items()}

        def open_ok():
            for s in sl:
                if all(rc in grid for rc in s):
                    continue
                if not any(w not in used for w in F.candidates(s, grid)):
                    return False
            return True

        def finish(count):
            nonlocal best, best_score
            if best_score and count < best_score[0] and not keep:
                return  # count: theme words placed, the core ones counted twice
            for _ in range(3):
                rows = F.fill(shape, R, weight, budget=3000, branch=40, pre=dict(grid))
                if rows and acceptable(rows, words):
                    break
            else:
                return
            es = entries(rows)
            clues = choose_clues(rows, words, f"{seed}:{si}:{nodes[0]}", strict=True)
            if not clues:
                return
            n = sum(1 for w in es if words[w].get("theme"))
            core = sum(1 for w in es if words[w].get("core"))
            score = (n + core, n * 10 // len(es), -sum(1 for w in es if words[w].get("verse")))
            if keep and rows not in seen:
                seen.add(rows)
                found.append((score, rows, clues))
            if core < 2:
                return
            if best_score is None or score > best_score:
                best, best_score = (rows, clues), score

        def go(i, count):
            nodes[0] += 1
            if nodes[0] > budget or (best_score and not keep and count + 2 * (len(sl) - i) < best_score[0]):
                return
            if i == len(sl):
                finish(count)
                return
            s = sl[i]
            if all(rc in grid for rc in s):
                w = "".join(grid[rc] for rc in s)
                return go(i + 1, count + (1 + bool(theme[w].get("core")) if w in theme else 0))
            for w in pool.get(len(s), ()):
                if w in used or any(w in u or u in w for u in used) or any(grid.get(rc, ch) != ch for rc, ch in zip(s, w)):
                    continue
                placed = [rc for rc in s if rc not in grid]
                for rc, ch in zip(s, w):
                    grid[rc] = ch
                used.append(w)
                if open_ok():
                    go(i + 1, count + 1 + bool(theme[w].get("core")))
                used.pop()
                for rc in placed:
                    del grid[rc]
            go(i + 1, count)

        # each choice for the longest slot gets a search of its own, so that one choice cannot use up the budget
        for w in [*pool.get(len(sl[0]), ()), None]:
            nodes[0] = 0
            if w is None:
                go(1, 0)
                continue
            for rc, ch in zip(sl[0], w):
                grid[rc] = ch
            used.append(w)
            if open_ok():
                go(1, 1 + bool(theme[w].get("core")))
            used.pop()
            grid.clear()
    if keep:
        found.sort(key=lambda x: x[0], reverse=True)
        return [(s, r, c) for s, r, c in found[:keep]]
    if not best:
        return None, 0
    rows, clues = best
    n = sum(1 for w in entries(rows) if words[w].get("theme"))
    return {"g": "|".join(rows), "a": [[words[w]["shown"], *clues[w]] for w in entries(rows)]}, n


def feast_pools(lang, main_words, kid_words):
    """{"f": {feast: grid}, "fk": {feast: Kids grid}} for one language."""
    lists, problems = load_feasts(lang)
    for p in problems:
        print("  ", p)
    if problems:
        sys.exit(1)
    out = {"f": {}, "fk": {}}
    failed = False
    for (feast, kind), theme in sorted(lists.items()):
        kids = kind == "kids"
        fill = kid_words if kids else main_words
        # every open shape, the Kids ones too: the more shapes, the more theme words fit together
        shape_list = variants(OPEN_SHAPES) + variants(OPEN8_SHAPES) + variants(KIDS_SHAPES)
        seed = f"feast-{lang}-{feast}-{kind or 'std'}"
        pin = PINNED.get((f"feasts_{lang}.txt", feast, kind))
        if pin:
            grid, n = pinned_grid(pin, theme, fill, seed)
            if not grid:
                print(f"   {lang} {feast} {kind}: the chosen grid {'|'.join(pin)}: {n}")
                failed = True
                continue
        else:
            grid, n = feast_grid(theme, fill, shape_list, seed)
        need = 3 if pin else FEAST_MIN[kind]
        if not grid or n < need:
            print(f"   {lang} {feast} {kind}: no grid with {need} theme answers (best {n})")
            failed = True
            continue
        out["fk" if kids else "f"][feast] = grid
        print(f"{lang} {feast:16} {kind or 'std':4} {n} theme  {grid['g']}")
    if failed:
        sys.exit(1)
    return out


def propose(lang, feast, kind):
    """Prints the best grids the search finds for one feast, for a person to choose one and pin it ("= ROWS")."""
    main_words, _ = load(f"{lang}.txt", lang)
    if (HERE / f"verses_{lang}.txt").exists():
        for k, v in load(f"verses_{lang}.txt", lang)[0].items():
            v["verse"] = True
            main_words.setdefault(k, v)
    kid_words = load(f"kids_{lang}.txt", lang)[0]
    theme = load_feasts(lang)[0][(feast, kind)]
    fill = kid_words if kind else main_words
    shapes_ = variants(OPEN_SHAPES) + variants(OPEN8_SHAPES) + variants(KIDS_SHAPES)
    shown = set()
    for score, rows, clues in feast_grid(theme, fill, shapes_, f"feast-{lang}-{feast}-{kind or 'std'}", keep=4000):
        key = frozenset(w for w in entries(rows) if w in theme)
        if key in shown or len(shown) >= 12:
            continue
        shown.add(key)
        print(f"\n= {'|'.join(rows)}   score {score}")
        for w in entries(rows):
            mark = "**" if theme.get(w, {}).get("core") else "* " if w in theme else "  "
            print(f"   {mark} {w:6} {clues[w][0]}  [{clues[w][1]}]")


def main():
    if "--propose" in sys.argv:  # --propose en nativity [kids]
        a = sys.argv[sys.argv.index("--propose") + 1:]
        return propose(a[0], a[1], "kids" if "kids" in a[2:] else "")
    check_only = "--check" in sys.argv
    report = []
    bad = False
    lists = {}
    for lang in ("en", "es"):
        for kind in ("", "kids_"):
            name = f"{kind}{lang}.txt"
            if not (HERE / name).exists():
                continue
            w, problems = load(name, lang)
            extra = HERE / f"verses_{lang}.txt"
            if not kind and extra.exists():
                # everyday words with Scripture fill-in clues: they help the grid fill; the hand list wins a tie
                w2, p2 = load(extra.name, lang)
                for k, v in w2.items():
                    v["verse"] = True
                    w.setdefault(k, v)
                problems += p2
            lists[(lang, kind)] = w
            for p in problems:
                print("  ", p)
            bad |= bool(problems)
            report.append(f"{name}: {len(w)} words")
        fl, fp = load_feasts(lang)
        for p in fp:
            print("  ", p)
        bad |= bool(fp)
        if fl:
            report.append(f"feasts_{lang}.txt: {len(fl)} lists, {sum(len(v) for v in fl.values())} words")
    print("\n".join(report))
    if bad:
        print("word list problems above")
        if check_only or "--force" not in sys.argv:
            sys.exit(1)
    if check_only:
        return
    s5 = shapes(5, 2, 8)
    s4 = shapes(4, 2, 4)
    by_black = defaultdict(list)
    for s in s5:
        by_black[sum(r.count("#") for r in s)].append(s)
    print("5x5 shapes by black squares:", {k: len(v) for k, v in sorted(by_black.items())}, " 4x4 shapes:", len(s4))
    # Difficulty: Sunday to Wednesday (l1) are open grids without the harder words; Thursday and Friday (l2) open
    # grids with them; Saturday (l3) fully interlocking grids, where every square is checked by two answers.
    open_, open8, full = variants(OPEN_SHAPES), variants(OPEN8_SHAPES), by_black[8] + by_black[6]
    caps = {3: 20, 4: 12, 5: 8}
    cfg = {lang: {"l3": (full, 56, caps, True), "l2": (open_, 108, caps, True), "l1": (open_ + open8, 212, caps, False)} for lang in ("en", "es")}
    only = sys.argv[sys.argv.index("--lang") + 1] if "--lang" in sys.argv else None
    for lang in ("en", "es"):
        if (lang, "") not in lists or (only and lang != only):
            continue
        words = lists[(lang, "")]
        pools, uses = {}, defaultdict(int)
        for lvl, (shape_list, want, cap, hard) in cfg[lang].items():
            p, use = build_pool(words, shape_list, want, f"bible-mini-{lang}-{lvl}", cap, allow_hard=hard, prior=uses)
            pools[lvl] = spread(p, f"order-{lang}-{lvl}")
            print(f"{lang} {lvl}: {len(p)} puzzles")
        kw = lists.get((lang, "kids_"))
        if kw:
            p, _ = build_pool(kw, variants(KIDS_SHAPES), KIDS_WANT, f"bible-mini-{lang}-kids", {3: 24, 4: 16, 5: 12})
            pools["k"] = spread(p, f"order-{lang}-k")
            print(f"{lang} kids: {len(p)} puzzles")
            words = {**words, **{k: v for k, v in kw.items()}}
            # a word in both lists keeps the Kids clue only in the Kids pool: stored apart
            out = pack(lists[(lang, "")], {k: v for k, v in pools.items() if k != "k"})
            out["kwords"] = pack(kw, {"k": pools["k"]})["words"]
            out["k"] = ["|".join(r) + "/" + ci for r, ci in pools["k"]]
        else:
            out = pack(words, pools)
        out.update(feast_pools(lang, lists[(lang, "")], lists.get((lang, "kids_"), {})))
        (DATA / ("crossword.json" if lang == "en" else "crossword_es.json")).write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        top = sorted(uses.items(), key=lambda x: -x[1])[:12]
        print(f"{lang}: {len(out['words'])} words used; most used {top}")


if __name__ == "__main__":
    main()
