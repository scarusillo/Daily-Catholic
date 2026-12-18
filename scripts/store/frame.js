// Compose framed store screenshots: caption on top, the app below. usage: node frame.js <rawdir> <outdir> <lang> <FW> <FH>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [, , RAW, OUT, lang, FW, FH] = process.argv;
const CAP = {
  '1-today': ['The Mass readings and saint, every day', 'Las lecturas de la Misa y el santo de cada día'],
  '2-rosary': ['Pray the Rosary, bead by bead', 'Reza el Rosario, cuenta por cuenta'],
  '3-crossword': ['A new Scripture crossword every day', 'Un crucigrama bíblico nuevo cada día'],
  '4-cards': ['A holy card for every saint you meet', 'Una estampa por cada santo que conoces'],
  '5-family': ['Play together as a family', 'Jueguen juntos en familia'],
  '6-nativity': ['Advent and Christmas at home', 'El Adviento y la Navidad en casa'],
  '7-jesse': ['The Jesse Tree, one ornament a day', 'El Árbol de Jesé, un adorno cada día'],
  '8-church': ['Find Mass and Confession near you', 'Encuentra Misa y confesión cerca de ti'],
};
const FD = require('path').join(__dirname, '../../site/vendor/fonts/');
const ff = (fam, w, file) => `@font-face{font-family:"${fam}";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(FD + file).toString('base64')}) format("woff2")}`;
const FONTS = ff('Alegreya', 700, 'alegreya-latin-700-normal.woff2') + ff('Alegreya Sans', 500, 'alegreya-sans-latin-500-normal.woff2');
const SUB = ['Free · No ads · No account', 'Gratis · Sin anuncios · Sin cuenta'];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +FW, height: +FH }, deviceScaleFactor: 1 });
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(RAW).filter((x) => x.endsWith('.png')).sort()) {
    const k = f.replace('.png', ''), i = lang === 'es' ? 1 : 0;
    const img = 'data:image/png;base64,' + fs.readFileSync(path.join(RAW, f)).toString('base64');
    const cap = CAP[k]?.[i] || k, sub = k === '1-today' ? SUB[i] : '';
    const u = +FW / 100;
    await p.setContent(`<!doctype html><html><head><style>${FONTS}
      html,body{margin:0;width:${FW}px;height:${FH}px;overflow:hidden}
      body{background:radial-gradient(120% 70% at 50% 0%,#33549f 0%,#27448f 45%,#1d3470 100%);display:flex;flex-direction:column;align-items:center;font-family:"Alegreya",serif}
      .cap{height:${+FH * 0.17}px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:0 ${7 * u}px;box-sizing:border-box;width:100%}
      h1{margin:0;color:#fff;font-weight:700;font-size:${6.9 * u}px;line-height:1.12;letter-spacing:-.005em;text-wrap:balance}
      p{margin:${1.6 * u}px 0 0;color:#e8cf8f;font-family:"Alegreya Sans",sans-serif;font-weight:500;font-size:${3.6 * u}px;letter-spacing:.02em}
      .shot{width:84%;flex:1;border-radius:${4.2 * u}px ${4.2 * u}px 0 0;overflow:hidden;box-shadow:0 0 0 ${0.9 * u}px #0e1a3a33,0 ${2 * u}px ${6 * u}px #0008;background:#f5efe3 url(${img}) top center/100% auto no-repeat}
      .cross{width:${2.2 * u}px;height:${3 * u}px;margin-bottom:${1.4 * u}px;opacity:.9}
    </style></head><body><div class="cap"><svg class="cross" viewBox="0 0 22 30"><path d="M11 1v28M3 9h16" stroke="#d8b35c" stroke-width="3" fill="none"/></svg><h1>${cap}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="shot"></div></body></html>`);
    await p.evaluate(async () => { await Promise.all(['700 60px Alegreya', '500 40px "Alegreya Sans"'].map((f) => document.fonts.load(f, 'Free · Gratis'))); await document.fonts.ready; }); await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(OUT, k + '.png') });
  }
  await b.close();
})();
