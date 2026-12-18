/* January and early February, between Christmas and Lent: the Week of Prayer for Christian Unity (January 18 to 25,
   eight days with Jesus' prayer "that they may all be one", ending on the Conversion of Saint Paul) as a devotion in
   "This season" on Pray and a row on Today; and "Something to do today" on Today's saint card for the great memorials
   from the Baptism of the Lord to the day before Ash Wednesday. Which saints fall in that window is the calendar's
   call (data/calendar.json, through season.js): a memorial that falls on a Sunday, or after Ash Wednesday, simply
   is not there, so it works every year. Content: data/winter.json (original texts, awaiting a priest's review),
   fetched only from January to mid-March. Progress: the days of the Week are read back from "bpm.prayed" (pray.js),
   so nothing new is stored.
   Loaded before season.js (whose ready() waits for this file's data). Interface: window.BPM_WINTER. */
(() => {
  "use strict";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const L = (o) => (o == null ? "" : typeof o === "string" ? o : window.I18N?.L ? window.I18N.L(o) : o.en || "");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const z = (n) => String(n).padStart(2, "0");
  const dayKey = (d) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  const count = (e) => { try { window.BPM_COUNT?.event(e); } catch { /* counting never gets in the way */ } };
  const S = () => window.BPM_SEASON;
  const mdLabel = (dk) => new Date(dk + "T12:00").toLocaleDateString(window.I18N?.locale?.() || "en-US", { month: "long", day: "numeric" });

  /* ---------- data: only in the months it is used ---------- */
  let DATA = null, readyP = null;
  const J = (window.BPM_JSON ??= {}); // the request cache shared with BPM.getJSON (app.js) and season.js
  const get = (u) => (J[u] ??= fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); })
    .catch((e) => { delete J[u]; throw e; })).catch(() => null);
  const inMonths = (dk = dayKey(new Date())) => dk.slice(5) < "03-15"; // January to the latest possible Ash Wednesday (March 10)
  function ready() {
    if (!inMonths()) return Promise.resolve(api);
    return (readyP ??= get("data/winter.json").then((d) => { DATA = d || null; return api; }));
  }

  /* ---------- the Week of Prayer for Christian Unity: January 18 to 25, every year ---------- */
  const N = 8;
  // the day of the Week (0 to 7) for a date, or -1 outside it
  const weekDay = (dk) => { const md = dk.slice(5); return md >= "01-18" && md <= "01-25" ? +md.slice(3) - 18 : -1; };
  // the days of this year's Week already prayed, read from the prayed-today record that pray.js keeps
  function prayedDays(y) {
    let all = {};
    try { const v = window.BPM?.store?.get("bpm.prayed", {}); if (v && typeof v === "object" && !Array.isArray(v)) all = v; } catch { /* nothing kept */ }
    return Array.from({ length: N }, (_, k) => { const a = all[`${y}-01-${18 + k}`]; return Array.isArray(a) && a.includes("unity"); });
  }
  // the mark: eight small lights around a cross, one for each day; the days prayed are lit, today is ringed
  let uid = 0;
  function mark(dk, size = 40, opts = {}) {
    const k = weekDay(dk), y = dk.slice(0, 4), done = prayedDays(y), u = `wu${++uid}`;
    const dots = Array.from({ length: N }, (_, j) => {
      const a = -Math.PI / 2 + (j * 2 * Math.PI) / N, x = (32 + 22 * Math.cos(a)).toFixed(2), yy = (32 + 22 * Math.sin(a)).toFixed(2);
      const cls = done[j] ? "on" : j === k ? "now" : j < k ? "past" : "later";
      return `<circle class="wu-dot ${cls}" cx="${x}" cy="${yy}" r="${j === k ? 5.4 : 4.2}"/>`;
    }).join("");
    return `<svg class="wunity${opts.cls ? " " + opts.cls : ""}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
      <defs><radialGradient id="${u}"><stop offset="0" stop-color="var(--wu-glow)" stop-opacity=".55"/><stop offset="1" stop-color="var(--wu-glow)" stop-opacity="0"/></radialGradient></defs>
      <circle cx="32" cy="32" r="22" class="wu-ring"/><circle cx="32" cy="32" r="15" fill="url(#${u})"/>
      <path class="wu-cross" d="M32 21.5v21M24.5 29h15"/>${dots}</svg>`;
  }

  // the devotion, in the guided-prayer format of pray.js (opened through season.js like every seasonal devotion)
  function devotion(i, base) {
    const U = DATA?.unity;
    if (!U) return null;
    const k = Math.max(0, weekDay(i.date)), d = U.days[k], y = +i.date.slice(0, 4), dk = `${y}-01-${18 + k}`;
    const es = window.I18N?.lang === "es";
    let opened = false;
    return { ...base, title: L(U.title), intro: L(U.intro), notes: [L(U.source)], set: `d${k}`,
      steps: () => {
        if (!opened) { opened = true; count(`unity/opened/day${k + 1}`); }
        return [
          { step: "sign-of-the-cross" },
          { art: mark(dk, 64), eyebrow: { en: `Day ${k + 1} of 8 · ${mdLabel(dk)}`, es: `Día ${k + 1} de 8 · ${mdLabel(dk)}` }, title: d.title, ref: d.ref,
            // the verse in English; the app has no Spanish Bible, so in Spanish the reference opens it, as in the other devotions
            html: `${es ? "" : `<p class="say">“${esc(d.line.en.replace(/^[“"]|[”"]$/g, ""))}”</p>`}<p class="medit">${esc(L(d.reflect))}</p>`, bead: "large" },
          { eyebrow: { en: "Today, pray for", es: "Hoy reza por" }, title: d.prayfor, bead: "large",
            vr: [{ v: { en: "Lord Jesus, you prayed that they may all be one,", es: "Señor Jesús, tú pediste que todos sean uno," }, r: { en: "make us one in you.", es: "haznos uno en ti." } }] },
          { title: { en: "Today's prayer", es: "La oración de hoy" }, text: { en: [d.prayer.en], es: [d.prayer.es] }, bead: "large" },
          { step: "our-father", eyebrow: { en: "The prayer all Christians share", es: "La oración que comparten todos los cristianos" }, bead: "small" },
          { vr: [{ v: { en: "That they may all be one,", es: "Que todos sean uno," }, r: { en: "so that the world may believe.", es: "para que el mundo crea." } }], ref: "jhn 17:21" },
          { step: "sign-of-the-cross" },
        ];
      } };
  }
  // its tile in "This season" on Pray
  function tile(i, done) {
    const U = DATA?.unity, k = weekDay(i.date);
    if (!U || k < 0) return "";
    const d = U.days[k], last = k === N - 1;
    return `<button class="gcard pcard feat wutile${done ? " done" : ""}" data-dev="unity"><div class="art wuart" aria-hidden="true">${mark(i.date, 96)}</div>
      <span class="pin"><span class="eyebrow">${esc(X(`Day ${k + 1} of 8`, `Día ${k + 1} de 8`))}${last ? ` · ${esc(X("the last day", "el último día"))}` : ""}</span><span class="gname">${esc(L(U.title))}</span><span class="gdesc">${esc(X("Today", "Hoy"))}: ${esc(L(d.title))}. ${esc(L(U.desc))}</span>
      <span class="gstat">${done ? `✓ ${esc(X("Prayed today", "Rezado hoy"))}` : esc(X("about 5 min", "unos 5 min"))}</span></span></button>`;
  }
  // its row on Today, during the Week; in the first days of Ordinary Time before it, a row that says what the season is
  function todayRow(i) {
    const U = DATA?.unity, k = i ? weekDay(i.date) : -1;
    if (U && k < 0 && inWindow(i) && i.date.slice(5) < "01-18") return otRow();
    if (!U || k < 0) return "";
    const done = prayedDays(i.date.slice(0, 4))[k];
    const sub = done ? X(`✓ Prayed today · day ${k + 1} of 8`, `✓ Rezado hoy · día ${k + 1} de 8`) : X(`Day ${k + 1} of 8 · ${L(U.days[k].title)}`, `Día ${k + 1} de 8 · ${L(U.days[k].title)}`);
    return `<button class="rowlink wurow" data-seasondev="unity" data-wcount="unity/row"><span class="ricon wuic">${mark(i.date, 34)}</span><span><b>${esc(L(U.short))}</b><span class="s">${esc(sub)}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
  }

  /* ---------- the first days of Ordinary Time: a gentle word on what the season is ---------- */
  const LEAF = '<svg viewBox="0 0 24 24"><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l8-8"/></svg>';
  const otRow = () => `<button class="rowlink wotrow" data-wotsheet data-wcount="winter/ordinary"><span class="ricon wotic">${LEAF}</span><span><b>${esc(X("Ordinary Time has begun", "Comienza el Tiempo Ordinario"))}</b><span class="s">${esc(X("The green season: what it means", "El tiempo verde: qué significa"))}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
  function otSheet() {
    const C = window.BPM, y = new Date().getFullYear(), ash = window.BPM_LENT?.lentOf?.(y)?.ash;
    if (!C?.sheet) return;
    const ashL = ash ? new Date(ash + "T12:00").toLocaleDateString(window.I18N?.locale?.() || "en-US", { weekday: "long", month: "long", day: "numeric" }) : "";
    C.sheet(`<div class="sheet wotsheet"><span class="wotbig" aria-hidden="true">${LEAF}</span><span class="eyebrow">${esc(X("Ordinary Time · Green", "Tiempo Ordinario · Verde"))}</span>
      <h2>${esc(X("The season of growing", "El tiempo de crecer"))}</h2>
      <p>${esc(X("With the Baptism of the Lord, Christmas ends and Ordinary Time begins. “Ordinary” comes from “ordinal”: the weeks are counted, one after another. Its color is green, the color of things that grow.", "Con el Bautismo del Señor termina la Navidad y comienza el Tiempo Ordinario. «Ordinario» viene de «ordinal»: las semanas se cuentan, una tras otra. Su color es el verde, el color de lo que crece."))}</p>
      <p>${esc(X("Sunday after Sunday, the Gospel follows Jesus through his public life: his first disciples, his teaching, his healing. It is a quiet time to follow him in our own ordinary days, at home, at work and at school.", "Domingo tras domingo, el Evangelio sigue a Jesús en su vida pública: sus primeros discípulos, su enseñanza, sus curaciones. Es un tiempo sereno para seguirlo en nuestros días ordinarios, en casa, en el trabajo y en la escuela."))}</p>
      <h3>${esc(X("Coming up", "Lo que viene"))}</h3>
      <ul class="know"><li>${esc(X("January 18 to 25: the Week of Prayer for Christian Unity, here in Pray", "Del 18 al 25 de enero: la Semana de Oración por la Unidad de los Cristianos, aquí en Orar"))}</li>
      <li>${esc(X("February 2: the Presentation of the Lord (Candlemas)", "2 de febrero: la Presentación del Señor (la Candelaria)"))}</li>
      ${ashL ? `<li>${esc(X(`${ashL}: Ash Wednesday, the beginning of Lent`, `${ashL}: Miércoles de Ceniza, el comienzo de la Cuaresma`))}</li>` : ""}</ul></div>`);
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-wotsheet]")) otSheet(); });

  /* ---------- "Something to do today": the great memorials between Christmas and Lent ---------- */
  // after the Baptism of the Lord (Ordinary Time has begun) and before Ash Wednesday: the calendar says which is which
  const inWindow = (i) => !!i && i.season === "ordinary" && i.date.slice(5) >= "01-07" && i.date.slice(5) < "03-15";
  function saintRow(id) {
    const i = S()?.info(), s = DATA?.saints?.[id];
    if (!s || !inWindow(i) || !i.celebrations.some((c) => c.id === id)) return ""; // only on the day the calendar keeps it
    const link = s.link === "unity" && weekDay(i.date) >= 0 ? `<button class="ghost small" data-seasondev="unity" data-wcount="winter/link/unity">${esc(X("Pray the last day", "Rezar el último día"))} ›</button>`
      : s.link === "mass" ? `<a class="ghost small" href="#mass" data-wcount="winter/link/mass">${esc(X("Find a church near you", "Busca una iglesia cerca de ti"))} ›</a>` : "";
    return `<div class="wtodo" data-wtodo="${esc(id)}"><span class="wtic" aria-hidden="true">${ICON}</span><div>
      <span class="eyebrow">${esc(X("Something to do today", "Algo para hacer hoy"))}</span><b>${esc(L(s.title))}</b>
      <p>${esc(L(s.do))}</p>${s.more ? `<details class="wmore"><summary>${esc(X("More customs for today", "Más costumbres de hoy"))}</summary><p>${esc(L(s.more))}</p></details>` : ""}${link ? `<div class="wlinks">${link}</div>` : ""}</div></div>`;
  }
  const ICON = '<svg viewBox="0 0 24 24"><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2"/><circle cx="12" cy="12" r="3.2"/></svg>';
  document.addEventListener("click", (e) => { const c = e.target.closest("[data-wcount]"); if (c) count(c.dataset.wcount); });

  const api = { ready, devotion, tile, todayRow, saintRow, weekDay, prayedDays, mark, inWindow, get loaded() { return !!DATA; } };
  window.BPM_WINTER = api;
})();
