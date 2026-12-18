"""Draw the phone app's icons, splash screens and notification icon from the same mark as the website.

  python3 scripts/build_app_assets.py

Writes into the native projects in app/ios and app/android (made by `npx cap add`), replacing Capacitor's
placeholder art. The mark is build_web.icon(): a gold cross with three light nodes on lapis.
Run it again only if the mark changes; the results are committed.
"""
from pathlib import Path

from PIL import Image, ImageDraw

from build_web import GOLD, LAPIS, VELLUM, icon

ROOT = Path(__file__).resolve().parent.parent
IOS = ROOT / "app/ios/App/App/Assets.xcassets"
RES = ROOT / "app/android/app/src/main/res"
PAPER = (245, 239, 227)  # the app's light background (#f5efe3)


def cross(size, scale, fg, nodes=None, bg=(0, 0, 0, 0)):
    """The mark alone on a transparent (or given) square: for adaptive-icon foregrounds and notifications."""
    img = Image.new("RGBA", (size, size), bg)
    d = ImageDraw.Draw(img)
    s = size * scale
    cx, cy, w = size / 2, size / 2, max(2, int(size * scale * 0.096))
    top, bot = cy - s / 2, cy + s / 2
    arm = cy - s * 0.16
    d.line([(cx, top), (cx, bot)], fill=fg, width=w)
    d.line([(cx - s * 0.3, arm), (cx + s * 0.3, arm)], fill=fg, width=w)
    r = size * scale * 0.058
    for x, y in [(cx - s * 0.3, arm), (cx + s * 0.3, arm), (cx, bot)]:
        d.ellipse([x - r, y - r, x + r, y + r], fill=nodes or fg)
    return img


def splash(w, h):
    img = Image.new("RGB", (w, h), PAPER)
    n = int(min(w, h) * 0.28)
    tile = icon(n * 2).resize((n, n), Image.LANCZOS)
    mask = Image.new("L", (n, n), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, n - 1, n - 1], radius=n * 0.22, fill=255)
    img.paste(tile, ((w - n) // 2, (h - n) // 2), mask)
    return img


def main():
    # iOS: one 1024 px icon (Xcode makes the rest; no transparency allowed; the inset mark clears the corner mask)
    icon(1024, maskable=True).save(IOS / "AppIcon.appiconset/AppIcon-512@2x.png")
    for f in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        splash(2732, 2732).save(IOS / "Splash.imageset" / f)
    # Android launcher icons: legacy square + round, and the adaptive foreground (108 dp, mark inside the 66 dp safe zone)
    for dpi, k in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
        d = RES / f"mipmap-{dpi}"
        n = int(48 * k)
        icon(n).save(d / "ic_launcher.png")
        rnd = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        mask = Image.new("L", (n * 4, n * 4), 0)
        ImageDraw.Draw(mask).ellipse([0, 0, n * 4 - 1, n * 4 - 1], fill=255)
        rnd.paste(icon(n, maskable=True), (0, 0), mask.resize((n, n), Image.LANCZOS))
        rnd.save(d / "ic_launcher_round.png")
        cross(int(108 * k), 0.46, GOLD, VELLUM).save(d / "ic_launcher_foreground.png")
        # notification icon: Android shows only the shape, tinted with iconColor (capacitor.config.json)
        nd = RES / f"drawable-{dpi}"
        nd.mkdir(exist_ok=True)
        cross(int(24 * k), 0.8, (255, 255, 255, 255)).save(nd / "ic_stat_cross.png")
    for orient, sizes in {"port": [(320, 480), (480, 800), (720, 1280), (960, 1600), (1280, 1920)],
                          "land": [(480, 320), (800, 480), (1280, 720), (1600, 960), (1920, 1280)]}.items():
        for dpi, (w, h) in zip(("mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"), sizes):
            splash(w, h).save(RES / f"drawable-{orient}-{dpi}/splash.png")
    splash(480, 320).save(RES / "drawable/splash.png")
    (RES / "values/ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#%02X%02X%02X</color>\n</resources>\n' % LAPIS,
        encoding="utf-8")
    print("app icons and splash screens written")


if __name__ == "__main__":
    main()
