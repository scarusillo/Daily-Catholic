/* The Jesse Tree: one story a day through Advent, from Creation to the Child of Bethlehem, each with an ornament to hang.
   Ornaments are matched to the days before Christmas, so December 24 is always the last (the Child is coming) and the
   first days of a long Advent get the first stories; in a short Advent the stories before the first Sunday wait on the
   tree as ones to catch up on. Content: data/seasonal.json "jesse" (loaded by season.js). Drawn here, original SVG.
   Progress: localStorage "bpm.jesseTree" = { "<year of that Christmas>": { "<ornament index>": "YYYY-MM-DD hung" } }.
   Loaded after season.js, before pray.js. Interface: window.BPM_JESSE (see the end of this file). */
(() => {
  "use strict";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const L = (o) => (o == null ? "" : typeof o === "string" ? o : window.I18N?.L ? window.I18N.L(o) : o.en || "");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = () => window.BPM_SEASON;
  const N = 28, KEY = "bpm.jesseTree";
  const dnum = (dk) => Date.UTC(+dk.slice(0, 4), +dk.slice(5, 7) - 1, +dk.slice(8, 10)) / 864e5;
  const fromNum = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const dateOf = (y, k) => fromNum(dnum(`${y}-12-24`) - (N - 1 - k)); // the day ornament k belongs to in the Advent before Christmas y
  const mdLabel = (dk) => new Date(dk + "T12:00").toLocaleDateString(window.I18N?.locale?.() || "en-US", { month: "long", day: "numeric" });
  const store = () => window.BPM?.store;
  const data = () => S()?.data?.("jesse") || null;

  /* ---------- where we are: the Advent (or the Christmas just after it) and today's ornament ---------- */
  function where(when = new Date()) {
    const i = S()?.info(when);
    if (!i) return null;
    const y = +i.date.slice(0, 4), md = i.date.slice(5);
    if (i.advent) {
      const today = N - 1 - (dnum(`${y}-12-24`) - dnum(i.date)), first = N - 1 - (dnum(`${y}-12-24`) - dnum(i.advent.start));
      return { phase: "advent", y, today: Math.max(0, today), first: Math.max(0, first), date: i.date };
    }
    if (i.season === "christmas" || (md >= "12-25" && md <= "12-31") || (i.christmas && md < "12-24")) {
      return { phase: "christmas", y: md >= "12-24" ? y : y - 1, today: N - 1, first: 0, date: i.date };
    }
    return null;
  }
  // { index: day hung } for the Advent of year y
  function hungIn(y) {
    const all = store()?.get(KEY, {}), a = all && typeof all === "object" && !Array.isArray(all) ? all[y] : null;
    return a && typeof a === "object" ? a : {};
  }
  function hang(y, k, dk) {
    const st = store(); if (!st) return false;
    const raw = st.get(KEY, {}), all = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const a = (all[y] && typeof all[y] === "object") ? all[y] : {};
    if (a[k]) return false;
    a[k] = dk; all[y] = a; st.set(KEY, all);
    return true;
  }
  // the state of every ornament: "hung" | "now" (today's, not yet opened) | "miss" (an earlier one to catch up on) | "later"
  function states(w) {
    const h = hungIn(w.y);
    return Array.from({ length: N }, (_, k) => (h[k] ? "hung" : k === w.today && w.phase === "advent" ? "now" : k <= w.today ? "miss" : "later"));
  }

  /* ---------- the ornaments, drawn: a painted disc with a symbol ---------- */
  let uid = 0;
  const star = (cx, cy, R, r, n = 5) => { let d = ""; for (let j = 0; j < n * 2; j++) { const a = (Math.PI / n) * j - Math.PI / 2, q = j % 2 ? r : R; d += `${j ? "L" : "M"}${(cx + q * Math.cos(a)).toFixed(2)} ${(cy + q * Math.sin(a)).toFixed(2)}`; } return d + "z"; };
  const rays = (cx, cy, r1, r2, n, col, w) => Array.from({ length: n }, (_, j) => { const a = (2 * Math.PI * j) / n; return `<path d="M${(cx + r1 * Math.cos(a)).toFixed(2)} ${(cy + r1 * Math.sin(a)).toFixed(2)}L${(cx + r2 * Math.cos(a)).toFixed(2)} ${(cy + r2 * Math.sin(a)).toFixed(2)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`; }).join("");
  const BR = "#8a5a2b", GR = "#3c7a4a", GL = "#5e9a5f", GO = "#e0a22a", RD = "#c8322f", BL = "#3f7fc0", INK = "#4a3a2a";
  const SYM = {
    sun: () => `<circle cx="16" cy="16" r="5.2" fill="${GO}"/>${rays(16, 16, 7.6, 10.6, 8, GO, 1.9)}`,
    apple: () => `<path d="M16 11.2c-2-1.6-6.6-1.4-7.1 3.3-.5 4.6 3 9.4 5.4 9.4 1 0 1.2-.5 1.7-.5s.7.5 1.7.5c2.4 0 5.9-4.8 5.4-9.4-.5-4.7-5.1-4.9-7.1-3.3z" fill="${RD}"/>
      <path d="M16 11.2c0-2 .5-3.4 1.6-4.4" stroke="#6b4423" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M17.2 8.4c1.5-1.7 3.9-1.8 4.8-1-.8 1.5-3 2.2-4.8 1z" fill="${GL}"/>
      <ellipse cx="12.4" cy="15" rx="1.1" ry="2" fill="#fff" opacity=".35"/>`,
    ark: () => `<path d="M6.6 18.6a9.4 9.4 0 0 1 18.8 0" stroke="${RD}" stroke-width="1.6" fill="none"/><path d="M8.4 18.6a7.6 7.6 0 0 1 15.2 0" stroke="${GO}" stroke-width="1.6" fill="none"/><path d="M10.2 18.6a5.8 5.8 0 0 1 11.6 0" stroke="${BL}" stroke-width="1.6" fill="none"/>
      <rect x="11.6" y="15.4" width="8.8" height="4" fill="#b07a43"/><path d="M10.8 15.6l5.2-2.6 5.2 2.6z" fill="#7a4a22"/><path d="M6.5 19.2h19l-2.8 4.6H9.3z" fill="${BR}"/>
      <path d="M6 26c1.7-.9 3.3.9 5 0s3.3.9 5 0 3.3.9 5 0 3.3.9 5 0" stroke="${BL}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`,
    stars: () => `<circle cx="16" cy="16" r="11.5" fill="#22305e"/><path d="${star(16, 15.5, 5, 2.1)}" fill="${GO}"/><path d="${star(9.2, 11, 1.9, .8)}" fill="#f3d58a"/><path d="${star(22.8, 10.2, 2.1, .9)}" fill="#f3d58a"/>
      <path d="${star(9.8, 20.6, 1.6, .7)}" fill="#f3d58a"/><path d="${star(22.2, 20.8, 1.9, .8)}" fill="#f3d58a"/><circle cx="16" cy="24" r=".9" fill="#f3d58a"/><circle cx="13" cy="8.4" r=".7" fill="#f3d58a"/><circle cx="19.6" cy="25" r=".6" fill="#f3d58a"/>`,
    ram: () => `<path d="M12.6 12.6c-3.6-1.4-6.2.6-5.8 3.3.3 2.2 2.9 2.7 3.8.8.6-1.2-.4-2.2-1.4-1.6" stroke="#b8925a" stroke-width="2.3" fill="none" stroke-linecap="round"/>
      <path d="M19.4 12.6c3.6-1.4 6.2.6 5.8 3.3-.3 2.2-2.9 2.7-3.8.8-.6-1.2.4-2.2 1.4-1.6" stroke="#b8925a" stroke-width="2.3" fill="none" stroke-linecap="round"/>
      <path d="M12.6 12.4h6.8l-1.1 9.2a2.3 2.3 0 0 1-4.6 0z" fill="#6b5845"/><circle cx="14.6" cy="15.6" r=".8" fill="#fff"/><circle cx="17.4" cy="15.6" r=".8" fill="#fff"/>
      <circle cx="13.8" cy="11.4" r="2" fill="#efe7d6" stroke="#b9ad92" stroke-width=".6"/><circle cx="16" cy="10.6" r="2.2" fill="#efe7d6" stroke="#b9ad92" stroke-width=".6"/><circle cx="18.2" cy="11.4" r="2" fill="#efe7d6" stroke="#b9ad92" stroke-width=".6"/>`,
    ladder: () => `<circle cx="19" cy="7" r="4" fill="${GO}" opacity=".35"/><path d="M10.6 26.5L14.2 5.5M18.6 26.5L22.2 5.5" stroke="${BR}" stroke-width="1.9" stroke-linecap="round"/>
      ${[0.12, 0.3, 0.48, 0.66, 0.84].map((t) => { const y = 26.5 - 21 * t, x = 10.6 + 3.6 * t; return `<path d="M${x.toFixed(2)} ${y.toFixed(2)}h8" stroke="${BR}" stroke-width="1.5" stroke-linecap="round"/>`; }).join("")}`,
    coat: () => { const u = `jc${++uid}`, cols = [RD, GO, BL, GR, "#6b3fa0"]; return `<defs><clipPath id="${u}"><path d="M12.2 7.5l-5.6 4.4 2.3 3.4 2.3-1.6V25.5h9.6V13.7l2.3 1.6 2.3-3.4-5.6-4.4-1.6 1.6h-4.4z"/></clipPath></defs>
      <g clip-path="url(#${u})">${cols.map((c, j) => `<rect x="${6 + j * 4}" y="6" width="4.2" height="21" fill="${c}"/>`).join("")}</g><path d="M14 9.1l2 2.4 2-2.4" stroke="#fff" stroke-width=".9" fill="none" opacity=".8"/>`; },
    bush: () => `<path d="M16 5.5c3.2 3.6 5.4 6.4 5.4 9.6a5.4 5.4 0 0 1-10.8 0c0-2.1 1-3.8 2.2-4.9 0 2 1 3.2 2.1 3.3-1-3.1 0-5.8 1.1-8z" fill="#f08a24"/><path d="M16 11c1.6 1.9 2.6 3.3 2.6 4.8a2.6 2.6 0 0 1-5.2 0c0-1.5 1-2.9 2.6-4.8z" fill="#ffd36b"/>
      <circle cx="10.6" cy="21" r="3.8" fill="${GR}"/><circle cx="21.4" cy="21" r="3.8" fill="${GR}"/><circle cx="16" cy="22" r="4.4" fill="${GL}"/><path d="M16 26.5v-3" stroke="${BR}" stroke-width="1.5"/>`,
    lamb: () => `<path d="M11.2 21v4M14.4 21.6v3.6M18.6 21.6v3.6M21.6 21v4" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M8.6 17.6c-.6-2.4 1.4-4.2 3.4-3.6.8-1.8 3.6-2.2 4.8-.6 1.4-1.4 4-.8 4.4 1.2 2 .2 2.8 2.6 1.4 4 .6 2-1.4 3.6-3.2 3-1 1.4-3.6 1.4-4.6 0-1.4 1.2-3.8.8-4.4-.8-1.8-.2-2.6-2.2-1.8-3.2z" fill="#fbf8f1" stroke="#a89878" stroke-width=".8"/>
      <ellipse cx="23.8" cy="13.4" rx="2.6" ry="2.1" fill="#6b5845"/><path d="M21.8 12.4l-1.6-1" stroke="#6b5845" stroke-width="1.4" stroke-linecap="round"/><circle cx="24.4" cy="13" r=".5" fill="#fff"/>`,
    tablets: () => `<path d="M6.8 25.5V12.4a4.3 4.3 0 0 1 8.6 0v13.1z" fill="#d8d0bf" stroke="#8c8473" stroke-width=".9"/><path d="M16.6 25.5V12.4a4.3 4.3 0 0 1 8.6 0v13.1z" fill="#d8d0bf" stroke="#8c8473" stroke-width=".9"/>
      ${[14, 17, 20, 23].map((y) => `<path d="M8.8 ${y}h4.6M18.6 ${y}h4.6" stroke="#8c8473" stroke-width="1" stroke-linecap="round"/>`).join("")}<path d="M10 11h2.2M20 11h2.2" stroke="#8c8473" stroke-width="1"/>`,
    trumpet: () => `<path d="M6.4 21.8c6.4 1.4 11.6-.8 15.4-6.4l2.4-4 2.2 1.5-2 4.4c-3.6 6.8-10.4 9.6-18 7.6z" fill="#e2c08a" stroke="${BR}" stroke-width="1"/><path d="M24.2 11.4l2.2 1.5" stroke="${BR}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M11.5 22.2l.6 2M15.5 21.2l.9 1.8M19 19l1.2 1.5" stroke="${BR}" stroke-width=".8"/>`,
    wheat: () => [[-5, 11], [0, 8], [5, 11]].map(([dx, top]) => { const x = 16 + dx * 0.5; const g = [0, 1, 2, 3].map((j) => { const y = top + 1.5 + j * 2.6, cx = 16 + dx * (0.5 + (y - top) * 0.012); return `<ellipse cx="${(cx - 1.3).toFixed(2)}" cy="${y.toFixed(2)}" rx="1" ry="1.9" transform="rotate(-25 ${(cx - 1.3).toFixed(2)} ${y.toFixed(2)})" fill="${GO}"/><ellipse cx="${(cx + 1.3).toFixed(2)}" cy="${y.toFixed(2)}" rx="1" ry="1.9" transform="rotate(25 ${(cx + 1.3).toFixed(2)} ${y.toFixed(2)})" fill="${GO}"/>`; }).join("");
      return `<path d="M${x} ${top}L${16 + dx * 0.15} 26.5" stroke="#b98a2a" stroke-width="1.1"/><ellipse cx="${x}" cy="${top}" rx=".9" ry="1.6" fill="${GO}"/>${g}`; }).join("") + `<path d="M12.5 21.5h7" stroke="${RD}" stroke-width="1.6" stroke-linecap="round"/>`,
    lamp: () => `<circle cx="9.6" cy="12" r="4.6" fill="${GO}" opacity=".3"/><path d="M9.6 7.6c1.4 1.8 2.2 3 2.2 4.2a2.2 2.2 0 0 1-4.4 0c0-1.2.8-2.4 2.2-4.2z" fill="#f08a24"/><path d="M9.6 10.2c.7.9 1 1.5 1 2.1a1 1 0 0 1-2 0c0-.6.3-1.2 1-2.1z" fill="#ffd36b"/>
      <path d="M8.2 17.4h9.4c3.6 0 6.6 1.2 7 3-1 2.4-4.6 3.8-9 3.8-3.6 0-6.4-1.2-7.6-3.4z" fill="#c08a3e"/><path d="M8.2 17.4l1.2-2.4h2.4l-.6 2.4z" fill="#c08a3e"/><path d="M24.6 20.4c1.6-.4 2.4-1.8 1.6-3.2" stroke="#8a5a2b" stroke-width="1.3" fill="none"/><ellipse cx="16.4" cy="17.6" rx="3.4" ry=".9" fill="#7a4a22"/>`,
    stump: () => `<path d="M16 17.2c0-4.2.8-7.4 2.8-10" stroke="${GL}" stroke-width="1.7" fill="none" stroke-linecap="round"/><path d="M18.4 8.4c1.6-1.6 4-1.6 4.8-.8-.9 1.6-3 2.2-4.8.8z" fill="${GL}"/><path d="M17 11.8c-1.6-1.4-3.8-1.2-4.6-.4 1 1.4 3 1.8 4.6.4z" fill="${GL}"/>
      <path d="M9.6 25.6v-7.4c0-1.1 2.9-2 6.4-2s6.4.9 6.4 2v7.4c-1.6 1-4 1.4-6.4 1.4s-4.8-.4-6.4-1.4z" fill="${BR}"/><ellipse cx="16" cy="18.2" rx="6.4" ry="2" fill="#d6b07a"/><ellipse cx="16" cy="18.2" rx="3.8" ry="1.1" fill="none" stroke="#a87b45" stroke-width=".7"/>
      <path d="M12.4 21v4M19.4 20.6v3.6" stroke="#6e4520" stroke-width=".8"/>`,
    crown: () => `<path d="M7.6 22.4l-1-11 5.2 4.4 4.2-7.4 4.2 7.4 5.2-4.4-1 11z" fill="${GO}" stroke="#a8741a" stroke-width=".9" stroke-linejoin="round"/><rect x="7.4" y="22" width="17.2" height="3.4" rx="1" fill="#c48a1c"/>
      <circle cx="16" cy="18.4" r="1.6" fill="${RD}"/><circle cx="11.2" cy="19.4" r="1.1" fill="${BL}"/><circle cx="20.8" cy="19.4" r="1.1" fill="${BL}"/><circle cx="16" cy="8.4" r="1.1" fill="#fff4cc"/><circle cx="6.6" cy="11" r=".9" fill="#fff4cc"/><circle cx="25.4" cy="11" r=".9" fill="#fff4cc"/>`,
    temple: () => `<path d="M5.8 13.4L16 6.6l10.2 6.8z" fill="#c9a26b" stroke="#8a6a3a" stroke-width=".8" stroke-linejoin="round"/><rect x="7" y="13.4" width="18" height="1.8" fill="#b08a55"/>
      ${[8.6, 12.4, 18, 21.8].map((x) => `<rect x="${x}" y="15.2" width="1.8" height="7.4" fill="#e8dcc2" stroke="#a89878" stroke-width=".5"/>`).join("")}<rect x="14.2" y="16.6" width="3.6" height="6" rx="1.8" fill="#6b4a2a"/>
      <rect x="6.2" y="22.6" width="19.6" height="1.6" fill="#b08a55"/><rect x="5" y="24.2" width="22" height="1.6" fill="#9a774a"/>`,
    fire: () => `<path d="M16 4.6c4 4.2 6.4 7.4 6.4 10.8a6.4 6.4 0 0 1-12.8 0c0-2.4 1.2-4.4 2.6-5.6 0 2.4 1.2 3.8 2.6 3.8-1.2-3.6 0-6.6 1.2-9z" fill="#f08a24"/><path d="M16 11c1.9 2.2 3 3.8 3 5.4a3 3 0 0 1-6 0c0-1.6 1.1-3.2 3-5.4z" fill="#ffd36b"/>
      <path d="M10 20.4l12-2M10.6 18.6l11 2.4" stroke="${BR}" stroke-width="1.6" stroke-linecap="round"/>${[[7.4, 22], [12.4, 22], [17.4, 22], [22.4, 22], [9.9, 24.4], [14.9, 24.4], [19.9, 24.4]].map(([x, y]) => `<rect x="${x - 2.3}" y="${y - 1.1}" width="4.6" height="2.3" rx=".6" fill="#9c958a" stroke="#6f6a61" stroke-width=".5"/>`).join("")}`,
    scroll: () => `<rect x="9.4" y="8.4" width="13.2" height="15.2" fill="#f3e3c0" stroke="#c4a66e" stroke-width=".7"/>${[11.8, 14.4, 17, 19.6].map((y, j) => `<path d="M11.6 ${y}h${j === 3 ? 5.6 : 8.8}" stroke="#a88b5a" stroke-width=".9" stroke-linecap="round"/>`).join("")}
      <rect x="6.4" y="7" width="3.6" height="18" rx="1.8" fill="#b07a43"/><rect x="22" y="7" width="3.6" height="18" rx="1.8" fill="#b07a43"/><path d="M8.2 5.6v1.6M8.2 24.8v1.6M23.8 5.6v1.6M23.8 24.8v1.6" stroke="${BR}" stroke-width="1.4" stroke-linecap="round"/>`,
    heart: () => `<path d="M16 25.2s-8.8-5.4-8.8-11.2a4.6 4.6 0 0 1 8.8-2 4.6 4.6 0 0 1 8.8 2c0 5.8-8.8 11.2-8.8 11.2z" fill="${RD}"/><path d="M11.4 14.6h9.2M12.2 17.4h7.6M13.6 20.2h4.8" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".85"/>`,
    fish: () => `<path d="M5.6 16.2c3.4-5.6 10.6-6.8 15.8-.2-5.2 6.6-12.4 5.6-15.8.2z" fill="${BL}"/><path d="M20.6 16l5.6-4.6v9.2z" fill="#2c5f99"/><circle cx="9.6" cy="15" r="1" fill="#fff"/><circle cx="9.7" cy="15" r=".45" fill="#1a1a1a"/>
      <path d="M12.6 12.6c1.6 1.8 1.6 5.4 0 7.2" stroke="#9cc3ea" stroke-width=".9" fill="none"/><path d="M5 25c1.7-.9 3.3.9 5 0s3.3.9 5 0 3.3.9 5 0 3.3.9 5 0" stroke="${BL}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
    lion: () => `${Array.from({ length: 14 }, (_, j) => { const a = (2 * Math.PI * j) / 14, x = 16 + 8.4 * Math.cos(a), y = 16.4 + 8.4 * Math.sin(a); return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="2.6" fill="#b9651f"/>`; }).join("")}<circle cx="16" cy="16.4" r="8.4" fill="#c97a2a"/>
      <circle cx="11.4" cy="10.6" r="1.6" fill="#e9b25a"/><circle cx="20.6" cy="10.6" r="1.6" fill="#e9b25a"/><circle cx="16" cy="17" r="5.8" fill="#e9b25a"/><circle cx="13.7" cy="15.4" r=".8" fill="${INK}"/><circle cx="18.3" cy="15.4" r=".8" fill="${INK}"/>
      <path d="M14.6 18.2h2.8l-1.4 1.6z" fill="#6b3a1a"/><path d="M16 19.8v1.2M16 21c-.8.8-1.8.8-2.4.2M16 21c.8.8 1.8.8 2.4.2" stroke="#6b3a1a" stroke-width=".7" fill="none" stroke-linecap="round"/>`,
    town: () => `<path d="${star(16, 8, 3.4, 1.3)}" fill="${GO}"/><rect x="6" y="17.4" width="7" height="7.6" fill="#e3cfa6"/><path d="M5.2 17.6L9.5 13.6l4.3 4z" fill="#a0522d"/><rect x="12.6" y="15.4" width="7.4" height="9.6" fill="#ecdcb8"/><path d="M11.8 15.6l4.5-4 4.5 4z" fill="#b5652f"/>
      <rect x="19.6" y="18.4" width="6.4" height="6.6" fill="#e3cfa6"/><path d="M18.8 18.6l4-3.6 4 3.6z" fill="#a0522d"/><rect x="15.4" y="20.6" width="2" height="4.4" fill="#6b4a2a"/><rect x="8.2" y="19.6" width="1.8" height="1.8" fill="${GO}"/><rect x="21.8" y="20.4" width="1.8" height="1.8" fill="${GO}"/><path d="M5 25.2h22" stroke="#8a6a3a" stroke-width="1"/>`,
    censer: () => `<path d="M12.4 8c-1.6-1.4.4-2.8-1-4.2M16 7.2c-1.6-1.4.4-2.8-1-4.2M19.6 8c-1.6-1.4.4-2.8-1-4.2" stroke="#a89f92" stroke-width="1" fill="none" stroke-linecap="round"/>
      <path d="M16 9.2l-5.6 8.4M16 9.2v8.4M16 9.2l5.6 8.4" stroke="#a8741a" stroke-width=".7"/><circle cx="16" cy="9.2" r="1.2" fill="none" stroke="#a8741a" stroke-width=".9"/>
      <path d="M9.6 17.4h12.8a6.4 6.4 0 0 1-12.8 0z" fill="${GO}" stroke="#a8741a" stroke-width=".8"/><path d="M14.4 23.6h3.2l1 2.2h-5.2z" fill="#c48a1c"/><path d="M11.4 19h9.2" stroke="#fff4cc" stroke-width=".8" opacity=".7"/>`,
    shell: () => `<path d="M16 25.4L6.8 14.6a9.6 9.6 0 0 1 18.4 0z" fill="#f2c9a0" stroke="#c08a5a" stroke-width=".9" stroke-linejoin="round"/>
      ${[-1.05, -0.63, -0.21, 0.21, 0.63, 1.05].map((t) => `<path d="M16 25.4L${(16 + 9 * Math.sin(t)).toFixed(2)} ${(17.34 - 9 * Math.cos(t)).toFixed(2)}" stroke="#c08a5a" stroke-width=".8"/>`).join("")}
      <path d="M13.6 25.6h4.8l-.6 1.4h-3.6z" fill="#c08a5a"/><path d="M8 6.6c.8 1.2 1.2 1.9 1.2 2.6a1.2 1.2 0 0 1-2.4 0c0-.7.4-1.4 1.2-2.6zM24 6c.8 1.2 1.2 1.9 1.2 2.6a1.2 1.2 0 0 1-2.4 0c0-.7.4-1.4 1.2-2.6z" fill="${BL}"/>`,
    tools: () => `<path d="M7.4 7.6v17h17v-3.2H10.6V7.6z" fill="#9c958a" stroke="#6f6a61" stroke-width=".6"/>${[11, 14, 17].map((y) => `<path d="M7.4 ${y}h1.6" stroke="#4a463f" stroke-width=".6"/>`).join("")}
      <path d="M14.6 18.6l7.4-7.4" stroke="${BR}" stroke-width="2.2" stroke-linecap="round"/><path d="M18.6 7.2l1.4-1.4 6.2 6.2-1.4 1.4-1.6-.4-3.2-3.2z" fill="#5f6670"/>`,
    lily: () => `<path d="M16 26.4V16" stroke="${GR}" stroke-width="1.5"/><path d="M16 22.4c-2.6-.4-4.6-2-5.2-4 2.6.2 4.6 1.6 5.2 4z" fill="${GL}"/><path d="M16 24c2.4-.6 4-2.2 4.4-4-2.4.4-4 1.8-4.4 4z" fill="${GL}"/>
      <path d="M16 16c-1.4-2.6-1.4-7 0-10.4 1.4 3.4 1.4 7.8 0 10.4z" fill="#fff" stroke="#b9ad92" stroke-width=".7"/><path d="M16 16c-2.8-.4-6-2.8-7.2-6.4 3.2.6 5.8 3 7.2 6.4z" fill="#fff" stroke="#b9ad92" stroke-width=".7"/>
      <path d="M16 16c2.8-.4 6-2.8 7.2-6.4-3.2.6-5.8 3-7.2 6.4z" fill="#fff" stroke="#b9ad92" stroke-width=".7"/><path d="M15.2 13.6l-.8-3.2M16.8 13.6l.8-3.2" stroke="${GO}" stroke-width=".7"/><circle cx="14.4" cy="10.2" r=".8" fill="${GO}"/><circle cx="17.6" cy="10.2" r=".8" fill="${GO}"/>`,
    rose: () => `<path d="M16 26.4v-8" stroke="${GR}" stroke-width="1.5"/><path d="M16 23.2c-2.8.2-4.8-1.2-5.6-3.2 2.8-.4 4.8.8 5.6 3.2zM16 24.4c2.6-.6 4.2-2.4 4.4-4.4-2.6.6-4.2 2.2-4.4 4.4z" fill="${GL}"/>
      <circle cx="16" cy="12.6" r="6.6" fill="#b72a3f"/><path d="M16 7.6c2.8 0 4.6 2.2 4.2 4.8-.4 2.6-3 4.2-5.2 3.4-2-.8-2.4-3.2-1-4.6 1.2-1.2 3.2-.8 3.6.6" stroke="#7d1426" stroke-width="1" fill="none" stroke-linecap="round"/>
      <path d="M10 11.2c.6-2.6 2.8-4.4 5.4-4.4" stroke="#e0697c" stroke-width=".9" fill="none" stroke-linecap="round"/>`,
    manger: () => `<circle cx="16" cy="8.4" r="5" fill="${GO}" opacity=".3"/><path d="${star(16, 8.4, 4.2, 1.2, 4)}" fill="${GO}"/><path d="M16 12.6v2" stroke="${GO}" stroke-width=".8" opacity=".7"/>
      <path d="M9.2 26.2l4.4-7.4M22.8 26.2l-4.4-7.4M9.4 18.8l4.2 7.4M22.6 18.8l-4.2 7.4" stroke="${BR}" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M8.4 17.6h15.2l-1.6 4.2H10z" fill="#b07a43"/><path d="M8.8 17.8c1.2-1.8 2-1 2.8-2 .8.8 1.6-.4 2.6.6.8-1 1.8-.2 2.6-.8.8.8 1.8 0 2.6.6.8-.8 1.8.2 2.8 1.6" stroke="${GO}" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      <ellipse cx="16" cy="16.6" rx="3" ry="1.6" fill="#fbf3e0" stroke="#c4a66e" stroke-width=".6"/><circle cx="17.8" cy="15.8" r="1.2" fill="#f1d3b5"/>`,
  };
  // one ornament: a cream disc with a gold rim and its symbol (the same in light and dark, like a painted ornament)
  function ornament(icon, size = 40, title = "") {
    const sym = (SYM[icon] || SYM.sun)();
    return `<svg class="jorn" viewBox="0 0 32 32" width="${size}" height="${size}"${title ? ` role="img" aria-label="${esc(title)}"` : ` aria-hidden="true"`}><g stroke="none">
      <circle cx="16" cy="16" r="15" fill="#fbf5e6" stroke="#c99a2e" stroke-width="1.4"/>${sym}</g></svg>`;
  }

  /* ---------- the tree: the stump of Jesse with a shoot, and 28 places in seven rows (Creation at the foot, the Child at the top) ---------- */
  const ROWS = [7, 6, 5, 4, 3, 2, 1];
  const SPOT = (() => { const out = []; let k = 0; ROWS.forEach((n, r) => { const y = 262 - r * 38.5; for (let j = 0; j < n; j++) out[k++] = { x: 150 + (j - (n - 1) / 2) * 40, y }; }); return out; })();
  function treeSvg(christmas) {
    // the shoot from the stump, tiers of evergreen, and branches out to each row
    const tiers = ROWS.map((n, r) => { const y = 262 - r * 38.5, hw = n * 20 + 10; return `<path d="M150 ${y - 46}C${150 + hw * 0.35} ${y - 20} ${150 + hw * 0.7} ${y} ${150 + hw} ${y + 17}Q150 ${y + 27} ${150 - hw} ${y + 17}C${150 - hw * 0.7} ${y} ${150 - hw * 0.35} ${y - 20} 150 ${y - 46}z" class="jt-leaf"/>`; }).join("");
    const branches = ROWS.map((n, r) => { const y = 262 - r * 38.5, hw = (n - 1) * 20; return n > 1 ? `<path d="M150 ${y + 6}Q${150 - hw / 2} ${y - 2} ${150 - hw} ${y + 2}M150 ${y + 6}Q${150 + hw / 2} ${y - 2} ${150 + hw} ${y + 2}" class="jt-branch"/>` : ""; }).join("");
    return `<svg class="jtree-bg" viewBox="0 0 300 340" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      ${christmas ? `<circle cx="150" cy="31" r="34" class="jt-glow"/>` : ""}
      ${tiers}<path d="M150 300C146 240 154 170 150 31" class="jt-stem"/>${branches}
      <path d="M150 300c4-6 10-9 18-9" class="jt-stem"/><ellipse cx="168" cy="290" rx="6" ry="2.6" transform="rotate(-20 168 290)" class="jt-sprout"/>
      <path d="M104 330v-24c0-6 20-10 46-10s46 4 46 10v24c-12 5-28 7-46 7s-34-2-46-7z" class="jt-stump"/>
      <ellipse cx="150" cy="306" rx="46" ry="10" class="jt-cut"/><ellipse cx="150" cy="306" rx="30" ry="6.4" class="jt-ring"/><ellipse cx="150" cy="306" rx="15" ry="3.2" class="jt-ring"/>
      <path d="M116 318v12M132 321v11M170 321v11M186 318v12" class="jt-bark"/></svg>`;
  }
  // interactive: the spots are buttons that open their ornament (a sheet); otherwise a quiet picture (in a step)
  function tree(w, { interactive = false, size = "lg" } = {}) {
    const D = data(); if (!D || !w) return "";
    const st = states(w);
    const spots = D.ornaments.map((o, k) => {
      const s = st[k], { x, y } = SPOT[k], pos = `left:${((x / 300) * 100).toFixed(2)}%;top:${((y / 340) * 100).toFixed(2)}%`, name = L(o.title);
      if (s === "later") return `<span class="jspot later" style="${pos}" aria-hidden="true"></span>`;
      const label = s === "hung" ? X(`${name}, on your tree`, `${name}, en tu árbol`) : s === "now" ? X(`Today's ornament: ${name}. Tap to open it`, `El adorno de hoy: ${name}. Toca para abrirlo`) : X(`${name}. Catch up`, `${name}. Para ponerte al día`);
      const inner = ornament(o.icon, 40);
      return interactive
        ? `<button class="jspot ${s}" style="${pos}" data-devopen="jesse" data-set="o${k}" aria-label="${esc(label)}">${inner}</button>`
        : `<span class="jspot ${s}" style="${pos}" aria-hidden="true">${inner}</span>`;
    }).join("");
    return `<div class="jtree ${size}${w.phase === "christmas" ? " xmas" : ""}">${treeSvg(w.phase === "christmas")}${spots}</div>`;
  }

  /* ---------- the devotion (opened through Pray's step-by-step engine, like every seasonal devotion) ---------- */
  function counts(w) {
    const st = states(w);
    return { hung: st.filter((s) => s === "hung").length, miss: st.filter((s) => s === "miss").length, todayHung: st[w.today] === "hung" };
  }
  function devotion(i, D, base) {
    const w = where(i.date + "T12:00") || { phase: "advent", y: +i.date.slice(0, 4), today: 0, first: 0 };
    const saved = store()?.get("bpm.jesse", {}) || {};
    let k = w.today;
    if (saved.day === new Date().toDateString() && /^o\d+$/.test(saved.set || "") && +saved.set.slice(1) <= w.today) k = +saved.set.slice(1);
    const o = D.ornaments[k], dk = dateOf(w.y, k), late = w.phase === "advent" && k < w.today, extra = k < w.first;
    const eyebrow = late
      ? (extra ? { en: "Catching up · from the beginning", es: "Para ponerte al día · desde el principio" } : { en: `Catching up · ${mdLabel(dk)}`, es: `Para ponerte al día · ${mdLabel(dk)}` })
      : { en: `Jesse Tree · ${mdLabel(dk)}`, es: `Árbol de Jesé · ${mdLabel(dk)}` };
    let opened = false;
    return { ...base, title: L(D.title), intro: L(D.intro), notes: [L(D.source)], set: `o${k}`,
      more: ["1", X("See your Jesse Tree", "Ver tu Árbol de Jesé"), "jessetree"],
      steps: () => {
        // opening an ornament hangs it on the tree (once), and is counted once per opening
        if (!opened) {
          opened = true;
          hang(w.y, k, i.date);
          try { window.BPM_COUNT?.event(`jesse/opened/${k === w.today ? "today" : "catchup"}`); } catch { /* counting is optional */ }
        }
        const c = counts(w);
        const left = c.miss ? X(` ${c.miss} more to catch up on, whenever you like.`, ` Te ${c.miss === 1 ? "falta uno" : `faltan ${c.miss}`} para ponerte al día, cuando quieras.`) : "";
        const done = w.phase === "advent" && w.today === N - 1 && !c.miss
          ? X("Your tree is ready for Christmas.", "Tu árbol está listo para la Navidad.")
          : X(`${c.hung} ${c.hung === 1 ? "ornament" : "ornaments"} on your tree so far.${left}`, `${c.hung} ${c.hung === 1 ? "adorno" : "adornos"} en tu árbol hasta ahora.${left}`);
        return [
          { art: ornament(o.icon, 84, L(o.title)), eyebrow, title: o.title, ref: o.ref, body: o.story, bead: "large" },
          { title: { en: "Talk about it", es: "Para conversar" }, bead: "large",
            html: `<div class="jqs"><p><span class="eyebrow">${esc(X("For kids", "Para los niños"))}</span>${esc(L(o.kids))}</p><p><span class="eyebrow">${esc(X("For grown-ups", "Para los adultos"))}</span>${esc(L(o.grownups))}</p></div>` },
          { art: tree(w, { size: "sm" }), title: { en: "On the tree", es: "En el árbol" }, body: { en: done, es: done }, bead: "large",
            vr: [{ v: { en: "O Root of Jesse,", es: "Oh Renuevo del tronco de Jesé," }, r: { en: "come, Lord Jesus!", es: "¡ven, Señor Jesús!" } }] },
        ];
      } };
  }

  /* ---------- the tree as a sheet: from Today, from the devotion, and at Christmas ---------- */
  function openTree() {
    const C = window.BPM, D = data(), w = where();
    if (!C?.sheet || !D || !w) return;
    const st = states(w), o = D.ornaments[w.today], xmas = w.phase === "christmas";
    const missed = D.ornaments.map((x, k) => [x, k]).filter(([, k]) => st[k] === "miss");
    const head = xmas
      ? `<span class="eyebrow">${esc(X("Christmas", "Navidad"))}</span><h2>${esc(X("Your Jesse Tree", "Tu Árbol de Jesé"))}</h2><p>${esc(X("Every promise on the tree came true in Jesus, born for us. Here is the tree you filled this Advent.", "Todas las promesas del árbol se cumplieron en Jesús, nacido para nosotros. Este es el árbol que llenaste en este Adviento."))}</p>`
      : `<span class="eyebrow">${esc(X("Advent · Read with kids", "Adviento · Para leer con niños"))}</span><h2>${esc(L(D.title))}</h2><p class="qmeta">${esc(L(D.intro))}</p>`;
    const todayCard = xmas ? "" : `<div class="jtoday">${ornament(o.icon, 52)}<span><span class="eyebrow">${esc(X("Today", "Hoy"))} · ${esc(mdLabel(w.date))}</span><b>${esc(L(o.title))}</b><span class="qmeta">${esc(window.BPM.refLabel(o.ref))}</span></span></div>
      <div class="gbtns"><button class="qnext" data-devopen="jesse" data-set="o${w.today}">${esc(st[w.today] === "hung" ? X("Read today's story again", "Volver a leer la historia de hoy") : X("Open today's ornament", "Abrir el adorno de hoy"))}</button></div>`;
    const catchup = missed.length ? `<h3>${esc(xmas ? X("Stories you can still read", "Historias que aún puedes leer") : X("Catch up", "Ponte al día"))}</h3>
      <p class="qmeta">${esc(xmas ? X("Tap one to read it.", "Toca una para leerla.") : X("Missed a day? No worries. Tap one to read it and hang it on the tree.", "¿Se te pasó un día? No pasa nada. Toca una para leerla y colgarla en el árbol."))}</p>
      <div class="praychips jcatch">${missed.map(([x, k]) => `<button class="chip" data-devopen="jesse" data-set="o${k}">${ornament(x.icon, 22)}${esc(L(x.title))}</button>`).join("")}</div>` : "";
    C.sheet(`<div class="sheet jsheet">${head}${tree(w, { interactive: true })}
      <p class="jlegend" aria-hidden="true"><span><i class="lg hung"></i>${esc(X("On your tree", "En tu árbol"))}</span>${xmas ? "" : `<span><i class="lg now"></i>${esc(X("Today", "Hoy"))}</span>`}<span><i class="lg miss"></i>${esc(X("To catch up", "Por ponerte al día"))}</span></p>
      ${todayCard}${catchup}<p class="gfoot">${esc(L(D.source))}</p></div>`);
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-jessetree]")) { e.preventDefault(); openTree(); } });

  /* ---------- where it is listed: a tile in "This season" on Pray, a row on Today, a button in the Christmas sheet ---------- */
  function tile(i, D) {
    const w = where(i.date + "T12:00");
    if (!w || w.phase !== "advent" || !D) return "";
    const o = D.ornaments[w.today], c = counts(w);
    return `<button class="gcard pcard feat jtile${c.todayHung ? " done" : ""}" data-dev="jesse" data-set="o${w.today}"><div class="art jart" aria-hidden="true">${tree(w, { size: "xs" })}</div>
      <span class="pin"><span class="eyebrow">${esc(X("Read with kids", "Para leer con niños"))}</span><span class="gname">${esc(L(D.title))}</span><span class="gdesc">${esc(X("Today", "Hoy"))}: ${esc(L(o.title))}. ${esc(L(D.desc))}</span>
      <span class="gstat">${c.todayHung ? `✓ ${esc(X("On your tree", "En tu árbol"))}` : esc(X("about 5 min", "unos 5 min"))}</span></span></button>`;
  }
  function todayRow(i) {
    const D = data(), w = i && where(i.date + "T12:00");
    if (!D || !w || w.phase !== "advent") return "";
    const o = D.ornaments[w.today], c = counts(w);
    const sub = c.todayHung
      ? X(`✓ On your tree today${c.miss ? ` · ${c.miss} to catch up` : ""}`, `✓ Ya está en tu árbol${c.miss ? ` · ${c.miss} por ponerte al día` : ""}`)
      : X("Today's ornament · read it with kids", "El adorno de hoy · léelo con los niños");
    return `<button class="rowlink jrow" data-jessetree><span class="ricon jic">${ornament(o.icon, 34)}</span><span><b>${esc(X("Jesse Tree", "Árbol de Jesé"))}: ${esc(L(o.title))}</b><span class="s">${esc(sub)}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
  }
  function christmasButton() {
    const w = where();
    if (!w || w.phase !== "christmas" || !data() || !Object.keys(hungIn(w.y)).length) return "";
    return `<button class="ghost" data-jessetree>${esc(X("See your Jesse Tree", "Ver tu Árbol de Jesé"))}</button>`;
  }

  window.BPM_JESSE = { where, states, devotion, tile, todayRow, christmasButton, openTree, ornament, tree, N, icons: Object.keys(SYM) };
})();
