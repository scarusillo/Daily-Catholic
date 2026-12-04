#!/usr/bin/env python3
"""Nationwide Catholic church dataset for "Find a Church", built from OpenStreetMap.

    python3 scripts/churches_data.py fetch [--budget-min 300] [--only CT,NY]
    python3 scripts/churches_data.py build
    python3 scripts/churches_data.py report

fetch  pulls each US state/territory from the Overpass API (oldest first, politely paced, with retries and
       mirror fallback) into data/churches/states/US-XX.json. A state that comes back empty or much smaller
       than the copy we already have is REJECTED: the old file stays and the command exits 1 at the end, so
       a bad pull never replaces good data. It stops starting new states once the time budget is used, so a
       full refresh can span several runs (the next run continues with the stalest states).
build  turns the state files into the app's static tiles: public/data/churches/index.json plus
       public/data/churches/t/<lat>_<lon>.json (1 degree x 1 degree), one church per line.
report prints counts and sizes.

Which churches are included
  * denomination tag in the Catholic list (Latin and Eastern Catholic)            -> confirmed
  * religion=christian with NO denomination tag, when the name looks Catholic:
      - name says "Catholic" / "Católica" / "R.C." / "RC Church"                     -> confirmed
      - name starts like a Catholic dedication ("St. ", "Our Lady", "Sacred Heart") -> unconfirmed
  * names with non-Catholic words (Lutheran, Episcopal, Orthodox, Baptist, ...) and churches tagged with
    any other denomination are left out.
Data © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright).
"""
import json, math, re, sys, time, urllib.parse, urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data/churches/states"
META = ROOT / "data/churches/meta.json"
WIKI = ROOT / "data/churches/wikidata.json"
OUT = ROOT / "public/data/churches"

UA = "TheDailyCatholicApp-churches/1.0 (weekly parish-finder refresh; +https://thedailycatholicapp.com)"
MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]

# keep in sync with site/parish.js (DENOMS, CATH_NAME, NAME_PAT, NON_CATH, BAD_CATH)
DENOMS = {"catholic", "roman_catholic", "byzantine_catholic", "ukrainian_greek_catholic", "greek_catholic", "maronite",
          "melkite", "chaldean_catholic", "syro-malabar", "syro_malabar", "syro-malankara", "armenian_catholic",
          "ruthenian", "coptic_catholic", "syriac_catholic", "romanian_greek_catholic", "slovak_greek_catholic", "latin"}
NAME_PAT = re.compile(
    r"^(?:(?:the\s+)?(?:church|parish|chapel|basilica|shrine|cathedral|iglesia|parroquia|capilla|catedral|santuario|ermita|mission|misi[oó]n)\s+(?:of\s+(?:the\s+)?|de\s+(?:la\s+|los\s+)?)?)?"
    r"(?:St\.?\s|Ste\.?\s|Saint\s|Saints\s|Sts\.?\s|San\s|Santa\s|Santo\s|Sant[ií]sim|Santisim|Our\s+Lady|Our\s+Mother|Nuestra\s+Se|Holy\s|Sacred\s+Heart|Immaculate|Blessed\s+Sacrament|"
    r"Blessed\s+(?:Virgin|Mother|Trinity)|Christ\s+the\s+King|Corpus\s+Christi|Most\s+(?:Holy|Blessed|Precious|Sacred|Pure)|Assumption|Resurrection|Transfiguration|"
    r"Annunciation|Visitation|Nativity|Presentation|Epiphany|Precious\s+Blood|Divine\s+(?:Mercy|Savior|Saviour|Child|Infant)|Infant\s+(?:Jesus|of\s+Prague)|Queen\s+of|Mother\s+of|"
    r"Mary\s+(?:Immaculate|Queen|Mother|Help|Star|Our|Gate)|Cathedral\s+of|Basilica|Shrine\s+of|National\s+Shrine|Notre\s+Dame|Sagrad[oa]|Inmaculad[oa]|Madre\s+de|Cristo\s+Rey|"
    r"Sant[ií]simo|Guadalupe|Good\s+Shepherd|Little\s+Flower|Mater\s|Regina\s|Stella\s+Maris|Ave\s+Maria)", re.I)
