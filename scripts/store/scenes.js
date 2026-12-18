// Store screenshots: the app captured per scene (fixed dates, a little history seeded). Run through make.sh.
// usage: node scenes.js <outdir> <lang> <viewportW> <viewportH> <deviceScaleFactor> [scene,scene]
const { chromium } = require('playwright');
const BASE = `http://localhost:${process.env.PORT || 8811}/`;
const [, , OUT, lang = 'en', W = '430', H = '932', DPR = '3', only] = process.argv;
const HIST = { v: 2, days: Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`2026-12-${String(i + 1).padStart(2, '0')}`, ['flow']])),
  ritual: {}, saints: { francis_xavier: '2026-12-03', john_of_cross: '2026-12-14', ambrose: '2026-12-07', aquinas: '2026-01-28', juan_diego: '2026-12-09', lucy: '2026-12-13', nicholas: '2026-12-06', andrew: '2026-11-30', cecilia: '2026-11-22', francis_assisi: '2026-10-04', therese: '2026-10-01', joseph: '2026-03-19' }, places: {}, books: {}, grace0: 0 };
(async () => {
  const b = await chromium.launch();
  const open = async (time, hash, store = {}) => {
    const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, serviceWorkers: 'block', hasTouch: +W < 700, isMobile: +W < 700, reducedMotion: 'reduce' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
    await p.clock.install({ time: new Date(time) });
    await p.addInitScript(([lang, store]) => {
      if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', 1);
      localStorage.setItem('bpm.welcomed', 'true'); localStorage.setItem('bpm.lang', lang);
      for (const g of ['loaves', 'links', 'pilgrim', 'threads', 'tap', 'picture', 'crossword']) localStorage.setItem('bpm.seenRules.' + g, 'true');
      for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
    }, [lang, store]);
    await p.goto(BASE + '#' + hash); await p.waitForTimeout(2200);
    // hide the native-style scrollbars and any caret
    await p.addStyleTag({ content: '::-webkit-scrollbar{display:none} *{caret-color:transparent!important}' });
    return p;
  };
  const habit = { 'bpm.habit': JSON.stringify(HIST) };
  const S = {
    '1-today': async () => open('2026-12-18T07:40', 'today', habit),
    '2-rosary': async () => {
      const p = await open('2026-12-18T20:10', 'rosary', habit);
      for (let i = 0; i < 9; i++) { const n = await p.$('#bnext'); if (!n) break; await n.click(); await p.waitForTimeout(160); }
      await p.evaluate(() => window.scrollTo(0, 0)); return p;
    },
    '3-crossword': async () => {
      const p = await open('2026-12-18T08:10', 'crossword', habit); await p.waitForSelector('.game.xw .xc');
      const P = await p.evaluate(([l]) => window.BPM_GAMES._crossword('2026-12-18', l, false), [lang]);
      const sol = P.rows.join(''), n = P.rows.length;
      // fill the first two rows and the first column: a puzzle well under way
      for (let i = 0; i < sol.length; i++) { if (sol[i] === '#') continue; const r = Math.floor(i / n), c = i % n; if (!(r < 3 || c === 0) || (r === 2 && c > n - 3)) continue;
        await p.click(`.xc[data-i="${i}"]`); await p.keyboard.press(sol[i] === 'Ñ' ? 'ñ' : sol[i].toLowerCase()); }
      const free = [...sol].findIndex((ch, i) => ch !== '#' && Math.floor(i / n) === 2 && i % n >= n - 2);
      if (free > 0) await p.click(`.xc[data-i="${free}"]`);
      await p.clock.runFor(83000); await p.waitForTimeout(300);
      return p;
    },
    '4-cards': async () => { const p = await open('2026-12-18T09:00', 'me', habit); await p.evaluate(() => { const e = document.querySelector('#hcme'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 60); }); await p.waitForTimeout(300); return p; },
    '5-family': async () => {
      const p = await open('2026-12-18T18:30', 'me', habit);
      await p.evaluate(() => document.querySelector('#famcard')?.scrollIntoView());
      if (await p.locator('[data-fam=start]').count()) await p.click('[data-fam=start]');
      const people = lang === 'es' ? [['Ana', null, false], ['Lucas', 2, false], ['Rosita', 5, true]] : [['Anna', null, false], ['Lucas', 2, false], ['Rosie', 5, true]];
      for (const [name, av, kid] of people) {
        await p.fill('#famcard input[name=n]', name);
        if (av != null) await p.click(`#famcard .favopt:nth-of-type(${av + 1})`);
        if (kid) await p.check('#famcard input[name=kid]');
        await p.click('#famcard button[type=submit]'); await p.waitForTimeout(120);
      }
      await p.evaluate(() => (location.hash = 'play')); await p.waitForTimeout(1200);
      await p.evaluate(() => window.scrollTo(0, 0));
      return p;
    },
    '6-nativity': async () => open('2026-12-25T09:10', 'today', habit),
    '7-jesse': async () => {
      const p = await open('2026-12-18T09:00', 'pray', habit);
      const t = await p.$('#view-pray [data-jessetree]') || await p.$('.seasonsec [data-dev="jesse"]');
      if (t) { await t.click(); await p.waitForTimeout(900); }
      return p;
    },
    '8-church': async () => {
      const p = await open('2026-12-18T09:00', 'mass', habit); await p.waitForSelector('#fzip');
      await p.fill('#fzip', '60614'); await p.selectOption('#frad', '5'); await p.click('#fsearch, .findform button[type=submit]').catch(() => p.press('#fzip', 'Enter'));
      await p.waitForTimeout(2500); await p.evaluate(() => window.scrollTo(0, 0)); return p;
    },
  };
  for (const [k, f] of Object.entries(S)) {
    if (only && !only.split(',').includes(k)) continue;
    const p = await f(); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/${k}.png` });
    await p.context().close();
  }
  await b.close();
})();
