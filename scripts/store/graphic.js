// Google Play feature graphic (1024x500) EN/ES. usage: node graphic.js <outdir>
const { chromium } = require('playwright');
const fs = require('fs');
const FD = require('path').join(__dirname, '../../site/vendor/fonts/');
const ff = (fam, w, file) => `@font-face{font-family:"${fam}";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(FD + file).toString('base64')}) format("woff2")}`;
const FONTS = ff('Alegreya SC', 700, 'alegreya-sc-latin-700-normal.woff2') + ff('Alegreya Sans', 500, 'alegreya-sans-latin-500-normal.woff2');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1024, height: 500 } });
  for (const [lang, line, sub] of [['en', 'Mass readings · Rosary · Bible games', 'Free, in English and Spanish. No ads, no account.'], ['es', 'Lecturas de la Misa · Rosario · Juegos bíblicos', 'Gratis, en español e inglés. Sin anuncios, sin cuenta.']]) {
    await p.setContent(`<!doctype html><style>${FONTS}html,body{margin:0;width:1024px;height:500px;overflow:hidden}
      body{background:radial-gradient(90% 120% at 25% 40%,#34559f 0%,#27448f 50%,#1b3069 100%);display:flex;align-items:center;gap:56px;padding:0 70px;box-sizing:border-box;font-family:"Alegreya Sans",sans-serif}
      svg{flex:none;width:170px;height:230px}
      h1{margin:0;font-family:"Alegreya SC",serif;font-weight:700;color:#fff;font-size:66px;line-height:1}
      .l{color:#e8cf8f;font-size:28px;margin-top:18px;font-weight:500}.s{color:#dfe5f3;font-size:22px;margin-top:10px;font-weight:500}</style>
      <svg viewBox="0 0 170 230"><g stroke="#d8b35c" stroke-width="16" stroke-linecap="butt"><path d="M85 8v206M22 70h126"/></g><g fill="#eef0f3"><circle cx="22" cy="70" r="12"/><circle cx="148" cy="70" r="12"/><circle cx="85" cy="214" r="12"/></g></svg>
      <div><h1>The Daily Catholic</h1><div class="l">${line}</div><div class="s">${sub}</div></div>`);
    await p.evaluate(async () => { await Promise.all(['700 60px "Alegreya SC"', '500 20px "Alegreya Sans"'].map((f) => document.fonts.load(f))); });
    await p.screenshot({ path: `${process.argv[2]}/feature-graphic-${lang}.png` });
  }
  await b.close();
})();