CATH_NAME = re.compile(r"\bcatholic\b|\bcat[oó]lic[ao]\b|\bR\.\s?C\.(?=\s|$)|\bRC\s+(?:church|chapel|parish)\b|\bRC$", re.I)
# names that say Catholic but are not in communion with Rome
BAD_CATH = re.compile(r"old\s+catholic|old\s+roman|polish\s+national|national\s+catholic|independent\s+catholic|ecumenical\s+catholic|liberal\s+catholic|"
                      r"anglican\s+catholic|catholic\s+apostolic|american\s+catholic|reformed\s+catholic|evangelical\s+catholic|charismatic\s+episcopal", re.I)
NON_CATH = re.compile(
    r"episcopal|lutheran|baptist|orthodox|coptic|methodist|presbyterian|anglican|congregational|reformed|pentecostal|apostolic|evangelical|"
    r"\bA\.\s?M\.\s?E\.|\bAME\b|\bA\.?M\.?E\.?\s?Zion|adventist|church\s+of\s+god|church\s+of\s+christ|\bbible\b|unitarian|christian\s+science|"
    r"nazarene|assembl(?:y|ies)\s+of\s+god|latter[\s-]day|kingdom\s+hall|jehovah|mennonite|moravian|\bU\.?C\.?C\.?\b|united\s+church|"
    r"\btemple\b|wesleyan|brethren|quaker|friends\s+meeting|covenant|vineyard|salvation\s+army|spiritualist|swedenborg|new\s+jerusalem|"
    r"full\s+gospel|foursquare|disciples\s+of\s+christ|church\s+of\s+jesus\s+christ|seventh[\s-]day|mormon|non[\s-]?denominational|"
    r"calvary\s+chapel|missionary\s+baptist|iglesia\s+de\s+dios|iglesia\s+evang|iglesia\s+bautista|pentecostal|metodista|adventista|"
    r"testigos\s+de|asamblea|templo|\bmisi[oó]n\s+cristiana|ministr(?:y|ies)|tabernacle|fellowship|worship\s+center", re.I)

STATES = """AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND
OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY""".split()
TERRITORIES = ["PR", "GU", "VI", "AS", "MP"]
MIN_FIRST = {"AS": 1, "MP": 1, "GU": 3, "VI": 3}  # a first pull below this is implausible (default 20)
KEEP_RATIO = 0.85  # a refresh must keep at least 85% of the previous count


def classify(tags):
    """-> (keep, confirmed)"""
    name = (tags.get("name") or "").strip()
    if not name:
        return False, False
    d = tags.get("denomination")
    says_cath = bool(CATH_NAME.search(name)) and not BAD_CATH.search(name)
    if NON_CATH.search(name) and not says_cath:
        return False, False
    if BAD_CATH.search(name):
        return False, False
    if d:
        return norm_denom(d) in DENOMS, norm_denom(d) in DENOMS
    if says_cath:
        return True, True
    return bool(NAME_PAT.search(name)), False


def norm_denom(d):
    return re.sub(r"[\s]+", "_", d.strip().lower())


def query(area):
    a = f'area["ISO3166-2"="US-{area}"]["admin_level"="4"]' if area in STATES else f'(area["ISO3166-1"="{area}"];area["ISO3166-2"="US-{area}"];)'
    return (f'[out:json][timeout:600];{a}->.a;('
            f'nwr["amenity"="place_of_worship"]["religion"="christian"]["denomination"~"catholic|maronite|melkite|ruthenian|syro|chaldean|latin",i](area.a);'
            f'nwr["amenity"="place_of_worship"]["religion"="christian"][!"denomination"]["name"](area.a););out center tags qt;')


