#!/usr/bin/env python3
"""Build the Spanish Bible (Félix Torres Amat) for the app's Spanish mode.

Source: Emendatio's transcription of La Sagrada Biblia, tr. Félix Torres Amat (Barcelona, Montaner y Simón,
1883-1884; a reprint of the 2nd Madrid edition, 1832-1835). The translator died in 1847: the text is in the public
domain. Emendatio's transcription is dedicated to the public domain under CC0 1.0
(https://emendatio.reverdin.eu/en/licenza/, and "Licenza: CC0-1.0" on
https://emendatio.reverdin.eu/bibles/es-torres-amat-1884/).

  curl -LO https://emendatio.reverdin.eu/scarica/es-torres-amat-1884.json
  python3 -I scripts/bible_es/build.py path/to/es-torres-amat-1884.json

The download is checked against SHA256 below (data version 1.0.0, 2026-11-20); a different file stops the build.
The text is kept exactly as printed (1884 spelling: "á", "dia", "Jesus"); only whitespace is tidied.

Versification. Torres Amat follows the Latin Vulgate (Psalms numbered as in the Greek and Latin, Malachi in four
chapters, the Greek parts of Esther gathered at the end, Daniel 3 with the song of the three young men, ...). The app's
references use the World English Bible's numbering (public/data/bible.json). So the Spanish text is laid out on the
English grid: data/bible_es_{ot,nt}.json have the same shape as bible.json, and chapters[c-1][v-1] is the Spanish for
the English chapter c, verse v. Each book is aligned verse by verse with a length-based dynamic programme (Gale &
Church), helped by shared proper names; Psalms and Esther first have their order made to follow the English.
  - a Spanish verse that covers two English verses is written on the first; the second is null ("with the verse before");
  - two Spanish verses that fall in one English verse are joined;
  - a Spanish verse with no English counterpart is joined to the verse before it;
  - an English verse with no Spanish counterpart is "".
  - Psalm titles (numbered verses in Torres Amat, unnumbered in English) become headings, as in bible.json
    (where Torres Amat prints title and first words as one verse, that verse stays verse 1);
    "vulgate" gives, per book, the Torres Amat chapter where each English chapter starts when it differs (Psalms).
Every place where the alignment is not one-to-one is listed in scripts/bible_es/alignment.tsv for review.
"""
import hashlib, json, math, re, sys, unicodedata
from pathlib import Path

SHA256 = "b4ec5390bdb35378ca79c343876f22b81022942ee98bcca56e59bd9e74d8f78a"
DEBUG = "--debug" in sys.argv
ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "public" / "data"
CREDIT = "Torres Amat (1884), dominio público; transcripción Emendatio (CC0)"
# English verses with no Vulgate counterpart at that place: aligned as empty slots
WEB_ONLY = {("rom", 14, 24), ("rom", 14, 25), ("rom", 14, 26)}  # the doxology, which Torres Amat prints at 16:25-27
# (filled in afterwards from 16:25-27, see below)
# Tobit and Sirach: the Vulgate's text differs from the Greek the English follows (longer or shorter
# chapters), but the chapters are the same; aligning them chapter by chapter keeps a long chapter from spilling over
CHAPTERWISE = {"tob", "sir"}
SRC_BOOK = {"est": "ESG", "dan": "DAG"}

