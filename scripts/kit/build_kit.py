"""Build the parish kit's files into site/kit/ (run by hand when the kit's copy or tags change; the outputs are committed,
so the site build and the deploy need nothing extra).

  pip install qrcode pillow
  python3 scripts/kit/build_kit.py

Makes:
  site/kit/qr/qr-<tag>.svg and .png   a QR code for every tagged link (docs/LINKS.md), English and "-es" Spanish
  site/kit/flyer-en.html, flyer-es.html   the one-page flyers (US Letter), also printable straight from a browser
  site/kit/files/bulletin-box-en.svg/.png, -es   the bulletin ad box, 3.5 x 2 in (PNG at 300 dpi)
  site/kit/files/the-daily-catholic-flyer-en.pdf, -es.pdf, and flyer-en.png / flyer-es.png previews
  the Christmas set (christmas-*.html → files/christmas-*): a full-page flyer and a half-page bulletin insert (two to a
  Letter page, cut in half), each as PDF + PNG, and a square post and a Story picture, all with the app's own Nativity
  scene (files/christmas-scene.svg, drawn by scripts/kit/scene.js from site/nativity.js)
The PDFs and PNGs are drawn by scripts/kit/render.js with Playwright's Chromium (Node, `require("playwright")`).
"""
import base64
import html
import subprocess
from pathlib import Path

import qrcode
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
KIT = ROOT / "site/kit"
FONTS = ROOT / "site/vendor/fonts"
SITE = "https://thedailycatholicapp.com/"
# every channel tag; each also exists with "-es" for Spanish-language material (docs/LINKS.md)
TAGS = ["bulletin", "flyer", "pulpit", "email", "facebook", "instagram", "whatsapp", "youth", "ocia", "rcia", "school", "qr", "christmas", "christmas-social"]


def tagged(tag):
    return f"{SITE}?from={tag}"


def matrix(url):
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=4)
    q.add_data(url)
    q.make(fit=True)
    return q.get_matrix()  # includes the 4-module quiet zone


def qr_path(m):
    """One SVG path for the dark modules, in module units; runs of modules in a row are merged."""
    d = []
    for y, row in enumerate(m):
        x = 0
        while x < len(row):
            if row[x]:
                s = x
                while x < len(row) and row[x]:
                    x += 1
                d.append(f"M{s} {y}h{x - s}v1h-{x - s}z")
            else:
                x += 1
    return "".join(d)


def qr_svg(url):
    m = matrix(url)
    n = len(m)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" width="{n * 8}" height="{n * 8}" shape-rendering="crispEdges">'
            f'<title>{html.escape(url)}</title><rect width="{n}" height="{n}" fill="#fff"/><path fill="#000" d="{qr_path(m)}"/></svg>\n')