def overpass(q, log):
    """try each mirror, up to four rounds with growing pauses (the public servers are often briefly "at
    capacity"); a 200 that isn't Overpass JSON counts as a failure"""
    last = None
    for attempt in range(4):
        for url in MIRRORS:
            t0 = time.time()
            try:
                req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=700) as r:
                    body = r.read()
                js = json.loads(body)
                if "elements" not in js:
                    raise ValueError("no elements")
                if js.get("remark") and "error" in js["remark"].lower():
                    raise ValueError("remark: " + js["remark"][:200])
                log(f"    {url.split('/')[2]}: {len(js['elements'])} elements in {time.time() - t0:.0f}s")
                return js["elements"], url.split("/")[2]
            except Exception as e:  # noqa: BLE001 — any failure moves on to the next mirror
                last = e
                log(f"    {url.split('/')[2]}: failed after {time.time() - t0:.0f}s ({str(e)[:160]})")
                time.sleep(10)
        if attempt < 3:
            time.sleep(60 * 2 ** attempt)
    raise RuntimeError(f"all mirrors failed: {last}")


def compact(el):
    """OSM element -> [name, lat, lon, confirmed, address, city, website, phone, mass, confession, rite, cathedral]"""
    t = el.get("tags", {})
    keep, conf = classify(t)
    if not keep:
        return None
    lat, lon = el.get("lat", el.get("center", {}).get("lat")), el.get("lon", el.get("center", {}).get("lon"))
    if lat is None:
        return None
    street = " ".join(x for x in [t.get("addr:housenumber"), t.get("addr:street")] if x)
    addr = ", ".join(x for x in [street, t.get("addr:city"), t.get("addr:state")] if x)
    d = t.get("denomination")
    rite = "" if not d or norm_denom(d) in ("catholic", "roman_catholic", "latin") else norm_denom(d)
    row = [t["name"].strip(), round(lat, 5), round(lon, 5), 1 if conf else 0, addr, t.get("addr:city", ""),
           t.get("website") or t.get("contact:website") or "", t.get("phone") or t.get("contact:phone") or "",
           t.get("service_times") or t.get("service_times:mass") or t.get("opening_hours:mass") or "",
           t.get("service_times:confession") or t.get("opening_hours:confession") or t.get("confession_times") or t.get("service_times:reconciliation") or "",
           rite, 1 if t.get("building") == "cathedral" else 0, f"{el['type'][0]}{el['id']}", t.get("wikidata", "")]
    return row


def richness(r):
    return (r[3], sum(1 for x in r[4:12] if x))