NAMES_ES = {
    "gen": "Génesis", "exo": "Éxodo", "lev": "Levítico", "num": "Números", "deu": "Deuteronomio", "jos": "Josué",
    "jdg": "Jueces", "rut": "Rut", "1sa": "1 Samuel", "2sa": "2 Samuel", "1ki": "1 Reyes", "2ki": "2 Reyes",
    "1ch": "1 Crónicas", "2ch": "2 Crónicas", "ezr": "Esdras", "neh": "Nehemías", "tob": "Tobías", "jdt": "Judit",
    "est": "Ester", "1ma": "1 Macabeos", "2ma": "2 Macabeos", "job": "Job", "psa": "Salmos", "pro": "Proverbios",
    "ecc": "Eclesiastés", "sng": "Cantar de los Cantares", "wis": "Sabiduría", "sir": "Eclesiástico", "isa": "Isaías",
    "jer": "Jeremías", "lam": "Lamentaciones", "bar": "Baruc", "ezk": "Ezequiel", "dan": "Daniel", "hos": "Oseas",
    "jol": "Joel", "amo": "Amós", "oba": "Abdías", "jon": "Jonás", "mic": "Miqueas", "nam": "Nahúm", "hab": "Habacuc",
    "zep": "Sofonías", "hag": "Ageo", "zec": "Zacarías", "mal": "Malaquías", "mat": "Mateo", "mrk": "Marcos",
    "luk": "Lucas", "jhn": "Juan", "act": "Hechos", "rom": "Romanos", "1co": "1 Corintios", "2co": "2 Corintios",
    "gal": "Gálatas", "eph": "Efesios", "php": "Filipenses", "col": "Colosenses", "1th": "1 Tesalonicenses",
    "2th": "2 Tesalonicenses", "1ti": "1 Timoteo", "2ti": "2 Timoteo", "tit": "Tito", "phm": "Filemón",
    "heb": "Hebreos", "jas": "Santiago", "1pe": "1 Pedro", "2pe": "2 Pedro", "1jn": "1 Juan", "2jn": "2 Juan",
    "3jn": "3 Juan", "jud": "Judas", "rev": "Apocalipsis",
}

# ---------- name anchors: proper names look alike in both languages (Abraham/Abrahan, Jesse/Isai is the exception)
STOP = set("""dios señor senor jesus jesucristo cristo christo jesu espiritu santo padre hijo rey reina y mas pues porque
entonces asi así que el la los las lo un una de del al en por para con como cuando si no ni o u e he ved ay oh mira
amen aleluya israel jerusalen jerusalem juda judá god lord jesus christ spirit holy father son king and but for then so
that the a an of in by to with as when if not nor or behold woe oh amen hallelujah israel jerusalem judah""".split())


def norm_name(w):
    w = unicodedata.normalize("NFD", w.lower())
    w = "".join(ch for ch in w if unicodedata.category(ch) != "Mn")
    for a, b in (("ph", "f"), ("th", "t"), ("ch", "c"), ("qu", "c"), ("k", "c"), ("y", "i"), ("j", "i"), ("z", "s"), ("v", "b"), ("w", "u"), ("h", "")):
        w = w.replace(a, b)
    w = re.sub(r"(.)\1+", r"\1", w)
    return w[:4]


def names(t):
    out = set()
    for m in re.finditer(r"(?<=[^.!?¿¡:;«“\"‘] )([A-ZÁÉÍÓÚÑ][a-záéíóúñü]{2,})", t or ""):
        w = m.group(1)
        if w.lower() in STOP:
            continue
        out.add(norm_name(w))
    return out


