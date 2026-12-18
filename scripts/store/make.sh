#!/bin/bash
# Store screenshots for docs/store/screenshots (see docs/APP_STORE.md).
#   python3 scripts/build_web.py && (cd dist && python3 -m http.server 8811 &) && bash scripts/store/make.sh
# Needs Node with Playwright (Chromium) and Pillow. Takes about 15 minutes.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."; TMP="$(mktemp -d)"
export PORT=${PORT:-8811}
shot() { local name=$1 FW=$2 FH=$3 VW=$4 only=$5
  local SW=$(python3 -c "print(round($FW*0.84))") SH=$(python3 -c "print($FH-round($FH*0.17))")
  local DPR=$(python3 -c "print($SW/$VW)") VH=$(python3 -c "print(round($VW*$SH/$SW))")
  for lang in en es; do
    mkdir -p "$TMP/raw/$name-$lang"
    node "$HERE/scenes.js" "$TMP/raw/$name-$lang" $lang $VW $VH $DPR $only
    node "$HERE/frame.js" "$TMP/raw/$name-$lang" "$TMP/out/$name/$lang" $lang $FW $FH
  done
}
shot ios-6.9 1290 2796 430
shot ios-6.5 1242 2688 414
shot android-phone 1080 2160 360
shot android-tablet-7 1200 1920 600 1-today,2-rosary,3-crossword,8-church
shot android-tablet-10 1600 2560 800 1-today,2-rosary,3-crossword,8-church
# stores want no transparency: JPEG
python3 - "$TMP/out" "$ROOT/docs/store/screenshots" <<'PY'
import glob, os, sys
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
for f in glob.glob(f"{src}/*/*/*.png"):
    o = os.path.join(dst, os.path.relpath(f, src))[:-4] + ".jpg"
    os.makedirs(os.path.dirname(o), exist_ok=True)
    Image.open(f).convert("RGB").save(o, "JPEG", quality=88, optimize=True)
PY
node "$HERE/graphic.js" "$ROOT/docs/store"
python3 -c "import sys; from PIL import Image; [Image.open(f).convert('RGB').save(f) for f in sys.argv[1:]]" "$ROOT"/docs/store/feature-graphic-*.png
rm -rf "$TMP"
