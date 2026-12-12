/* The daily habit: one app-wide streak ("days with God") with grace days, what has been collected
   (saints met, places visited, books heard), the My pilgrimage page, picture share cards, and
   the backup of everything saved on this device. Nothing here leaves the device; the optional account
   (account.js) keeps a cloud copy of this same backup for people who choose to sign in. */
(() => {
  "use strict";
  const C = () => window.BPM;
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SITE = () => window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/";
  const DAY = /^\d{4}-\d\d-\d\d$/;
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const noon = (dk) => new Date(dk + "T12:00");
  const between = (a, b) => Math.round((noon(b) - noon(a)) / 864e5);
  const GAMES = ["pilgrim", "loaves", "threads", "links", "acrostic", "tap", "quiz", "picture", "crossword"];
  // this file loads before app.js, so it reads storage itself (same rules as the app's store)
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

  /* ---------- state: one versioned key ----------
     "bpm.habit" = { v, days: { "YYYY-MM-DD": ["flow" | "game" | "pray" | "gospel", ...] },
       ritual: { day: { pos, steps: { word | witness | play | amen: "done" | "skip" }, done } },
       saints: { id: first day met }, places: { id: 1 }, books: { id: 1 }, grace0: 0 | 1 }
     v2 (grace days): grace0 is the grace day a save from before v2 began with (the old "rest day" every streak
     started with). It is kept for those saves, so nobody's streak changes on the upgrade; new saves start at 0.
     Game results (bpm.g.<game>), prayers (bpm.prayed) and people opened (bpm.seen) keep their own keys;
     their days are folded in here every time, so a returning player starts with the streak already earned. */
  const KEY = "bpm.habit", V = 2;
  // a v1 save with any history keeps the grace day it began with
  const legacyGrace = (s) => ((+s.v || 0) < 2 ? (s.days && typeof s.days === "object" && Object.keys(s.days).length ? 1 : 0) : +s.grace0 === 1 ? 1 : 0);
  function load() {
    const raw = ls.get(KEY, null), s = obj(raw);
    // a save from a newer version of the app is read as far as it is understood, never thrown away
    const st = { ...s, v: Math.max(V, +s.v || 0), days: obj(s.days), ritual: obj(s.ritual), saints: obj(s.saints), places: obj(s.places), books: obj(s.books), grace0: legacyGrace(s) };
    for (const k of Object.keys(st.days)) if (!DAY.test(k) || !Array.isArray(st.days[k])) delete st.days[k];
    return st;
  }
  const save = (st) => ls.set(KEY, st);
  // days earned elsewhere: every finished game and every guided prayer
  function fold(st) {
    let changed = false;
    const add = (dk, kind) => { if (!DAY.test(dk)) return; const a = (st.days[dk] ??= []); if (!a.includes(kind)) { a.push(kind); changed = true; } };
    for (const g of GAMES) for (const dk of Object.keys(obj(obj(ls.get(`bpm.g.${g}`, null)).days))) add(dk, "game");
    for (const dk of Object.keys(obj(ls.get("bpm.quizHist", null)))) add(dk, "game");
    for (const [dk, kinds] of Object.entries(obj(ls.get("bpm.prayed", null)))) if (Array.isArray(kinds) && kinds.length) add(dk, "pray");
    return changed;
  }
  function state() {
    const raw = ls.get(KEY, null), st = load(), folded = fold(st);
    // first read on a device that already has game or prayer days from before grace days: that history is v1 too
    if (!raw && Object.keys(st.days).some((k) => k < dayKey())) st.grace0 = 1;
    if (folded || !raw || +raw.v !== st.v || raw.grace0 !== st.grace0) save(st);
    return st;
  }

  /* ---------- the streak ----------
     A day counts when anything was done: the Start today steps, a game, a guided prayer, or the Gospel read.
     Grace days keep it gentle: every seven days kept earn one (two held at most), and each missed day uses one
     by itself, so the streak goes on; a gap longer than the grace held starts a new streak. A covered day is
     shown as grace, never as done. Today never counts against you until it is over. */
  const GRACE_MAX = 2, GRACE_EVERY = 7;
  const addDays = (dk, n) => { const d = noon(dk); d.setDate(d.getDate() + n); return dayKey(d); };
  function summary(today = dayKey()) {
    const st = state(), ds = Object.keys(st.days).filter((k) => st.days[k].length && k <= today).sort();
    let run = 0, best = 0, grace = st.grace0, since = 0, prev = null, rested = 0;
    const graced = [];
    const cover = (from, gap) => { for (let i = 1; i <= gap; i++) graced.push(addDays(from, i)); };
    for (const dk of ds) {
      const gap = prev ? between(prev, dk) - 1 : 0;
      if (gap > 0) { if (run && gap <= grace) { grace -= gap; rested += gap; cover(prev, gap); } else { run = 0; since = 0; } }
      run++; since++;
      if (since >= GRACE_EVERY) { since = 0; grace = Math.min(GRACE_MAX, grace + 1); }
      best = Math.max(best, run); prev = dk;
    }
    const doneToday = prev === today;
    let resting = 0;
    if (prev && !doneToday) { const gap = between(prev, today) - 1; if (gap > 0) { if (run && gap <= grace) { grace -= gap; resting = gap; cover(prev, gap); } else run = 0; } }
    // grace/graced/graceNow are the names to use; rest/resting/rested stay for the older callers
    return { current: run, best, total: ds.length, grace, graced, graceNow: resting, rest: grace, doneToday, resting, rested: rested + resting, toNext: run ? GRACE_EVERY - since : GRACE_EVERY };
  }
  const nGrace = (n) => X(n === 1 ? "1 grace day" : `${n} grace days`, n === 1 ? "1 día de gracia" : `${n} días de gracia`);
  // after a covered day: gentle, never guilt
  const graceNote = (s = summary()) => (s.graceNow && s.current ? (s.graceNow === 1 ? X("Grace covered yesterday. Welcome back.", "La gracia cubrió el día de ayer. Qué bueno verte de nuevo.")
    : X(`Grace covered the last ${s.graceNow} days. Welcome back.`, `La gracia cubrió los últimos ${s.graceNow} días. Qué bueno verte de nuevo.`)) : "");
  const graceLine = (s = summary()) => X(`${nGrace(s.grace)} saved`, `${nGrace(s.grace)} guardado${s.grace === 1 ? "" : "s"}`);
  const nDays = (n) => X(n === 1 ? "1 day" : `${n} days`, n === 1 ? "1 día" : `${n} días`);
  // never a bare zero: in the morning the streak still stands, and after a break it is simply a new start
  function flameText(s = summary()) {
    if (s.current && s.doneToday) return X(`${nDays(s.current)} with God`, `${nDays(s.current)} con Dios`);
    if (s.current) return X(`${nDays(s.current)} with God · keep it going today`, `${nDays(s.current)} con Dios · sigue hoy`);
    return s.total ? X("A fresh start today", "Hoy, un nuevo comienzo") : X("Begin your first day with God", "Empieza tu primer día con Dios");
  }
  // grace: a dashed ring (as on the calendar) around a small cross
  const GRACE_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5" stroke-dasharray="3 2.4"/><path d="M12 7.5v9M8.5 11h7"/></svg>`;
  const FLAME = `<svg class="flico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2c1 3.200 4.500 5.300 4.500 9.700A4.500 4.500 0 0 1 12 16.500a4.500 4.500 0 0 1-4.500-4.800c0-1.500.6-2.700 1.500-3.700.2 1.300.8 2.200 1.700 2.700C10.200 8 10.700 4.500 12 2z"/><path fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" d="M7 20.500h10"/></svg>`;
  // the streak as a button to My pilgrimage; redrawn wherever it stands when the day is earned
  // the streak as a small chip to Me, shown once there is a streak to show (a bare zero is never shown)
  const flame = () => {
    const s = summary();
    if (!s.current) return `<span data-flame hidden></span>`;
    return `<a class="flame${s.doneToday ? " lit" : ""}" href="#me" data-flame aria-label="${esc(`${flameText(s)}. ${graceLine(s)}`)}">${FLAME}<b>${s.current}</b><span class="fltxt">${esc(X("with God", "con Dios"))}</span></a>`;
  };
  function redraw() { document.querySelectorAll("[data-flame]").forEach((el) => { const t = document.createElement("template"); t.innerHTML = flame(); el.replaceWith(t.content.firstElementChild); }); }

  /* ---------- recording ---------- */
  let asked = false;
  // browsers may clear the storage of a site that is not installed; after the first real action, ask them to keep it
  function persist() {
    if (asked) return; asked = true;
    try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch { /* not supported */ }
  }
  function changed(detail) {
    persist(); mirror(); redraw();
    try { window.dispatchEvent(new CustomEvent("bpm:habit", { detail })); } catch { /* very old browsers */ }
  }
  function mark(kind, dk = dayKey()) {
    const st = state(), a = (st.days[dk] ??= []);
    if (a.includes(kind)) return changed({ kind, dk }); // already earned (a game's day is folded in on read); still tell the page
    a.push(kind); save(st); changed({ kind, dk });
  }
  // saints met, places visited, books heard; returns true the first time
  function collect(what, id) {
    if (!id || !["saints", "places", "books"].includes(what)) return false;
    const st = state();
    if (st[what][id]) return false;
    st[what][id] = what === "saints" ? dayKey() : 1; save(st); persist(); mirror();
    return true;
  }
  const has = (what, id) => !!state()[what]?.[id];
  const count = (what) => Object.keys(obj(state()[what])).length;
  // today's Start today steps
  function ritual(dk = dayKey()) { const r = obj(state().ritual[dk]); return { pos: +r.pos || 0, steps: obj(r.steps), done: !!r.done, news: Array.isArray(r.news) ? r.news : [] }; }
  function setRitual(r, dk = dayKey()) {
    const st = state(); st.ritual[dk] = r;
    const keep = Object.keys(st.ritual).sort().slice(-60); // two months of steps is plenty
    for (const k of Object.keys(st.ritual)) if (!keep.includes(k)) delete st.ritual[k];
    save(st);
  }
  window.addEventListener("bpm:prayed", () => mark("pray"));

  /* ---------- backup: a file the person keeps ---------- */
  const mine = (k) => k.startsWith("bpm.");
  // the account's sign-in tokens (bpm.acct) never go into a backup, a file or the phone app's mirror
  const backedUp = (k) => mine(k) && !k.startsWith("bpm.acct");
  function exportData() {
    const keys = {};
    try { for (const k of Object.keys(localStorage)) if (backedUp(k)) keys[k] = localStorage.getItem(k); } catch { /* storage unavailable */ }
    return { app: "the-daily-catholic", v: V, exported: new Date().toISOString(), keys };
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(exportData())], { type: "application/json" }));
    a.download = `daily-catholic-backup-${dayKey()}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  // Restores a backup. Days, collections, game results, reading plans and checklists are merged with what is here,
  // so nothing earned is lost. { prefer: "local" } (the account's sync) also keeps everything else already on this
  // device as it is, and only adds what is missing here; a restored file replaces it.
  const union = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];
  function importData(data, opts = {}) {
    const keys = obj(obj(data).keys), local = opts.prefer === "local";
    if (obj(data).app !== "the-daily-catholic" || !Object.keys(keys).some(backedUp)) return false;
    const parse = (v) => { try { return JSON.parse(v); } catch { return null; } };
    const before = state();
    for (const [k, v] of Object.entries(keys)) {
      if (!backedUp(k) || typeof v !== "string" || parse(v) === null) continue;
      let val = parse(v);
      if (k === KEY) {
        const inc = obj(val), cur = before;
        const days = { ...obj(inc.days) };
        for (const [dk, a] of Object.entries(cur.days)) days[dk] = [...new Set([...(Array.isArray(days[dk]) ? days[dk] : []), ...a])];
        val = { ...inc, v: Math.max(V, +inc.v || 0), grace0: Math.max(cur.grace0, legacyGrace(inc)), days, ritual: { ...obj(inc.ritual), ...cur.ritual }, saints: { ...cur.saints, ...obj(inc.saints) }, places: { ...obj(inc.places), ...cur.places }, books: { ...obj(inc.books), ...cur.books } };
      } else if (/^bpm\.g\.\w+$/.test(k) || k === "bpm.seen" || k === "bpm.prayed" || k === "bpm.quizHist") {
        const cur = obj(ls.get(k, null)), inc = obj(val);
        val = k.startsWith("bpm.g.") ? { ...inc, ...(local ? cur : {}), days: { ...obj(inc.days), ...obj(cur.days) } } : { ...inc, ...cur };
        if (k === "bpm.prayed") for (const dk of Object.keys(val)) val[dk] = union(inc[dk], cur[dk]);
      } else if (k === "bpm.journeys") { // { plan: [steps done] }
        const cur = obj(ls.get(k, null)), inc = obj(val);
        val = { ...inc, ...cur };
        for (const j of Object.keys(val)) val[j] = union(inc[j], cur[j]).sort((a, b) => a - b);
      } else if (/^bpm\.sac\.\w+$/.test(k)) { // a sacrament's checklist: { item: true }
        val = { ...obj(val), ...obj(ls.get(k, null)) };
      } else if (local) {
        try { if (localStorage.getItem(k) !== null) continue; } catch { continue; }
      }
      ls.set(k, val);
    }
    state(); mirror(); redraw();
    return true;
  }
  // In the phone app the same backup is also kept in the app's own preferences, which iOS does not clear
  // when storage runs low; if the web storage comes back empty, it is restored from there.
  const prefs = () => window.Capacitor?.Plugins?.Preferences;
  let mirrorT = 0;
  function mirror() {
    // the optional account (account.js) saves its cloud copy from this same signal
    try { window.dispatchEvent(new Event("bpm:saved")); } catch { /* very old browsers */ }
    const P = prefs(); if (!P) return;
    clearTimeout(mirrorT);
    mirrorT = setTimeout(() => { try { P.set({ key: "bpm.backup", value: JSON.stringify(exportData()) })?.catch?.(() => {}); } catch { /* not available */ } }, 500);
  }
  async function restore() {
    const P = prefs();
    try {
      if (!P || localStorage.getItem(KEY)) return;
      const r = await P.get({ key: "bpm.backup" });
      if (r?.value && importData(JSON.parse(r.value))) window.dispatchEvent(new Event("hashchange")); // draw the page again with what came back
    } catch { /* nothing to restore */ }
  }
  restore();

  /* ---------- picture share cards ----------
     A 1080×1350 picture (the size Instagram, WhatsApp and Messages show whole) drawn on a canvas in the app's own
     colours and fonts. spec: { title, sub, cells: [[colour key]], rows: [text], big, streak, foot }. No answers on it. */
  const INK = { lapis: "#27448f", deep: "#1c3270", gold: "#d8b35c", vellum: "#eef0f3" };
  const CELL = { correct: "#d8b35c", present: "#8ea8f0", absent: "rgba(255,255,255,.14)", 1: "#d8b35c", 2: "#7fb27a", 3: "#8ea8f0", 4: "#b48ad0", on: "#d8b35c", off: "rgba(255,255,255,.14)" };
  const EMOJI = `"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  const blobs = new Map();
  async function card(spec) {
    const k = JSON.stringify([spec, window.I18N?.lang]);
    if (blobs.has(k)) return blobs.get(k);
    try {
      await document.fonts.ready;
      await Promise.all([`700 96px "Alegreya"`, `400 44px "Alegreya"`, `700 44px "Alegreya SC"`, `500 40px "Alegreya Sans"`, `700 40px "Alegreya Sans"`].map((f) => document.fonts.load(f)));
    } catch { /* the fallback serif is used */ }
    const W = 1080, H = 1350, cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, INK.lapis); bg.addColorStop(1, INK.deep);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // the day's painting as a faint layer behind everything (same origin, so the canvas stays shareable)
    if (spec.art) {
      try {
        const im = new Image(); im.src = spec.art; await im.decode();
        const k = Math.max(W / im.naturalWidth, H / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k;
        g.globalAlpha = 0.28; g.drawImage(im, (W - iw) / 2, (H - ih) / 2, iw, ih); g.globalAlpha = 1;
        const veil = g.createLinearGradient(0, 0, 0, H); veil.addColorStop(0, "rgba(28,50,112,.55)"); veil.addColorStop(1, "rgba(20,30,70,.8)");
        g.fillStyle = veil; g.fillRect(0, 0, W, H);
      } catch { /* the plain card */ }
    }
    g.strokeStyle = INK.gold; g.lineWidth = 4; g.strokeRect(36, 36, W - 72, H - 72);
    g.lineWidth = 1.5; g.strokeRect(50, 50, W - 100, H - 100);
    // the cross from the app icon
    g.lineWidth = 12; g.lineCap = "round";
    g.beginPath(); g.moveTo(W / 2, 110); g.lineTo(W / 2, 230); g.moveTo(W / 2 - 38, 150); g.lineTo(W / 2 + 38, 150); g.stroke();
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    const fit = (text, font, size, max) => { do { g.font = font.replace("%", size); size -= 4; } while (g.measureText(text).width > max && size > 24); };
    g.fillStyle = INK.gold; g.font = `700 44px "Alegreya SC", Georgia, serif`;
    try { g.letterSpacing = "4px"; } catch { /* older browsers */ }
    g.fillText("The Daily Catholic", W / 2, 310);
    try { g.letterSpacing = "0px"; } catch { /* older browsers */ }
    g.fillStyle = "#fff"; fit(spec.title || "", `700 %px "Alegreya", Georgia, serif`, 104, W - 200);
    g.fillText(spec.title || "", W / 2, 440);
    if (spec.sub) { g.fillStyle = INK.vellum; g.globalAlpha = 0.85; fit(spec.sub, `500 %px "Alegreya Sans", sans-serif`, 46, W - 220); g.fillText(spec.sub, W / 2, 510); g.globalAlpha = 1; }
    // the result: coloured squares, lines of symbols, or one large line
    const top = 580, bottom = spec.streak ? 1040 : 1120, mid = (top + bottom) / 2;
    if (spec.cells?.length) {
      const rows = spec.cells.length, cols = Math.max(...spec.cells.map((r) => r.length));
      const sz = Math.min(96, (bottom - top - (spec.big ? 110 : 0)) / rows - 12, (W - 300) / cols - 12), gw = cols * (sz + 12) - 12;
      const y0 = mid - (rows * (sz + 12) - 12 + (spec.big ? 110 : 0)) / 2;
      spec.cells.forEach((row, r) => row.forEach((c, i) => { g.fillStyle = CELL[c] || CELL.off; g.beginPath(); g.roundRect((W - gw) / 2 + i * (sz + 12), y0 + r * (sz + 12), sz, sz, sz * 0.16); g.fill(); }));
      if (spec.big) { g.fillStyle = "#fff"; g.font = `700 84px "Alegreya", Georgia, serif`; g.fillText(spec.big, W / 2, y0 + rows * (sz + 12) + 80); }
    } else {
      const lines = [...(spec.rows || [])], lh = 104;
      let y = mid - ((lines.length + (spec.big ? 1.4 : 0)) * lh) / 2 + 76;
      for (const t of lines) { fit(t, `% ${EMOJI}`.replace("%", "%px"), 80, W - 200); g.fillStyle = "#fff"; g.fillText(t, W / 2, y); y += lh; }
      if (spec.big) { g.fillStyle = "#fff"; fit(spec.big, `700 %px "Alegreya", Georgia, serif`, 132, W - 220); g.fillText(spec.big, W / 2, y + 60); }
    }
    if (spec.streak) {
      const t = spec.streak; g.font = `700 50px "Alegreya Sans", sans-serif`;
      const tw = g.measureText(t).width, x = (W - tw - 60) / 2;
      g.save(); g.translate(x, 1076); g.scale(2.2, 2.2); g.fillStyle = INK.gold;
      g.fill(new Path2D("M12 2c1 3.2 4.5 5.3 4.5 9.700A4.500 4.500 0 0 1 12 16.500a4.500 4.500 0 0 1-4.500-4.800c0-1.500.6-2.700 1.500-3.700.2 1.300.8 2.200 1.700 2.700C10.200 8 10.700 4.500 12 2z")); g.restore();
      g.textAlign = "left"; g.fillStyle = INK.gold; g.fillText(t, x + 60, 1114); g.textAlign = "center";
    }
    if (spec.foot) { g.fillStyle = INK.vellum; g.globalAlpha = 0.9; fit(spec.foot, `400 italic %px "Alegreya", Georgia, serif`, 44, W - 200); g.fillText(spec.foot, W / 2, 1190); g.globalAlpha = 1; }
    g.fillStyle = INK.vellum; g.globalAlpha = 0.8; fit(SITE().replace(/^https?:\/\//, "").replace(/\/$/, ""), `500 %px "Alegreya Sans", sans-serif`, 38, W - 200);
    g.fillText(SITE().replace(/^https?:\/\//, "").replace(/\/$/, ""), W / 2, 1262); g.globalAlpha = 1;
    const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
    if (blob) { if (blobs.size > 8) blobs.clear(); blobs.set(k, blob); }
    return blob;
  }
  const streakLine = () => { const s = summary(); return s.current ? X(`${nDays(s.current)} with God`, `${nDays(s.current)} con Dios`) : ""; };
  // Share through the phone's own share sheet as a picture; where that is not possible, as text; else copy the text.
  async function share(text, btn, spec) {
    window.BPM_COUNT?.event("share/text");
    const label = (btn.dataset.label ??= btn.textContent);
    if (spec && navigator.share && navigator.canShare) {
      try {
        const blob = await card({ streak: streakLine(), ...spec });
        const file = blob && new File([blob], "daily-catholic.png", { type: "image/png" });
        if (file && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      } catch (e) { if (e?.name === "AbortError") return; /* closed the share sheet */ }
    }
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e?.name === "AbortError") return; } }
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = X("Copied", "Copiado");
      setTimeout(() => { btn.textContent = label; }, 2000);
    } catch {
      let ta = btn.parentNode.querySelector(".sharebox");
      if (!ta) { ta = document.createElement("textarea"); ta.className = "sharebox"; ta.readOnly = true; ta.setAttribute("aria-label", label); btn.after(ta); }
      ta.value = text; ta.select(); btn.textContent = X("Select and copy the text below", "Selecciona y copia el texto de abajo");
    }
  }
  function shareStreak(btn) {
    const s = summary();
    const line = s.current ? X(`${nDays(s.current)} with God`, `${nDays(s.current)} con Dios`) : X("Starting today", "Empiezo hoy");
    return share(`The Daily Catholic · ${line}\n${X(`${s.total} days of prayer in all`, `${s.total} días de oración en total`)}\n${SITE()}`, btn,
      { title: X("Days with God", "Días con Dios"), big: String(s.current || s.total || 1), sub: X(`Best ${s.best} · ${s.total} in all`, `Mejor racha ${s.best} · ${s.total} en total`), streak: "",
        foot: X("“His mercies are new every morning.”", "«Su misericordia se renueva cada mañana.»") });
  }

  /* ---------- sacred art: public-domain paintings (data/art.json), chosen by feast, season, saint and devotion ----------
     Files live in art/ and are fetched only when shown (the offline cache keeps the ones that have been seen). */
  let ART = null, artP = null;
  const artReady = () => (artP ??= fetch("data/art.json").then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { ART = d && d.items ? d : { items: {} }; return ART; }));
  const item = (k) => (k && ART?.items?.[k] ? { key: k, ...ART.items[k] } : null);
  /* The season's paintings come in a fixed order for each season of each year, the same for everyone on a given date:
     a shuffle seeded by the season and year, rearranged so that neighbouring days come from different eras, then walked
     one painting a day from the season's first day. Nothing repeats until the whole pool has been shown; then a fresh
     shuffle begins (never opening with the painting that closed the last round). */
  const dnum = (dk) => Date.UTC(+dk.slice(0, 4), +dk.slice(5, 7) - 1, +dk.slice(8, 10)) / 864e5;
  const ymd = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
  function easter(y) { // Gregorian computus (Meeus/Jones/Butcher)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return ymd(y, mo, da);
  }
  // which run of the season this date belongs to (seed) and how many days into it it falls (idx)
  function seasonDay(dk, season) {
    const y = +dk.slice(0, 4), n = dnum(dk), E = easter(y), jan6 = ymd(y, 1, 6);
    let s = ymd(y, 11, 27); s += (7 - ((s + 4) % 7)) % 7; // first Sunday of Advent: the Sunday on or after 27 November
    const runs = {
      advent: [y, s],
      christmas: dk.slice(5, 7) === "12" ? [y, ymd(y, 12, 25)] : [y - 1, ymd(y - 1, 12, 25)],
      lent: [y, E - 46], triduum: [y, E - 3], easter: [y, E],
    };
    if (runs[season]) return { seed: runs[season][0], idx: Math.max(0, n - runs[season][1]) };
    // Ordinary Time: one count across both of its stretches in the year, so the summer picks up where winter left off
    return { seed: y, idx: Math.max(0, n < E ? n - jan6 : E - 46 - jan6 + (n - (E + 50))) };
  }
  const rng = (str) => { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const eraOf = (k) => ART?.items?.[k]?.era || "";
  const runCache = new Map();
  function round(pool, key, r) {
    const ck = `${key}:${r}`;
    if (runCache.has(ck)) return runCache.get(ck);
    const rand = rng(ck), left = [...pool];
    for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
    const prev = r > 0 ? round(pool, key, r - 1) : [], out = [];
    const last = (n) => out[out.length - n] ?? prev[prev.length - n + out.length];
    while (left.length) { // the first painting from an era unlike the last two days' (or at least yesterday's); else the next in the shuffle
      let j = left.findIndex((k) => k !== last(1) && eraOf(k) !== eraOf(last(1)) && eraOf(k) !== eraOf(last(2)));
      if (j < 0) j = left.findIndex((k) => k !== last(1) && eraOf(k) !== eraOf(last(1)));
      if (j < 0) j = left.findIndex((k) => k !== last(1));
      out.push(left.splice(Math.max(0, j), 1)[0]);
    }
    if (runCache.size > 40) runCache.clear();
    runCache.set(ck, out);
    return out;
  }
  function seasonPick(dk, season) {
    const pool = ART.seasons?.[season] || ART.seasons?.ordinary || [];
    if (!pool.length) return null;
    const { seed, idx } = seasonDay(dk, ART.seasons?.[season] ? season : "ordinary");
    return round(pool, `${season}|${seed}|${pool.join(",")}`, Math.floor(idx / pool.length))[idx % pool.length];
  }
  const BPM_ART = {
    ready: artReady,
    item,
    forDay(dk, day) {
      if (!ART) return null;
      for (const c of day?.[4] || []) if (ART.feasts?.[c[3]]) return item(ART.feasts[c[3]]);
      if (ART.dates?.[dk.slice(5)]) return item(ART.dates[dk.slice(5)]);
      return item(seasonPick(dk, day?.[0]));
    },
    _seasonDay: seasonDay,
    portrait: (id) => item(ART?.portraits?.[id]),
    step: (k) => item(ART?.steps?.[k]),
    devotion: (k) => item(ART?.devotions?.[k]),
    mystery: (set) => item(ART?.mysteries?.[set]),
    title: (a) => (window.I18N?.lang === "es" && a.title_es) || a.title,
    caption: (a) => `${a.artist}${a.title ? `, ${BPM_ART.title(a)}` : ""}`,
    // "About this painting": the picture whole, what it shows and when it was made
    about(a) {
      if (typeof a === "string") a = item(a);
      if (!a || !C()?.sheet) return;
      const note = a.note && (window.I18N?.lang === "es" ? a.note.es : a.note.en);
      const era = a.era ? X(a.era, ERA_ES[a.era] || a.era) : "";
      C().sheet(`<div class="sheet aboutart"><figure class="artwhole">${BPM_ART.img(a)}</figure>
        <span class="eyebrow">${esc(X("About this painting", "Sobre esta obra"))}${era ? ` · ${esc(era)}` : ""}</span>
        <h2>${esc(BPM_ART.title(a))}</h2>
        <p class="byline">${esc(a.artist)}${a.date ? ` · ${esc(a.date)}` : ""}</p>
        ${note ? `<p>${esc(note)}</p>` : ""}
        <p class="gfoot">${esc(BPM_ART.credit(a))} <a href="${esc(a.source)}" target="_blank" rel="noopener">${esc(X("Source", "Fuente"))}</a></p></div>`);
    },
    credit: (a) => `${X("Art", "Arte")}: ${BPM_ART.title(a)}, ${a.artist}${a.date ? ` (${a.date})` : ""}. ${X("Public domain, via Wikimedia Commons.", "Dominio público, vía Wikimedia Commons.")}`,
    img: (a, o = {}) => `<img src="${esc(a.src)}" alt="${esc(`${a.title}, ${a.artist}`)}" ${o.eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${a.pos ? ` style="object-position:${esc(a.pos)}"` : ""} onload="this.classList.add('in')" onerror="this.parentNode.classList.add('noart')">`,
    figure: (a, o = {}) => `<figure class="art ${o.cls || ""}" style="margin:0">${BPM_ART.img(a, o)}${o.nocap ? "" : o.about && a.key
      ? `<figcaption><button class="artabout" data-artabout="${esc(a.key)}" aria-label="${esc(X(`About this painting: ${BPM_ART.caption(a)}`, `Sobre esta obra: ${BPM_ART.caption(a)}`))}"><span>${esc(BPM_ART.caption(a))}</span><i aria-hidden="true">i</i></button></figcaption>`
      : `<figcaption>${esc(BPM_ART.caption(a))}</figcaption>`}</figure>`,
  };
  const ERA_ES = { "Early Christian": "Paleocristiano", Byzantine: "Bizantino", "Russian icon": "Icono ruso", Medieval: "Medieval", "Illuminated manuscript": "Manuscrito iluminado",
    Renaissance: "Renacimiento", "Northern Renaissance": "Renacimiento nórdico", Baroque: "Barroco", "Colonial Americas": "América colonial", "19th century": "Siglo XIX", "Early 20th century": "Principios del siglo XX" };
  BPM_ART.eraEs = ERA_ES;
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-artabout]"); if (b) { e.preventDefault(); BPM_ART.about(b.dataset.artabout); } });
  window.BPM_ART = BPM_ART;
  artReady();

  /* ---------- Me: the streak, what has been collected, and the settings ---------- */
  const PRAYERS = { rosary: ["Rosary", "Rosario"], decade: ["One decade", "Un misterio"], chaplet: ["Divine Mercy Chaplet", "Coronilla de la Divina Misericordia"],
    stations: ["Stations of the Cross", "Vía Crucis"], angelus: ["Angelus", "Ángelus"], examen: ["Daily Examen", "Examen diario"] };
  let SAINTS = null, BYDATE = null, PLACES = null, PLACES_ES = null;
  function restText(s) {
    return X(`A day counts when you finish Start today, read the Gospel, pray a guided prayer or play a game. Every seven days in a row earn a grace day (you can hold two). If you miss a day, a grace day covers it by itself and your days continue; the calendar marks it with a ring. Today only counts against you once it is over.`,
      `Un día cuenta cuando terminas «Empezar hoy», lees el Evangelio, rezas una oración guiada o juegas un juego. Cada siete días seguidos ganas un día de gracia (puedes guardar dos). Si faltas un día, un día de gracia lo cubre automáticamente y tus días continúan; el calendario lo marca con un anillo. El día de hoy solo cuenta en tu contra cuando ha terminado.`);
  }
  async function renderCollection(root) {
    const ctx = C(), es = window.I18N?.lang === "es", L = (o) => window.I18N.L(o);
    const draw = () => {
      const st = state(), s = summary(), graced = new Set(s.graced);
      const all = Object.fromEntries(Object.entries(SAINTS || {}).filter(([, e]) => !e.kind || e.kind === "saint" || e.kind === "mary"));
      for (const e of Object.values(BYDATE || {})) if (e?.id && !all[e.id]) all[e.id] = e;
      const met = Object.keys(st.saints).filter((id) => all[id]).sort((a, b) => String(st.saints[b]).localeCompare(String(st.saints[a])));
      const onMap = (PLACES || []).filter((p) => window.BPM_GAMES.onMap(p));
      const been = onMap.filter((p) => st.places[p.id]);
      const books = ctx.BOOKS, heard = books.filter((b) => st.books[b.id]);
      const prayed = obj(ls.get("bpm.prayed", null)), times = {};
      for (const kinds of Object.values(prayed)) if (Array.isArray(kinds)) for (const k of kinds) times[k] = (times[k] || 0) + 1;
      const kinds = Object.keys(PRAYERS), people = ctx.explored();
      const bname = (b) => (es ? window.I18N.T("books." + b.id) : b.name);
      const sname = (id) => L(all[id]).title || all[id].name;
      const ini = (n) => String(n || "?").replace(/^(Saints?|Sts?\.?|San(ta|to)?|Santos|Blessed|Beato|Our Lady of|Nuestra Señora de)\s+/i, "").trim()[0] || "✦";
      // this month, with a gold dot on each day kept
      const now = new Date(), y = now.getFullYear(), m = now.getMonth(), first = new Date(y, m, 1).getDay(), dim = new Date(y, m + 1, 0).getDate(), today = dayKey();
      const wd = Array.from({ length: 7 }, (_, i) => new Date(2026, 10, 1 + i).toLocaleDateString(window.I18N.locale(), { weekday: "narrow" }));
      const cal = `${wd.map((d) => `<span class="h">${esc(d)}</span>`).join("")}${"<span></span>".repeat(first)}${Array.from({ length: dim }, (_, i) => {
        const dk = `${y}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`, kept = (st.days[dk] || []).length, gr = !kept && graced.has(dk);
        return `<span class="${kept ? "k" : gr ? "gr" : ""}${dk === today ? " t" : ""}"${kept ? ` aria-label="${i + 1}: ${X("kept", "cumplido")}"` : gr ? ` aria-label="${i + 1}: ${X("covered by grace", "cubierto por la gracia")}"` : ""}>${i + 1}</span>`; }).join("")}`;
      const badges = [{ name: X("First day", "Primer día"), desc: X("Your first day with God", "Tu primer día con Dios"), got: s.total >= 1, ico: "✦" },
        { name: X("A week", "Una semana"), desc: X("7 days with God", "7 días con Dios"), got: s.best >= 7, ico: "7" },
        ...ctx.badges().map((b, i) => ({ ...b, ico: ["☩", "✠", "✎", "✶", "XII", "✧", "♥", "⛰"][i] || "✦" }))];
      const lang = window.I18N.lang;
      root.innerHTML = `<div class="me">
        <section class="profile${s.doneToday ? " lit" : ""}">
          <div class="bigflame">${FLAME}${s.current || s.total ? `<b>${s.current || s.total}</b>` : ""}</div>
          <div><h1>${esc(s.total ? flameText(s) : X("Your days with God", "Tus días con Dios"))}</h1>
            <p class="ptag">${s.total ? esc(X(`Best ${nDays(s.best)}`, `Mejor racha: ${nDays(s.best)}`)) : X("Finish Start today and your first day appears here.", "Termina «Empezar hoy» y tu primer día aparecerá aquí.")}</p></div>
          ${s.total ? `<div class="gracebox"><span class="grico" aria-hidden="true">${GRACE_ICON}</span><span><b>${esc(graceLine(s))}</b><span>${graceNote(s) ? esc(graceNote(s)) : s.grace ? esc(X("If you miss a day, one covers it and your days go on.", "Si faltas un día, uno lo cubre y tus días continúan.")) : esc(X(`Keep ${nDays(s.toNext)} more in a row to earn one; it covers a missed day.`, `Cumple ${nDays(s.toNext)} más seguidos para ganar uno; cubre un día perdido.`))}</span></span></div>` : ""}
          ${s.total || met.length || heard.length ? `<div class="counters"><div><b>${s.total}</b><span>${X("days in all", "días en total")}</span></div><div><b>${met.length}</b><span>${X("saints met", "santos conocidos")}</span></div><div><b>${heard.length}</b><span>${X("books heard", "libros escuchados")}</span></div></div>` : ""}
          <div class="gbtns">${s.total ? `<button class="qnext" id="cshare">${X("Share my days", "Compartir mis días")}</button>` : `<a class="qnext" href="#today">${X("Start today", "Empezar hoy")}</a>`}</div>
          <details class="gfoot"><summary>${X("How days are counted", "Cómo se cuentan los días")}</summary><p>${esc(restText(s))}</p></details>
        </section>

        ${window.BPM_RECAP?.meRow() || ""}
        ${window.BPM_FAMILY?.meCard() || ""}
        <div id="acctinvite" hidden></div>

        <section class="tcard"><h2>${esc(new Date().toLocaleDateString(window.I18N.locale(), { month: "long", year: "numeric" }))}</h2><div class="monthcal">${cal}</div>
          <p class="callegend"><span><i class="k" aria-hidden="true"></i>${X("Day kept", "Día cumplido")}</span><span><i class="gr" aria-hidden="true"></i>${X("Covered by grace", "Cubierto por la gracia")}</span></p></section>

        ${window.BPM_CARDS?.meSection() || `<section class="tcard"><h2>${X("Saints met", "Santos conocidos")}</h2>
          ${met.length ? `<div class="saintgrid">${met.slice(0, 24).map((id) => { const a = window.BPM_ART?.portrait(id); return `<button class="sg chip" style="border:0;background:none;padding:0" data-saintsheet="${esc(id)}"><span class="portrait">${a ? `<img src="${esc(a.src)}" alt="" loading="lazy">` : esc(ini(sname(id)))}</span>${esc(sname(id))}</button>`; }).join("")}</div>${met.length > 24 ? `<p class="qmeta">${X(`and ${met.length - 24} more`, `y ${met.length - 24} más`)}</p>` : ""}`
            : `<p class="empty">${X("Meet your first saint in today's Start today, or open the saint of the day on Today.", "Conoce a tu primer santo en «Empezar hoy» o abre el santo del día en Hoy.")}</p>`}</section>`}

        <section class="tcard"><h2>${X("Books of the Bible heard", "Libros de la Biblia escuchados")}</h2>
          ${heard.length ? `<p class="qmeta">${X(`${heard.length} of ${books.length}`, `${heard.length} de ${books.length}`)}</p><span class="pbar wide"><i style="width:${(heard.length / books.length) * 100}%"></i></span><div class="chips">${heard.map((b) => `<a class="stamp" href="#read/${b.id}">${esc(bname(b))}</a>`).join("")}</div>
            <details class="allbooks"><summary class="qmeta">${X("See all 73 books", "Ver los 73 libros")}</summary><div class="bookgrid">${books.map((b) => `<span class="bk${st.books[b.id] ? " on" : ""}" title="${esc(bname(b))}">${esc(bname(b).replace(/^(\d) /, "$1").slice(0, 4))}<span class="sr">${st.books[b.id] ? X(", heard", ", escuchado") : ""}</span></span>`).join("")}</div></details>`
            : `<p class="empty">${X("A book lights up when you open one of its readings. Today's Gospel is a good first.", "Un libro se ilumina cuando abres una de sus lecturas. El Evangelio de hoy es un buen comienzo.")}</p>`}</section>

        ${been.length || people || kinds.some((k) => times[k]) ? `<section class="tcard"><h2>${X("Along the way", "Por el camino")}</h2>
          ${been.length ? `<p class="qmeta">${X(`Holy Land places visited: ${been.length}`, `Lugares de Tierra Santa visitados: ${been.length}`)}</p><div class="chips">${been.map((p) => `<span class="stamp">${esc((es && PLACES_ES?.[p.id]?.name) || p.name)}</span>`).join("")}</div>` : ""}
          ${people ? `<p class="qmeta">${X(`People of the Bible opened: ${people}`, `Personas de la Biblia abiertas: ${people}`)}</p>` : ""}
          ${kinds.some((k) => times[k]) ? `<div class="chips">${kinds.filter((k) => times[k]).map((k) => `<span class="stamp">${esc(X(...PRAYERS[k]))} · ${times[k]}</span>`).join("")}</div>` : ""}</section>` : ""}

        <section class="tcard"><h2>${X("Badges", "Insignias")}</h2>
          <div class="medals">${[...badges.filter((b) => b.got), ...badges.filter((b) => !b.got).slice(0, 3)].map((b) => `<div class="medal${b.got ? " got" : ""}"><i aria-hidden="true">${b.got ? esc(b.ico) : "?"}</i><b>${esc(b.name)}</b><span>${esc(b.desc)}</span></div>`).join("")}</div>
          ${badges.filter((b) => !b.got).length > 3 ? `<p class="qmeta">${X(`${badges.filter((b) => !b.got).length - 3} more to discover`, `${badges.filter((b) => !b.got).length - 3} más por descubrir`)}</p>` : ""}</section>

        <section class="tcard settings" id="settings"><h2>${X("Settings", "Ajustes")}</h2>
          <div class="setrow"><div class="sl"><b>${X("Language", "Idioma")}</b><div class="seg" role="group" aria-label="Language / Idioma"><button data-lang="en" lang="en" class="${lang === "en" ? "on" : ""}" aria-pressed="${lang === "en"}">English</button><button data-lang="es" lang="es" class="${lang === "es" ? "on" : ""}" aria-pressed="${lang === "es"}">Español</button></div></div></div>
          <div class="setrow" id="meremind"></div>
          <div class="setrow acctrow" id="account" hidden></div>
          <div class="setrow" id="backup"><b>${X("Back up my progress", "Copia de mi progreso")}</b>
            <p class="qmeta" id="bnote" style="margin:0">${X("Everything here lives only on this device. Save it to a file you keep, and bring it back here or on a new phone.", "Todo esto vive solo en este dispositivo. Guárdalo en un archivo tuyo y recupéralo aquí o en un teléfono nuevo.")}</p>
            <div class="gbtns"><button class="ghost" id="bexport">${X("Export", "Exportar")}</button><button class="ghost" id="bimport">${X("Import a backup", "Importar una copia")}</button><input type="file" id="bfile" accept="application/json,.json" hidden aria-label="${X("Backup file", "Archivo de copia")}"></div>
            <p class="qmeta" id="bmsg" aria-live="polite" style="margin:0"></p></div>
          <a class="rowlink" href="#about"><span><b>${X("Our promise", "Nuestra promesa")}</b><span class="s">${X("Free, no ads, no account needed, no tracking", "Gratis, sin anuncios, sin cuenta obligatoria, sin rastreo")}</span></span><span></span><span class="chev" aria-hidden="true">›</span></a>
          <a class="rowlink" href="#privacy"><span><b>${X("Privacy", "Privacidad")}</b></span><span></span><span class="chev" aria-hidden="true">›</span></a>
          <a class="rowlink" href="#credits"><span><b>${X("Credits and licenses", "Créditos y licencias")}</b><span class="s">${X("Scripture, sacred art, maps and fonts", "Escritura, arte sacro, mapas y fuentes")}</span></span><span></span><span class="chev" aria-hidden="true">›</span></a>
        </section>
      </div>`;
      $("#cshare", root)?.addEventListener("click", (e) => shareStreak(e.currentTarget));
      const rem = $("#meremind", root);
      if (window.BPM_TODAY?.renderReminder) window.BPM_TODAY.renderReminder(rem); else rem.remove();
      window.BPM_ACCOUNT?.paint(root); // the optional account: shown only once the sign-in service answers
      const say = (t) => { $("#bmsg", root).textContent = t; };
      $("#bexport", root).onclick = () => { download(); say(X("A file with your progress was saved to your downloads.", "Se guardó un archivo con tu progreso en tus descargas.")); };
      $("#bimport", root).onclick = () => $("#bfile", root).click();
      $("#bfile", root).onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        let ok = false;
        try { ok = f.size < 5e6 && importData(JSON.parse(await f.text())); } catch { /* not a backup file */ }
        e.target.value = "";
        say(ok ? X("Your progress is back. Days and collections were added to what was already here.", "Tu progreso ha vuelto. Los días y las colecciones se sumaron a lo que ya había aquí.") : X("That file is not a Daily Catholic backup.", "Ese archivo no es una copia de The Daily Catholic."));
      };
    };
    draw();
    if (SAINTS && PLACES && (!es || PLACES_ES) && ART) return;
    const get = (u) => ctx.getJSON(u).catch(() => null);
    [SAINTS, BYDATE, PLACES, PLACES_ES] = await Promise.all([SAINTS || get("data/saints.json"), BYDATE || get("data/saints_by_date.json"), PLACES || get("data/places.json"), PLACES_ES || (es ? get("data/places_es.json") : null), artReady()]);
    if (root.isConnected && !root.hidden && $(".me", root)) draw();
  }

  window.BPM_HABIT = { saved: mirror, summary, graceNote, graceLine, graceIcon: GRACE_ICON, flame, redrawFlame: redraw, flameText, flameIcon: FLAME, mark, collect, has, count, ritual, setRitual, share, shareStreak, renderCollection, exportData, download, importData, dayKey, nDays, _card: card, _state: state };
})();
