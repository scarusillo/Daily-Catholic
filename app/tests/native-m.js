// Native (Capacitor) paths in the browser, with a fake Capacitor bridge recording every plugin call.
// usage: python3 scripts/build_web.py && (cd dist && python3 -m http.server 8811 &) && PORT=8811 node app/tests/native-m.js
// (needs Playwright with Chromium: npm i -g playwright)
const { chromium } = require('playwright');
const PORT = process.env.PORT || 8811, BASE = `http://localhost:${PORT}/`;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
(async () => {
  const b = await chromium.launch();
  const open = async (when, hash, { lang = 'en', native = true, deny = false, platform = 'android' } = {}) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', hasTouch: true, acceptDownloads: true });
    const p = await ctx.newPage(); p.errs = [];
    p.on('pageerror', (e) => p.errs.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text()); });
    await p.clock.install({ time: new Date(when) });
    await p.addInitScript(([lang, native, deny, platform]) => {
      if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('bpm.welcomed', 'true'); localStorage.setItem('bpm.lang', lang); }
      if (!native) return;
      const log = (window.__cap = []), L = {};
      const rec = (pl, m) => (a) => { log.push([pl, m, JSON.parse(JSON.stringify(a ?? null))]); return Promise.resolve({}); };
      window.__fire = (pl, ev, data) => (L[pl + ev] || []).forEach((f) => f(data));
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => platform, Plugins: {
        LocalNotifications: { schedule: rec('LN', 'schedule'), cancel: rec('LN', 'cancel'), requestPermissions: async () => { log.push(['LN', 'perm']); return { display: deny ? 'denied' : 'granted' }; },
          addListener: (ev, f) => { (L['LN' + ev] ??= []).push(f); return Promise.resolve({ remove() {} }); } },
        Share: { share: rec('Share', 'share') },
        Filesystem: { writeFile: async (a) => { log.push(['FS', 'write', { path: a.path, directory: a.directory, n: a.data.length }]); return { uri: 'file:///cache/' + a.path }; } },
        Preferences: { set: rec('Pref', 'set'), get: async () => ({ value: null }) },
        Haptics: { impact: rec('H', 'impact'), notification: rec('H', 'notification') },
      } };
    }, [lang, native, deny, platform]);
    await p.goto(BASE + '#' + hash); await p.waitForTimeout(1800);
    return p;
  };
  const cap = (p) => p.evaluate(() => window.__cap);
  const done = async (p, label) => { ok(p.errs.length === 0, `${label}: no console errors ${p.errs.join(' | ')}`); await p.context().close(); };

  // 1. browser: nothing changes
  let p = await open('2026-12-18T09:00', 'today', { native: false });
  ok(!(await p.evaluate(() => document.documentElement.classList.contains('native'))), 'browser: no native class');
  ok(await p.evaluate(() => typeof navigator.share !== 'function' || !String(navigator.share).includes('nativeShare')), 'browser: navigator.share untouched');
  await done(p, 'browser');

  // 2. Today reminder (native): 30 days of local notifications, ids 1..30
  p = await open('2026-12-18T09:00', 'me');
  ok(await p.evaluate(() => document.documentElement.classList.contains('native-android')), 'native: html.native-android');
  ok(/Remind me/.test(await p.textContent('#meremind #rset')), 'Me: "Remind me" button (not calendar)');
  await p.fill('#meremind #rtime', '07:30'); await p.click('#meremind #rset'); await p.waitForTimeout(600);
  let c = await cap(p), sch = c.filter((x) => x[0] === 'LN' && x[1] === 'schedule');
  ok(c.some((x) => x[1] === 'perm'), 'Today reminder: asked permission');
  const n = sch.at(-1)?.[2]?.notifications || [];
  ok(n.length === 30 && n[0].id === 1 && n[29].id === 30, `Today reminder: 30 notifications ids 1-30 (got ${n.length})`);
  ok(n.every((x) => new Date(x.schedule.at).getHours() === 7 && new Date(x.schedule.at).getMinutes() === 30), 'Today reminder: all at 07:30');
  ok(/Christmas/.test(n.map((x) => x.body).join(' ')), 'Today reminder: Dec 25 names Christmas');
  ok(/Reminder set|set/i.test(await p.textContent('#meremind #rmsg')), 'Today reminder: confirmation shown');
  await p.click('#meremind #roff'); await p.waitForTimeout(300);
  c = await cap(p); ok(c.at(-1)[1] === 'cancel' && c.at(-1)[2].notifications.length === 30, 'Today reminder: Turn off cancels ids 1-30');
  await done(p, 'today reminder');

  // 3. Rosary evening reminder (native): repeating daily at the chosen time, id 800, opens #rosary
  for (const lang of ['en', 'es']) {
    p = await open('2026-12-18T19:00', 'rosary', { lang });
    ok(!!(await p.$('.rtool[data-tool="rem"]')), `${lang} Rosary: evening reminder tool shown in the app`);
    await p.click('.rtool[data-tool="rem"] summary'); await p.waitForTimeout(200);
    ok(lang === 'en' ? /Remind me/.test(await p.textContent('#rrset')) : /Recordármelo/.test(await p.textContent('#rrset')), `${lang} Rosary: native button label`);
    await p.fill('#rrtime', '21:15'); await p.click('#rrset'); await p.waitForTimeout(500);
    c = await cap(p); const r = c.filter((x) => x[1] === 'schedule').at(-1)?.[2]?.notifications?.[0];
    ok(r && r.id === 800 && r.schedule.on.hour === 21 && r.schedule.on.minute === 15 && r.extra.hash === 'rosary', `${lang} Rosary: id 800, every day 21:15, opens #rosary`);
    ok(lang === 'en' ? r?.title === 'Time for the Rosary' : r?.title === 'Hora del Rosario', `${lang} Rosary: title in the language`);
    ok(/21:15/.test(await p.textContent('#rrmsg')) && !!(await p.$('#rroff')), `${lang} Rosary: confirmation + Turn off`);
    await p.click('#rroff'); await p.waitForTimeout(300);
    c = await cap(p); ok(c.at(-1)[1] === 'cancel' && c.at(-1)[2].notifications[0].id === 800, `${lang} Rosary: Turn off cancels 800`);
    ok(!(await p.$('#rroff')), `${lang} Rosary: back to "Remind me"`);
    await p.screenshot({ path: (process.env.SHOTS || "/tmp") + `/native-rosary-${lang}.png` });
    await done(p, `${lang} rosary`);
  }
  // denied permission
  p = await open('2026-12-18T19:00', 'rosary', { deny: true });
  await p.click('.rtool[data-tool="rem"] summary'); await p.click('#rrset'); await p.waitForTimeout(400);
  ok(/turned off/.test(await p.textContent('#rrmsg')), 'Rosary denied: explains notifications are off');
  ok(!(await cap(p)).some((x) => x[1] === 'schedule'), 'Rosary denied: nothing scheduled');
  await done(p, 'rosary denied');

  // 4. Lent Fridays (native): Ash Wed + Fridays, ids 900+, open #pray
  p = await open('2027-02-03T09:00', 'today');
  await p.click('#lent [data-lentsheet]'); await p.waitForTimeout(500);
  ok(/Remind me/.test(await p.textContent('#pbody [data-lentics]')), 'Lent: native "Remind me"');
  await p.fill('#lenttime', '12:00'); await p.click('#pbody [data-lentics]'); await p.waitForTimeout(600);
  c = await cap(p); const ln = c.filter((x) => x[1] === 'schedule').at(-1)?.[2]?.notifications || [];
  ok(ln.length === 8 && ln[0].id === 900 && ln.every((x) => x.extra.hash === 'pray'), `Lent: 8 (Ash Wed + 6 Fridays + Good Friday) from id 900, open #pray (got ${ln.length})`);
  ok(new Date(ln[0].schedule.at).toDateString() === new Date(2027, 1, 10).toDateString() && new Date(ln[0].schedule.at).getHours() === 12, 'Lent: first is Ash Wednesday Feb 10 at 12:00');
  ok(new Date(ln.at(-1).schedule.at).toDateString() === new Date(2027, 2, 26).toDateString(), 'Lent: last is Good Friday Mar 26');
  ok(/Set: 8 reminders/.test(await p.textContent('#lenticsmsg')), 'Lent: confirmation');
  await done(p, 'lent');

  // 5. sharing a picture (holy card / any preview): Share plugin with a cached PNG
  for (const platform of ['android', 'ios']) {
    p = await open('2026-12-18T09:00', 'today', { platform });
    await p.evaluate(() => window.BPM_SHARE.preview(async () => { const c = document.createElement('canvas'); c.width = 40; c.height = 40; return await new Promise((r) => c.toBlob(r, 'image/png')); }, { title: 'T', name: 'daily-catholic-holycard', label: 'x' }));
    await p.waitForTimeout(400);
    await p.click('[data-send]'); await p.waitForTimeout(600);
    c = await cap(p);
    const w = c.find((x) => x[0] === 'FS'), s = c.find((x) => x[0] === 'Share');
    ok(w && w[2].directory === 'CACHE' && /\.png$/.test(w[2].path) && w[2].n > 10, `${platform} share: picture written to cache as PNG`);
    ok(s && s[2].files?.[0]?.startsWith('file:///cache/share/'), `${platform} share: share sheet gets the file`);
    // "Save image" (a download link) → also the share sheet, with an honest message
    await p.click('[data-save]'); await p.waitForTimeout(600);
    c = await cap(p);
    ok(c.filter((x) => x[0] === 'Share').length === 2, `${platform} save: download link routed to the share sheet`);
    ok(/Save Image|Save to Files/.test(await p.evaluate(() => document.querySelector('.shx [aria-live], [aria-live]')?.closest('body') ? [...document.querySelectorAll('[aria-live]')].map((e) => e.textContent).join(' ') : '')), `${platform} save: tells how to keep the picture`);
    await done(p, `${platform} share`);
  }
  // share cancelled → quiet
  p = await open('2026-12-18T09:00', 'today');
  await p.evaluate(() => { window.Capacitor.Plugins.Share.share = () => Promise.reject(new Error('Share canceled')); });
  const res = await p.evaluate(async () => { try { await navigator.share({ text: 'x' }); return 'resolved'; } catch (e) { return e.name; } });
  ok(res === 'AbortError', 'cancelled share → AbortError (callers stay quiet)');
  await done(p, 'cancel');

  // 6. backup export (Me) → share sheet with a .json
  p = await open('2026-12-18T09:00', 'me');
  await p.click('#bexport'); await p.waitForTimeout(600);
  c = await cap(p);
  ok(c.some((x) => x[0] === 'FS' && /\.json$/.test(x[2].path)) && c.some((x) => x[0] === 'Share'), 'backup export: .json through the share sheet');
  await done(p, 'export');

  // 7. tapping a notification opens its page
  p = await open('2026-12-18T09:00', 'today');
  await p.evaluate(() => window.__fire('LN', 'localNotificationActionPerformed', { notification: { id: 800, extra: { hash: 'rosary' } } })); await p.waitForTimeout(500);
  ok(await p.evaluate(() => location.hash) === '#rosary', 'tap Rosary reminder → #rosary');
  await p.evaluate(() => window.__fire('LN', 'localNotificationActionPerformed', { notification: { id: 3 } })); await p.waitForTimeout(500);
  ok(await p.evaluate(() => location.hash) === '#today', 'tap daily reminder → #today');
  await done(p, 'tap');

  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
