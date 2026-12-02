"""Download the catalog's paintings that are not yet in site/art/ (WebP, at most 1200 px and about 120 KB each).

  ART_CONTACT="you@example.org" python3 scripts/art/fetch_art.py [--limit N]

Files come straight from upload.wikimedia.org as standard 1280 px thumbnails (never originals of large files),
one at a time with a pause between them. Wikimedia's robot policy (https://w.wiki/4wJS) asks automated clients
for a User-Agent with contact details; without ART_CONTACT the requests are heavily rate-limited.
Run scripts/art/build_art.py afterwards, then look at every new picture before publishing.
"""
import hashlib
import io
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CAT, ART = ROOT / "scripts/art/catalog.json", ROOT / "site/art"
contact = os.environ.get("ART_CONTACT", "").strip()
UA = {"User-Agent": f"DailyCatholicArtFetch/2.0 ({contact or 'static site build script'}) python-urllib"}


def url(file, width):
    name = file.removeprefix("File:").replace(" ", "_")
    h = hashlib.md5(name.encode("utf-8")).hexdigest()
    q = urllib.parse.quote(name)
    if width and width <= 1280:
        return f"https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{q}"
    return f"https://upload.wikimedia.org/wikipedia/commons/thumb/{h[0]}/{h[:2]}/{q}/1280px-{q}"


def get(u):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or attempt == 5:
                raise
            wait = min(int(e.headers.get("Retry-After") or 60), 900)
            print(f"  rate-limited, waiting {wait}s", flush=True)
            time.sleep(wait + 5)


def save(raw, out):
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    im.thumbnail((1200, 1200), Image.LANCZOS)
    for q in (82, 76, 70, 64, 58, 52):
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=q, method=6)
        if buf.tell() <= 120_000:
            break
    else:
        im.thumbnail((1000, 1000), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=60, method=6)
    out.write_bytes(buf.getvalue())
    return buf.tell() // 1024


def main():
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 10**6
    works = json.load(open(CAT, encoding="utf-8"))["works"]
    todo = [(k, w) for k, w in works.items() if not (ART / f"{k}.webp").exists()][:limit]
    print(f"{len(todo)} to fetch")
    for i, (k, w) in enumerate(todo):
        u = url(w["file"], w.get("width"))
        try:
            kb = save(get(u), ART / f"{k}.webp")
            print(f"ok {k} {kb} KB", flush=True)
        except Exception as e:  # keep going; a later run retries
            print(f"FAILED {k}: {e}", flush=True)
        if i + 1 < len(todo):
            time.sleep(10)


if __name__ == "__main__":
    main()