def qr_png(url, path, target=1200):
    m = matrix(url)
    n = len(m)
    box = max(1, target // n)
    img = Image.new("1", (n, n), 1)
    img.putdata([0 if v else 1 for row in m for v in row])
    img = img.resize((n * box, n * box), Image.NEAREST)
    img.save(path, dpi=(300, 300), optimize=True)


def font_face(family, weight, file):
    b64 = base64.b64encode((FONTS / file).read_bytes()).decode()
    return f'@font-face{{font-family:"{family}";font-weight:{weight};src:url(data:font/woff2;base64,{b64}) format("woff2")}}'


# ---------- bulletin box: 3.5 x 2 in, in points (252 x 144) ----------
BOX = {
    "en": {"lines": ["Today’s Mass readings,", "the saint of the day,", "prayers and Bible games."],
           "promise": "Free · No ads · No account", "scan": "Scan, or visit", "lang": "en"},
    "es": {"lines": ["Lecturas de la Misa,", "el santo del día, oraciones", "y juegos bíblicos."],
           "promise": "Gratis · Sin anuncios · Sin registro", "scan": "Escanea o visita", "lang": "es"},
}


def bulletin_svg(lang):
    c = BOX[lang]
    url = tagged("bulletin" if lang == "en" else "bulletin-es")
    m = matrix(url)
    n = len(m)
    qs = 100  # the QR's side, quiet zone included (about 1.4 in)
    qx, qy = 4, 38
    fonts = font_face("Alegreya SC", 700, "alegreya-sc-latin-700-normal.woff2") + \
        font_face("Alegreya Sans", 400, "alegreya-sans-latin-400-normal.woff2") + \
        font_face("Alegreya Sans", 700, "alegreya-sans-latin-700-normal.woff2")
    tx = 104
    lines = "".join(f'<tspan x="{tx}" dy="{0 if i == 0 else 12}">{html.escape(t)}</tspan>' for i, t in enumerate(c["lines"]))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" lang="{c["lang"]}" width="3.5in" height="2in" viewBox="0 0 252 144">
<title>The Daily Catholic: {html.escape(url)}</title>
<style>{fonts}
.t{{font-family:"Alegreya SC","Alegreya",Georgia,serif;font-weight:700}}
.s{{font-family:"Alegreya Sans","Segoe UI",Arial,sans-serif}}
.b{{font-weight:700}}</style>
<rect width="252" height="144" fill="#fff"/>
<rect x="2.5" y="2.5" width="247" height="139" rx="9" fill="none" stroke="#000" stroke-width="1.4"/>
<g transform="translate(14 11)"><rect width="21" height="21" rx="4.6" fill="#27448f"/><path d="M10.5 4.2v12.6M6.2 8.6h8.6" stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none"/></g>
<text class="t" x="42" y="28.5" font-size="21" fill="#000">The Daily Catholic</text>
<g transform="translate({qx} {qy}) scale({qs / n})" shape-rendering="crispEdges"><rect width="{n}" height="{n}" fill="#fff"/><path fill="#000" d="{qr_path(m)}"/></g>
<text class="s" x="{tx}" y="56" font-size="10.4" fill="#000">{lines}</text>
<text class="s b" x="{tx}" y="100" font-size="9.6" fill="#000">{html.escape(c["promise"])}</text>
<line x1="{tx}" y1="107" x2="240" y2="107" stroke="#000" stroke-width=".6"/>
<text class="s" x="{tx}" y="119.5" font-size="8.6" fill="#333">{html.escape(c["scan"])}</text>
<text class="s b" x="{tx}" y="131" font-size="10.4" fill="#000">thedailycatholicapp.com</text>
</svg>
'''


# ---------- flyer ----------
FLYER = {
    "en": {
        "title": "The Daily Catholic: free flyer",
        "kicker": "Free for your phone, tablet or computer",
        "head": "Pray with the Church, every day.",
        "lede": "A free companion for Catholic life, in English and Spanish.",
        "features": [
            ("Today’s Mass readings", "Every day, with the Gospel read aloud."),
            ("The saint of the day", "Their story, and what it teaches us."),
            ("Prayers", "A guided Rosary, the Divine Mercy Chaplet, the Angelus and the Stations of the Cross."),
            ("Confession, step by step", "A gentle guide, with examinations of conscience for children, teens and adults."),
            ("Find a Church", "Catholic churches near you, at home or when you travel."),
            ("Bible games for the family", "Short daily games, reading plans, and every person in the Bible."),
        ],
        "promise": ["Free", "No ads", "No account needed"],
        "scan": "Point your phone’s camera here",
        "or": "or type",
        "steps": ["Scan the code with your phone’s camera, or type the address.",
                  "Add it to your home screen: on iPhone tap Share, then “Add to Home Screen”; on Android tap ⋮, then “Install app” or “Add to Home screen”.",
                  "Open it each morning. Once it’s on your phone, it works even without a signal."],
        "stepshead": "Keep it on your phone",
        "foot": "The Daily Catholic is an independent project made by a lay Catholic. It is not an official publication of the Church. Scripture: World English Bible, Catholic Edition.",
        "tag": "flyer",
    },
    "es": {
        "title": "The Daily Catholic: volante gratuito",
        "kicker": "Gratis para tu celular, tableta o computadora",
        "head": "Reza con la Iglesia, cada día.",
        "lede": "Un compañero gratuito para vivir la fe católica, en español y en inglés.",
        "features": [
            ("Las lecturas de la Misa de hoy", "Cada día, con enlace a las lecturas oficiales en español."),
            ("El santo del día", "Quién fue y qué nos enseña su vida."),
            ("Oraciones", "El Rosario guiado, la Coronilla de la Divina Misericordia, el Ángelus y el Vía Crucis."),
            ("Confesión, paso a paso", "Una guía sencilla, con exámenes de conciencia para niños, jóvenes y adultos."),
            ("Buscar Iglesia", "Iglesias católicas cerca de ti, en casa o de viaje."),
            ("Juegos bíblicos en familia", "Juegos cortos cada día, planes de lectura y todos los personajes de la Biblia."),
        ],
        "promise": ["Gratis", "Sin anuncios", "Sin registrarte"],
        "scan": "Apunta aquí la cámara de tu celular",
        "or": "o escribe",
        "steps": ["Escanea el código con la cámara de tu celular o escribe la dirección.",
                  "Agrégala a tu pantalla de inicio: en iPhone toca Compartir y luego «Agregar a inicio»; en Android toca ⋮ y luego «Instalar aplicación» o «Agregar a la pantalla principal».",
                  "Ábrela cada mañana. Una vez en tu celular, funciona incluso sin señal."],
        "stepshead": "Tenla siempre en tu celular",
        "foot": "The Daily Catholic es un proyecto independiente hecho por un laico católico; no es una publicación oficial de la Iglesia. Los textos bíblicos aparecen en inglés por ahora (World English Bible, edición católica).",
        "tag": "flyer-es",
    },
}

ICONS = [  # small line icons, one per feature (24-unit grid, stroke only, so they print in black and white)
    '<path d="M4 5.5c2.5-1 5-1 8 .8 3-1.8 5.5-1.8 8-.8v13c-2.5-1-5-1-8 .8-3-1.8-5.5-1.8-8-.8z"/><path d="M12 6.3v13.5"/>',
    '<circle cx="12" cy="9" r="3.6"/><path d="M5.5 20c.8-3.6 3.4-5.6 6.5-5.6s5.7 2 6.5 5.6"/><path d="M7.5 4.2c2.8-1.6 6.2-1.6 9 0"/>',
    '<circle cx="12" cy="5" r="1.6"/><circle cx="16.6" cy="7.4" r="1.6"/><circle cx="18" cy="12.4" r="1.6"/><circle cx="7.4" cy="7.4" r="1.6"/><circle cx="6" cy="12.4" r="1.6"/><path d="M12 15.5v6M9.6 18h4.8"/>',
    '<path d="M12 3v18M7 8h10"/><path d="M4.5 21h15"/>',
    '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><path d="M12 6.5v6M9.5 9h5"/>',
    '<rect x="3.5" y="7" width="17" height="11" rx="3.5"/><path d="M8 10.5v4M6 12.5h4"/><circle cx="15.5" cy="11.3" r=".9"/><circle cx="17.3" cy="13.7" r=".9"/>',
]


def flyer_html(lang):
    c = FLYER[lang]
    url = tagged(c["tag"])
    feats = "".join(f'<li><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[i]}</svg><div><b>{html.escape(t)}</b><span>{html.escape(s)}</span></div></li>'
                    for i, (t, s) in enumerate(c["features"]))
    steps = "".join(f"<li>{html.escape(s)}</li>" for s in c["steps"])
    promise = '<i aria-hidden="true">·</i>'.join(f"<span>{html.escape(p)}</span>" for p in c["promise"])
    return f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(c["title"])}</title>
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../vendor/fonts/fonts.css">
<link rel="stylesheet" href="flyer.css">
</head>
<body>
<main class="sheet">
  <header class="mast">
    <svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#27448f"/><path d="M32 13v38M19 26h26" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/></svg>
    <div><p class="kicker">{html.escape(c["kicker"])}</p><h1>The Daily Catholic</h1></div>
  </header>
  <h2>{html.escape(c["head"])}</h2>
  <p class="lede">{html.escape(c["lede"])}</p>
  <div class="cols">
    <ul class="feats">{feats}</ul>
    <figure class="qr">
      <img src="qr/qr-{c["tag"]}.svg" alt="QR code: {html.escape(url)}" width="300" height="300">
      <figcaption><span class="scan">{html.escape(c["scan"])}</span><span class="or">{html.escape(c["or"])}</span><b class="url">thedailycatholicapp.com</b></figcaption>
    </figure>
  </div>
  <p class="promise">{promise}</p>
  <section class="steps"><h3>{html.escape(c["stepshead"])}</h3><ol>{steps}</ol></section>
  <footer>{html.escape(c["foot"])}</footer>
</main>
</body>
</html>
'''


# ---------- Christmas: flyer, half-page bulletin insert, square post, Story ----------
XMAS = {
    "en": {
        "merry": "Merry Christmas!",
        "gift": "A Christmas gift for your phone",
        "head": "A few quiet minutes with God, every day.",
        "sub": "Today’s Gospel, the saint, a short game, a prayer.",
        "feats": [
            ("The Nativity, day by day", "From Christmas Eve to the Baptism of the Lord, a new figure comes to the crèche each day, with its Scripture and a question for the kids."),
            ("A Christmas card from your family", "Make a card with the Nativity scene and your family’s name, and send it to the people you love."),
        ],
        "feats_short": ["The Nativity, day by day", "A Christmas card from your family"],
        "promise": ["Free", "No ads", "No account"],
        "scan": "Point your phone’s camera here",
        "or": "or type",
        "foot": "The Daily Catholic is an independent project made by a lay Catholic. It is not an official publication of the Church.",
        "title": "The Daily Catholic: Christmas",
        "alt": "The Nativity scene: Mary and Joseph with the Child in the manger, the star, an angel and the shepherds",
    },
    "es": {
        "merry": "¡Feliz Navidad!",
        "gift": "Un regalo de Navidad para tu celular",
        "head": "Unos minutos de calma con Dios, cada día.",
        "sub": "El Evangelio de hoy, el santo, un juego corto y una oración.",
        "feats": [
            ("El nacimiento, día a día", "Desde la Nochebuena hasta el Bautismo del Señor, cada día llega una figura nueva al nacimiento, con su cita de la Escritura y una pregunta para los niños."),
            ("Una tarjeta de Navidad de tu familia", "Haz una tarjeta con el nacimiento y el nombre de tu familia, y envíala a tus seres queridos."),
        ],
        "feats_short": ["El nacimiento, día a día", "Una tarjeta de Navidad de tu familia"],
        "promise": ["Gratis", "Sin anuncios", "Sin registrarte"],
        "scan": "Apunta aquí la cámara de tu celular",
        "or": "o escribe",
        "foot": "The Daily Catholic es un proyecto independiente hecho por un laico católico; no es una publicación oficial de la Iglesia.",
        "title": "The Daily Catholic: Navidad",
        "alt": "El nacimiento: María y José con el Niño en el pesebre, la estrella, un ángel y los pastores",
    },
}
XICONS = [  # a crèche, and a card with a star
    '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M8.5 20v-3.5a3.5 3.5 0 0 1 7 0V20"/><path d="M12 1.2v1.6M11.2 2h1.6"/>',
    '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="m12 8.2.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z"/><path d="M8 16.5h8"/>',
]
MARK = '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#27448f"/><path d="M32 13v38M19 26h26" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/></svg>'
ORN = '<div class="orn" aria-hidden="true"><i></i><b></b><i></i></div>'


def xmas_page(lang, kind, body):
    c = XMAS[lang]
    return f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(c["title"])}</title>
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../vendor/fonts/fonts.css">
<link rel="stylesheet" href="christmas.css">
</head>
<body class="{kind}">
{body}
</body>
</html>
'''


def xmas_bits(lang, tag):
    c = XMAS[lang]
    url = tagged(tag)
    e = html.escape
    feats = "".join(f'<li><svg viewBox="0 0 24 24" aria-hidden="true">{XICONS[i]}</svg><div><b>{e(t)}</b><span>{e(s)}</span></div></li>'
                    for i, (t, s) in enumerate(c["feats"]))
    promise = '<i aria-hidden="true">✦</i>'.join(f"<span>{e(p)}</span>" for p in c["promise"])
    qr = f'<img class="qrimg" src="qr/qr-{tag}.svg" alt="QR code: {e(url)}">'
    scene = f'<div class="scene"><img src="files/christmas-scene.svg" alt="{e(c["alt"])}"></div>'
    brand = f'<div class="brand">{MARK}<span>The Daily Catholic</span></div>'
    return c, e, feats, promise, qr, scene, brand


def xmas_flyer_html(lang):
    tag = "christmas" if lang == "en" else "christmas-es"
    c, e, feats, promise, qr, scene, brand = xmas_bits(lang, tag)
    return xmas_page(lang, "flyer", f'''<main class="sheet">
  <p class="merry">{e(c["merry"])}</p>
  {ORN}
  {scene}
  <header class="mast">{brand}<p class="gift">{e(c["gift"])}</p></header>
  <h1>{e(c["head"])}</h1>
  <p class="sub">{e(c["sub"])}</p>
  <div class="cols">
    <ul class="feats">{feats}</ul>
    <figure class="qr">{qr}<figcaption><span class="scan">{e(c["scan"])}</span><span class="or">{e(c["or"])}</span><b class="url">thedailycatholicapp.com</b></figcaption></figure>
  </div>
  <p class="promise">{promise}</p>
  <footer>{e(c["foot"])}</footer>