# ---------- Gale & Church style alignment of two verse sequences
def align(es, en, ratio, s2, many=3, titles=False):
    """es, en: lists of (text, key). Returns beads [(es_indices, en_indices)], monotone, covering both sequences."""
    n, m = len(es), len(en)
    pa, pb = [0], [0]
    for t, _ in es:
        pa.append(pa[-1] + len(t))
    for t, _ in en:
        pb.append(pb[-1] + len(t))
    nes = [names(t) for t, _ in es]
    nen = [names(t) for t, _ in en]
    # where chapters begin, in each language (a Psalm title, verse "0", opens its chapter)
    ses = [i == 0 or es[i][1][0] != es[i - 1][1][0] for i in range(n)] + [True]
    sen = [j == 0 or en[j][1][0] != en[j - 1][1][0] for j in range(m)] + [True]
    INF = float("inf")
    band = max(40, abs(n - m) + 40)
    # ops: (Spanish verses, English verses, penalty)
    ops = [(1, 1, 0.0), (1, 0, 7.0), (0, 1, 7.0), (2, 1, 4.5), (1, 2, 4.5), (3, 1, 7.0), (1, 3, 7.0)]
    ops += [(k, 1, 6.0 + 0.6 * k) for k in range(4, many + 1)]
    sq = math.sqrt(s2)

    def bead(i0, i1, j0, j1):
        a = pa[i1] - pa[i0]
        b = pb[j1] - pb[j0]
        if b == 0:
            return -1.0 if (j1 - j0 == 1 and i1 - i0 == 1) else 0.0  # an empty English slot (Sirach, Esther)
        if a == 0:
            return 0.0
        d = abs(a - ratio * b) / (sq * math.sqrt(b))
        c = -math.log(max(math.erfc(d / math.sqrt(2)), 1e-12))
        # the two printings mostly agree on where chapters begin: disagreeing, or running a bead across a
        # chapter break, costs something (Psalms 9/10, Daniel 3/4 and the like still pay it where they must)
        if ses[i0] != sen[j0]:
            c += 2.0
        if any(ses[i0 + 1:i1]) or any(sen[j0 + 1:j1]):
            c += 3.0
        if i1 - i0 <= 3 and j1 - j0 <= 3:
            sh = len((nes[i0] if i1 - i0 == 1 else set().union(*nes[i0:i1])) & (nen[j0] if j1 - j0 == 1 else set().union(*nen[j0:j1])))
            c -= 2.5 * min(sh, 3)
        return c

    cost = [dict() for _ in range(n + 1)]
    back = [dict() for _ in range(n + 1)]
    cost[0][0] = 0.0
    for i in range(n + 1):
        jc = i * m / max(n, 1)
        ci = cost[i]
        for j in range(max(0, int(jc - band)), min(m, int(jc + band)) + 1):
            if i == 0 and j == 0:
                continue
            best, arg = INF, None
            for di, dj, pen in ops:
                pi, pj = i - di, j - dj
                if pi < 0 or pj < 0:
                    continue
                pc = cost[pi].get(pj)
                if pc is None:
                    continue
                if di == 0 and pb[j] == pb[pj]:
                    c = pc + 0.5  # an English slot left empty on purpose
                elif titles and dj == 0 and es[pi][1][1] <= 2 and sen[j] and j < m:
                    c = pc + 1.0  # a Psalm's title: numbered in Torres Amat, a heading (not a verse) in English
                else:
                    c = pc + pen + bead(pi, i, pj, j)
                if c < best:
                    best, arg = c, (pi, pj)
            if arg:
                ci[j] = best
                back[i][j] = arg
    if m not in cost[n]:
        raise SystemExit("alignment band too narrow")
    beads, cur = [], (n, m)
    while cur != (0, 0):
        p = back[cur[0]][cur[1]]
        beads.append((list(range(p[0], cur[0])), list(range(p[1], cur[1]))))
        cur = p
    return beads[::-1]


