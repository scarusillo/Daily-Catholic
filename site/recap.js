/* Your Year in Faith: a short story of the year, read only from what is already saved on this device (the habit days,
   prayers, games, saints and people met, the Jesse Tree). Nothing is sent anywhere; the count event says only that it
   was opened. Offered on Today from December 15 to January 15 (the year just ending; in January, the year before), and
   from Me at any time as "Your year so far". Whatever there is no record of is left out, never shown as a zero.
   Loaded after habit.js, season.js, jesse.js, share.js and games.js, before today.js. Interface: window.BPM_RECAP. */
(() => {
  "use strict";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const L = (o) => (o == null ? "" : typeof o === "string" ? o : window.I18N?.L ? window.I18N.L(o) : o.en || "");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const loc = () => window.I18N?.locale?.() || "en-US";
  const C = () => window.BPM;
  const H = () => window.BPM_HABIT;
  const DAY = /^\d{4}-\d\d-\d\d$/;
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const noon = (dk) => new Date(dk + "T12:00");
  const between = (a, b) => Math.round((noon(b) - noon(a)) / 864e5);
  const ls = (k, d) => { try { const v = localStorage.getItem(k); return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } };
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const num = (n) => Number(n).toLocaleString(loc());
  const count = (e) => { try { window.BPM_COUNT?.event(e); } catch { /* counting never gets in the way */ } };
  const KEY = "bpm.recap"; // { hide: <year whose Today card was put away> }
  const VERSE = "num 6:24-26";

  /* ---------- which year, and whether it is the season for it ---------- */
  // December 15 – January 15: the year that is ending (in January, the one just past). Otherwise: this year so far.
  function period(now = new Date()) {
    const y = now.getFullYear(), md = dayKey(now).slice(5), today = dayKey(now);
    if (md >= "12-15") return { y, season: true, to: today };
    if (md <= "01-15") return { y: y - 1, season: true, to: `${y - 1}-12-31` };
    return { y, season: false, to: today };
  }

  /* ---------- the year, read from what is saved here ---------- */
  const GAME_IDS = ["pilgrim", "loaves", "threads", "links", "tap", "picture", "crossword", "acrostic"];
  const WON = { loaves: (r) => !!r.won, links: (r) => !!r.won, pilgrim: (r) => !!r.won, picture: (r) => (r.right || 0) >= 3, threads: () => true, crossword: () => true, acrostic: () => true };
  const PRAYERS = { rosary: ["Rosary", "Rosario"], decade: ["One decade", "Un misterio"], chaplet: ["Divine Mercy Chaplet", "Coronilla de la Divina Misericordia"],
    stations: ["Stations of the Cross", "Vía Crucis"], angelus: ["Angelus", "Ángelus"], examen: ["Daily Examen", "Examen diario"] };
  let SAINTS = null, BYDATE = null, JOURNEYS = null;
  async function loadNames() {
    const get = (u) => C().getJSON(u).catch(() => null);
    [SAINTS, BYDATE, JOURNEYS] = await Promise.all([SAINTS || get("data/saints.json"), BYDATE || get("data/saints_by_date.json"), JOURNEYS || get("data/journeys.json"), window.BPM_SEASON?.ready?.(), window.BPM_ART?.ready?.()]);
  }
  function gather(p) {
    const from = `${p.y}-01-01`, to = p.to, inYear = (dk) => DAY.test(dk) && dk >= from && dk <= to;
    let st = null;
    try { st = H()._state(); } catch { st = { days: {}, saints: {}, books: {}, grace0: 0 }; }
    const allDays = Object.keys(obj(st.days)).filter((k) => DAY.test(k) && Array.isArray(st.days[k]) && st.days[k].length && k <= to).sort();
    const days = allDays.filter(inYear);
    // the earliest dated thing on this device: if it is in this year, everything without a date (people opened,
    // books heard, reading-plan steps) belongs to this year too; otherwise those are left out of the story
    const prayed = obj(ls("bpm.prayed", null));
    const dated = [...allDays, ...Object.keys(prayed).filter((k) => DAY.test(k)), ...Object.values(obj(st.saints)).filter((v) => DAY.test(String(v)))];
    const games = {};
    for (const g of GAME_IDS) { const d = obj(obj(ls(`bpm.g.${g}`, null)).days); games[g] = Object.keys(d).filter((k) => DAY.test(k) && obj(d[k]) === d[k]).map((k) => [k, d[k]]); dated.push(...games[g].map(([k]) => k)); }
    const quiz = Object.keys(obj(ls("bpm.quizHist", null))).filter((k) => DAY.test(k));
    dated.push(...quiz);
    const first = dated.filter((k) => k <= to).sort()[0] || null;
    const allHere = !!first && first >= from;

    // days with God and the longest run, with grace days as the streak counts them
    let run = 0, best = 0, grace = +st.grace0 === 1 ? 1 : 0, since = 0, prev = null;
    for (const dk of days) {
      const gap = prev ? between(prev, dk) - 1 : 0;
      if (gap > 0) { if (run && gap <= grace) grace -= gap; else { run = 0; since = 0; } }
      run++; since++;
      if (since >= 7) { since = 0; grace = Math.min(2, grace + 1); }
      best = Math.max(best, run); prev = dk;
    }
    const months = Array.from({ length: 12 }, () => 0);
    for (const dk of days) months[+dk.slice(5, 7) - 1]++;
    const gospel = days.filter((dk) => st.days[dk].includes("gospel")).length;
    const flow = days.filter((dk) => st.days[dk].includes("flow")).length;

    // guided prayers
    const prayDays = Object.keys(prayed).filter((k) => inYear(k) && Array.isArray(prayed[k]) && prayed[k].length);
    const times = {};
    for (const k of prayDays) for (const kind of prayed[k]) if (PRAYERS[kind]) times[kind] = (times[kind] || 0) + 1;

    // saints met (each is dated), people of the Bible opened, books heard, reading plans (undated: only when allHere)
    const allSaints = Object.fromEntries(Object.entries(SAINTS || {}).filter(([, e]) => !e.kind || e.kind === "saint" || e.kind === "mary"));
    for (const e of Object.values(BYDATE || {})) if (e?.id && !allSaints[e.id]) allSaints[e.id] = e;
    const saints = Object.entries(obj(st.saints)).filter(([id, v]) => allSaints[id] && (DAY.test(String(v)) ? inYear(String(v)) : allHere)).sort((a, b) => String(a[1]).localeCompare(String(b[1]))).map(([id]) => id);
    const seen = allHere ? Object.keys(obj(ls("bpm.seen", null))).filter((id) => C().P[id]) : [];
    const books = allHere ? Object.keys(obj(st.books)).filter((b) => C().BOOKS.some((x) => x.id === b)).length : 0;
    let planSteps = 0, plansDone = 0;
    if (allHere && Array.isArray(JOURNEYS)) {
      const prog = obj(ls("bpm.journeys", null));
      for (const j of JOURNEYS) { const n = Array.isArray(prog[j.id]) ? prog[j.id].length : 0; planSteps += n; if (n && n >= j.steps.length) plansDone++; }
    }

    // games
    const per = {};
    let played = 0, solved = 0;
    for (const g of GAME_IDS) {
      const rs = games[g].filter(([k]) => inYear(k)).map(([, r]) => r);
      if (rs.length) per[g] = rs.length;
      played += rs.length;
      if (WON[g]) solved += rs.filter(WON[g]).length;
    }
    played += quiz.filter(inYear).length;
    const ranked = Object.entries(per).filter(([g]) => window.BPM_GAMES?.GAMES.some((x) => x.id === g)).sort((a, b) => b[1] - a[1]);
    const fav = ranked.length && ranked[0][1] >= 2 && (ranked.length === 1 || ranked[0][1] > ranked[1][1]) ? ranked[0] : null;

    // the Jesse Tree of this Advent
    const jt = obj(obj(ls("bpm.jesseTree", null))[p.y]), jdata = window.BPM_SEASON?.data?.("jesse");
    const jesse = jdata ? Object.keys(jt).map(Number).filter((k) => k >= 0 && k < jdata.ornaments.length && jt[k] && !(DAY.test(String(jt[k])) && jt[k] > to)).sort((a, b) => a - b) : [];

    const sname = (id) => { const e = allSaints[id], t = L(e).title || e.name || ""; return String(t).split(",")[0]; };
    return { top: ranked[0]?.[0] || null, p, first, allHere, days: days.length, best, months, gospel, flow, prayDays: prayDays.length, times, saints, sname, allSaints, seen, books, planSteps, plansDone, played, solved, per, fav, jesse, jdata };
  }

  /* ---------- the cards ---------- */
  const md = (dk) => noon(dk).toLocaleDateString(loc(), { month: "long", day: "numeric" }).replace(/ (?=\d)| (?=de \S+$)/g, "\u00a0");
  const monthName = (i) => new Date(2026, i, 15).toLocaleDateString(loc(), { month: "long" });
  const dawn = (size = 72) => `<svg class="yrdawn" viewBox="0 0 64 40" width="${size}" height="${Math.round(size * 0.625)}" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
    <path d="M14 34a18 18 0 0 1 36 0"/><path d="M6 34h52"/><path d="M32 8v-5M15 14.5l-3.5-3.5M49 14.5l3.5-3.5M8 25H3.5M56 25h4.5"/></g><path d="M20 34a12 12 0 0 1 24 0z" fill="currentColor" opacity=".35"/></svg>`;
  const ICONS = {
    book: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v16H6.5A2.5 2.5 0 0 0 4 21.5zM20 5.5A2.5 2.5 0 0 0 17.5 3H12v16h5.5a2.5 2.5 0 0 1 2.5 2.5z"/></svg>`,
    pray: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/>${Array.from({ length: 10 }, (_, i) => { const a = (Math.PI * 2 * i) / 10; return `<circle cx="${(12 + 6 * Math.cos(a)).toFixed(2)}" cy="${(9 + 6 * Math.sin(a)).toFixed(2)}" r=".9" fill="currentColor"/>`; }).join("")}<path d="M12 15v7M9.5 18.5h5"/></svg>`,
    people: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.4"/><path d="M2.5 20c.4-3.3 2.6-5.5 5.5-5.5s5.1 2.2 5.5 5.5M14.5 14.8c.6-.2 1.3-.3 2-.3 2.5 0 4.4 1.8 5 4.5"/></svg>`,
  };
  function monthBars(months) {
    const max = Math.max(...months);
    if (!max) return "";
    const top = months.indexOf(max);
    const label = months.map((n, i) => `${monthName(i)}: ${n}`).join(", ");
    return `<figure class="yrmonths" role="img" aria-label="${esc(X(`Days with God by month. ${label}`, `Días con Dios por mes. ${label}`))}">
      <div class="yrbars">${months.map((n, i) => `<span class="yrb${i === top ? " top" : ""}" title="${esc(`${monthName(i)}: ${n}`)}"><i style="height:${n ? Math.max(6, (n / max) * 100) : 0}%"></i><small>${esc(new Date(2026, i, 15).toLocaleDateString(loc(), { month: "narrow" }))}</small></span>`).join("")}</div>
      <figcaption class="qmeta">${esc(X(`Most days in ${monthName(top)}`, `Más días en ${monthName(top)}`))}</figcaption></figure>`;
  }
  const big = (n, label) => `<p class="yrbig"><b>${esc(num(n))}</b><span>${esc(label)}</span></p>`;
  const plural = (n, en1, enN, es1, esN) => X(n === 1 ? en1 : enN, n === 1 ? es1 : esN);

  function cards(d) {
    const out = [], y = d.p.y, sofar = !d.p.season, nothing = !d.days && !d.played && !d.prayDays && !d.saints.length && !d.seen.length && !d.jesse.length;
    // 1. the opening
    const startedHere = d.first && d.first >= `${y}-01-01`;
    out.push({ id: "open", html: `<div class="yrhead">${dawn(128)}<span class="yryear">${esc(String(y))}</span>
      <h2>${esc(sofar ? X("Your year so far", "Tu año hasta ahora") : X("Your Year in Faith", "Tu año en la fe"))}</h2></div>
      <p class="yrlead">${esc(nothing
        ? X("You started your journey this year. Every journey with God begins with a single step, and there is so much ahead.", "Empezaste tu camino este año. Todo camino con Dios comienza con un solo paso, y queda tanto por delante.")
        : startedHere ? X(`You started your journey here on ${md(d.first)}. Here is a look back at the time you gave to God since then.`, `Empezaste tu camino aquí el ${md(d.first)}. Esta es una mirada a todo el tiempo que le diste a Dios desde entonces.`)
          : X(`A look back at the time you gave to God in ${y}.`, `Una mirada a todo el tiempo que le diste a Dios en ${y}.`))}</p>
      <p class="qmeta yrpriv">${esc(X("Made on this device from what you saved here. Only you can see it.", "Hecho en este dispositivo con lo que guardaste aquí. Solo tú puedes verlo."))}</p>` });
    // 2. days with God
    if (d.days) out.push({ id: "days", html: `<span class="yric yrflame">${H()?.flameIcon || ""}</span><span class="eyebrow">${esc(X("Days with God", "Días con Dios"))}</span>
      ${big(d.days, plural(d.days, "day you spent with God", "days you spent with God", "día que pasaste con Dios", "días que pasaste con Dios"))}
      ${d.best >= 2 ? `<p>${esc(X(`Your longest run was ${num(d.best)} days in a row.`, `Tu racha más larga fue de ${num(d.best)} días seguidos.`))}</p>` : ""}
      ${d.flow >= 2 ? `<p class="qmeta">${esc(X(`You finished Start today ${num(d.flow)} times.`, `Terminaste «Empezar hoy» ${num(d.flow)} veces.`))}</p>` : ""}
      ${d.days >= 2 ? monthBars(d.months) : ""}
      <p class="yrsoft">${esc(d.days === 1 ? X("One day is a beginning. God was glad of it.", "Un día es un comienzo, y Dios se alegró de él.") : X("Each one a small yes to God.", "Cada uno, un pequeño «sí» a Dios."))}</p>` });
    // 3. prayer
    if (d.prayDays) {
      const kinds = Object.keys(PRAYERS).filter((k) => d.times[k]);
      out.push({ id: "pray", html: `<span class="yric">${ICONS.pray}</span><span class="eyebrow">${esc(X("Prayer", "Oración"))}</span>
        ${big(d.prayDays, plural(d.prayDays, "day of guided prayer", "days of guided prayer", "día de oración guiada", "días de oración guiada"))}
        ${kinds.length ? `<div class="chips yrchips">${kinds.map((k) => `<span class="stamp">${esc(X(...PRAYERS[k]))} · ${esc(num(d.times[k]))}</span>`).join("")}</div>` : ""}
        <p class="yrsoft">${esc(X("“Pray without ceasing.” 1 Thessalonians 5:17", "Cada oración, un encuentro con Dios."))}</p>` });
    }
    // 4. the Word
    if (d.gospel || d.books || d.planSteps) {
      const lines = [
        d.books ? X(`${num(d.books)} ${d.books === 1 ? "book" : "books"} of the Bible opened`, `${num(d.books)} ${d.books === 1 ? "libro" : "libros"} de la Biblia ${d.books === 1 ? "abierto" : "abiertos"}`) : "",
        d.planSteps ? X(`${num(d.planSteps)} reading-plan ${d.planSteps === 1 ? "step" : "steps"}${d.plansDone ? `, ${d.plansDone} ${d.plansDone === 1 ? "plan" : "plans"} finished` : ""}`, `${num(d.planSteps)} ${d.planSteps === 1 ? "paso" : "pasos"} de planes de lectura${d.plansDone ? `, ${d.plansDone} ${d.plansDone === 1 ? "plan terminado" : "planes terminados"}` : ""}`) : "",
      ].filter(Boolean);
      out.push({ id: "word", html: `<span class="yric">${ICONS.book}</span><span class="eyebrow">${esc(X("The Word", "La Palabra"))}</span>
        ${d.gospel ? big(d.gospel, plural(d.gospel, "day you read the Gospel", "days you read the Gospel", "día en que leíste el Evangelio", "días en que leíste el Evangelio")) : ""}
        ${lines.length ? `<ul class="yrlist">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
        <p class="yrsoft">${esc(X("“Your word is a lamp to my feet.” Psalm 119:105", "La Palabra de Dios, luz para tu camino."))}</p>` });
    }
    // 5. saints and people
    if (d.saints.length || d.seen.length) {
      const ini = (n) => String(n || "?").replace(/^(Saints?|Sts?\.?|San(ta|to)?|Santos|Blessed|Beato|Our Lady of|Nuestra Señora de)\s+/i, "").trim()[0] || "✦";
      const ss = d.saints.slice(-6).reverse(), pp = d.seen.slice(0, 6);
      out.push({ id: "saints", html: `<span class="yric">${ICONS.people}</span><span class="eyebrow">${esc(X("Saints and friends of God", "Santos y amigos de Dios"))}</span>
        ${d.saints.length ? `${big(d.saints.length, plural(d.saints.length, "saint you met", "saints you met", "santo que conociste", "santos que conociste"))}
          <div class="saintgrid yrsaints">${ss.map((id) => { const a = window.BPM_ART?.portrait(id), n = d.sname(id); return `<span class="sg"><span class="portrait">${a ? `<img src="${esc(a.src)}" alt="" loading="lazy">` : esc(ini(n))}</span>${esc(n)}</span>`; }).join("")}</div>` : ""}
        ${d.seen.length ? `<p class="yrsub">${esc(X(`${num(d.seen.length)} ${d.seen.length === 1 ? "person" : "people"} of the Bible you came to know`, `${num(d.seen.length)} ${d.seen.length === 1 ? "persona" : "personas"} de la Biblia que llegaste a conocer`))}</p>
          <div class="chips yrchips">${pp.map((id) => `<span class="chip yrchip">${esc(C().P[id].name)}</span>`).join("")}${d.seen.length > pp.length ? `<span class="qmeta">${esc(X(`and ${num(d.seen.length - pp.length)} more`, `y ${num(d.seen.length - pp.length)} más`))}</span>` : ""}</div>` : ""}
        <p class="yrsoft">${esc(X("“So great a cloud of witnesses.” Hebrews 12:1", "Una gran nube de testigos te acompaña en el camino."))}</p>` });
    }
    // 6. games
    if (d.played) {
      const G = window.BPM_GAMES, name = (g) => G?.GAMES.find((x) => x.id === g)?.name || g;
      out.push({ id: "games", html: `<span class="yric">${G?.icon(d.fav?.[0] || d.top || "loaves") || ""}</span><span class="eyebrow">${esc(X("Bible games", "Juegos bíblicos"))}</span>
        ${big(d.played, plural(d.played, "daily puzzle played", "daily puzzles played", "juego diario jugado", "juegos diarios jugados"))}
        ${d.solved && d.solved < d.played ? `<p>${esc(X(`${num(d.solved)} of them solved.`, `Resolviste ${num(d.solved)}.`))}</p>` : ""}
        ${d.fav ? `<p class="yrfav">${esc(X(`Your favorite: ${name(d.fav[0])}, ${num(d.fav[1])} times`, `Tu favorito: ${name(d.fav[0])}, ${num(d.fav[1])} veces`))}</p>` : ""}
        <p class="yrsoft">${esc(X("Learning the story of salvation, one puzzle at a time.", "Aprendiendo la historia de la salvación, un juego a la vez."))}</p>` });
    }
    // 7. the Jesse Tree
    if (d.jesse.length && d.jdata && window.BPM_JESSE) {
      const J = window.BPM_JESSE, all = d.jesse.length >= d.jdata.ornaments.length;
      out.push({ id: "jesse", html: `<span class="eyebrow">${esc(X(`Advent ${y} · Jesse Tree`, `Adviento ${y} · Árbol de Jesé`))}</span>
        ${big(d.jesse.length, plural(d.jesse.length, "ornament on your Jesse Tree", "ornaments on your Jesse Tree", "adorno en tu Árbol de Jesé", "adornos en tu Árbol de Jesé"))}
        <div class="yrorns">${d.jesse.map((k) => J.ornament(d.jdata.ornaments[k].icon, 34, L(d.jdata.ornaments[k].title))).join("")}</div>
        <p class="yrsoft">${esc(all ? X("Your whole tree, ready for the Child of Bethlehem.", "Tu árbol completo, listo para el Niño de Belén.") : X("Every promise on the tree came true in Jesus.", "Todas las promesas del árbol se cumplieron en Jesús."))}</p>` });
    }
    // 8. a blessing for the new year
    const next = sofar ? null : y + 1;
    out.push({ id: "bless", html: `<div class="yrhead">${dawn(80)}<span class="eyebrow">${esc(next ? X(`A blessing for ${next}`, `Una bendición para ${next}`) : X("A blessing for the days ahead", "Una bendición para los días que vienen"))}</span></div>
      ${window.I18N?.lang === "es" ? "" : `<blockquote class="yrverse" data-yrverse>…</blockquote>
      <p class="yrref">${esc(C().refLabel(VERSE))}</p>`}
      <p class="yrlead">${esc(next ? X("May the Lord bless your new year, keep you close, and give you his peace. Thank you for walking with him, one day at a time.", "Que el Señor bendiga tu año nuevo, te guarde cerca de él y te dé su paz. Gracias por caminar con él, un día a la vez.")
        : X("May the Lord bless the days ahead, keep you close, and give you his peace. Thank you for walking with him, one day at a time.", "Que el Señor bendiga los días que vienen, te guarde cerca de él y te dé su paz. Gracias por caminar con él, un día a la vez."))}</p>
      ${window.I18N?.lang === "es" ? `<p class="yrref">cf. ${esc(C().refLabel(VERSE))}</p>` : ""}
      <div class="gbtns yracts"><button class="qnext" data-yrshare="bless">${esc(X("Share this blessing", "Compartir esta bendición"))}</button>${d.days ? `<button class="ghost" data-yrshare="year">${esc(X("Share my year", "Compartir mi año"))}</button>` : ""}</div>` });
    return out;
  }

  /* ---------- the story: one card at a time, tap or swipe, arrows, Escape ---------- */
  let open = null;
  async function verseText() {
    if (window.I18N?.lang === "es") return "";
    try { await C().loadBible(); const r = C().parseRef(VERSE); return r ? C().verses(r).map((v) => v.t).join(" ").replace(/[‘’]/g, (c, i, s) => (i === 0 || i === s.length - 1 ? "" : c)) : ""; } catch { return ""; }
  }
  async function show(from = "me") {
    if (open || !C()) return;
    const p = period();
    open = { pending: true };
    const back = document.activeElement;
    let d, list;
    try { await loadNames(); d = gather(p); list = cards(d); } catch (e) { open = null; throw e; }
    const ac = new AbortController();
    let pos = 0, sx = null, sy = 0, swiped = 0, finished = false;
    const el = document.createElement("div");
    const title = p.season ? X(`Your Year in Faith ${p.y}`, `Tu año en la fe ${p.y}`) : X("Your year so far", "Tu año hasta ahora");
    el.className = "yrf"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", title);
    document.body.append(el); document.documentElement.classList.add("yrf-on");
    open = { el, d, p };
    count(`recap/opened/${from}`);
    const verse = verseText();
    function draw(dir = 0) {
      const c = list[pos], last = pos === list.length - 1;
      if (!el.firstChild) el.innerHTML = `<div class="yrf-in"></div><p class="sr" aria-live="polite" data-yrsay></p>`;
      el.firstChild.innerHTML = `
        <div class="rbar" aria-hidden="true">${list.map((_, i) => `<i class="${i < pos ? "on" : i === pos ? "cur" : ""}"></i>`).join("")}</div>
        <div class="rtop"><span class="eyebrow">${esc(title)}</span><span class="yrpos" aria-hidden="true">${esc(X(`${pos + 1} of ${list.length}`, `${pos + 1} de ${list.length}`))}</span><button class="ghost" data-yrclose aria-label="${esc(X("Close", "Cerrar"))}">×</button></div>
        <section class="yrcard y-${c.id}${dir ? (dir > 0 ? " fwd" : " bwd") : ""}" tabindex="-1" aria-roledescription="${esc(X("card", "tarjeta"))}" aria-label="${esc(X(`${pos + 1} of ${list.length}`, `${pos + 1} de ${list.length}`))}"><div class="yrbody">${c.html}</div></section>
        <div class="rnav"><button class="ghost" data-yrprev${pos ? "" : " disabled"}>‹ ${esc(X("Back", "Atrás"))}</button>${last ? `<button class="qnext" data-yrclose>${esc(X("Done", "Listo"))}</button>` : `<button class="qnext" data-yrnext>${esc(X("Next", "Siguiente"))} ›</button>`}</div>`;
      const q = el.querySelector("[data-yrverse]");
      if (q) verse.then((t) => { if (q.isConnected) { if (t) q.textContent = `“${t}”`; else q.remove(); } });
      (el.querySelector("[data-yrnext]") || el.querySelector("[data-yrshare]"))?.focus({ preventScroll: true });
      // what the card says, read out by a screen reader as it comes in
      const say = el.querySelector("[data-yrsay]"), text = () => `${X(`${pos + 1} of ${list.length}`, `${pos + 1} de ${list.length}`)}. ${el.querySelector(".yrbody")?.innerText.replace(/\s+/g, " ").trim() || ""}`;
      say.textContent = text();
      if (last && !finished) { finished = true; count("recap/finished"); }
    }
    const step = (k) => { const n = pos + k; if (n < 0 || n >= list.length) return; pos = n; draw(k); };
    function close() {
      ac.abort(); el.remove(); document.documentElement.classList.remove("yrf-on"); open = null;
      back?.focus?.({ preventScroll: true });
    }
    open.close = close;
    el.addEventListener("click", (e) => {
      const on = (s) => e.target.closest(s);
      if (on("[data-yrclose]")) return close();
      if (on("[data-yrnext]")) return step(1);
      if (on("[data-yrprev]")) return step(-1);
      const sh = on("[data-yrshare]");
      if (sh) return shareImage(sh.dataset.yrshare, d, p);
      // as in Stories: a tap on the card goes on, a tap near its left edge goes back
      const card = on(".yrcard");
      if (!card || on("button, a, input") || Date.now() - swiped < 400 || String(window.getSelection?.() || "")) return;
      const b = card.getBoundingClientRect();
      step(e.clientX - b.left < b.width * 0.28 ? -1 : 1);
    }, { signal: ac.signal });
    el.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true, signal: ac.signal });
    el.addEventListener("touchend", (e) => {
      if (sx == null) return;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = Date.now(); step(dx < 0 ? 1 : -1); }
    }, { passive: true, signal: ac.signal });
    document.addEventListener("keydown", (e) => {
      if (document.querySelector(".shx")) return; // the share preview above has its own keys
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); step(1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); step(-1); }
      else if (e.key === "Tab") { // focus stays inside the story
        const f = [...el.querySelectorAll("button:not([disabled])")], i = f.indexOf(document.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
      }
    }, { signal: ac.signal });
    window.addEventListener("hashchange", close, { signal: ac.signal }); // the phone's Back button, or a link
    draw();
  }

  /* ---------- the pictures: the blessing, and the year in a few numbers (Story 9:16 and square) ---------- */
  function wrapLines(g, text, max) {
    const words = String(text).split(/\s+/).filter(Boolean), out = [];
    let line = "";
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (!line || g.measureText(t).width <= max) line = t; else { out.push(line); line = w; } }
    if (line) out.push(line);
    return out;
  }
  function fit(g, text, font, size, min, max, lines) {
    for (let s = size; s >= min; s -= 2) { g.font = font(s); const l = wrapLines(g, text, max); if (l.length <= lines) return { s, l }; }
    g.font = font(min); return { s: min, l: wrapLines(g, text, max).slice(0, lines) };
  }
  function ornamentLine(g, cx, y, w, color) {
    g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx - w / 2, y); g.lineTo(cx - 16, y); g.moveTo(cx + 16, y); g.lineTo(cx + w / 2, y); g.stroke();
    g.beginPath(); g.moveTo(cx, y - 8); g.lineTo(cx + 8, y); g.lineTo(cx, y + 8); g.lineTo(cx - 8, y); g.closePath(); g.fill(); g.restore();
  }
  // the top of the picture: a dawn over the hills, the sun rising
  function dawnScene(g, W, h, P) {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#1c3270"); sky.addColorStop(0.55, "#4b5d9a"); sky.addColorStop(0.85, "#d9a75a"); sky.addColorStop(1, "#f1d08a");
    g.fillStyle = sky; g.fillRect(0, 0, W, h);
    const cx = W / 2, cy = h * 0.9, r = h * 0.2;
    g.save(); g.strokeStyle = "rgba(255,240,200,.55)"; g.lineWidth = 5; g.lineCap = "round";
    for (let i = 0; i < 11; i++) { const a = Math.PI + (Math.PI * (i + 0.5)) / 11; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 1.3); g.lineTo(cx + Math.cos(a) * r * 2.1, cy + Math.sin(a) * r * 2.1); g.stroke(); }
    g.restore();
    const sun = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    sun.addColorStop(0, "#fff6d8"); sun.addColorStop(1, "#f2c46a");
    g.fillStyle = sun; g.beginPath(); g.arc(cx, cy, r, Math.PI, 0); g.fill();
    // hills
    g.fillStyle = "#3a5a43"; g.beginPath(); g.moveTo(0, h * 0.86); g.bezierCurveTo(W * 0.25, h * 0.74, W * 0.4, h * 0.95, W * 0.62, h * 0.86); g.bezierCurveTo(W * 0.8, h * 0.79, W * 0.9, h * 0.83, W, h * 0.8); g.lineTo(W, h); g.lineTo(0, h); g.fill();
    g.fillStyle = "#2c4734"; g.beginPath(); g.moveTo(0, h * 0.95); g.bezierCurveTo(W * 0.3, h * 0.86, W * 0.6, h * 1.0, W, h * 0.9); g.lineTo(W, h); g.lineTo(0, h); g.fill();
    // a few stars still in the sky
    [[0.12, 0.12, 3], [0.27, 0.22, 2.2], [0.78, 0.1, 2.8], [0.9, 0.25, 2], [0.6, 0.06, 2]].forEach(([x, y, s]) => { g.fillStyle = "rgba(255,248,224,.85)"; g.beginPath(); g.arc(W * x, h * y, s, 0, 7); g.fill(); });
    g.fillStyle = P.goldb; g.fillRect(0, h, W, 6);
  }
  async function drawImage(kind, d, p, fmt) {
    const SH = window.BPM_SHARE;
    try { await document.fonts.ready; await Promise.all([`700 80px "Alegreya SC"`, `italic 400 40px "Alegreya"`, `400 40px "Alegreya"`, `500 40px "Alegreya Sans"`, `700 40px "Alegreya Sans"`].map((f) => document.fonts.load(f))); } catch { /* fallback serif */ }
    const P = SH.palette("white"), sq = fmt === "square", W = 1080, H = sq ? 1080 : 1920, es = window.I18N?.lang === "es";
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"), cx = W / 2, maxW = W - (sq ? 150 : 180);
    g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
    const artH = sq ? 300 : 620;
    dawnScene(g, W, artH, P);
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    const parts = [];
    const text = (t, font, size, min, lines, color, lh = 1.2, gap = 0) => { const f = fit(g, t, font, size, min, maxW, lines); parts.push({ gap, h: f.l.length * f.s * lh, draw: (y) => { g.font = font(f.s); g.fillStyle = color; f.l.forEach((l, i) => g.fillText(l, cx, y + f.s * 0.88 + i * f.s * lh)); } }); };
    const eyebrow = (t, gap = 0) => { g.font = `700 ${sq ? 28 : 34}px "Alegreya Sans", sans-serif`; parts.push({ gap, h: sq ? 34 : 42, draw: (y) => { g.font = `700 ${sq ? 28 : 34}px "Alegreya Sans", sans-serif`; try { g.letterSpacing = "4px"; } catch { /* older browsers */ } g.fillStyle = P.gold; g.fillText(t.toLocaleUpperCase(loc()), cx, y + (sq ? 28 : 34)); try { g.letterSpacing = "0px"; } catch { /* older browsers */ } } }); };
    const ref = C().refLabel(VERSE);
    if (kind === "bless") {
      const vt = await verseText();
      eyebrow(p.season ? X(`A blessing for ${p.y + 1}`, `Una bendición para ${p.y + 1}`) : X("A blessing", "Una bendición"));
      parts.push({ gap: sq ? 20 : 36, h: 16, draw: (y) => ornamentLine(g, cx, y + 8, sq ? 220 : 300, P.goldb) });
      if (vt) {
        text(`“${vt}”`, (s) => `italic 400 ${s}px "Alegreya", Georgia, serif`, sq ? 50 : 66, 30, sq ? 5 : 7, P.ink, 1.3, sq ? 22 : 40);
        text(`— ${ref}`, (s) => `500 ${s}px "Alegreya Sans", sans-serif`, sq ? 30 : 38, 24, 1, P.muted, 1.2, sq ? 10 : 18);
      } else {
        // Spanish: our own words and the reference, never a machine translation of Scripture
        text(X("May God bless your year.", "Que Dios bendiga tu año."), (s) => `700 ${s}px "Alegreya SC", "Alegreya", Georgia, serif`, sq ? 64 : 84, 40, 3, P.ink, 1.08, sq ? 22 : 40);
        text(X(`A blessing from ${ref}`, `cf. ${ref}`), (s) => `500 ${s}px "Alegreya Sans", sans-serif`, sq ? 30 : 38, 24, 1, P.muted, 1.2, sq ? 10 : 18);
      }
      if (!sq || !vt) text(X("May he walk with you every day of the year ahead.", "Que te acompañe y te dé su paz cada día del nuevo año."), (s) => `400 ${s}px "Alegreya", Georgia, serif`, sq ? 36 : 46, 28, 3, P.ink, 1.3, sq ? 22 : 40);
    } else {
      eyebrow(X(`My year in faith · ${p.y}`, `Mi año en la fe · ${p.y}`));
      text(X(`${num(d.days)} ${d.days === 1 ? "day" : "days"} with God`, `${num(d.days)} ${d.days === 1 ? "día" : "días"} con Dios`), (s) => `700 ${s}px "Alegreya SC", "Alegreya", Georgia, serif`, sq ? 86 : 112, 48, 2, P.ink, 1.05, sq ? 14 : 26);
      const rows = [
        d.prayDays && X(`${num(d.prayDays)} ${d.prayDays === 1 ? "day" : "days"} of guided prayer`, `${num(d.prayDays)} ${d.prayDays === 1 ? "día" : "días"} de oración guiada`),
        d.gospel && X(`${num(d.gospel)} ${d.gospel === 1 ? "day" : "days"} with the Gospel`, `${num(d.gospel)} ${d.gospel === 1 ? "día" : "días"} con el Evangelio`),
        d.saints.length && X(`${num(d.saints.length)} ${d.saints.length === 1 ? "saint" : "saints"} met`, `${num(d.saints.length)} ${d.saints.length === 1 ? "santo conocido" : "santos conocidos"}`),
        d.jesse.length && X(`${num(d.jesse.length)} Jesse Tree ${d.jesse.length === 1 ? "ornament" : "ornaments"}`, `${num(d.jesse.length)} ${d.jesse.length === 1 ? "adorno" : "adornos"} del Árbol de Jesé`),
        d.played && X(`${num(d.played)} Bible ${d.played === 1 ? "puzzle" : "puzzles"}`, `${num(d.played)} ${d.played === 1 ? "juego bíblico" : "juegos bíblicos"}`),
      ].filter(Boolean).slice(0, sq ? 3 : 5);
      parts.push({ gap: sq ? 18 : 34, h: 16, draw: (y) => ornamentLine(g, cx, y + 8, sq ? 220 : 300, P.goldb) });
      rows.forEach((r, i) => text(r, (s) => `500 ${s}px "Alegreya Sans", sans-serif`, sq ? 40 : 50, 28, 1, P.ink, 1.2, i ? (sq ? 10 : 20) : (sq ? 18 : 34)));
      text(es ? `Una bendición: ${ref}` : `“The LORD bless you, and keep you.” ${C().refLabel("num 6:24")}`, (s) => `italic 400 ${s}px "Alegreya", Georgia, serif`, sq ? 32 : 40, 24, 2, P.muted, 1.25, sq ? 22 : 44);
    }
    const total = parts.reduce((a, q, i) => a + q.h + (i ? q.gap || 0 : 0), 0);
    const footH = sq ? 120 : 330, top = artH + 6, room = H - footH - top;
    let y = top + Math.max(sq ? 26 : 50, (room - total) / 2);
    parts.forEach((q, i) => { if (i) y += q.gap || 0; q.draw(y); y += q.h; });
    const host = (window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/").replace(/^https?:\/\//, "").replace(/\/$/, "");
    g.font = `700 ${sq ? 36 : 48}px "Alegreya SC", "Alegreya", Georgia, serif`; g.fillStyle = P.gold; g.fillText("The Daily Catholic", cx, H - (sq ? 66 : 270));
    g.font = `500 ${sq ? 26 : 34}px "Alegreya Sans", sans-serif`; g.fillStyle = P.muted; g.fillText(host, cx, H - (sq ? 30 : 222));
    return new Promise((res) => { try { cv.toBlob(res, "image/png"); } catch { res(null); } });
  }
  function shareImage(kind, d, p) {
    const S = window.BPM_SHARE;
    if (!S) return;
    S.preview((fmt) => drawImage(kind, d, p, fmt), kind === "bless"
      ? { title: X("Share this blessing", "Compartir esta bendición"), name: "daily-catholic-blessing", label: X("A blessing for the new year: Numbers 6:24-26", "Una bendición para el año nuevo: Números 6, 24-26") }
      : { title: X("Share my year", "Compartir mi año"), name: "daily-catholic-yearinfaith", label: X(`My year in faith ${p.y}: ${d.days} days with God`, `Mi año en la fe ${p.y}: ${d.days} días con Dios`) });
  }

  /* ---------- where it is offered: a small card on Today in the season, a row on Me ---------- */
  function todayCard(now = new Date()) {
    const p = period(now);
    if (!p.season || obj(ls(KEY, null)).hide === p.y) return "";
    // on Today only for someone with a week or more of days this year (a newcomer would open an empty year; Me keeps its row)
    let n = 0;
    try { const st = H()._state(); n = Object.keys(st.days).filter((k) => k.startsWith(`${p.y}-`) && st.days[k]?.length).length; } catch { /* nothing saved */ }
    if (n < 7) return "";
    return `<section class="tcard yrtoday" aria-label="${esc(X(`Your Year in Faith ${p.y}`, `Tu año en la fe ${p.y}`))}">
      <button class="yrgo" data-recap="today"><span class="yric sm">${dawn(44)}</span><span><b>${esc(X(`Your Year in Faith ${p.y}`, `Tu año en la fe ${p.y}`))}</b><span class="s">${esc(X("A look back at your days with God, made just for you", "Una mirada a tus días con Dios, hecha solo para ti"))}</span></span><span class="chev" aria-hidden="true">›</span></button>
      <button class="yrx" data-recapx aria-label="${esc(X("Hide this card", "Ocultar esta tarjeta"))}">×</button></section>`;
  }
  function meRow(now = new Date()) {
    const p = period(now);
    if (!p.season) { // outside the season, only once there is something from this year to look back on
      let any = false;
      try { const st = H()._state(); any = Object.keys(st.days).some((k) => k.startsWith(`${p.y}-`) && st.days[k].length); } catch { /* nothing saved */ }
      if (!any) return "";
    }
    return `<button class="rowlink yrme${p.season ? " on" : ""}" data-recap="me"><span class="ricon">${dawn(30)}</span><span><b>${esc(p.season ? X(`Your Year in Faith ${p.y}`, `Tu año en la fe ${p.y}`) : X("Your year so far", "Tu año hasta ahora"))}</b><span class="s">${esc(X("A look back, on this device only", "Una mirada atrás, solo en este dispositivo"))}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
  }
  document.addEventListener("click", (e) => {
    const x = e.target.closest?.("[data-recapx]");
    if (x) {
      const p = period();
      try { C().store.set(KEY, { ...obj(ls(KEY, null)), hide: p.y }); } catch { /* storage unavailable */ }
      const card = x.closest(".yrtoday"), nextEl = card?.nextElementSibling;
      card?.remove(); count("recap/hidden");
      nextEl?.querySelector?.("button, a")?.focus?.({ preventScroll: true });
      return;
    }
    const b = e.target.closest?.("[data-recap]");
    if (b) { e.preventDefault(); show(b.dataset.recap || "me"); }
  });

  window.BPM_RECAP = { period, todayCard, meRow, open: show, close: () => open?.close?.(), _gather: (when) => loadNames().then(() => gather(period(when))), _draw: drawImage };
})();
