"""Write public/data/art.json from scripts/art/catalog.json and the paintings present in site/art/.

  python3 scripts/art/build_art.py

Only works whose image exists are published. A feast's painting is kept out of the daily pool of the
season(s) the feast falls in, so the same picture never shows on the feast and again a few days later.
"""
import collections
import json
import urllib.parse
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CAT, ART, OUT, CAL = ROOT / "scripts/art/catalog.json", ROOT / "site/art", ROOT / "public/data/art.json", ROOT / "public/data/calendar.json"
SEASONS = ("advent", "christmas", "lent", "triduum", "easter", "ordinary")


def main():
    cat = json.load(open(CAT, encoding="utf-8"))
    items = {}
    for k, w in cat["works"].items():
        f = ART / f"{k}.webp"
        if not f.exists():
            continue
        with Image.open(f) as im:
            width, height = im.size
        it = {"src": f"art/{k}.webp", "title": w["title"], "title_es": w["title_es"], "artist": w["artist"], "date": w["date"], "era": w["era"],
              "license": "Public domain", "source": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(w["file"].replace(" ", "_")),
              "w": width, "h": height}
        if w.get("pos"):
            it["pos"] = w["pos"]
        it["note"] = w["note"]
        items[k] = it
    have = set(items)
    maps = {name: {k: v for k, v in cat[name].items() if v in have} for name in ("feasts", "portraits", "devotions", "mysteries", "steps")}
    # the seasons each feast's painting is shown in, from the calendar
    feast_seasons = collections.defaultdict(set)
    for row in json.load(open(CAL, encoding="utf-8")).values():
        for c in row[4] or []:
            if c[3] in maps["feasts"]:
                feast_seasons[maps["feasts"][c[3]]].add(row[0])
                if row[0] == "lent":
                    feast_seasons[maps["feasts"][c[3]]].add("triduum")
    seasons = {s: [k for k, w in cat["works"].items() if k in have and s in w["pools"] and s not in feast_seasons[k]] for s in SEASONS}
    art = {"items": dict(sorted(items.items())), "seasons": seasons, **maps}
    OUT.write_text(json.dumps(art, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    eras = collections.Counter(i["era"] for i in items.values())
    print(f"{len(items)} of {len(cat['works'])} works present; pools " + ", ".join(f"{s} {len(v)}" for s, v in seasons.items()))
    print("eras: " + ", ".join(f"{e} {n}" for e, n in eras.most_common()))
    unused = sorted(have - {v for m in maps.values() for v in m.values()} - {k for v in seasons.values() for k in v})
    if unused:
        print("not shown anywhere:", ", ".join(unused))
    missing = sorted(set(cat["works"]) - have)
    if missing:
        print(f"{len(missing)} still to fetch (python3 scripts/art/fetch_art.py)")


if __name__ == "__main__":
    main()