def tidy(t):
    return re.sub(r"\s+", " ", t).strip()


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    raw = Path(sys.argv[1]).read_bytes()
    got = hashlib.sha256(raw).hexdigest()
    if got != SHA256:
        raise SystemExit(f"sha256 mismatch: {got} (expected {SHA256}); check the new download before updating SHA256")
    src = json.loads(raw)
    meta, TA = src["meta"], src["text"]
    assert meta.get("licence") == "CC0-1.0", meta.get("licence")
    web = json.loads((DATA / "bible.json").read_text(encoding="utf-8"))

    report, out_books = [], {"OT": [], "NT": []}
    for wb in web["books"]:
        bid = wb["id"]
        sb = TA[SRC_BOOK.get(bid, bid.upper())]
        # Spanish sequence in the order the English reads
        order = [(int(c), int(v)) for c in sorted(sb, key=int) for v in sorted(sb[c], key=int)]
        if bid == "est":
            order = esther_order(sb)
        es = [(tidy(sb[str(c)][str(v)]), (c, v)) for c, v in order]
        # English sequence (Psalm titles are headings there, not verses: Torres Amat's numbered titles become headings)
        en = []
        for ci, ch in enumerate(wb["chapters"], 1):
            for vi, t in enumerate(ch, 1):
                en.append(("" if (bid, ci, vi) in WEB_ONLY else t, (ci, vi)))
        a = sum(len(t) for t, _ in es)
        b = sum(len(t) for t, k in en)
        ratio = a / b
        if bid in CHAPTERWISE:
            beads = []
            for c in range(1, len(wb["chapters"]) + 1):
                ie = [i for i, x in enumerate(es) if x[1][0] == c]
                jn = [j for j, x in enumerate(en) if x[1][0] == c]
                for bi, bj in align([es[i] for i in ie], [en[j] for j in jn], ratio, 12.0 * ratio):
                    beads.append(([ie[i] for i in bi], [jn[j] for j in bj]))
        else:
            beads = align(es, en, ratio, 12.0 * ratio, many=20 if bid == "est" else 3, titles=bid == "psa")
        chapters = [[""] * len(ch) for ch in wb["chapters"]]
        headings = {}
        vulg_start = {}
        prev = None  # (c, v) of the last English verse that received text
        title = []  # Psalm title verses waiting for the psalm they head

        def put(c, v, text):
            cur = chapters[c - 1][v - 1]
            chapters[c - 1][v - 1] = (cur + " " + text).strip() if cur else text

        for ei, ni in beads:
            if DEBUG and bid != "psa" and any(es[i][1][0] != en[j][1][0] for i in ei for j in ni):
                print("cross", bid, [en[j][1] for j in ni], [es[i][1] for i in ei])
            stxt = " ".join(es[i][0] for i in ei)
            skeys = [es[i][1] for i in ei]
            nkeys = [en[j][1] for j in ni]
            for (c, v) in nkeys:
                if v == 1 and skeys and bid == "psa":
                    vulg_start.setdefault(c, skeys[0][0])
            if not (len(ei) == 1 and len(ni) == 1):
                report.append(f"{bid}\t{','.join(f'{c}:{v}' for c, v in nkeys) or '-'}\t{','.join(f'{c}:{v}' for c, v in skeys) or '-'}")
            if not ni and bid == "psa" and all(k[1] <= 2 for k in skeys):  # a Psalm's numbered title
                title += [stxt]
                continue
            if title:
                if nkeys and nkeys[0][1] == 1:
                    headings[str(nkeys[0][0])] = " ".join(title)
                elif prev:
                    put(*prev, " ".join(title))
                title = []
            if not ni:  # Spanish with no English slot: joined to the verse before
                if prev:
                    put(*prev, stxt)
                else:
                    put(1, 1, stxt)
                continue
            if not ei:
                continue  # stays ""
            put(*nkeys[0], stxt)
            for k in nkeys[1:]:
                if chapters[k[0] - 1][k[1] - 1] == "":
                    chapters[k[0] - 1][k[1] - 1] = None
            prev = nkeys[-1]
        if bid == "rom":
            # the English prints the closing doxology at 14:24-26 (the Lectionary's "Romans 16:25-27" is read from
            # there, 4th Sunday of Advent, Year B); Torres Amat prints it at 16:25-27: give it at both places
            for k in range(3):
                chapters[13][23 + k] = tidy(sb["16"][str(25 + k)])
        book = {"id": bid, "name": NAMES_ES[bid], "testament": wb["testament"], "section": wb.get("section")}
        book["chapters"] = chapters
        if headings:
            book["headings"] = headings
        if bid == "psa":
            book["vulgate"] = {str(c): v for c, v in sorted(vulg_start.items()) if v != c}
        out_books[wb["testament"]].append(book)

    for t, books in out_books.items():
        p = DATA / f"bible_es_{t.lower()}.json"
        p.write_text(json.dumps({"translation": CREDIT, "books": books}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(p.relative_to(ROOT), p.stat().st_size // 1024, "KB")
    (Path(__file__).parent / "alignment.tsv").write_text(
        "# English (WEB) verses <TAB> Torres Amat verses, wherever they are not one to one\nbook\tweb\ttorres_amat\n" + "\n".join(report) + "\n", encoding="utf-8")
    print(len(report), "places not one-to-one (scripts/bible_es/alignment.tsv)")


def esther_order(sb):
    """Torres Amat (like the Vulgate) prints the Greek additions to Esther after chapter 10; the English reads them
    where the Greek has them. Put them back in that order so the alignment runs straight through."""
    def r(c, v1, v2):
        return [(c, v) for v in range(v1, v2 + 1) if str(v) in sb.get(str(c), {})]
    def ch(c, v1=1, v2=None):
        return r(c, v1, v2 or len(sb[str(c)]))
    A = ch(11, 2) + ch(12)
    B = ch(13, 1, 7)
    C = ch(13, 8) + ch(14)
    D = ch(15)
    E = ch(16)
    F = ch(10, 4) + ch(11, 1, 1)
    return (A + ch(1) + ch(2) + ch(3, 1, 13) + B + ch(3, 14) + ch(4) + C + D + ch(5) + ch(6) + ch(7)
            + ch(8, 1, 12) + E + ch(8, 13) + ch(9) + ch(10, 1, 3) + F)


if __name__ == "__main__":
    main()
