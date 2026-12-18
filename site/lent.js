/* Lent: a simple tracker (up to three practices of prayer, fasting and almsgiving, a daily check-in and the forty-day
   path), the Stations of the Cross with a drawing at each station, the US fasting and abstinence notes, a "Fridays of
   Lent" calendar reminder, the "Lent begins Wednesday" teaser the week before, and the hand-off to the Triduum and Easter.
   Dates are computed from Easter (Gregorian computus), so it works every year; the calendar (through season.js) only
   adds which Fridays are solemnities. Lent itself ends when the Mass of the Lord's Supper begins on Holy Thursday
   evening; the forty days of fasting are counted from Ash Wednesday to Holy Saturday without the six Sundays.
   Content: data/lent.json. Progress: "lent.mine" (this device only, outside the "bpm." keys the account copies) =
   { "<year>": { picks: [{ k, cat, id? , text? }], days: { "YYYY-MM-DD": [k, ...] } } }.
   Loaded after season.js, before today.js and pray.js. Interface: window.BPM_LENT (see the end of this file). */
(() => {
  "use strict";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const L = (o) => (o == null ? "" : typeof o === "string" ? o : window.I18N?.L ? window.I18N.L(o) : o.en || "");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const z = (n) => String(n).padStart(2, "0");
  const dayKey = (d) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  const dnum = (dk) => Date.UTC(+dk.slice(0, 4), +dk.slice(5, 7) - 1, +dk.slice(8, 10)) / 864e5;
  const fromNum = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const addDays = (dk, n) => fromNum(dnum(dk) + n);
  const wday = (dk) => (((dnum(dk) + 4) % 7) + 7) % 7; // 0 = Sunday
  const loc = () => window.I18N?.locale?.() || "en-US";
  const md = (dk, o = { weekday: "long", month: "long", day: "numeric" }) => new Date(dk + "T12:00").toLocaleDateString(loc(), o);
  const count = (e) => { try { window.BPM_COUNT?.event(e); } catch { /* counting never gets in the way */ } };
  const local = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const KEY = "lent.mine", MAX = 3, EVENING = 17; // the evening Mass of the Lord's Supper: Lent is over from 5 p.m.
  const CATS = ["prayer", "fasting", "almsgiving"];

  let DATA = null, readyP = null;
  function ready() {
    return (readyP ??= fetch("data/lent.json").then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { DATA = d; return api; }));
  }

  /* ---------- the dates ---------- */
  function easter(y) { // anonymous Gregorian computus
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return `${y}-${z(Math.floor(n / 31))}-${z((n % 31) + 1)}`;
  }
  function lentOf(y) {
    const E = easter(y);
    return { y, easter: E, ash: addDays(E, -46), palm: addDays(E, -7), thu: addDays(E, -3), fri: addDays(E, -2), sat: addDays(E, -1), octave: addDays(E, 6) };
  }
  // the day of the forty (Sundays are not counted: null), and which Sunday of Lent (1 … 6, the sixth is Palm Sunday)
  function dayNo(Lt, dk) {
    if (wday(dk) === 0) return null;
    const n = dnum(dk) - dnum(Lt.ash) + 1;
    return n - (n >= 5 ? Math.floor((n - 5) / 7) + 1 : 0);
  }
  const sundayNo = (Lt, dk) => Math.floor((dnum(dk) - dnum(Lt.ash) - 4) / 7) + 1;
  // the 46 days from Ash Wednesday to Holy Saturday
  const pathDays = (Lt) => Array.from({ length: 46 }, (_, j) => { const dk = addDays(Lt.ash, j); return { dk, n: dayNo(Lt, dk), sun: wday(dk) === 0 }; });
  const fridays = (Lt) => pathDays(Lt).filter((d) => wday(d.dk) === 5).map((d) => d.dk);
  // a solemnity on a Friday of Lent (St Joseph, the Annunciation) lifts that Friday's abstinence (canon 1251)
  function solemnityOn(dk) {
    try { return window.BPM_SEASON?.info(dk)?.celebrations?.find((c) => c.rank === "solemnity") || null; } catch { return null; }
  }

  // where a moment falls: null outside the teaser week … the Easter octave
  function where(when = new Date()) {
    const d = typeof when === "string" ? new Date(when.length === 10 ? when + "T12:00" : when) : when;
    const dk = dayKey(d), hour = d.getHours(), Lt = lentOf(+dk.slice(0, 4)), w = wday(dk);
    const base = { dk, hour, Lt, weekday: w, y: Lt.y };
    if (dk >= addDays(Lt.ash, -7) && dk < Lt.ash) return { ...base, phase: "teaser", days: dnum(Lt.ash) - dnum(dk) };
    if (dk >= Lt.ash && (dk < Lt.thu || (dk === Lt.thu && hour < EVENING))) {
      return { ...base, phase: "lent", n: dayNo(Lt, dk), sunday: w === 0 ? sundayNo(Lt, dk) : 0, ash: dk === Lt.ash, friday: w === 5, thu: dk === Lt.thu,
        solemnity: w === 5 ? solemnityOn(dk) : null };
    }
    if (dk >= Lt.thu && dk <= Lt.sat) return { ...base, phase: "triduum", n: dayNo(Lt, dk), day: dk === Lt.thu ? "thu" : dk === Lt.fri ? "fri" : "sat", friday: dk === Lt.fri };
    if (dk >= Lt.easter && dk <= Lt.octave) return { ...base, phase: "easter" };
    return null;
  }

  /* ---------- your practices and check-ins ---------- */
  function mine(y) {
    const all = local.get(KEY, {}), m = all && typeof all === "object" && !Array.isArray(all) ? all[y] : null;
    const picks = Array.isArray(m?.picks) ? m.picks.filter((p) => p && CATS.includes(p.cat) && p.k).slice(0, MAX) : [];
    const days = m?.days && typeof m.days === "object" ? m.days : {};
    return { picks, days };
  }
  function save(y, m) {
    const raw = local.get(KEY, {}), all = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    all[y] = m; local.set(KEY, all);
  }
  const keptOn = (m, dk) => (Array.isArray(m.days[dk]) ? m.days[dk].filter((k) => m.picks.some((p) => p.k === k)) : []);
  const daysKept = (m) => Object.keys(m.days).filter((dk) => keptOn(m, dk).length).length;
  const findSug = (cat, id) => DATA?.suggest?.[cat]?.find((s) => s.id === id) || null;
  const pickLabel = (p) => (p.id ? L(findSug(p.cat, p.id)) || p.id : p.text || "");
  const clean = (v) => String(v ?? "").normalize("NFC").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 60).trim();
  function toggleSug(y, cat, id) {
    const m = mine(y), k = `s:${id}`, at = m.picks.findIndex((p) => p.k === k);
    if (at >= 0) m.picks.splice(at, 1);
    else if (m.picks.length < MAX && findSug(cat, id)) { m.picks.push({ k, cat, id }); count(`lent/pick/${cat}`); }
    save(y, m);
  }
  function addCustom(y, cat, text) {
    const t = clean(text), m = mine(y);
    if (!t || !CATS.includes(cat) || m.picks.length >= MAX) return false;
    m.picks.push({ k: `c:${Date.now().toString(36)}`, cat, text: t }); save(y, m); count("lent/pick/custom");
    return true;
  }
  function drop(y, k) { const m = mine(y); m.picks = m.picks.filter((p) => p.k !== k); save(y, m); }
  function check(y, dk, k) {
    const m = mine(y), on = new Set(keptOn(m, dk));
    if (on.has(k)) on.delete(k); else { if (!on.size) count("lent/checkin"); on.add(k); }
    if (on.size) m.days[dk] = [...on]; else delete m.days[dk];
    save(y, m);
  }

  /* ---------- drawn: the stations, as painted medallions ---------- */
  let uid = 0;
  const WOOD = "#8a5a2b", STONE = "#9c958a", STONE2 = "#6f6a61", CLOTH = "#f6efdf", GOLD = "#c99a2e", BLUE = "#3f7fc0", RED = "#b3282d", SKIN = "#d9a978", V = "#6b3fa0";
  const crossG = (cx, cy, h, w, arm, t, rot = 0, fill = WOOD) => `<g transform="rotate(${rot} ${cx} ${cy})"><rect x="${cx - t / 2}" y="${cy - h / 2}" width="${t}" height="${h}" rx=".5" fill="${fill}"/><rect x="${cx - w / 2}" y="${cy - h / 2 + arm - t / 2}" width="${w}" height="${t}" rx=".5" fill="${fill}"/></g>`;
  const bars = (n, y = 5.6) => Array.from({ length: n }, (_, j) => `<rect x="${16 - (n - 1) * 1.5 + j * 3 - 0.7}" y="${y}" width="1.4" height="4.6" rx=".3" fill="${V}"/>`).join("") + `<path d="M${16 - (n - 1) * 1.5 - 1.6} ${y}h${(n - 1) * 3 + 3.2}M${16 - (n - 1) * 1.5 - 1.6} ${y + 4.6}h${(n - 1) * 3 + 3.2}" stroke="${V}" stroke-width=".8"/>`;
  const tear = (x, y, s) => `<path d="M${x} ${y - 3.6 * s}c${1.9 * s} ${2.6 * s} ${2.7 * s} ${4 * s} ${2.7 * s} ${5.2 * s}a${2.7 * s} ${2.7 * s} 0 0 1-${5.4 * s} 0c0-${1.2 * s} ${0.8 * s}-${2.6 * s} ${2.7 * s}-${5.2 * s}z" fill="${BLUE}"/>`;
  const fall = (n) => `${n === 3 ? `<path d="M2 27Q16 13 30 27z" fill="#c2ad84"/>` : `<path d="M3 24.2h26" stroke="${STONE}" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="9" cy="23.8" rx="1.6" ry=".9" fill="${STONE}"/><ellipse cx="25" cy="23.9" rx="1.2" ry=".7" fill="${STONE}"/>`}
    ${crossG(16.5, n === 3 ? 18.2 : 20.4, 18, 11, 5, 2.6, n === 3 ? 66 : 76)}${bars(n)}`;
  const SYM = {
    basin: () => `${tear(12.6, 11.4, 0.55)}${tear(17.2, 9.6, 0.5)}${tear(20.4, 12.6, 0.45)}<path d="M7.5 17.2h17a8.5 6.6 0 0 1-17 0z" fill="${GOLD}"/><ellipse cx="16" cy="17.2" rx="8.5" ry="1.8" fill="#9cc3ea"/>
      <rect x="12.6" y="23.4" width="6.8" height="1.7" rx=".7" fill="#a8741a"/><path d="M9.6 19.6c1.6 2.4 4 3.4 6.4 3.4" stroke="#fff4cc" stroke-width=".8" fill="none" opacity=".7"/>`,
    shoulder: () => `<path d="M4 26c6-1.8 18-1.8 24 0" stroke="${STONE}" stroke-width="1.4" fill="none" stroke-linecap="round"/>${crossG(16, 15, 20, 12, 6, 2.6, 28)}`,
    fall1: () => fall(1), fall2: () => fall(2), fall3: () => fall(3),
    mother: () => `<path d="M16 25.6s-8.4-5.2-8.4-10.8a4.4 4.4 0 0 1 8.4-2 4.4 4.4 0 0 1 8.4 2c0 5.6-8.4 10.8-8.4 10.8z" fill="${RED}"/>
      <path d="M8.2 7.6l11.6 11.6" stroke="#cfd3da" stroke-width="1.7" stroke-linecap="round"/><path d="M7.4 11.4l4-4" stroke="${GOLD}" stroke-width="1.7" stroke-linecap="round"/><circle cx="7.2" cy="7.2" r="1.2" fill="${GOLD}"/>
      <path d="M12.4 9.6c-.5-1.4.3-2.4 1-3.2M19.6 9.6c.5-1.4-.3-2.4-1-3.2" stroke="${GOLD}" stroke-width=".9" fill="none" stroke-linecap="round"/>`,
    simon: () => `<path d="M3 26.4h26" stroke="${STONE}" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M7.4 26.4c0-5.4 1.2-8 3.1-8.4 1.9.4 3.1 3 3.1 8.4z" fill="${V}"/><path d="M16.9 26.4c0-5 1.2-6.6 3.1-7 1.9.4 3.1 2 3.1 7z" fill="#5f8f5a"/>
      <g transform="rotate(12 16 14)"><rect x="3.6" y="12.7" width="24.8" height="2.6" rx=".5" fill="${WOOD}"/><rect x="22" y="8.4" width="2.6" height="11" rx=".5" fill="${WOOD}"/></g>
      <circle cx="10.5" cy="16.5" r="2.1" fill="${SKIN}"/><circle cx="20" cy="18.3" r="2.1" fill="${SKIN}"/>`,
    veil: () => `<path d="M6.6 7.6h18.8v15.6c-2 1.6-4.6-1.2-6.3.4s-4.3-1.6-6.3 0-4.2-1.2-6.2.4z" fill="${CLOTH}" stroke="#c4b48e" stroke-width=".8"/>
      <circle cx="16" cy="14.6" r="5.4" fill="none" stroke="${GOLD}" stroke-width="1"/><ellipse cx="16" cy="15" rx="3" ry="3.9" fill="none" stroke="#8a5a2b" stroke-width=".9"/>
      <path d="M14.6 14.2h.8M16.6 14.2h.8M15.2 17.4c.5.4 1.1.4 1.6 0M13.2 16.4c.4 2.8 1.4 4 2.8 4s2.4-1.2 2.8-4" stroke="#8a5a2b" stroke-width=".7" fill="none" stroke-linecap="round"/>`,
    women: () => `<path d="M4 25.4h24" stroke="${STONE}" stroke-width="1.2" stroke-linecap="round"/>${crossG(16, 13, 16, 9, 4.6, 1.4, 0, "#c9b8dc")}${tear(9.4, 19, 0.85)}${tear(16, 17.4, 1.05)}${tear(22.6, 19, 0.85)}`,
    tunic: () => `<g transform="translate(-3.2 -1)"><path d="M12.2 7.5l-5.6 4.4 2.3 3.4 2.3-1.6V25.5h9.6V13.7l2.3 1.6 2.3-3.4-5.6-4.4-1.6 1.6h-4.4z" fill="#a33a3a"/><path d="M14 9.1l2 2.4 2-2.4" stroke="#fff" stroke-width=".8" fill="none" opacity=".7"/></g>
      <g transform="rotate(14 22.6 21.4)"><rect x="19.8" y="18.6" width="5.6" height="5.6" rx="1" fill="#fbf8f1" stroke="#8c8473" stroke-width=".6"/><circle cx="21.3" cy="20.1" r=".6" fill="#3a3226"/><circle cx="22.6" cy="21.4" r=".6" fill="#3a3226"/><circle cx="23.9" cy="22.7" r=".6" fill="#3a3226"/></g>
      <g transform="rotate(-10 26 25.4)"><rect x="23.8" y="23.2" width="4.4" height="4.4" rx=".9" fill="#fbf8f1" stroke="#8c8473" stroke-width=".6"/><circle cx="25" cy="24.4" r=".5" fill="#3a3226"/><circle cx="27" cy="26.4" r=".5" fill="#3a3226"/></g>`,
    nails: () => `${[[11.6, 13.2, -24], [16, 12.4, 0], [20.4, 13.2, 24]].map(([x, y, r]) => `<g transform="rotate(${r} ${x} ${y})"><rect x="${x - 2}" y="${y - 6.8}" width="4" height="1.5" rx=".5" fill="${STONE2}"/><path d="M${x - 0.9} ${y - 5.4}h1.8l-.9 10.6z" fill="${STONE}"/></g>`).join("")}
      <ellipse cx="16" cy="23" rx="7.4" ry="2.6" fill="none" stroke="#6e5a2a" stroke-width="1.4"/><ellipse cx="16" cy="23" rx="7.4" ry="2.6" fill="none" stroke="#8a7438" stroke-width=".6" stroke-dasharray="1.4 1.2"/>
      ${[[9, 21.4, -1, -1.4], [12.4, 20.4, 0, -1.6], [19.6, 20.4, 0, -1.6], [23, 21.4, 1, -1.4], [10.4, 25.2, -1, 1.2], [16, 25.8, 0, 1.6], [21.6, 25.2, 1, 1.2]].map(([x, y, dx, dy]) => `<path d="M${x} ${y}l${dx} ${dy}" stroke="#6e5a2a" stroke-width=".8" stroke-linecap="round"/>`).join("")}`,
    calvary: () => `<path d="M0 0h32v17H0z" fill="#4a3a6e"/><circle cx="24.4" cy="7" r="2.4" fill="#2a2238" stroke="${GOLD}" stroke-width=".6"/><path d="M1 27Q16 12 31 27v6H1z" fill="#7a6a4a"/>
      ${crossG(16, 12.6, 14.4, 8.4, 4, 1.9, 0, "#3a2a1a")}${crossG(8.6, 18.4, 8.6, 5.2, 2.6, 1.3, 0, "#3a2a1a")}${crossG(23.4, 18.4, 8.6, 5.2, 2.6, 1.3, 0, "#3a2a1a")}`,
    ladder: () => `<path d="M3 26.4h26" stroke="${STONE}" stroke-width="1.3" stroke-linecap="round"/>${crossG(18, 15.4, 22, 13, 6, 2.6)}
      <path d="M17.4 10.2h6.2v1.4c0 4.4-1.2 7.4-3.1 9.4-1.9-2-3.1-5-3.1-9.4z" fill="#fff" stroke="#b9ad92" stroke-width=".7"/>
      <path d="M6.4 26.4L12.4 7.2M9.8 26.4L15.4 8.4" stroke="#b07a43" stroke-width="1.2" stroke-linecap="round"/>
      ${[0.18, 0.38, 0.58, 0.78].map((t) => `<path d="M${(6.4 + 6 * t).toFixed(2)} ${(26.4 - 19.2 * t).toFixed(2)}L${(9.8 + 5.6 * t).toFixed(2)} ${(26.4 - 18 * t).toFixed(2)}" stroke="#b07a43" stroke-width="1"/>`).join("")}`,
    tomb: () => `<path d="M1 27C3 15 8.6 9.4 16 9.4S29 15 31 27z" fill="#b5a58a"/><path d="M11.6 27v-6.2a4.4 4.4 0 0 1 8.8 0V27z" fill="#3a3226"/>
      <circle cx="21.6" cy="22.6" r="4.6" fill="${STONE}" stroke="${STONE2}" stroke-width=".7"/><path d="M19 20.6a3.2 3.2 0 0 1 4-1" stroke="#c4bdb1" stroke-width=".8" fill="none"/><path d="M1 27h30" stroke="${STONE2}" stroke-width="1"/>`,
    risen: () => `<path d="M0 0h32v18H0z" fill="#fff3cf"/>${Array.from({ length: 9 }, (_, j) => { const a = Math.PI * (j + 1) / 10; return `<path d="M16 19L${(16 - 16 * Math.cos(a)).toFixed(2)} ${(19 - 16 * Math.sin(a)).toFixed(2)}" stroke="${GOLD}" stroke-width="1.1" opacity=".7"/>`; }).join("")}
      <path d="M1 27C3 16 8.6 11 16 11S29 16 31 27z" fill="#b5a58a"/><path d="M11.6 27v-6a4.4 4.4 0 0 1 8.8 0V27z" fill="#2e2820"/><circle cx="6.6" cy="23.4" r="4" fill="${STONE}" stroke="${STONE2}" stroke-width=".7"/>
      <path d="M13.8 26.4h4.4" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/><path d="M1 27h30" stroke="${STONE2}" stroke-width="1"/>`,
    ashes: () => `<path d="M16 7.6v16.4M9.8 13.4h12.4" stroke="#5f5a52" stroke-width="3.6" stroke-linecap="round" opacity=".88"/><path d="M15.2 9v3M17 18.6v4M11.4 13.8h3" stroke="#8c867b" stroke-width="1" stroke-linecap="round" opacity=".7"/>`,
  };
  // one medallion: a pale disc with a violet rim, its drawing clipped inside (the same in light and dark, like a painted plaque)
  function stationSvg(icon, size = 40, title = "") {
    const u = `ls${++uid}`, sym = (SYM[icon] || SYM.shoulder)();
    const rim = icon === "risen" ? GOLD : V;
    return `<svg class="lsta" viewBox="0 0 32 32" width="${size}" height="${size}"${title ? ` role="img" aria-label="${esc(title)}"` : ` aria-hidden="true"`}><defs><clipPath id="${u}"><circle cx="16" cy="16" r="14.3"/></clipPath></defs>
      <circle cx="16" cy="16" r="15" fill="${icon === "risen" ? "#fffaf0" : "#f6f1fa"}"/><g clip-path="url(#${u})">${sym}</g><circle cx="16" cy="16" r="15" fill="none" stroke="${rim}" stroke-width="1.4"/></svg>`;
  }
  const CAT_ICON = {
    prayer: '<path d="M12 3.2c2 2.4 3 4 3 5.4a3 3 0 0 1-6 0c0-1.4 1-3 3-5.4z"/><path d="M9.4 12.6h5.2v8.4H9.4z"/>',
    fasting: '<path d="M3.6 11.6h16.8a8.4 7 0 0 1-16.8 0z"/><path d="M8 20.6h8"/>',
    almsgiving: '<circle cx="12" cy="6.2" r="3"/><path d="M3.5 14.5c2.6 0 4.6.8 6.6 1.8h3.6a1.5 1.5 0 0 1 0 3H9.4"/><path d="M3.5 13.5v7l3 .8h7.6l5.6-4.4a1.5 1.5 0 0 0-2-2.2l-3.6 2.4"/>',
  };
  const catIcon = (c) => `<svg class="lcic" viewBox="0 0 24 24" aria-hidden="true">${CAT_ICON[c] || ""}</svg>`;
  const catName = (c) => L(DATA?.cats?.[c]) || c;

  /* ---------- the forty days, as a calendar of weeks (Sundays apart, Easter at the end) ---------- */
  function pathHtml(w, m, { small = false } = {}) {
    const Lt = w.Lt, days = pathDays(Lt), today = w.dk;
    const sunday = "2027-02-07"; // a Sunday, for the narrow weekday names
    const head = Array.from({ length: 7 }, (_, j) => `<span class="lwk" aria-hidden="true">${esc(md(addDays(sunday, j), { weekday: "narrow" }))}</span>`).join("");
    const pad = Array.from({ length: wday(Lt.ash) }, () => `<span class="lday pad" aria-hidden="true"></span>`).join("");
    const cell = (d) => {
      const kept = keptOn(m, d.dk).length > 0, past = d.dk < today, now = d.dk === today;
      const cls = ["lday", d.sun ? "sun" : "", kept ? "kept" : "", now ? "now" : "", !past && !now ? "later" : "", d.dk === Lt.fri ? "gf" : ""].filter(Boolean).join(" ");
      const name = d.sun ? (d.dk === Lt.palm ? X("Palm Sunday", "Domingo de Ramos") : X("Sunday", "Domingo")) : X(`Day ${d.n}`, `Día ${d.n}`);
      const label = `${name}, ${md(d.dk, { month: "long", day: "numeric" })}${kept ? X(", checked in", ", marcado") : ""}${now ? X(", today", ", hoy") : ""}`;
      const inner = d.sun ? `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.2"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((j) => { const a = (j * Math.PI) / 4; return `<path d="M${(8 + 4.8 * Math.cos(a)).toFixed(1)} ${(8 + 4.8 * Math.sin(a)).toFixed(1)}L${(8 + 6.6 * Math.cos(a)).toFixed(1)} ${(8 + 6.6 * Math.sin(a)).toFixed(1)}"/>`; }).join("")}</svg>`
        : d.dk === Lt.fri ? `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v11M4.6 6h6.8"/></svg>` : `<b>${d.n}</b>`;
      return `<span class="${cls}" role="listitem" aria-label="${esc(label)}" title="${esc(label)}">${inner}</span>`;
    };
    const easterCell = `<span class="lday easter${w.phase === "easter" ? " now" : ""}" role="listitem" aria-label="${esc(X(`Easter, ${md(Lt.easter, { month: "long", day: "numeric" })}`, `Pascua, ${md(Lt.easter, { month: "long", day: "numeric" })}`))}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.6l1.6 4.4 4.6.2-3.6 2.9 1.3 4.5L8 11l-3.9 2.6 1.3-4.5L1.8 6.2l4.6-.2z"/></svg></span>`;
    return `<div class="lpath${small ? " small" : ""}"><div class="lgrid" role="list" aria-label="${esc(X("The forty days of Lent", "Los cuarenta días de Cuaresma"))}">${head}${pad}${days.map(cell).join("")}${easterCell}</div>
      <p class="llegend" aria-hidden="true"><span><i class="lg kept"></i>${esc(X("Checked in", "Marcado"))}</span><span><i class="lg sun"></i>${esc(X("Sunday, not counted", "Domingo, no se cuenta"))}</span><span><i class="lg now"></i>${esc(X("Today", "Hoy"))}</span></p></div>`;
  }

  /* ---------- the check-in buttons ---------- */
  function checksHtml(w, m) {
    if (!m.picks.length) return "";
    const on = keptOn(m, w.dk);
    return `<div class="lchecks" role="group" aria-label="${esc(X("Today's check-in", "Lo de hoy"))}">${m.picks.map((p) => {
      const k = on.includes(p.k);
      return `<button class="lcheck${k ? " on" : ""}" data-lentcheck="${esc(p.k)}" aria-pressed="${k}"><span class="lbox" aria-hidden="true">${k ? "✓" : ""}</span>
        <span class="ltx"><small>${catIcon(p.cat)}${esc(catName(p.cat))}</small><b>${esc(pickLabel(p))}</b></span></button>`;
    }).join("")}</div>`;
  }
  const ord = (n) => X(["1st", "2nd", "3rd", "4th", "5th", "6th"][n - 1] || `${n}th`, ["1.er", "2.º", "3.er", "4.º", "5.º", "6.º"][n - 1] || `${n}.º`);
  const sundayName = (w) => w.sunday === 6 ? X("Palm Sunday", "Domingo de Ramos") : w.sunday === 4 ? X("Laetare Sunday · 4th Sunday of Lent", "Domingo Laetare · 4.º domingo de Cuaresma") : X(`${ord(w.sunday)} Sunday of Lent`, `${ord(w.sunday)} domingo de Cuaresma`);
  const N = (k) => L(DATA?.norms?.[k]);
  const stationsBtn = (primary = true) => `<button class="${primary ? "qnext" : "ghost"} lstbtn" data-devopen="stations" data-lentsta>${stationSvg("shoulder", 26)}<span>${esc(X("Pray the Stations of the Cross", "Rezar el Vía Crucis"))}</span></button>`;

  /* ---------- the card on Today ---------- */
  function cardHtml(w) {
    const m = mine(w.y), Lt = w.Lt;
    const mark = (icon) => `<span class="lmark">${stationSvg(icon, 48)}</span>`;
    const head = (icon, eyebrow, title) => `<div class="lhead">${mark(icon)}<span><span class="eyebrow">${esc(eyebrow)}</span><h2 id="lent-h">${esc(title)}</h2></span></div>`;
    const choose = `<button class="qnext" data-lentsheet>${esc(X("Choose your Lent", "Elige tu Cuaresma"))}</button>`;
    const open = `<button class="ghost" data-lentsheet>${esc(X("Open your Lent", "Abrir tu Cuaresma"))}</button>`;
    let body = "";
    if (w.phase === "teaser") {
      const title = w.days === 1 ? X("Lent begins tomorrow", "La Cuaresma empieza mañana") : w.days === 7 ? X("Lent begins next Wednesday", "La Cuaresma empieza el próximo miércoles") : X("Lent begins Wednesday", "La Cuaresma empieza el miércoles");
      const shrove = w.days === 1 ? `<p class="qmeta">${esc(X("Today is Shrove Tuesday, Mardi Gras: a last feast before the fast.", "Hoy es Martes de Carnaval: una última fiesta antes del ayuno."))}</p>` : "";
      const chosen = m.picks.length ? `<p>${esc(X("You've chosen:", "Elegiste:"))} <b>${m.picks.map((p) => esc(pickLabel(p))).join(" · ")}</b></p>` : `<p>${esc(X("Choose one, two or three simple practices now, so you're ready.", "Elige ahora una, dos o tres prácticas sencillas, para empezar con todo listo."))}</p>`;
      body = `<div class="lhead">${mark("ashes")}<span><span class="eyebrow">${esc(w.days === 1 ? X("Tomorrow", "Mañana") : X(`In ${w.days} days`, `En ${w.days} días`))}</span><h2 id="lent-h">${esc(title)}</h2></span>
          <span class="lcount" aria-hidden="true"><b>${w.days}</b><small>${esc(w.days === 1 ? X("day", "día") : X("days", "días"))}</small></span></div>
        <p>${esc(X(`Ash Wednesday is ${md(Lt.ash)}. Forty days of prayer, fasting and almsgiving lead to Easter on ${md(Lt.easter, { month: "long", day: "numeric" })}.`, `El Miércoles de Ceniza es el ${md(Lt.ash)}. Cuarenta días de oración, ayuno y limosna nos llevan a la Pascua, el ${md(Lt.easter, { month: "long", day: "numeric" })}.`))}</p>
        ${shrove}${chosen}<div class="gbtns">${m.picks.length ? open : choose}</div>`;
      return section(w, body);
    }
    if (w.phase === "lent") {
      const eyebrow = w.sunday ? X(`Lent · ${sundayName(w)}`, `Cuaresma · ${sundayName(w)}`) : X(`Lent · Day ${w.n} of 40`, `Cuaresma · Día ${w.n} de 40`);
      const title = w.ash ? X("Ash Wednesday", "Miércoles de Ceniza") : w.thu ? X("Holy Thursday", "Jueves Santo") : w.sunday === 6 ? X("Palm Sunday", "Domingo de Ramos") : w.sunday ? X("A little Easter", "Una pequeña Pascua") : w.friday ? X("Friday of Lent", "Viernes de Cuaresma") : L(DATA.title);
      const kept = daysKept(m);
      const prog = `<div class="lprog"><span class="lbar" aria-hidden="true"><i style="width:${(((w.n || dayNo(Lt, addDays(w.dk, -1)) || 0) / 40) * 100).toFixed(1)}%"></i></span>
        <span class="qmeta">${esc(w.n ? X(`Day ${w.n} of 40`, `Día ${w.n} de 40`) : X("Sunday · not counted", "Domingo · no se cuenta"))}${kept ? ` · ${esc(X(`checked in on ${kept} ${kept === 1 ? "day" : "days"}`, `marcado ${kept} ${kept === 1 ? "día" : "días"}`))}` : ""}</span></div>`;
      let note = "";
      if (w.ash) note = `<div class="lnote strong"><b>${esc(X("A day of fasting and abstinence", "Día de ayuno y abstinencia"))}</b><p>${esc(N("fast"))} ${esc(N("abstain"))}</p><p class="qmeta">${esc(N("excuse"))}</p><p class="qmeta">${esc(N("ashes"))} <a href="#mass">${esc(X("Find a church near you", "Busca una iglesia cerca de ti"))} ›</a></p></div>`;
      else if (w.friday && w.solemnity) note = `<div class="lnote"><b>${esc(w.solemnity.title ? X(`Today: ${w.solemnity.title}`, "Hoy es solemnidad") : "")}</b><p>${esc(N("solemnity"))}</p></div>`;
      else if (w.friday) note = `<div class="lnote strong"><b>${esc(X("No meat today", "Hoy sin carne"))}</b><p>${esc(N("fridays"))}</p><p class="qmeta">${esc(N("ask"))}</p></div>`;
      else if (w.sunday) note = `<p class="qmeta lsun">${esc(L(DATA.notes.sunday))}</p>`;
      else if (w.thu) note = `<div class="lnote"><b>${esc(X("The last day of Lent", "El último día de la Cuaresma"))}</b><p>${esc(X("Lent ends this evening with the Mass of the Lord's Supper, and the Easter Triduum begins.", "La Cuaresma termina esta tarde con la Misa de la Cena del Señor, y comienza el Triduo Pascual."))}</p></div>`;
      const checks = m.picks.length ? checksHtml(w, m) : `<p>${esc(X("Choose up to three simple practices of prayer, fasting and almsgiving, and check in each day.", "Elige hasta tres prácticas sencillas de oración, ayuno y limosna, y márcalas cada día."))}</p>`;
      body = `${head(w.ash ? "ashes" : w.friday ? "shoulder" : w.sunday ? "risen" : "ashes", eyebrow, title)}${prog}${note}${checks}
        <div class="gbtns">${w.friday && !w.solemnity ? stationsBtn(true) : ""}${m.picks.length ? open : choose}</div>`;
      return section(w, body);
    }
    if (w.phase === "triduum") {
      const T = {
        thu: [X("Holy Thursday · The Easter Triduum", "Jueves Santo · Triduo Pascual"), X("The Triduum begins", "Comienza el Triduo"),
          `<p>${esc(X("Lent has ended with the Mass of the Lord's Supper. From tonight until Easter Sunday evening the Church keeps the Lord's Passion, death and Resurrection as one great celebration.", "La Cuaresma terminó con la Misa de la Cena del Señor. Desde esta noche hasta la tarde del Domingo de Pascua, la Iglesia celebra la Pasión, muerte y Resurrección del Señor como una sola gran celebración."))}</p>`],
        fri: [X("Good Friday", "Viernes Santo"), X("The Passion of the Lord", "La Pasión del Señor"),
          `<div class="lnote strong"><b>${esc(X("A day of fasting and abstinence", "Día de ayuno y abstinencia"))}</b><p>${esc(N("fast"))} ${esc(N("abstain"))}</p><p class="qmeta">${esc(N("excuse"))}</p></div>
           <p class="qmeta">${esc(X("There is no Mass today. Parishes celebrate the Lord's Passion in the afternoon or evening, often at three o'clock.", "Hoy no hay Misa. Las parroquias celebran la Pasión del Señor por la tarde, muchas veces a las tres."))} <a href="#mass">${esc(X("Find a church near you", "Busca una iglesia cerca de ti"))} ›</a></p>`],
        sat: [X("Holy Saturday", "Sábado Santo"), X("Waiting at the tomb", "Esperando junto al sepulcro"),
          `<p>${esc(X("The Church waits in silence with Mary. The Easter Vigil begins after nightfall.", "La Iglesia espera en silencio con María. La Vigilia Pascual comienza al caer la noche."))}</p><p class="qmeta">${esc(N("paschal"))}</p>`],
      }[w.day];
      const checks = m.picks.length && w.day !== "thu" ? `<p class="qmeta">${esc(X("Your Lenten practices, if you are keeping them to the end:", "Tus prácticas de Cuaresma, si las mantienes hasta el final:"))}</p>${checksHtml(w, m)}` : "";
      body = `${head(w.day === "sat" ? "tomb" : w.day === "fri" ? "calvary" : "nails", T[0], T[1])}${T[2]}${checks}<div class="gbtns">${stationsBtn(w.day === "fri")}${m.picks.length ? open : ""}</div>`;
      return section(w, body);
    }
    // Easter: the hand-off
    const kept = daysKept(m);
    body = `${head("risen", X("Easter", "Pascua"), X("He is risen!", "¡Ha resucitado!"))}
      <p>${esc(kept ? X(`You checked in on ${kept} ${kept === 1 ? "day" : "days"} of Lent. Every one was a step toward Easter.`, `Marcaste ${kept} ${kept === 1 ? "día" : "días"} de Cuaresma. Cada uno fue un paso hacia la Pascua.`) : X("Lent is over, and Christ is risen. Alleluia!", "La Cuaresma terminó, y Cristo ha resucitado. ¡Aleluya!"))}</p>
      <p class="qmeta">${esc(X("Your Lenten practices can rest now. Keep any that brought you closer to God: Easter lasts fifty days.", "Tus prácticas de Cuaresma pueden descansar. Conserva las que te acercaron a Dios: la Pascua dura cincuenta días."))}</p>
      ${m.picks.length || kept ? `<div class="gbtns"><button class="ghost" data-lentsheet>${esc(X("See your Lent", "Ver tu Cuaresma"))}</button></div>` : ""}`;
    return section(w, body);
  }
  const section = (w, body) => `<section class="tcard lentcard ${w.phase}" id="lent" aria-labelledby="lent-h">${body}</section>`;

  function slot() { return `<div class="lentslot" hidden></div>`; }
  async function mount(root) {
    const el = (root || document).querySelector(".lentslot");
    if (!el) return;
    const w = where();
    if (!w) { el.hidden = true; el.innerHTML = ""; return; }
    await ready();
    if (!el.isConnected) return;
    if (!DATA) { el.hidden = true; return; }
    el.innerHTML = cardHtml(w); el.hidden = false;
  }
  const remount = () => document.querySelectorAll(".lentslot").forEach((el) => { const w = where(); if (w && DATA) el.innerHTML = cardHtml(w); });

  /* ---------- the sheet: the path, today's check-in, choosing, fasting notes, the Fridays reminder ---------- */
  function sheetHtml(w) {
    const m = mine(w.y), Lt = w.Lt, full = m.picks.length >= MAX, live = w.phase === "lent" || (w.phase === "triduum" && w.day !== "thu");
    const eyebrow = w.phase === "teaser" ? X(`Lent ${w.y} · begins ${md(Lt.ash, { weekday: "long", month: "long", day: "numeric" })}`, `Cuaresma ${w.y} · empieza el ${md(Lt.ash)}`)
      : w.phase === "lent" ? (w.n ? X(`Lent ${w.y} · Day ${w.n} of 40`, `Cuaresma ${w.y} · Día ${w.n} de 40`) : X(`Lent ${w.y} · ${sundayName(w)}`, `Cuaresma ${w.y} · ${sundayName(w)}`))
      : w.phase === "triduum" ? X("The Easter Triduum", "El Triduo Pascual") : X("Easter", "Pascua");
    const picked = m.picks.length ? `<ul class="lpicked">${m.picks.map((p) => `<li><span class="lcat">${catIcon(p.cat)}${esc(catName(p.cat))}</span><b>${esc(pickLabel(p))}</b>
        <button class="lx" data-lentdrop="${esc(p.k)}" aria-label="${esc(X(`Remove: ${pickLabel(p)}`, `Quitar: ${pickLabel(p)}`))}">×</button></li>`).join("")}</ul>` : "";
    const chooser = w.phase === "easter" ? "" : `<section class="lchoose" aria-labelledby="lch-h"><h3 id="lch-h">${esc(X("Your practices", "Tus prácticas"))}</h3>
      <p class="qmeta">${esc(X(`${m.picks.length} of ${MAX} chosen. Up to three; one is plenty.`, `${m.picks.length} de ${MAX}. Hasta tres; con una basta.`))}</p>${picked}
      ${full ? `<p class="qmeta">${esc(X("That's three. To choose another, remove one first.", "Ya son tres. Para elegir otra, quita una primero."))}</p>` : ""}
      ${CATS.map((c) => `<div class="lcatgrp"><h4>${catIcon(c)}${esc(catName(c))} <button class="ref" data-ref="${esc(DATA.cats[c].ref)}">${esc(window.BPM?.refLabel?.(DATA.cats[c].ref) || DATA.cats[c].ref)}</button></h4>
        <div class="praychips">${DATA.suggest[c].map((s) => { const on = m.picks.some((p) => p.k === `s:${s.id}`); return `<button class="chip lsug${on ? " on" : ""}" data-lentpick="${c}:${s.id}" aria-pressed="${on}"${!on && full ? " disabled" : ""}>${on ? "✓ " : ""}${esc(L(s))}</button>`; }).join("")}</div></div>`).join("")}
      <div class="lcustom"><label for="lentcustom">${esc(X("Or write your own", "O escribe la tuya"))}</label>
        <div class="lrow"><select id="lentcat" aria-label="${esc(X("Kind", "Tipo"))}">${CATS.map((c) => `<option value="${c}">${esc(catName(c))}</option>`).join("")}</select>
        <input id="lentcustom" maxlength="60" autocomplete="off" placeholder="${esc(X("e.g. Pray for my family each morning", "p. ej. Rezar por mi familia cada mañana"))}"${full ? " disabled" : ""}>
        <button class="ghost" data-lentadd${full ? " disabled" : ""}>${esc(X("Add", "Agregar"))}</button></div></div></section>`;
    const today = live && m.picks.length ? `<section class="ltoday"><h3>${esc(X("Today", "Hoy"))} · ${esc(md(w.dk, { weekday: "long", month: "long", day: "numeric" }))}</h3>${checksHtml(w, m)}</section>` : "";
    // the fasting notes: open on the days they apply
    const sol = fridays(Lt).filter((f) => f !== Lt.fri && solemnityOn(f));
    const strong = (w.phase === "lent" && (w.ash || w.friday)) || (w.phase === "triduum" && w.day === "fri");
    const norms = `<details class="lnorms"${strong ? " open" : ""}><summary>${esc(X("Fasting and abstinence", "Ayuno y abstinencia"))}</summary>
      <ul class="know"><li><b>${esc(X(`Ash Wednesday (${md(Lt.ash, { month: "long", day: "numeric" })}) and Good Friday (${md(Lt.fri, { month: "long", day: "numeric" })})`, `Miércoles de Ceniza (${md(Lt.ash, { month: "long", day: "numeric" })}) y Viernes Santo (${md(Lt.fri, { month: "long", day: "numeric" })})`))}:</b> ${esc(X("fasting and abstinence.", "ayuno y abstinencia."))} ${esc(N("fast"))} ${esc(N("abstain"))}</li>
      <li><b>${esc(X("Every Friday of Lent", "Todos los viernes de Cuaresma"))}:</b> ${esc(N("fridays"))}${sol.length ? ` ${esc(X(`This year ${sol.map((f) => md(f, { month: "long", day: "numeric" })).join(", ")} is a solemnity, and the abstinence does not apply that day.`, `Este año el ${sol.map((f) => md(f, { month: "long", day: "numeric" })).join(", ")} es solemnidad, y ese día no se aplica la abstinencia.`))}` : ""}</li>
      <li><b>${esc(X("Holy Saturday", "Sábado Santo"))}:</b> ${esc(N("paschal"))}</li>
      <li>${esc(N("excuse"))}</li></ul><p class="gfoot">${esc(N("source"))}</p></details>`;
    const fris = [Lt.ash, ...fridays(Lt)].filter((d) => d >= w.dk);
    const LN = window.Capacitor?.Plugins?.LocalNotifications, blocked = window.claude?.use && !LN;
    const ics = w.phase === "easter" || !fris.length || blocked ? "" : `<section class="lics"><h3>${esc(X("Fridays of Lent", "Los viernes de Cuaresma"))}</h3>
      <p class="qmeta">${esc(X("A reminder on Ash Wednesday and on each Friday of Lent: no meat today, and the Stations of the Cross.", "Un recordatorio el Miércoles de Ceniza y cada viernes de Cuaresma: hoy sin carne, y el Vía Crucis."))}</p>
      <div class="findform"><label for="lenttime">${esc(X("Time", "Hora"))}</label><input id="lenttime" type="time" value="${esc(local.get("lent.time", "") || window.BPM?.store?.get("bpm.remind", {})?.time || "08:00")}">
        <button class="ghost" data-lentics>${esc(LN ? X("Remind me", "Recordármelo") : X("Add to my calendar", "Agregar a mi calendario"))}</button></div><p class="qmeta" id="lenticsmsg" aria-live="polite"></p></section>`;
    return `<div class="sheet lsheet"><span class="eyebrow">${esc(eyebrow)}</span><h2>${esc(L(DATA.title))}</h2><p class="qmeta">${esc(L(DATA.intro))}</p>
      ${pathHtml(w, m)}<p class="qmeta">${esc(L(DATA.notes.sunday))}</p>${live || w.phase === "teaser" ? `<p class="qmeta">${esc(L(DATA.notes.missed))}</p>` : ""}
      ${today}${chooser}${norms}
      ${w.phase === "lent" || w.phase === "triduum" ? `<div class="gbtns lstrow">${stationsBtn(!!w.friday)}</div>` : ""}
      ${ics}<p class="gfoot">${esc(L(DATA.notes.device))}</p></div>`;
  }
  async function openSheet() {
    await ready();
    const C = window.BPM, w = where();
    if (!C?.sheet || !DATA || !w) return;
    C.sheet(sheetHtml(w));
    count("lent/sheet");
  }
  // redraw the open sheet in place (keeping the scroll and the focused control) and the card on Today
  function redraw(focusSel) {
    remount();
    const body = document.getElementById("pbody"), panel = document.getElementById("panel"), w = where();
    if (!body?.querySelector(".lsheet") || !w) return;
    const top = panel?.scrollTop || 0;
    body.innerHTML = sheetHtml(w);
    if (panel) panel.scrollTop = top;
    if (focusSel) { const f = body.querySelector(focusSel); f?.focus({ preventScroll: true }); }
  }

  /* ---------- the Fridays reminder: a calendar file (web) or local notifications (phone app) ---------- */
  const icsEsc = (s) => String(s).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
  function reminderDays(w) {
    const Lt = w.Lt, out = [];
    for (const dk of [Lt.ash, ...fridays(Lt)]) {
      if (dk < w.dk) continue;
      const sol = dk !== Lt.fri && dk !== Lt.ash ? solemnityOn(dk) : null;
      const title = dk === Lt.ash ? X("Ash Wednesday: fasting and abstinence", "Miércoles de Ceniza: ayuno y abstinencia")
        : dk === Lt.fri ? X("Good Friday: fasting and abstinence · the Stations of the Cross", "Viernes Santo: ayuno y abstinencia · el Vía Crucis")
        : sol ? X("Friday of Lent (a solemnity: no abstinence today) · the Stations of the Cross", "Viernes de Cuaresma (solemnidad: hoy no hay abstinencia) · el Vía Crucis")
        : X("Friday of Lent: no meat today · the Stations of the Cross", "Viernes de Cuaresma: hoy sin carne · el Vía Crucis");
      const body = dk === Lt.ash || dk === Lt.fri ? `${N("fast")} ${N("abstain")}` : sol ? N("solemnity") : N("fridays");
      out.push({ dk, title, body });
    }
    return out;
  }
  async function addReminders(time) {
    const w = where(), LN = window.Capacitor?.Plugins?.LocalNotifications;
    if (!w) return "";
    const [h, mi] = String(time || "08:00").split(":").map(Number), days = reminderDays(w);
    local.set("lent.time", time);
    count("lent/ics");
    if (LN) {
      try {
        const p = await LN.requestPermissions(); if (p?.display && p.display !== "granted") throw new Error("denied");
        await LN.cancel({ notifications: Array.from({ length: 12 }, (_, i) => ({ id: 900 + i })) }).catch(() => {});
        const now = new Date();
        const list = days.map((d, i) => ({ id: 900 + i, title: d.title, body: d.body, schedule: { at: new Date(`${d.dk}T${z(h || 0)}:${z(mi || 0)}:00`), allowWhileIdle: true }, extra: { hash: "pray" } })).filter((n) => n.schedule.at > now);
        if (list.length) await LN.schedule({ notifications: list });
        return X(`Set: ${list.length} reminders at ${time}.`, `Listo: ${list.length} recordatorios a las ${time}.`);
      } catch { return X("Notifications are turned off for this app in your phone's settings.", "Las notificaciones están desactivadas para esta app en los ajustes de tu teléfono."); }
    }
    const url = (window.BPM_CONFIG?.siteUrl || location.origin + location.pathname) + "#pray";
    const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const ev = days.flatMap((d) => ["BEGIN:VEVENT", `UID:lent-${d.dk}@thedailycatholic`, `DTSTAMP:${stamp}`, `DTSTART:${d.dk.replace(/-/g, "")}T${z(h || 0)}${z(mi || 0)}00`, "DURATION:PT15M",
      `SUMMARY:${icsEsc(d.title)}`, `DESCRIPTION:${icsEsc(`${d.body} ${url}`)}`, `URL:${url}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(d.title)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"]);
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Daily Catholic//Lent//EN", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = `lent-fridays-${w.y}.ics`;
    document.body.append(a); a.click(); a.remove();
    return X(`A calendar file with ${days.length} reminders was created. Open it to add them to your calendar.`, `Se creó un archivo de calendario con ${days.length} recordatorios. Ábrelo para agregarlos a tu calendario.`);
  }

  document.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest("[data-lentsheet]")) { e.preventDefault(); return openSheet(); }
    const w = where(); if (!w) return;
    const c = t.closest("[data-lentcheck]");
    if (c) {
      const k = c.dataset.lentcheck, inSheet = !!c.closest(".lsheet");
      check(w.y, w.dk, k); redraw(inSheet ? `.lsheet [data-lentcheck="${k}"]` : null);
      if (!inSheet) document.querySelector(`.lentslot [data-lentcheck="${k}"]`)?.focus({ preventScroll: true });
      return;
    }
    const p = t.closest("[data-lentpick]");
    if (p) { const [cat, id] = p.dataset.lentpick.split(":"); toggleSug(w.y, cat, id); return redraw(`[data-lentpick="${p.dataset.lentpick}"]`); }
    const d = t.closest("[data-lentdrop]");
    if (d) { drop(w.y, d.dataset.lentdrop); return redraw("#lentcustom"); }
    if (t.closest("[data-lentadd]")) { const inp = document.getElementById("lentcustom"); if (addCustom(w.y, document.getElementById("lentcat")?.value, inp?.value)) redraw("#lentcustom"); else inp?.focus(); return; }
    if (t.closest("[data-lentics]")) { const msg = await addReminders(document.getElementById("lenttime")?.value || "08:00"); const el = document.getElementById("lenticsmsg"); if (el) el.textContent = msg; return; }
    if (t.closest("[data-lentsta]")) count("lent/stations/today");
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target?.id === "lentcustom") { e.preventDefault(); document.querySelector("[data-lentadd]")?.click(); } });
  window.addEventListener("bpm:prayed", (e) => { if (e.detail?.kind === "stations") count(where()?.phase === "lent" || where()?.phase === "triduum" ? "lent/stations/prayed" : "stations/prayed"); });

  /* ---------- the Stations of the Cross, illustrated (pray.js runs it with its step engine) ---------- */
  function stations(PS) {
    const S = DATA?.stations;
    if (!S || !PS) return null;
    const n = S.items.length;
    let opened = false;
    const refBtn = (r) => `<button class="ref" data-ref="${esc(r)}">${esc(window.BPM?.refLabel?.(r) || r)}</button>`;
    return { kind: "stations", nav: "pray", back: true, title: L(PS.title), intro: L(S.intro), notes: [L(S.review)], set: null,
      steps: () => {
        if (!opened) { opened = true; const w = where(); count(w && (w.phase === "lent" || w.phase === "triduum") ? `lent/stations/opened${w.friday ? "/friday" : ""}` : "stations/opened"); }
        return [{ step: "sign-of-the-cross" }, { ...PS.opening },
          ...S.items.flatMap((it, i) => {
            const eyebrow = { en: `Station ${i + 1} of ${n}`, es: `Estación ${i + 1} de ${n}` };
            return [{ art: stationSvg(it.icon, 104, L(it.title)), eyebrow, title: it.title, vr: [PS.versicle], ref: it.ref || null, note: it.ref ? it.note || null : null, body: it.meditation,
              html: it.ref ? "" : `<p class="qmeta ltrad">${esc(L(S.tradition))} ${refBtn(it.echo)}</p>`, after: it.kneel ? S.kneel : null, bead: "large" },
              ...(PS.after || []).map((id) => ({ step: id, eyebrow: { en: `Station ${i + 1} · ${it.title.en}`, es: `Estación ${i + 1} · ${it.title.es}` }, bead: "small" }))];
          }),
          { ...PS.closing }, { step: "sign-of-the-cross" }];
      } };
  }
  const ownsStations = (w = where()) => !!(DATA && w && (w.phase === "lent" || w.phase === "triduum"));

  /* ---------- "This season" on Pray ---------- */
  function praySection(prayed = []) {
    const w = where();
    if (!w || !DATA || w.phase === "easter") return "";
    const m = mine(w.y), tiles = [];
    const lentTile = (eyebrow, name, desc, stat, done = false) => `<button class="gcard pcard feat ltile${done ? " done" : ""}" data-lentsheet><div class="art lart" aria-hidden="true">${stationSvg("ashes", 88)}</div>
      <span class="pin"><span class="eyebrow">${esc(eyebrow)}</span><span class="gname">${esc(name)}</span><span class="gdesc">${esc(desc)}</span><span class="gstat">${esc(stat)}</span></span></button>`;
    if (w.phase === "teaser") {
      tiles.push(lentTile(w.days === 1 ? X("Lent begins tomorrow", "La Cuaresma empieza mañana") : X(`Lent begins in ${w.days} days`, `La Cuaresma empieza en ${w.days} días`), X("Choose your Lent", "Elige tu Cuaresma"),
        X("Prayer, fasting, almsgiving: choose up to three simple practices for the forty days.", "Oración, ayuno, limosna: elige hasta tres prácticas sencillas para los cuarenta días."),
        m.picks.length ? X(`✓ ${m.picks.length} chosen`, `✓ ${m.picks.length} ${m.picks.length === 1 ? "elegida" : "elegidas"}`) : X("about 2 min", "unos 2 min"), m.picks.length > 0));
    }
    if (w.phase === "lent") {
      const on = keptOn(m, w.dk).length;
      tiles.push(lentTile(w.n ? X(`Lent · Day ${w.n} of 40`, `Cuaresma · Día ${w.n} de 40`) : sundayName(w), L(DATA.title),
        m.picks.length ? m.picks.map(pickLabel).join(" · ") : X("Choose up to three simple practices and check in each day.", "Elige hasta tres prácticas sencillas y márcalas cada día."),
        m.picks.length ? (on ? X(`✓ ${on} of ${m.picks.length} today`, `✓ ${on} de ${m.picks.length} hoy`) : X("Check in today", "Marca lo de hoy")) : X("about 2 min", "unos 2 min"), m.picks.length > 0 && on === m.picks.length));
    }
    const done = prayed.includes("stations");
    const staWhy = w.phase === "triduum" ? (w.day === "fri" ? X("Good Friday", "Viernes Santo") : w.day === "sat" ? X("Holy Saturday", "Sábado Santo") : X("Holy Thursday", "Jueves Santo")) : w.friday && !w.solemnity ? X("Friday of Lent", "Viernes de Cuaresma") : X("Lent", "Cuaresma");
    const solFri = w.friday && w.solemnity;
    const sta = w.phase === "teaser" ? "" : `<button class="gcard pcard${solFri ? "" : " feat"} lstile${done ? " done" : ""}" data-dev="stations"><div class="art lart sta" aria-hidden="true">${["shoulder", "veil", "calvary"].map((k) => stationSvg(k, 64)).join("")}</div>
      <span class="pin">${solFri ? "" : `<span class="eyebrow">${esc(staWhy)}</span>`}<span class="gname">${esc(X("Stations of the Cross", "Vía Crucis"))}</span><span class="gdesc">${esc(X("Fourteen stations, each with a picture, Scripture and a short meditation.", "Catorce estaciones, cada una con una imagen, la Escritura y una breve meditación."))}</span>
      <span class="gstat">${done ? `✓ ${esc(X("Prayed today", "Rezado hoy"))}` : esc(X("about 20 min", "unos 20 min"))}</span></span></button>`;
    if (sta) { if ((w.friday && !w.solemnity) || w.phase === "triduum") tiles.unshift(sta); else tiles.push(sta); }
    return `<section class="tsec seasonsec lentsec"><h2>${esc(X("This season", "En este tiempo"))}</h2><div class="gcards two">${tiles.join("")}</div></section>`;
  }

  const api = { ready, where, easter, lentOf, dayNo, mine, slot, mount, openSheet, praySection, stations, ownsStations, stationSvg, reminderDays, icons: Object.keys(SYM), get loaded() { return !!DATA; } };
  window.BPM_LENT = api;
})();