def dist_m(a, b):
    R, t = 6371000, math.pi / 180
    h = math.sin((b[1] - a[1]) * t / 2) ** 2 + math.cos(a[1] * t) * math.cos(b[1] * t) * math.sin((b[2] - a[2]) * t / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def norm_name(n):
    n = n.lower().replace("’", "'")
    n = re.sub(r"\bsaint\b|\bst\b\.?", "st", n)
    n = re.sub(r"'s\b|s\b", "", n)
    return re.sub(r"[^a-z0-9]", "", n)


def dedupe(rows):
    """same OSM object twice, or the same name within ~150 m (a node and the building way): keep the richer"""
    best = {}
    for r in rows:
        if r[12] not in best or richness(r) > richness(best[r[12]]):
            best[r[12]] = r
    rows = sorted(best.values(), key=richness, reverse=True)
    grid, out = {}, []
    for r in rows:
        k, cell = norm_name(r[0]), (int(r[1] * 500), int(r[2] * 500))  # ~200 m cells
        near = [o for dx in (-1, 0, 1) for dy in (-1, 0, 1) for o in grid.get((cell[0] + dx, cell[1] + dy), [])]
        if any(norm_name(o[0]) == k and dist_m(o, r) < 150 for o in near):
            continue
        grid.setdefault(cell, []).append(r)
        out.append(r)
    return sorted(out, key=lambda r: (r[1], r[2], r[0]))


def load_meta():
    return json.loads(META.read_text()) if META.exists() else {"states": {}}


def write_rows(path, header, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = [json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows]
    path.write_text("{" + header + ',"c":[\n' + ",\n".join(lines) + "\n]}\n", encoding="utf-8")


def fetch(budget_min=300, only=None):
    meta, log = load_meta(), lambda s: print(s, flush=True)
    areas = only or STATES + TERRITORIES
    areas = sorted(areas, key=lambda a: meta["states"].get(a, {}).get("fetched", ""))  # stalest first
    start, rejected, done = time.time(), [], []
    for a in areas:
        if (time.time() - start) / 60 > budget_min:
            log(f"time budget used; {len(areas) - len(done) - len(rejected)} areas left for the next run")
            break
        log(f"{a}:")
        try:
            els, mirror = overpass(query(a), log)
        except Exception as e:  # noqa: BLE001
            log(f"  {a}: FAILED ({e}); keeping the previous data")
            rejected.append(a)
            continue
        rows = dedupe([r for r in (compact(e) for e in els) if r])
        prev = meta["states"].get(a, {}).get("count")
        floor = max(1, math.floor(prev * KEEP_RATIO)) if prev else MIN_FIRST.get(a, 20)
        if len(rows) < floor:
            log(f"  {a}: REJECTED, {len(rows)} churches vs at least {floor} expected (previously {prev}); keeping the previous data")
            rejected.append(a)
            continue
        conf = sum(r[3] for r in rows)
        write_rows(SRC / f"US-{a}.json", f'"area":"{a}"', rows)
        meta["states"][a] = {"fetched": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "count": len(rows),
                             "confirmed": conf, "raw": len(els), "mirror": mirror}
        META.write_text(json.dumps(meta, indent=1, sort_keys=True) + "\n")
        log(f"  {a}: {len(rows)} churches ({conf} confirmed) from {len(els)} elements")
        done.append(a)
        time.sleep(20)  # be polite to a shared public service
    log(f"refreshed {len(done)}: {' '.join(done)}")
    (ROOT / "data/churches/.refreshed").write_text(" ".join(done))
    if rejected:
        log(f"REJECTED / FAILED {len(rejected)}: {' '.join(rejected)}")
    return 1 if rejected else 0


def wiki_verdict(labels):
    """Wikidata labels for religion / diocese / kind of building -> "c" Catholic, "x" another church, "" unknown"""
    text = " | ".join(labels)
    if re.search(r"catholic", text, re.I) and not BAD_CATH.search(text):
        return "c"
    if NON_CATH.search(text) or re.search(r"\bchurch of england\b|protestant|\bunited church\b|\bLDS\b", text, re.I):
        return "x"
    return ""


def wikidata():
    """For churches confirmed only by name, ask Wikidata (when the map links one) what church they belong to:
    religion (P140), diocese (P5607), kind of building (P31). Catholic -> confirmed; another church -> dropped."""
    qids = sorted({r[13] for f in SRC.glob("US-*.json") for r in json.loads(f.read_text())["c"]
                   if len(r) > 13 and not r[3] and re.fullmatch(r"Q\d+", r[13] or "")})
    out, failed = {}, 0
    for i in range(0, len(qids), 250):
        batch = qids[i:i + 250]
        q = ("SELECT ?item ?l WHERE { VALUES ?item { " + " ".join("wd:" + x for x in batch) + " } "
             "{ ?item wdt:P140 ?v } UNION { ?item wdt:P5607 ?v } UNION { ?item wdt:P31 ?v } "
             '?v rdfs:label ?l FILTER(lang(?l) = "en") }')
        for attempt in range(3):
            try:
                req = urllib.request.Request("https://query.wikidata.org/sparql", data=urllib.parse.urlencode({"query": q, "format": "json"}).encode(),
                                             headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
                with urllib.request.urlopen(req, timeout=120) as r:
                    res = json.loads(r.read())["results"]["bindings"]
                labels = {}
                for b in res:
                    labels.setdefault(b["item"]["value"].rsplit("/", 1)[1], []).append(b["l"]["value"])
                for x, ls in labels.items():
                    v = wiki_verdict(ls)
                    if v:
                        out[x] = v
                break
            except Exception as e:  # noqa: BLE001
                print(f"  wikidata batch {i // 250}: {str(e)[:120]}", flush=True)
                time.sleep(30 * (attempt + 1))
        else:
            failed += 1
        time.sleep(2)
    if failed > len(qids) / 250 / 4:
        print(f"wikidata: {failed} batches failed; keeping the previous answers")
        return 1
    WIKI.write_text(json.dumps(out, indent=0, sort_keys=True) + "\n")
    print(f"wikidata: {len(qids)} linked items checked, {sum(v == 'c' for v in out.values())} Catholic, {sum(v == 'x' for v in out.values())} another church")
    return 0


def adopt(src):
    """Put this run's refreshed states on top of the branch as it is now (another run may have committed
    meanwhile): copy only the states we refreshed, with their meta entries, plus the run's logs."""
    src = Path(src)
    done = (src / ".refreshed").read_text().split() if (src / ".refreshed").exists() else []
    ours, meta = json.loads((src / "meta.json").read_text()), load_meta()
    for a in done:
        (SRC / f"US-{a}.json").write_bytes((src / "states" / f"US-{a}.json").read_bytes())
        meta["states"][a] = ours["states"][a]
    META.write_text(json.dumps(meta, indent=1, sort_keys=True) + "\n")
    for f in ("last_run.log", "mirrors.txt", "wikidata.json"):
        if (src / f).exists():
            (ROOT / "data/churches" / f).write_bytes((src / f).read_bytes())
    print(f"adopted {len(done)} refreshed areas: {' '.join(done)}")


def build():
    meta = load_meta()
    wiki = json.loads(WIKI.read_text()) if WIKI.exists() else {}
    rows, up, drop = [], 0, 0
    for f in sorted(SRC.glob("US-*.json")):
        for r in json.loads(f.read_text())["c"]:
            v = wiki.get(r[13]) if len(r) > 13 and not r[3] else None
            if v == "x":
                drop += 1
                continue
            if v == "c":
                r[3], up = 1, up + 1
            rows.append(r)
    print(f"wikidata: {up} confirmed, {drop} left out")
    rows = dedupe(rows)  # churches on a state line come back in both states
    tiles = {}
    for r in rows:
        tiles.setdefault(f"{math.floor(r[1])}_{math.floor(r[2])}", []).append(r[:12])
    if OUT.exists():
        for f in (OUT / "t").glob("*.json"):
            f.unlink()
    for k, rs in tiles.items():
        write_rows(OUT / "t" / f"{k}.json", '"v":1', rs)
    dates = [s["fetched"] for s in meta["states"].values()]
    idx = {"v": 1, "updated": max(dates)[:10] if dates else "", "oldest": min(dates)[:10] if dates else "",
           "fields": ["name", "lat", "lon", "confirmed", "address", "city", "website", "phone", "mass", "confession", "rite", "cathedral"],
           "source": "© OpenStreetMap contributors, ODbL — https://www.openstreetmap.org/copyright",
           "count": len(rows), "confirmed": sum(r[3] for r in rows), "tiles": {k: len(v) for k, v in sorted(tiles.items())}}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "index.json").write_text(json.dumps(idx, separators=(",", ":")) + "\n")
    print(f"{len(rows)} churches ({idx['confirmed']} confirmed) in {len(tiles)} tiles")


def report():
    meta, idx = load_meta(), json.loads((OUT / "index.json").read_text()) if (OUT / "index.json").exists() else {}
    for a, s in sorted(meta["states"].items(), key=lambda x: -x[1]["count"]):
        print(f"{a:3} {s['count']:6} total {s['confirmed']:6} confirmed  {s['fetched']}  via {s['mirror']}")
    missing = [a for a in STATES + TERRITORIES if a not in meta["states"]]
    print("missing:", " ".join(missing) or "none")
    if idx:
        size = sum(f.stat().st_size for f in OUT.rglob("*.json"))
        biggest = max((OUT / "t").glob("*.json"), key=lambda f: f.stat().st_size)
        print(f"tiles: {len(idx['tiles'])}, churches {idx['count']} ({idx['confirmed']} confirmed, {idx['count'] - idx['confirmed']} unconfirmed), "
              f"{size / 1e6:.2f} MB total, largest tile {biggest.name} {biggest.stat().st_size / 1e3:.0f} KB")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "report"
    if cmd == "fetch":
        args = sys.argv[2:]
        budget = float(args[args.index("--budget-min") + 1]) if "--budget-min" in args else 300
        only = args[args.index("--only") + 1].split(",") if "--only" in args else None
        sys.exit(fetch(budget, only))
    elif cmd == "wikidata":
        sys.exit(wikidata())
    elif cmd == "adopt":
        adopt(sys.argv[2])
    elif cmd == "build":
        build()
    else:
        report()
