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
    }
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
