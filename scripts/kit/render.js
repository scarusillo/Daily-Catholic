// Draws the parish kit's PDFs and PNGs with Playwright's Chromium. Called by build_kit.py: node render.js <site/kit>
const { chromium } = require("playwright");
const path = require("path");
const { pathToFileURL } = require("url");

(async () => {
  const kit = path.resolve(process.argv[2]);
  const url = (f) => pathToFileURL(path.join(kit, f)).href;
  const browser = await chromium.launch();
  try {
    for (const lang of ["en", "es"]) {
      // the flyer: one US Letter page; a preview picture of it for the kit page
      const p = await browser.newPage({ viewport: { width: 816, height: 1056 }, deviceScaleFactor: 1 });
      await p.goto(url(`flyer-${lang}.html`), { waitUntil: "networkidle" });
      await p.evaluate(() => document.fonts.ready);
      await p.emulateMedia({ media: "print" });
      await p.pdf({ path: path.join(kit, `files/the-daily-catholic-flyer-${lang}.pdf`), format: "Letter", printBackground: true, preferCSSPageSize: true });
      // the sheet is exactly one page and hides what spills over, so check that nothing does
      const spill = await p.evaluate(() => { const s = document.querySelector(".sheet"), f = s.querySelector("footer"); return s.scrollHeight > s.clientHeight + 1 || f.getBoundingClientRect().top < s.querySelector(".steps").getBoundingClientRect().bottom + 6; });
      if (spill) throw new Error(`flyer-${lang} is too full for one page`);
      await p.setViewportSize({ width: 816, height: 1056 });
      await p.screenshot({ path: path.join(kit, `files/flyer-${lang}.png`), clip: { x: 0, y: 0, width: 816, height: 1056 } });
      await p.close();
      // the bulletin box: 3.5 x 2 in at 300 dpi = 1050 x 600
      const b = await browser.newPage({ viewport: { width: 336, height: 192 }, deviceScaleFactor: 300 / 96 });
      await b.goto(url(`files/bulletin-box-${lang}.svg`), { waitUntil: "load" });
      await b.waitForTimeout(300);
      await b.screenshot({ path: path.join(kit, `files/bulletin-box-${lang}.png`), clip: { x: 0, y: 0, width: 336, height: 192 } });
      await b.close();

      // Christmas: the flyer (one Letter page; a 2x preview), the insert (two halves on one Letter page; one half as a
      // 300 dpi PNG, 8.5 x 5.5 in), the square post and the Story
      const over = (pg, sel) => pg.evaluate((sel) => [...document.querySelectorAll(sel)].some((n) => n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1), sel);
      for (const [kind, w, h, scale, pdf] of [["flyer", 816, 1056, 2, true], ["insert", 816, 1056, 300 / 96, true], ["square", 1080, 1080, 1, false], ["story", 1080, 1920, 1, false]]) {
        const x = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
        await x.goto(url(`christmas-${kind}-${lang}.html`), { waitUntil: "networkidle" });
        await x.emulateMedia({ media: "print" });
        await x.evaluate(() => document.fonts.ready);
        if (await over(x, ".sheet, .half, .half .right, .flyer .cols, .txt")) throw new Error(`christmas-${kind}-${lang} is too full`);
        const tight = await x.evaluate(() => { // nothing may run into the line below it
          const r = (s) => document.querySelector(s)?.getBoundingClientRect();
          const pairs = [[".flyer .cols", ".flyer .promise"], [".half .feats", ".half .promise"], [".half .sub", ".half .qrrow"], [".square .txt", ".square .bottom"], [".story .txt", ".story .bottom"]];
          return pairs.filter(([a, b]) => r(a) && r(b) && r(a).bottom > r(b).top - 6).map((p) => p.join(" / "));
        });
        if (tight.length) throw new Error(`christmas-${kind}-${lang}: ${tight.join(", ")} touch`);
        if (pdf) await x.pdf({ path: path.join(kit, `files/christmas-${kind}-${lang}.pdf`), format: "Letter", printBackground: true, preferCSSPageSize: true });
        const sheet = await x.$(kind === "insert" ? ".half" : ".sheet");
        await sheet.screenshot({ path: path.join(kit, `files/christmas-${kind}-${lang}.png`) });
        await x.close();
      }
    }
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