</main>''')


def xmas_insert_html(lang):
    tag = "christmas" if lang == "en" else "christmas-es"
    c, e, feats, promise, qr, scene, brand = xmas_bits(lang, tag)
    half = f'''<section class="half">
    <div class="left">{scene}<ul class="feats">{feats}</ul><p class="promise">{promise}</p></div>
    <div class="right">
      <p class="gift">{e(c["gift"])}</p>
      <p class="merry">{e(c["merry"])}</p>
      {ORN}
      {brand}
      <h1>{e(c["head"])}</h1>
      <p class="sub">{e(c["sub"])}</p>
      <div class="qrrow">{qr}<p><span class="scan">{e(c["scan"])}</span><span class="or">{e(c["or"])}</span><b class="url">thedailycatholicapp.com</b></p></div>
    </div>
    <footer>{e(c["foot"])}</footer>
  </section>'''
    two = half.replace('<section class="half">', '<section class="half two" aria-hidden="true">')  # the second copy, below the cut
    return xmas_page(lang, "insert", f'<main class="sheet">\n  {half}\n  {two}\n</main>')


def xmas_social_html(lang, kind):
    tag = "christmas-social" if lang == "en" else "christmas-social-es"
    c, e, feats, promise, qr, scene, brand = xmas_bits(lang, tag)
    shorts = "".join(f'<li><svg viewBox="0 0 24 24" aria-hidden="true">{XICONS[i]}</svg>{e(t)}</li>' for i, t in enumerate(c["feats_short"]))
    if kind == "square":
        inner = f'''{scene}
  <div class="txt">
    <p class="merry">{e(c["merry"])}</p>
    <h1>{e(c["head"])}</h1>
    <p class="sub">{e(c["sub"])}</p>
  </div>
  <div class="bottom">
    <div>{brand}<p class="promise">{promise}</p><b class="url">thedailycatholicapp.com</b></div>
    {qr}
  </div>'''
    else:
        inner = f'''{scene}
  <div class="txt">
    <p class="merry">{e(c["merry"])}</p>
    {ORN}
    <h1>{e(c["head"])}</h1>
    <p class="sub">{e(c["sub"])}</p>
    <ul class="shorts">{shorts}</ul>
  </div>
  <div class="bottom">
    {qr}
    <div>{brand}<p class="promise">{promise}</p><b class="url">thedailycatholicapp.com</b></div>
  </div>'''
    return xmas_page(lang, kind, f'<main class="sheet">\n  {inner}\n</main>')


def main():
    (KIT / "qr").mkdir(parents=True, exist_ok=True)
    (KIT / "files").mkdir(parents=True, exist_ok=True)
    for base in TAGS:
        for tag in (base, base + "-es"):
            (KIT / f"qr/qr-{tag}.svg").write_text(qr_svg(tagged(tag)), encoding="utf-8")
            qr_png(tagged(tag), KIT / f"qr/qr-{tag}.png")
    for lang in ("en", "es"):
        (KIT / f"files/bulletin-box-{lang}.svg").write_text(bulletin_svg(lang), encoding="utf-8")
        (KIT / f"flyer-{lang}.html").write_text(flyer_html(lang), encoding="utf-8")
        (KIT / f"christmas-flyer-{lang}.html").write_text(xmas_flyer_html(lang), encoding="utf-8")
        (KIT / f"christmas-insert-{lang}.html").write_text(xmas_insert_html(lang), encoding="utf-8")
        for kind in ("square", "story"):
            (KIT / f"christmas-{kind}-{lang}.html").write_text(xmas_social_html(lang, kind), encoding="utf-8")
    subprocess.run(["node", str(ROOT / "scripts/kit/scene.js"), str(KIT / "files/christmas-scene.svg")], check=True)
    subprocess.run(["node", str(ROOT / "scripts/kit/render.js"), str(KIT)], check=True)
    for lang in ("en", "es"):  # the box PNG: say 300 dpi, so it drops into a bulletin at exactly 3.5 x 2 in
        for f in (f"bulletin-box-{lang}.png", f"christmas-insert-{lang}.png"):  # the insert too: 8.5 x 5.5 in
            p = KIT / "files" / f
            Image.open(p).convert("RGB").save(p, dpi=(300, 300), optimize=True)
    print("kit built:", sum(1 for _ in KIT.rglob("*") if _.is_file()), "files")


if __name__ == "__main__":
    main()
