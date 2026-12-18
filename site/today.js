/* Today (liturgical day, the Start today steps, readings and who's in them, saints, person of the day),
   the first-visit welcome, daily reminders, Journeys (guided reading plans) and the corrections inbox. */
(() => {
  "use strict";
  const C = () => window.BPM;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const COLOURS = { green: "#3c7a4a", violet: "#6b3fa0", white: "#d9cfa8", red: "#b3282d", rose: "#d97aa6", black: "#222" };
  const SEASON = { ordinary: "Ordinary Time", advent: "Advent", christmas: "Christmas", lent: "Lent", triduum: "Easter Triduum", easter: "Easter" };
  const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  let CAL = null, READ = null, JOURNEYS = null, SAINTS = null, JES = null, BYDATE = null;
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  // Spanish overlay for journeys (titles, blurbs, step titles and reflections)
  const jx = (j) => { const o = window.I18N?.lang === "es" && JES?.[j.id]; return o ? { ...j, title: o.title || j.title, blurb: o.blurb || j.blurb, pace: o.pace || j.pace, steps: j.steps.map((s, i) => ({ ...s, ...(o.steps?.[i] || {}) })) } : j; };
  // the plans and their Spanish overlay are fetched once and shared (Today draws twice while the names index loads);
  // a failed fetch is forgotten so the next visit tries again
  let jP = null, jesP = null;
  async function loadJourneys() {
    jP ??= C().getJSON("data/journeys.json").catch((e) => { jP = null; throw e; });
    JOURNEYS ??= await jP;
    if (window.I18N?.lang === "es") JES ??= await (jesP ??= C().getJSON("data/journeys_es.json").catch(() => { jesP = null; return null; }));
    return JOURNEYS;
  }
  // "Start the year with Scripture": from December 26 to January 31 the new-year plans are offered on Today and lead
  // the list of plans. Returns the year being started (December counts toward the next one), or null outside the window.
  const nyYear = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 26 ? d.getFullYear() + 1 : d.getMonth() === 0 ? d.getFullYear() : null);
  const isNY = (j) => j.season === "newyear";
  // starting a plan: an empty list of steps done makes it the plan in progress (step 1 first, whatever the date)
  function startPlan(id) {
    const ctx = C(), prog = ctx.store.get("bpm.journeys", {});
    if (prog[id]) return;
    prog[id] = [];
    ctx.store.set("bpm.journeys", prog);
    try { window.BPM_COUNT?.event(`plan/${id}/started`); } catch { /* counting is optional */ }
  }

  /* feasts: "October 18" / "June 29 (Sts Peter and Paul); February 22 (...)" → people by month-day */
  function feastIndex() {
    const idx = {};
    for (const p of C().PEOPLE) {
      if (!p.feast) continue;
      const re = new RegExp(`(${MONTHS.join("|")})\\s+(\\d{1,2})|(\\d{1,2})\\s+(${MONTHS.join("|")})`, "gi");
      for (const m of p.feast.matchAll(re)) {
        const mon = MONTHS.indexOf((m[1] || m[4]).toLowerCase()) + 1, day = +(m[2] || m[3]);
        const k = `${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        (idx[k] ??= []).includes(p.id) || idx[k].push(p.id);
      }
    }
    return idx;
  }

  function peopleInRange(r) {
    const M = C().MENTIONS(), out = new Map();
    if (!M || !r) return [];
    for (const [id, books] of Object.entries(M)) {
      const s = books[r.b]; if (!s) continue;
      for (const cv of s.split(" ")) {
        const [c, v] = cv.split(":").map(Number);
        if (C().inRef(r, c, v)) out.set(id, (out.get(id) || 0) + 1);
      }
    }
    return [...out.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }

  const H = () => window.BPM_HABIT;
  const SITE = () => window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/";
  // Scripture here is in English until a Spanish Catholic Bible can be used: in Spanish the official readings on the
  // US bishops' site are the main thing to read, and the English text waits behind "Ver en inglés"
  const esES = () => window.I18N?.lang === "es";
  const ES_NOTE = "El texto bíblico aquí está en inglés por ahora; lee las lecturas oficiales en español en el sitio de los obispos de EE. UU.";
  const enOnly = (html) => (esES() ? `<details class="enpass"><summary>Ver en inglés</summary>${html}</details>` : html);
  // the official text of a day's readings on the US bishops' site (the reading date as MMDDYY); the only outside link here
  const usccb = (dk) => `https://bible.usccb.org/${X("bible/readings", "es/bible/lecturas")}/${dk.slice(5, 7)}${dk.slice(8)}${dk.slice(2, 4)}.cfm`;
  const patronOf = (s) => window.I18N.L(s).patron || s.patron;
  // only people count as "saints met"; feasts of the Lord and other celebrations have cards too but are not collected
  const isSaint = (s) => !s.kind || s.kind === "saint" || s.kind === "mary";
  // a solemnity or feast of the Lord or of Our Lady (season.js) is "Today's feast", and is not collected as a saint met
  const feastLbl = (id, s) => window.BPM_SEASON?.label(id, s?.kind) || null;
  const collectable = (id, s) => isSaint(s) && !window.BPM_SEASON?.isFeastId(id, s?.kind);
  // a day of the season rather than a person (December 17 to 24, the Christmas Octave) and the Christmas Vigil: their own
  // label, and the wreath in place of a portrait
  const seasonDay = (id, s) => id === "nativity_vigil" || (s?.kind === "other" && /^(advent|christmas)_/.test(id || ""));
  const dayLbl = (id, s) => (!seasonDay(id, s) ? null : id === "nativity_vigil" ? X("Christmas Eve", "Nochebuena")
    : /^advent_/.test(id) ? X("Today in Advent", "Hoy en Adviento") : X("Today in the Christmas Octave", "Hoy en la Octava de Navidad"));
  const saintLbl = (id, s) => dayLbl(id, s) || feastLbl(id, s) || window.I18N.T("saintOfDay");
  // drawn icons, one stroke weight, used for the four steps and the rows on Today
  const ICON = {
    word: '<path d="M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2z"/><path d="M12 6.5v13"/>',
    witness: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20.5c1-3.8 3.8-5.8 7-5.8s6 2 7 5.8"/><path d="M8.2 4.2a6 2 0 0 1 7.6 0" />',
    play: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>',
    amen: '<path d="M12 3c1.6 2 2.6 3.4 2.6 5a2.6 2.6 0 0 1-5.2 0c0-1.6 1-3 2.6-5z"/><path d="M9 12.5h6v8.5H9z"/><path d="M6 21h12"/>',
    person: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-3.6 3.6-5.6 7-5.6s6 2 7 5.6"/>',
    path: '<path d="M5 20c3-1 4-4 7-6s6-2 7-7"/><circle cx="19" cy="7" r="1.6"/><circle cx="5" cy="20" r="1.6"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    star: '<path d="M12 3.5l2.4 5.1 5.6.6-4.2 3.8 1.2 5.5L12 15.7l-5 2.8 1.2-5.5L4 9.2l5.6-.6z"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
  const GCOL = { loaves: "var(--gold-bright)", links: "#3c7a4a", pilgrim: "#7a4fae", threads: "var(--lapis)", tap: "#b0552b", crossword: "#1f7a80", picture: "#8a5a2b", acrostic: "#5d5546", quiz: "#5d5546" };
  // the three lead games, in the plan's order; whatever the games file calls them, never Hidden Name or the Quiz
  const leadGames = (G) => { const ids = G.LEAD_IDS || ["loaves", "links", "pilgrim"]; return ids.map((id) => G.GAMES.find((g) => g.id === id)).filter(Boolean); };
  const firstSentence = (t) => { const m = /^(.{30,150}?[.!?])(\s|$)/.exec(String(t || "")); return m ? m[1] : String(t || "").slice(0, 130).replace(/\s\S*$/, "") + "…"; };
  const A = () => window.BPM_ART;

  // the saints' write-ups are a large file (about 130 KB compressed): Today is first drawn from their titles alone
  // (data/saints_titles.json, made by the build), and the full file follows. SFULL: the write-ups are here.
  let saintsP = null, SFULL = false;
  const saintsFull = () => (saintsP ??= C().getJSON("data/saints.json").then((d) => { SAINTS = d; SFULL = true; }, () => { saintsP = null; SAINTS ||= {}; }));
  const saintsFirst = () => (SAINTS ? null : C().getJSON("data/saints_titles.json").then((d) => { SAINTS ||= d; }, () => saintsFull()));
  const LATE = {};
  function later(k, p, root) {
    if (LATE[k]) return;
    LATE[k] = true;
    p.then(() => { LATE[k] = false; if (root.isConnected && !root.hidden && !root.querySelector("details[open]")) renderToday(root, true); }, () => { LATE[k] = false; });
  }
  // refresh: drawn again because more data arrived (the names index, the people), not because the page was opened
  async function renderToday(root, refresh = false) {
    const ctx = C(), T = (k) => window.I18N.T(k), L = (o) => window.I18N.L(o), loc = window.I18N.locale();
    if (!root.querySelector(".today")) root.innerHTML = `<div class="today"><div class="skel"><i class="tall"></i><i></i><i></i></div></div>`;
    try {
      [CAL, READ] = await Promise.all([CAL || ctx.getJSON("data/calendar.json"), READ || ctx.getJSON("data/readings.json").catch(() => ({})),
        saintsFirst(), A()?.ready(), window.BPM_SEASON?.ready(), ctx.booksReady?.()]);
    } catch { CAL = CAL || {}; READ = READ || {}; }
    SAINTS ||= {};
    // The Bible text is the largest download (about 4.7 MB): Today never waits for it, and only fetches it when a reading
    // is opened (or the Gospel step needs it). Who is named in the readings needs only the small index of names.
    const ready = !!ctx.MENTIONS(), textReady = ctx.textReady();
    const fillPassages = () => root.querySelectorAll(".passage p[data-ref]").forEach((el) => { const r = ctx.parseRef(el.dataset.ref); if (r) el.innerHTML = ctx.verses(r).map((v) => `<sup>${v.v}</sup>${ctx.esc(v.t)}`).join(" "); });
    // what arrives after the first drawing (the names index, the saints' write-ups, the people of the Bible) draws the page
    // again, once per file, unless the reader has a reading open
    if (!ready) later("mentions", ctx.loadMentions(), root);
    if (!SFULL) later("saints", saintsFull().then(() => { if (!SFULL) throw 0; }), root);
    if (ctx.peopleReady && !ctx.peopleReady()) later("people", ctx.loadPeople(), root);
    const now = new Date(), dk = dayKey(now), day = CAL[dk], SI = window.BPM_SEASON?.info(now) || null;
    const fi = feastIndex();
    const saints = fi[dk.slice(5)] || [];
    // today's own readings (Sunday/feast key, else weekday key); fall back to the coming Sunday
    const todayKeyR = day && (day[5] || day[6]);
    let rdate = todayKeyR && READ[todayKeyR] ? dk : null;
    if (!rdate) for (let i = 1; i < 8; i++) { const d = new Date(now); d.setDate(d.getDate() + i); const k = dayKey(d); if (CAL[k]?.[5] && READ[CAL[k][5]]) { rdate = k; break; } }
    const rday = rdate && CAL[rdate], rd = rday && READ[rday[5] || rday[6]];
    const P = ctx.P;
    const cel = day?.[4] || [];
    const main = cel[0];
    // on a feast of Our Lady, Mary; on a feast of the Lord, the person it is about; otherwise one by the date
    // (null until the people file has arrived)
    const potdOf = () => {
      const notable = ctx.PEOPLE.filter((p) => (p._en?.summary ?? p.summary).length > 120 && p.mentions >= 10);
      const feastWho = window.BPM_SEASON?.personFor(SI, main?.[3] && SAINTS[main[3]], ctx.P);
      return (feastWho && ctx.P[feastWho]) || notable[Math.floor((Date.parse(dk) / 864e5) * 7919) % notable.length] || null;
    };
    const potd = potdOf();
    const litc = SI?.color === "rose" ? "rose" : main?.[1]; // rose on Gaudete and Laetare Sundays
    const G = window.BPM_GAMES;
    // saint of the day: today's memorials/feasts with a write-up
    const sotd = cel.map((c) => c[3] && SAINTS[c[3]] ? { id: c[3], s: SAINTS[c[3]] } : null).filter(Boolean);
    // from 4 p.m. on Christmas Eve the day is the Vigil of Christmas, not the last Advent weekday
    if (SI?.look === "christmas" && dk.endsWith("12-24")) sotd.sort((a, b) => (b.id === "nativity_vigil") - (a.id === "nativity_vigil"));
    const dateStr = now.toLocaleDateString(loc, { weekday: "long", month: "long", day: "numeric" });
    const celTitle = (c, dayRow = null) => (c[3] && SAINTS[c[3]] ? L(SAINTS[c[3]]).title || c[0] : esTitle(c[0], dayRow) || c[0]);
    let also = null;
    const alsoReady = sotd.length ? Promise.resolve() : (BYDATE ? Promise.resolve(BYDATE) : ctx.getJSON("data/saints_by_date.json")).then((d) => { BYDATE = d; also = d?.[dk.slice(5)] || null; }).catch(() => {});
    const tmr = new Date(now); tmr.setDate(tmr.getDate() + 1);
    const tk = dayKey(tmr), trow = CAL[tk], tcel = trow?.[4] || [], tc = tcel.find((c) => c[3] && SAINTS[c[3]]) || tcel[0];
    const feat = G.featured(dk);
    const colour = COLOURS[litc] || "var(--gold)";
    const art = A()?.forDay(dk, day) || null;
    RIT = { dk, gospel: rd?.gospel || null, gospelDay: rdate, game: feat, get potd() { return potdOf(); }, colour, also: alsoReady, art,
      title: main ? celTitle(main, day) : T("today"), dateStr, season: day ? T("season." + day[0]) : "", litKey: litc || "green",
      saint: () => { const x = sotd.find(({ s }) => isSaint(s)) || sotd[0]; return x ? { ...x, s: SAINTS[x.id] || x.s } : also ? { id: also.id, s: also, also: true } : null; },
      teaser: `${X("Tomorrow", "Mañana")}: ${[tc && celTitle(tc, trow), G.featured(tk)?.name].filter(Boolean).join(" · ")}` };
    const colName = litc ? (T("colours." + litc) !== "colours." + litc ? T("colours." + litc) : litc) : "";
    const seasonLine = day ? `${esc(T("season." + day[0]))}${day[1] && day[0] !== "christmas" ? ` · ${esc(X("Week", "Semana"))} ${day[1]}` : ""}${colName ? ` · <span class="cname">${esc(colName[0].toUpperCase() + colName.slice(1))}</span>` : ""}` : "";
    const lead = leadGames(G), others = lead.filter((g) => g !== feat).slice(0, 2);
    const fplayed = feat && G.playedToday(feat.id);
    const readList = rd ? [["firstReading", rd.first], ["psalm", rd.psalm], ["secondReading", rd.second], ["gospel", rd.gospel], ...(rd.extra || []).map((x) => [x.label, x.ref])].filter(([, r]) => r) : [];
    const shortRef = (ref) => ctx.refLabel(ref).replace(esES() ? /, .*$/ : /:.*$/, "");
    const bsaints = saints.filter((id) => !sotd.some(({ s }) => (s.people || []).includes(id)));
    root.innerHTML = `<div class="today${window.BPM_EVENING?.isTonight() ? " tonight" : ""}"><div class="tcol">
      ${window.BPM_EVENING?.todayCard() || ""}
      <section class="hero" style="--lit:${colour}">
        ${art ? A().figure(art, { eager: true, about: true }) : ""}
        <div class="band"></div>
        <div class="htext">
          ${window.BPM_SEASON?.badge(SI) || ""}
          <span class="eyebrow">${esc(dateStr)}</span>
          <h1>${esc(main ? celTitle(main, day) : T("today"))}</h1>
          ${seasonLine ? `<p class="season"><i class="lcol" aria-hidden="true"></i>${seasonLine}</p>` : ""}
          ${cel.slice(1).length ? `<p class="also">${esc(T("alsoToday"))} ${cel.slice(1).map((c) => esc(celTitle(c))).join("; ")}</p>` : ""}
        </div>
        <div class="hflame">${H()?.flame() || ""}</div>
        ${window.BPM_SHARE ? `<button class="hshare" id="hshare" aria-label="${esc(X("Share today as a picture", "Compartir el día como imagen"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.500L12 3.500l4 4"/><path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg><span>${X("Share", "Compartir")}</span></button>` : ""}
      </section>
      ${window.BPM_SEASON?.banner(SI) || ""}
      <section class="start" id="start"></section>
      </div><div class="tcol">
      ${window.BPM_RECAP?.todayCard() || ""}
      ${window.BPM_LENT?.slot() || ""}
      ${window.BPM_NATIVITY?.slot() || ""}
      ${window.BPM_FAMILY?.todaySlot() || ""}
      ${feat ? `<section class="tcard" aria-label="${esc(X("Today's game", "El juego de hoy"))}">
        <span class="eyebrow">${X("Today's game", "El juego de hoy")}</span>
        <button class="featgame" data-go="${feat.id}" style="--gc:${GCOL[feat.id] || "var(--lapis)"}"><span class="gbadge">${G.icon(feat.id)}</span>
          <span><b>${esc(feat.name)}</b><span class="gd">${esc(feat.desc)}</span></span>
          <span class="playpill${fplayed ? " done" : ""}">${fplayed ? X("✓ Played", "✓ Jugado") : X("Play", "Jugar")}</span></button>
        ${others.length ? `<div class="gdots"><span class="lbl">${X("Also today", "También hoy")}</span>${others.map((g) => `<button class="gdot${G.playedToday(g.id) ? " done" : ""}" data-go="${g.id}" style="--gc:${GCOL[g.id] || "var(--lapis)"}"><span class="gbadge">${G.icon(g.id)}</span><span>${esc(g.name)}<small>${G.playedToday(g.id) ? esc(X("Played", "Jugado")) : esc(X("Ready", "Listo"))}</small></span></button>`).join("")}</div>` : ""}
      </section>` : ""}

      <section class="tcard" id="tsaint"${sotd.length ? "" : " hidden"}>${sotd.length ? saintLine(sotd.find(({ s }) => isSaint(s)) || sotd[0]) : ""}</section>

      ${rd ? `<details class="tcard readrow">
        <summary><span class="ricon">${svg("word")}</span><span class="rl"><b>${rdate === dk ? esc(T("todayReadings")) : `${esc(T("sundayReadings"))} · ${new Date(rdate + "T12:00").toLocaleDateString(loc, { month: "long", day: "numeric" })}`}</b><span>${readList.map(([, ref]) => esc(shortRef(ref))).join(" · ")}</span></span><span class="chev" aria-hidden="true">›</span></summary>
        <div class="rbody">
          <p class="qmeta">${esc(rd.title ? L(rd.title) : celTitle(rday[4][0], rday))}${rd.confidence && rd.confidence !== "high" ? ` · ${esc(T("unverified"))}` : ""}</p>
          ${rd.note ? `<p>${esc(L(rd.note))}</p>` : ""}
          ${esES() ? `<div class="esread"><p>${esc(ES_NOTE)}</p><a class="qnext usccb" data-esread href="${usccb(rdate)}" target="_blank" rel="noopener">${rdate === dk ? "Lecturas de hoy en español" : "Lecturas del domingo en español"} ↗</a></div>` : ""}
          <div class="readings">${readList.map(([lbl, ref]) => {
            const r = ctx.parseRef(ref), who = ready ? peopleInRange(r).filter((id) => P[id]).slice(0, 10) : [];
            return `<details class="reading" data-book="${esc(r?.b || "")}"${lbl === "gospel" && rdate === dk ? " data-gospel" : ""}><summary><span class="eyebrow">${esc(typeof lbl === "string" ? T(lbl) : L(lbl))}</span> <b>${esc(ctx.refLabel(ref))}</b>${who.length ? `<span class="who">${who.slice(0, 4).map((id) => esc(P[id].name)).join(", ")}${who.length > 4 ? "…" : ""}</span>` : ""}</summary>
              ${enOnly(`<div class="passage"><p data-ref="${esc(ref)}">${!textReady ? "…" : r ? ctx.verses(r).map((v) => `<sup>${v.v}</sup>${esc(v.t)}`).join(" ") : ""}</p><button class="ghost small" data-speak-ref="${esc(ref)}">${esc(T("listen"))}</button></div>`)}
              ${who.length ? `<div class="chips"><span class="qmeta">${esc(T("peopleInReading"))}</span>${who.map((id) => ctx.chip(id)).join("")}</div>` : ""}</details>`;
          }).join("")}</div>
          ${esES() ? "" : `<a class="ghost usccb" href="${usccb(rdate)}" target="_blank" rel="noopener">Official readings (USCCB) ↗</a>`}
          <p class="gfoot">${esc(T("readingsNote"))}</p>
        </div></details>` : ""}

      <section class="tcard nycard" id="nyplans" hidden></section>
      <section class="tcard moretoday">
        <h2>${X("More today", "Más para hoy")}</h2>
        ${window.BPM_WINTER?.todayRow(SI) || ""}
        ${potd ? `<button class="rowlink" data-id="${potd.id}"><span class="ricon">${svg("person")}</span><span><b>${esc(potd.name)}</b><span class="s">${esc(T("personOfDay"))} · ${esc(potd.role)}</span></span><span class="chev" aria-hidden="true">›</span></button>` : ""}
        ${bsaints.length ? `<div class="rowlink" role="group"><span class="ricon">${svg("star")}</span><span><b>${esc(T("biblicalSaints"))}</b><span class="chips" style="margin-top:6px">${bsaints.map((id) => ctx.chip(id)).join("")}</span></span><span></span></div>` : ""}
        ${window.BPM_JESSE?.todayRow(SI) || ""}
        <div id="jcont"></div>
        <div class="remindbox" id="remind"></div>
      </section>
      <section class="tsec" id="inbox" hidden></section>
    </div></div>`;
    arrange(root, dk);
    drawStart($("#start", root));
    window.BPM_LENT?.mount(root);
    window.BPM_NATIVITY?.mount(root);
    window.BPM_EVENING?.mount(root);
    window.BPM_FAMILY?.mount(root);
    $("#hshare", root)?.addEventListener("click", () => shareDay());
    if (!ctx.store.get("bpm.welcomed", false)) { if (!(refresh && document.querySelector(".welcomex"))) renderWelcome(); }
    else if (document.querySelector(".welcomex")) { document.querySelector(".welcomex").remove(); document.documentElement.classList.remove("welcome-on"); } // finished elsewhere (another tab)
    root.querySelector(".featgame, .gdot") && root.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => { if (navigator.vibrate) try { navigator.vibrate(8); } catch { /* no haptics */ } }));
    // a reading that is opened lights its book in Me; today's Gospel left open for ten seconds is a day with God
    root.querySelectorAll("details.reading").forEach((d) => d.addEventListener("toggle", () => {
      if (!d.open) return;
      if (!ctx.textReady()) ctx.loadBible().then(() => { if (root.isConnected) fillPassages(); }).catch(() => {});
      H()?.collect("books", d.dataset.book);
      if ("gospel" in d.dataset) setTimeout(() => { if (d.open && d.isConnected && !root.hidden && dayKey(new Date()) === dk) H()?.mark("gospel", dk); }, 10000);
    }));
    // in Spanish the official readings are the text to read: opening them counts as today's Gospel
    $("[data-esread]", root)?.addEventListener("click", () => { if (rdate === dk) H()?.mark("gospel", dk); });
    alsoReady.then(() => {
      const el = $("#tsaint", root);
      if (!el || !also || sotd.length) return;
      el.hidden = false;
      el.innerHTML = saintLine({ id: also.id, s: also, also: true });
    });
    renderReminder($("#remind", root));
    syncReminders().catch(() => {});
    if (resume) { resume = false; openRitual(); }
    try {
      const prog = ctx.store.get("bpm.journeys", {}), year = nyYear(now), el = $("#jcont", root);
      // no plan started and not the new-year season: the row needs no file
      if (!year && !JOURNEYS && !Object.keys(prog).length) { if (el) el.innerHTML = plansRow(); return renderInbox($("#inbox", root)); }
      await loadJourneys();
      const shown = year && drawNewYear($("#nyplans", root), year, prog);
      // the plan in progress (one already on the new-year card is not repeated here)
      const active = JOURNEYS.map(jx).find((j) => prog[j.id] && prog[j.id].length < j.steps.length && !(year && isNY(j)));
      if (el && active) {
        const n = prog[active.id].length;
        el.innerHTML = `<button class="rowlink" data-journey="${active.id}"><span class="ricon">${svg("path")}</span><span><b>${esc(active.steps[n].title)}</b><span class="s">${X("Continue your reading plan", "Continúa tu plan de lectura")} · ${esc(active.title)} · ${n + 1}/${active.steps.length}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
      } else if (el && !shown) el.innerHTML = plansRow(); // (the new-year card already leads to the plans)
    } catch { /* journeys not available yet */ }
    renderInbox($("#inbox", root));
  }
  const plansRow = () => `<a class="rowlink" href="#journeys"><span class="ricon">${svg("path")}</span><span><b>${X("Reading plans", "Planes de lectura")}</b><span class="s">${X("Short guided paths through Scripture, one step a day", "Caminos breves por la Escritura, un paso al día")}</span></span><span class="chev" aria-hidden="true">›</span></a>`;
  // the new-year card: each plan with one tap to start it (or continue it), then straight into the plan. Once one is
  // started, the card keeps to that plan and one line to the others.
  function drawNewYear(el, year, prog) {
    const all = JOURNEYS.filter(isNY).map(jx), mine = all.filter((j) => prog[j.id]), plans = mine.length ? mine : all;
    if (!el || !plans.length) return false;
    const early = new Date().getMonth() === 11;
    el.hidden = false;
    el.innerHTML = `<span class="eyebrow">${X("New Year", "Año Nuevo")} · ${year}</span>
      <h2>${X(`Start ${year} with Scripture`, `Empieza el ${year} con la Escritura`)}</h2>
      ${mine.length ? "" : `<p class="nylede">${early ? X("Begin now or on New Year's Day: every plan starts at step 1, and a missed day simply waits for you.", "Empieza ahora o el día de Año Nuevo: cada plan comienza en el paso 1, y si un día no puedes, te espera.")
        : X("A few minutes a day. There are no dates to keep: a missed day simply waits for you.", "Unos minutos al día. No hay fechas que cumplir: si un día no puedes, el plan te espera.")}</p>`}
      ${plans.map((j) => {
        const d = prog[j.id], n = d ? d.length : -1, fin = d && n >= j.steps.length;
        const pill = fin ? X("✓ Finished", "✓ Terminado") : d ? `${n + 1}/${j.steps.length}` : X("Start", "Empezar");
        return `<button class="rowlink nyplan" data-journey="${j.id}" data-nystart="${j.id}"><span class="ricon">${svg("path")}</span>
          <span><b>${esc(j.title)}</b><span class="s">${d && !fin ? `${X("Continue", "Continúa")} · ${esc(j.steps[n].title)}` : esc(j.pace || "")}</span></span>
          <span class="playpill${fin ? " done" : d ? " on" : ""}">${pill}</span></button>`;
      }).join("")}${mine.length && mine.length < all.length ? `<a class="nyall" href="#journeys">${X("The other plans", "Los otros planes")} ›</a>` : ""}`;
    el.querySelectorAll("[data-nystart]").forEach((b) => b.addEventListener("click", () => startPlan(b.dataset.nystart)));
    return true;
  }
  /* From Christmas Eve to mid-January the seasonal cards take turns near the top, so the one that matters on the day
     leads and Today stays a few cards long. Phone: one column, in order. Desktop: the cards that lead go under Start in
     the left column, so neither column runs on alone. (Moves the drawn sections; the template keeps its order.) */
  function arrange(root, dk) {
    const md = dk.slice(5), q = (x) => root.querySelector(x), [c1, c2] = root.querySelectorAll(".today > .tcol");
    const start = q("#start"), more = q(".moretoday"), nat = q(".natslot"), yr = q(".yrtoday"), ny = q("#nyplans"), game = q(".featgame")?.closest(".tcard"), read = q(".readrow");
    if (!c1 || !c2 || !start || !more) return;
    if (yr) { if (md >= "12-24" && md <= "12-26") yr.remove(); else more.before(yr); } // a look back: never above the day itself
    let left = false;
    if (md === "12-24" || md === "12-25") { // the Nativity leads, then Start (side by side on a wide screen)
      if (read) c2.prepend(read);
      if (nat) { start.before(nat); left = true; if (matchMedia("(min-width: 1000px)").matches) c2.prepend(start); }
    }
    else if (md >= "12-26") { if (nat) { start.after(nat); left = true; } if (ny) more.before(ny); } // Start, then the Nativity
    else if (md <= "01-06") { if (ny) { start.after(ny); left = true; } if (nat) c2.prepend(nat); } // the New Year plans, then the Nativity
    else if (md <= "01-31") { if (nat) { start.after(nat); left = true; } if (ny) (game || c2.firstElementChild)?.after(ny); }
    c1.classList.toggle("tflow", left); // a taller left column scrolls with the page
  }
  // the saint in one line: a portrait (or their initial in the day's colour), the name and one sentence; tap for the story
  function saintLine({ id, s, also: isAlso }) {
    const L = (o) => window.I18N.L(o), name = L(s).title || s.name;
    const SE = window.BPM_SEASON, i = SE?.info(), O = i?.oAntiphon != null && SE.data("oant")?.items?.[i.oAntiphon];
    return `<span class="eyebrow">${isAlso ? X("Also remembered today", "También recordamos hoy") : esc(saintLbl(id, s))}</span>
      <button class="saintline" data-saintsheet="${esc(id)}">${portrait(id, name, s)}
        <span><b>${esc(name)}</b><span class="one">${esc(firstSentence(L(s).bio))}</span><span class="more">${X("Read more", "Leer más")} ›</span></span></button>
      ${isAlso ? "" : window.BPM_WINTER?.saintRow(id) || ""}
      ${O ? `<button class="rowlink oantrow" data-seasondev="oant"><span class="ricon">${svg("star")}</span><span><b>${esc(O.latinTitle)} · ${esc(L(O.name))}</b><span class="s">${X("Tonight's O Antiphon, at evening prayer", "La antífona «Oh» de esta tarde, en las vísperas")}</span></span><span class="chev" aria-hidden="true">›</span></button>` : ""}`;
  }
  function portrait(id, name, s) {
    const a = A()?.portrait(id), SE = window.BPM_SEASON;
    if (!a && SE?.wreathSvg && (seasonDay(id, s) || (s?.kind === "lord" && SE.info().look === "christmas"))) { const i = SE.info(); return `<span class="portrait saintday" aria-hidden="true">${i.advent && i.look === "advent" ? SE.wreathSvg(i.advent.candles, false, 56) : SE.wreathSvg(4, true, 56)}</span>`; }
    const ini = String(name || "?").replace(/^(Saints?|Sts?\.?|San(ta|to)?|Santos|Blessed|Beato|Our Lady of|Nuestra Señora de)\s+/i, "").trim()[0] || "✦";
    return `<span class="portrait" aria-hidden="true">${a ? `<img src="${esc(a.src)}" alt="" loading="lazy">` : esc(ini)}</span>`;
  }
  async function openSaint(id) {
    if (!SFULL || !SAINTS?.[id]) { await saintsFull(); if (!SAINTS[id]) BYDATE ??= await C().getJSON("data/saints_by_date.json").catch(() => ({})); }
    const s = SAINTS?.[id] || (BYDATE && Object.values(BYDATE).find((x) => x?.id === id));
    if (!s) return;
    const L = (o) => window.I18N.L(o), a = A()?.portrait(id), ctx = C(), who = (s.people || []).filter((x) => ctx.P[x]);
    ctx.sheet(`<div class="sheet">${a ? `<div class="sheetart art">${A().img(a)}</div>` : ""}
      <span class="eyebrow">${esc(saintLbl(id, s))}${s.years ? ` · ${esc(s.years)}` : ""}</span><h2>${esc(L(s).title || s.name)}</h2>
      <p>${esc(L(s).bio)}</p>${L(s).quote ? `<blockquote class="say">${esc(L(s).quote)}</blockquote>` : ""}${patronOf(s) ? `<p class="qmeta">${esc(patronOf(s))}</p>` : ""}
      ${who.length ? `<div class="chips">${who.map((x) => ctx.chip(x)).join("")}</div>` : ""}
      ${a ? `<p class="gfoot">${esc(A().credit(a))}</p>` : ""}</div>`);
    if (collectable(id, s)) H()?.collect("saints", id);
    window.BPM_CARDS?.sheet(id); // a feast's holy card on its day; "Share card" for cards met (cards.js)
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-saintsheet]"); if (b) openSaint(b.dataset.saintsheet); });

  /* ---------- Start today: four short steps and a finish line ----------
     Word (today's Gospel), Witness (the saint), Play (the featured game), Amen (a closing prayer). One screen at a
     time over the page, a bar of four on top, tap or swipe to go on, Skip on every step, and then it is over:
     "Done for today". The steps taken are kept in the habit state, so the day can be picked up where it was left. */
  let RIT = null, ritualOpen = null, resume = false;
  // the closing prayer turns with the days: short, traditional, the same for everyone on a date
  const CLOSING = [
    { t: ["Glory be to the Father, and to the Son, and to the Holy Spirit, as it was in the beginning, is now, and ever shall be, world without end. Amen.", "Gloria al Padre, y al Hijo, y al Espíritu Santo. Como era en el principio, ahora y siempre, por los siglos de los siglos. Amén."] },
    { t: ["Lord, thank you for your Word today. Stay with me in all I do, and bring me back to you tomorrow. Amen.", "Señor, gracias por tu Palabra de hoy. Quédate conmigo en todo lo que haga y tráeme de nuevo a ti mañana. Amén."] },
    { t: ["Day by day, dear Lord, of thee three things I pray: to see thee more clearly, love thee more dearly, follow thee more nearly, day by day.", "Día tras día, querido Señor, tres cosas te pido: verte con más claridad, amarte con más ternura y seguirte más de cerca, día tras día."], by: ["Saint Richard of Chichester", "San Ricardo de Chichester"] },
    { t: ["Christ with me, Christ before me, Christ behind me, Christ in me, Christ beneath me, Christ above me. Amen.", "Cristo conmigo, Cristo delante de mí, Cristo detrás de mí, Cristo en mí, Cristo debajo de mí, Cristo sobre mí. Amén."], by: ["From the Breastplate of Saint Patrick", "De la Coraza de San Patricio"] },
    { t: ["Lord, make me an instrument of your peace: where there is hatred, let me sow love; where there is injury, pardon. Amen.", "Señor, hazme un instrumento de tu paz: donde haya odio, que yo ponga amor; donde haya ofensa, perdón. Amén."], by: ["Prayer of Saint Francis", "Oración de San Francisco"] },
    { t: ["Into your hands, Lord, I commend my spirit. Watch over me this day and keep me in your peace. Amen.", "En tus manos, Señor, encomiendo mi espíritu. Cuídame este día y guárdame en tu paz. Amén."], by: ["After Psalm 31", "Según el Salmo 31"] },
  ];
  // the great days have their own: Christmas (from the Vigil), and Mary, Mother of God with the oldest prayer to Our Lady
  const CLOSING_DAY = {
    christmas: { t: ["Lord Jesus, born for us in Bethlehem, be born again in our hearts today. Bring your peace to our home and to the whole world. Amen.", "Señor Jesús, nacido por nosotros en Belén, nace hoy de nuevo en nuestro corazón. Trae tu paz a nuestro hogar y al mundo entero. Amén."] },
    mother_of_god: { t: ["We fly to your protection, O holy Mother of God. Despise not our petitions in our necessities, but deliver us always from all dangers, O glorious and blessed Virgin. Amen.", "Bajo tu amparo nos acogemos, santa Madre de Dios; no desprecies las súplicas que te dirigimos en nuestras necesidades, antes bien, líbranos siempre de todo peligro, oh Virgen gloriosa y bendita. Amén."], by: ["Sub tuum praesidium, the oldest known prayer to Mary", "Sub tuum praesidium, la oración a María más antigua que se conoce"] },
  };
  function closingFor(dk) {
    const i = window.BPM_SEASON?.info(), md = dk.slice(5);
    if (md === "12-25" || (md === "12-24" && i?.look === "christmas")) return CLOSING_DAY.christmas;
    if (i?.celebrations?.some((c) => c.id === "mother_of_god")) return CLOSING_DAY.mother_of_god;
    let k = Math.floor(Date.parse(dk + "T12:00") / 864e5) % CLOSING.length;
    if (k === CLOSING.length - 1 && new Date().getHours() < 17) k = 0; // "Into your hands… I commend my spirit" is a night prayer
    return CLOSING[k];
  }
  const STEPS = ["word", "witness", "play", "amen"];
  function drawStart(el) {
    const h = H(), r = RIT;
    if (!el || !r || !h) return;
    const st = h.ritual(r.dk), began = st.pos > 0 || Object.keys(st.steps).length > 0, at = Math.min(st.pos, STEPS.length - 1) + 1;
    const NAME = { word: X("Gospel", "Evangelio"), witness: X("Saint", "Santo"), play: X("Game", "Juego"), amen: X("Prayer", "Oración") };
    const dots = `<ol class="steps4" aria-label="${X("Today's four steps", "Los cuatro pasos de hoy")}">${STEPS.map((k, i) => `<li class="${st.done || st.steps[k] === "done" ? "done" : !st.done && i === st.pos ? "next" : ""}"><span class="sic">${svg(k)}</span>${NAME[k]}</li>`).join("")}</ol>`;
    if (st.done) {
      const s = h.summary();
      el.innerHTML = `<div class="startcard done"><div class="dtop"><span class="dflame">${h.flameIcon}</span><span><span class="eyebrow">${X("Done for today", "Hecho por hoy")} ✓</span><b class="big">${X("Go in peace.", "Ve en paz.")}</b><span class="qmeta">${esc(h.flameText(s))}${h.graceLine && s.current ? ` · ${esc(h.graceLine(s))}` : ""}</span></span></div>
          <p class="teaser">${esc(r.teaser)}</p>
          <div class="gbtns"><button class="qnext" id="startshare">${X("Share today", "Compartir el día")}</button><button class="ghost" id="startbtn">${X("See today's steps again", "Ver de nuevo los pasos")}</button></div></div>`;
    } else {
      el.innerHTML = `<div class="startcard">${dots}<button class="qnext big" id="startbtn">${began ? X(`Continue · step ${at} of ${STEPS.length}`, `Continuar · paso ${at} de ${STEPS.length}`) : X("Start today", "Empezar hoy")}</button>
          <p class="sub">${X("About 3 minutes, then you're done for the day.", "Unos 3 minutos, y has terminado por hoy.")}</p>${h.graceNote?.() ? `<p class="grace-note">${h.graceIcon}${esc(h.graceNote())}</p>` : ""}</div>`;
    }
    $("#startbtn", el).onclick = () => openRitual();
    const sh = $("#startshare", el);
    if (sh) sh.onclick = (e) => shareDay(e.currentTarget);
  }
  // today as a picture for Stories or the feed: the painting, the day's colour, the feast, a line of the Gospel
  async function storyData() {
    const r = RIT, ctx = C(), L = (o) => window.I18N.L(o);
    if (!r) return null;
    let gospel = null;
    if (r.gospel && r.gospelDay === r.dk) {
      let text = "";
      // the Bible text is English only for now: in Spanish the reference is given, never a machine translation
      if (window.I18N.lang !== "es") { try { await ctx.loadBible(); const p = ctx.parseRef(r.gospel); text = p ? window.BPM_SHARE.gospelLine(ctx.verses(p)) : ""; } catch { /* the reference alone */ } }
      gospel = { ref: ctx.refLabel(r.gospel), text };
    }
    await Promise.race([r.also, new Promise((res) => setTimeout(res, 1500))]);
    const sa = r.saint(), name = sa && isSaint(sa.s) ? L(sa.s).title || sa.s.name : "";
    const same = (a, b) => String(a).toLowerCase().replace(/[^\p{L}]/gu, "") === String(b).toLowerCase().replace(/[^\p{L}]/gu, "");
    return { dk: r.dk, dateLine: r.dateStr, season: r.season, title: r.title, litKey: r.litKey, art: r.art, gospel, saint: name && !same(name, r.title) ? name : "", saintLabel: sa?.also ? X("Also remembered today", "También recordamos hoy") : X("Saint of the day", "Santo del día") };
  }
  function shareDay(btn) {
    const S = window.BPM_SHARE;
    if (S && RIT) {
      const data = storyData();
      return S.preview(async (fmt) => S.storyCard(await data, fmt), { title: X("Share today", "Compartir el día"), name: `daily-catholic-${RIT.dk}`, label: X(`Today: ${RIT.title}`, `Hoy: ${RIT.title}`) });
    }
    return shareDayCard(btn);
  }
  // the older picture (the four steps and the streak), where the story card cannot be drawn
  function shareDayCard(btn) {
    const r = RIT, h = H(), s = h.summary(), st = h.ritual(r.dk);
    const date = new Date(r.dk + "T12:00").toLocaleDateString(window.I18N.locale(), { weekday: "long", month: "long", day: "numeric" });
    return h.share(`The Daily Catholic · ${date}\n${X("Today's Gospel, saint, game and prayer: done.", "Evangelio, santo, juego y oración de hoy: hecho.")}${s.current ? `\n${h.flameText(s)}` : ""}\n${SITE()}`, btn,
      { title: X("Today with God", "Hoy con Dios"), sub: date, cells: [STEPS.map((x) => (st.steps[x] === "done" ? "on" : "off"))], big: X("Done for today", "Hecho por hoy"), foot: r.gospel ? C().refLabel(r.gospel) : "", art: r.art?.src });
  }
  async function openRitual() {
    if (ritualOpen || !RIT || !H()) return;
    const ctx = C(), h = H(), r = RIT, G = window.BPM_GAMES, T = (k) => window.I18N.T(k), L = (o) => window.I18N.L(o);
    ritualOpen = true; // (taken at once, so a double tap opens one)
    await Promise.race([Promise.all([r.also, saintsFull()]), new Promise((res) => setTimeout(res, SFULL ? 1500 : 4000))]); // the date's saint, if it is still on its way
    if (!r.saint() && !r.potd) await ctx.loadPeople?.().catch(() => {}); // no saint today: the person of the day stands in
    const steps = STEPS.filter((x) => x !== "word" || r.gospel), st = h.ritual(r.dk), saint = r.saint();
    let pos = st.done ? 0 : Math.min(st.pos, steps.length - 1), fin = false, timer = 0, swiped = 0;
    const el = document.createElement("div"), back = document.activeElement, ac = new AbortController();
    el.className = "ritual"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", X("Start today", "Empezar hoy"));
    el.style.setProperty("--lit", r.colour);
    document.body.append(el); document.documentElement.classList.add("ritual-on");
    ritualOpen = el;
    const save = () => h.setRitual({ pos, steps: st.steps, done: st.done, news: st.news }, r.dk);
    const NAME = { word: X("The Word", "La Palabra"), witness: X("A witness", "Un testigo"), play: X("Play", "Jugar"), amen: X("Amen", "Amén") };
    const vhtml = (ref) => { const p = ctx.parseRef(ref); return p && ctx.textReady() ? ctx.verses(p).map((v) => `<sup>${v.v}</sup>${esc(v.t)}`).join(" ") : "…"; };
    const body = {
      word: () => `${window.BPM_SEASON?.ritualNote() || ""}<span class="eyebrow">${r.gospelDay === r.dk ? X("Today's Gospel", "Evangelio de hoy") : X("This Sunday's Gospel", "Evangelio de este domingo")}</span><h2>${esc(ctx.refLabel(r.gospel))}</h2>
        ${esES() ? `<div class="esread"><p>${esc(ES_NOTE)}</p><a class="qnext usccb" data-esread href="${usccb(r.gospelDay)}" target="_blank" rel="noopener">${r.gospelDay === r.dk ? "Leer el Evangelio de hoy en español" : "Leer el Evangelio del domingo en español"} ↗</a></div>` : ""}
        ${enOnly(`<div class="passage"><p id="rverses">${vhtml(r.gospel)}</p></div>
        <div class="gbtns"><button class="ghost" data-speak-ref="${esc(r.gospel)}">${esc(T("listen"))}</button>${esES() ? "" : `<a class="ghost" href="${usccb(r.gospelDay)}" target="_blank" rel="noopener">Official readings (USCCB) ↗</a>`}</div>`)}`,
      witness: () => (saint ? `<span class="eyebrow">${saint.also ? X("Also remembered today", "También recordamos hoy") : esc(saintLbl(saint.id, saint.s))}</span><h2>${esc(L(saint.s).title || saint.s.name)}</h2>
          ${saint.s.years ? `<p class="qmeta">${esc(saint.s.years)}</p>` : ""}<p>${esc(L(saint.s).bio)}</p>${L(saint.s).quote ? `<blockquote>${esc(L(saint.s).quote)}</blockquote>` : ""}${patronOf(saint.s) ? `<p class="qmeta">${esc(patronOf(saint.s))}</p>` : ""}`
        : r.potd ? `<span class="eyebrow">${esc(T("personOfDay"))}</span><h2>${esc(r.potd.name)}</h2><p class="qmeta">${esc(r.potd.role)} · ${esc(ctx.eraName(r.potd.era))}</p><p>${esc(r.potd.summary)}</p>` : ""),
      play: () => `<span class="eyebrow">${X("Today's featured game", "El juego destacado de hoy")}</span><div class="rgame" style="--gc:${GCOL[r.game.id] || "var(--lapis)"}"><span class="gbadge">${G.icon(r.game.id)}</span><h2>${esc(r.game.name)}</h2><p>${esc(r.game.desc)}</p></div>
        ${G.playedToday(r.game.id) ? `<p class="rok">${X("✓ Played today", "✓ Jugado hoy")}</p>`
          : `<button class="qnext big" id="rplay">${X("Play now", "Jugar ahora")}</button><p class="qmeta">${X("You'll come back here when you finish. Or tap Next and leave the game for later.", "Volverás aquí al terminar. O toca Siguiente y deja el juego para después.")}</p>`}`,
      amen: () => { const pr = closingFor(r.dk); return `<span class="eyebrow">${X("A closing prayer", "Oración final")}</span>
        <blockquote class="rprayer">${X(...pr.t)}</blockquote>${pr.by ? `<p class="qmeta">${X(...pr.by)}</p>` : ""}
        <p class="qmeta">${X("Tap Amen to finish.", "Toca Amén para terminar.")}</p>`; },
    };
    // what today added to the collection, told once at the end
    const news = () => (st.news || []).map(([k, id]) => (k === "saint"
      ? `<p class="rnew">✦ ${X("New saint in your collection", "Nuevo santo en tu colección")}: <b>${esc(saint?.id === id ? L(saint.s).title || saint.s.name : id)}</b></p>`
      : `<p class="rnew">✦ ${X("New book heard", "Nuevo libro escuchado")}: <b>${esc(ctx.bookLabel(id))}</b> · ${X(`${h.count("books")} of ${ctx.BOOKS.length} books`, `${h.count("books")} de ${ctx.BOOKS.length} libros`)}</p>`)).join("");
    const doneHtml = () => { const s = h.summary(); return `<div class="rdone"><div class="rflame">${h.flameIcon}</div>
      <h2>${X("Done for today", "Hecho por hoy")}</h2><p class="rlead">${X("Go in peace.", "Ve en paz.")}</p>
      <div class="rnum" data-to="${s.current || s.total || 1}">${s.current || s.total || 1}</div><p><b>${esc(h.flameText(s))}</b></p><p class="qmeta">${X(`Best: ${h.nDays(s.best)} · In all: ${h.nDays(s.total)}`, `Mejor racha: ${h.nDays(s.best)} · En total: ${h.nDays(s.total)}`)}${h.graceLine ? ` · ${esc(h.graceLine(s))}` : ""}</p>
      ${news()}<p class="rteaser">${esc(r.teaser)}</p>
      <div class="gbtns"><button class="qnext" id="rshare">${X("Share today", "Compartir el día")}</button><button class="ghost" id="rdone">${X("Close", "Cerrar")}</button></div>
      <p class="gfoot">${X("That is everything for today. The rest of the app is here whenever you want more.", "Eso es todo por hoy. El resto de la app está aquí cuando quieras más.")}</p></div>`; };
    function draw() {
      clearTimeout(timer);
      try { window.speechSynthesis?.cancel(); } catch { /* no speech here */ }
      const id = steps[pos], last = pos === steps.length - 1;
      el.innerHTML = `<div class="rit">
        <div class="rbar" role="progressbar" aria-valuemin="0" aria-valuemax="${steps.length}" aria-valuenow="${fin ? steps.length : pos}" aria-label="${X("Today's steps", "Pasos de hoy")}">${steps.map((_, i) => `<i class="${fin || i < pos ? "on" : i === pos ? "cur" : ""}"></i>`).join("")}</div>
        <div class="rtop"><span class="eyebrow">${fin ? X("Today", "Hoy") : `${X("Step", "Paso")} ${pos + 1} ${X("of", "de")} ${steps.length} · ${NAME[id]}`}</span>${fin || last ? "" : `<button class="ghost" id="rskip">${X("Skip", "Saltar")}</button>`}<button class="ghost" id="rclose" aria-label="${X("Close", "Cerrar")}">×</button></div>
        <div class="rcard" id="rcard" tabindex="-1">${fin ? doneHtml() : `${stepArt(id)}<div class="rin">${body[id]()}</div>`}</div>
        ${fin ? "" : `<div class="rnav"><button class="ghost" id="rprev"${pos ? "" : " disabled"}>‹ ${X("Back", "Atrás")}</button><button class="qnext" id="rnext">${last ? X("Amen", "Amén") : X("Next", "Siguiente")} ›</button></div>`}</div>`;
      if (fin) { countUp($(".rnum", el)); try { navigator.vibrate?.([12, 60, 12]); } catch { /* no haptics */ } return $("#rshare", el).focus({ preventScroll: true }); }
      const got = (k, v) => { if (v && h.collect(k === "saint" ? "saints" : "books", v)) { (st.news ??= []).push([k, v]); save(); } };
      if (id === "word") {
        got("book", ctx.parseRef(r.gospel)?.b);
        if (r.gospelDay === r.dk) timer = setTimeout(() => h.mark("gospel", r.dk), 10000);
        $("[data-esread]", el)?.addEventListener("click", () => { if (r.gospelDay === r.dk) h.mark("gospel", r.dk); });
        // in Spanish the English text waits behind "Ver en inglés", and is only fetched if that is opened
        const fill = () => { if (!ctx.textReady()) ctx.loadBible().then(() => { const p = $("#rverses", el); if (p) p.innerHTML = vhtml(r.gospel); }).catch(() => {}); };
        if (esES()) $(".enpass", el)?.addEventListener("toggle", fill, { once: true }); else fill();
      }
      if (id === "witness" && saint && collectable(saint.id, saint.s)) got("saint", saint.id);
      if (id === "witness" && saint) window.BPM_CARDS?.witness($(".rin", el), saint, r.dk); // holy cards (cards.js)
      $("#rnext", el).focus({ preventScroll: true });
    }
    function stepArt(id) {
      const a = A(); if (!a) return "";
      const pick = id === "word" ? r.art : id === "witness" ? (saint && a.portrait(saint.id)) || a.step("witness") : a.step(id);
      return pick ? a.figure(pick, { cls: `rart${id === "witness" ? " tall" : ""}` }) : "";
    }
    function step(d, how) {
      if (fin) return;
      if (d > 0) {
        const id = steps[pos];
        st.steps[id] = how || (id === "play" && !G.playedToday(r.game.id) ? "skip" : "done");
        if (pos === steps.length - 1) { st.done = fin = true; save(); h.mark("flow", r.dk); return draw(); }
        pos++;
      } else if (pos) pos--; else return;
      save(); draw();
    }
    function close(refocus = true) {
      clearTimeout(timer); ac.abort();
      try { window.speechSynthesis?.cancel(); } catch { /* no speech here */ }
      el.remove(); document.documentElement.classList.remove("ritual-on"); ritualOpen = null;
      drawStart($("#start"));
      if (refocus) ($("#startbtn") || back)?.focus?.({ preventScroll: true });
    }
    el.addEventListener("click", (e) => {
      const on = (s) => e.target.closest(s);
      if (on("#rclose") || on("#rdone")) return close();
      if (on("#rskip")) return step(1, "skip");
      if (on("#rnext")) return step(1);
      if (on("#rprev")) return step(-1);
      if (on("#rshare")) return shareDay(on("#rshare"));
      if (on("#rplay")) { resume = true; close(false); location.hash = r.game.id; return; }
      // as in Stories: a tap on the card itself goes on, a tap near its left edge goes back
      const card = on(".rcard");
      if (!card || fin || on("button, a, input, summary") || Date.now() - swiped < 400 || String(window.getSelection?.() || "")) return;
      const b = card.getBoundingClientRect();
      step(e.clientX - b.left < b.width * 0.28 ? -1 : 1);
    });
    let sx = null, sy = 0;
    el.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    el.addEventListener("touchend", (e) => {
      if (sx == null) return;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = Date.now(); step(dx < 0 ? 1 : -1); }
    }, { passive: true });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight" && !e.target.closest?.("input")) step(1);
      else if (e.key === "ArrowLeft" && !e.target.closest?.("input")) step(-1);
    }, { signal: ac.signal });
    window.addEventListener("hashchange", () => close(false), { signal: ac.signal }); // the phone's Back button, or a link
    draw();
  }
  // after the featured game was opened from the steps, its result card offers the way back to them
  window.addEventListener("bpm:habit", (e) => {
    if (e.detail?.kind === "game" && resume) queueMicrotask(() => {
      const game = document.querySelector("#view-play:not([hidden]) .game");
      if (game && !game.querySelector(".rback")) game.insertAdjacentHTML("beforeend", `<a class="qnext rback" href="#today">${X("Back to today's steps", "Volver a los pasos de hoy")} ›</a>`);
    });
    if (e.detail?.kind !== "pray") drawStart($("#start"));
    syncReminders().catch(() => {});
  });

  function countUp(el) {
    if (!el) return;
    const to = +el.dataset.to || 0;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || to < 1) return;
    const from = Math.max(0, to - 1), t0 = performance.now();
    const tick = (t) => { const k = Math.min(1, (t - t0) / 700); el.textContent = String(Math.round(from + (to - from) * k)); if (k < 1) requestAnimationFrame(tick); };
    el.textContent = String(from); setTimeout(() => requestAnimationFrame(tick), 250);
  }
  /* ---------- first visit: three short screens, shown once ---------- */
  let wstep = 0;
  function renderWelcome() {
    const ctx = C(), T = (k) => window.I18N.T(k), LN = window.Capacitor?.Plugins?.LocalNotifications;
    const canRemind = !!LN || !window.claude?.use; // file downloads are blocked in the Claude preview
    const installed = matchMedia("(display-mode: standalone)").matches || !!window.Capacitor;
    document.querySelector(".welcomex")?.remove();
    const el = document.createElement("div"), back = document.activeElement;
    el.className = "welcomex"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", X("Welcome", "Bienvenida"));
    document.body.append(el); document.documentElement.classList.add("welcome-on");
    const end = (go) => { ctx.store.set("bpm.welcomed", true); el.remove(); document.documentElement.classList.remove("welcome-on"); wstep = 0; if (go) openRitual(); else back?.focus?.({ preventScroll: true }); };
    const ART = ["welcome", "word", "amen"];
    const screens = [
      () => `<span class="brandmark"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2.5v19M6 8.5h12" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>The Daily Catholic</span>
        <h1>${X("A few quiet minutes with God, every day.", "Unos minutos tranquilos con Dios, cada día.")}</h1>
        <p>${X("Today's Gospel, the saint of the day, a short game and a prayer. Then you're done.", "El Evangelio de hoy, el santo del día, un juego breve y una oración. Y ya está.")}</p>
        <ul class="wlist"><li>${X("Free", "Gratis")}</li><li>${X("No ads", "Sin anuncios")}</li><li>${X("No account needed", "Sin cuenta obligatoria")}</li></ul>
        <div class="langpick" role="group" aria-label="Language / Idioma"><button data-wlang="en" lang="en" class="${window.I18N.lang === "en" ? "on" : ""}">English</button><button data-wlang="es" lang="es" class="${window.I18N.lang === "es" ? "on" : ""}">Español</button></div>
        <div class="wnav"><button class="qnext" id="wnext">${X("Continue", "Continuar")}</button></div>`,
      () => `<h1>${X("When would you like to pray?", "¿A qué hora quieres orar?")}</h1>
        <p>${X("Pick a time that already belongs to your day: with your coffee, on the bus, before bed.", "Elige una hora que ya sea parte de tu día: con el café, en el autobús, antes de dormir.")} ${canRemind ? (LN ? X("One reminder a day, never more.", "Un recordatorio al día, nunca más.") : X("We can add a daily reminder to your calendar.", "Podemos agregar un recordatorio diario a tu calendario.")) : ""}</p>
        <div class="findform"><label for="wtime">${esc(T("reminderTime"))}</label><input id="wtime" type="time" value="${esc(ctx.store.get("bpm.remind", {}).time || "08:00")}">${canRemind ? `<button class="ghost" id="wset">${LN ? X("Remind me", "Recordármelo") : esc(T("addToCalendar"))}</button>` : ""}</div>
        <p class="qmeta" id="wmsg" aria-live="polite"></p>
        <div class="wnav"><button class="qnext" id="wnext">${X("Continue", "Continuar")}</button></div>`,
      () => `<h1>${X("Ready for today?", "¿Listo para hoy?")}</h1>
        <p>${X("Four short steps, about three minutes. Every seven days you keep earn a grace day, and a missed day uses one by itself: no guilt, ever.", "Cuatro pasos breves, unos tres minutos. Cada siete días cumplidos ganas un día de gracia, y si faltas un día, se usa uno automáticamente: sin culpas.")}</p>
        ${installed ? "" : `<p class="qmeta">${X("Tip: add this page to your home screen to open it like an app, even offline.", "Consejo: añade esta página a tu pantalla de inicio para abrirla como una app, incluso sin conexión.")}</p>`}
        <div class="wnav"><button class="qnext" id="wstart">${X("Begin", "Comenzar")}</button><button class="ghost" id="wlater">${X("Look around first", "Explorar primero")}</button></div>`,
    ];
    const draw = (focus) => {
      wstep = Math.max(0, Math.min(wstep, screens.length - 1));
      const a = window.BPM_ART?.step(ART[wstep]);
      el.innerHTML = `<div class="wart">${a ? window.BPM_ART.figure(a, { eager: true }) : ""}</div>
        <div class="wpane"><div class="wdots" role="img" aria-label="${X(`Step ${wstep + 1} of ${screens.length}`, `Paso ${wstep + 1} de ${screens.length}`)}">${screens.map((_, i) => `<i class="${i === wstep ? "on" : ""}"></i>`).join("")}</div>${screens[wstep]()}</div>`;
      if (focus) (el.querySelector("#wstart, #wnext"))?.focus({ preventScroll: true });
    };
    el.onclick = async (e) => {
      const on = (q) => e.target.closest(q);
      const wl = on("[data-wlang]");
      if (wl) { window.I18N.set(wl.dataset.wlang); return; } // the page redraws in that language, this screen with it
      if (on("#wlater")) return end(false);
      if (on("#wnext")) { const t = $("#wtime", el); if (t) ctx.store.set("bpm.remind", { ...ctx.store.get("bpm.remind", {}), time: t.value || "08:00" }); wstep++; return draw(true); }
      if (on("#wset")) {
        const msg = await setReminder($("#wtime", el).value || "08:00");
        if (!el.isConnected) return;
        $("#wmsg", el).textContent = msg;
        renderReminder($("#remind"));
        return;
      }
      if (on("#wstart")) end(true);
    };
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") end(false); });
    draw(true);
  }

  /* ---------- journeys ---------- */
  async function renderJourneys(root, openId) {
    const ctx = C();
    root.innerHTML = `<div class="skel" aria-busy="true"><i></i><i></i><i class="tall"></i></div>`;
    try { await loadJourneys(); } catch { root.innerHTML = `<h1>${X("Reading plans", "Planes de lectura")}</h1><p class="loading">…</p>`; return; }
    await ctx.loadBible();
    const prog = ctx.store.get("bpm.journeys", {});
    openId ??= ctx.store.get("bpm.journeyOpen", null);
    const jl = JOURNEYS.map(jx);
    const j = jl.find((x) => x.id === openId);
    if (!j) {
      const card = (x, feat) => {
        const done = (prog[x.id] || []).length;
        return `<button class="gcard${feat ? " featured" : ""}" data-journey="${x.id}"><span class="gname">${esc(x.title)}</span><span class="gdesc">${esc(x.blurb)}</span>
            <span class="gstat">${x.steps.length} ${X("steps", "pasos")}${done ? ` · ${done} ${X("done", "hechos")}` : prog[x.id] ? ` · ${X("started", "empezado")}` : ""}</span><span class="pbar"><i style="width:${(done / x.steps.length) * 100}%"></i></span></button>`;
      };
      // from December 26 to January 31 the new-year plans come first, highlighted
      const year = nyYear(), ny = year ? jl.filter(isNY) : [];
      root.innerHTML = `<div class="hub"><div class="ghead"><h1>${X("Reading plans", "Planes de lectura")}</h1></div>
        <p class="lede">${X("Guided paths through Scripture, one step a day, with a short reading and a question to reflect on. Good for families, classrooms, OCIA and Bible studies.", "Caminos guiados por la Escritura, un paso al día, con una lectura breve y una pregunta para reflexionar. Para familias, clases, OCIA y grupos bíblicos.")}</p>
        ${ny.length ? `<section class="nyplans"><span class="eyebrow">${X(`Start ${year} with Scripture`, `Empieza el ${year} con la Escritura`)}</span><div class="gcards">${ny.map((x) => card(x, true)).join("")}</div></section>` : ""}
        <div class="gcards">${jl.filter((x) => !ny.includes(x)).map((x) => card(x)).join("")}</div></div>`;
      return;
    }
    ctx.store.set("bpm.journeyOpen", j.id);
    // a passage's text is set when its step is opened (a year-long plan would otherwise put whole Gospels on the page)
    const text = (r) => ctx.verses(r).map((v) => `<sup>${v.v}</sup>${esc(v.t)}`).join(" ");
    const done = new Set(prog[j.id] || []);
    const next = j.steps.findIndex((_, i) => !done.has(i));
    // a new-year plan can be started with one tap (an empty list of steps done); then it says where you are, with no dates to keep
    const ny = isNY(j) ? (prog[j.id] ? `<p class="nyat">${next < 0 ? X("✓ Finished. Well done!", "✓ Terminado. ¡Bien hecho!") : `${X("Step", "Paso")} ${next + 1} ${X("of", "de")} ${j.steps.length} · ${next ? X("Missed a day? Just carry on from here.", "¿Te saltaste un día? Sigue desde aquí.") : X("No dates to keep: go at your own pace.", "No hay fechas que cumplir: ve a tu ritmo.")}`}</p>`
      : `<button class="qnext nygo" data-nygo>${X("Start this plan", "Empezar este plan")}</button>`) : "";
    root.innerHTML = `<div class="journey"><div class="ghead"><button class="back" data-journey="">‹ ${X("All reading plans", "Todos los planes")}</button><h1>${esc(j.title)}</h1></div>
      <p class="lede">${esc(j.blurb)}</p>${esES() ? `<div class="esread"><p>${esc(window.I18N.T("scriptureEnglish"))} Lee cada pasaje en español en la Biblia de los obispos de EE. UU.; el texto en inglés está en «Ver en inglés».</p><a class="qnext usccb" href="https://bible.usccb.org/es/bible" target="_blank" rel="noopener">Biblia en español (USCCB) ↗</a></div>` : ""}<span class="pbar wide"><i style="width:${(done.size / j.steps.length) * 100}%"></i></span>${ny}
      <ol class="steps">${j.steps.map((s, i) => {
        const r = ctx.parseRef(s.read), open = i === next;
        return `<li class="step${done.has(i) ? " done" : ""}"><details ${open ? "open" : ""}><summary><span class="sn">${i + 1}</span><b>${esc(s.title)}</b>${ctx.P[s.person] ? `<span class="qmeta">${esc(ctx.P[s.person].name)}</span>` : ""}</summary>
          <div class="stepbody">${ctx.chip(s.person)}
            ${esES() ? `<h4 class="esref">${esc(ctx.refLabel(s.read))}</h4>` : ""}${enOnly(`<div class="passage">${esES() ? "" : `<h4>${esc(ctx.refLabel(s.read))}</h4>`}<p data-ref="${esc(s.read)}">${open && r ? text(r) : ""}</p><button class="ghost small" data-speak-ref="${esc(s.read)}">${window.I18N.T("listen")}</button></div>`)}
            <p class="reflect"><span class="eyebrow">${X("Reflect", "Reflexiona")}</span>${esc(s.reflect)}</p>
            <button class="qnext" data-step="${i}">${done.has(i) ? X("Mark not done", "Marcar como pendiente") : X("Mark done", "Marcar como hecho")}</button></div></details></li>`;
      }).join("")}</ol></div>`;
    root.querySelectorAll("[data-step]").forEach((b) => b.onclick = () => {
      const i = +b.dataset.step, set = new Set(prog[j.id] || []);
      set.has(i) ? set.delete(i) : set.add(i);
      prog[j.id] = [...set].sort((a, b) => a - b);
      ctx.store.set("bpm.journeys", prog);
      renderJourneys(root, j.id);
    });
    root.querySelectorAll(".step details").forEach((d) => d.addEventListener("toggle", () => {
      const p = d.open && d.querySelector(".passage p[data-ref]"), r = p && !p.innerHTML && ctx.parseRef(p.dataset.ref);
      if (r) p.innerHTML = text(r);
    }));
    $("[data-nygo]", root)?.addEventListener("click", () => { startPlan(j.id); renderJourneys(root, j.id); });
    // in a long plan, the step to read next is brought into view
    const cur = next > 0 && root.querySelectorAll(".step")[next];
    if (cur) requestAnimationFrame(() => { if (!cur.isConnected || root.hidden) return; const t = cur.getBoundingClientRect().top; if (t < 70 || t > innerHeight - 160) cur.scrollIntoView({ block: "start" }); });
  }

  /* Spanish names for Sundays and weekdays (proper feasts come from saints.json) */
  function esTitle(en, dayRow) {
    if (window.I18N.lang !== "es" || !dayRow) return null;
    const SEAS = { ordinary: "del Tiempo Ordinario", advent: "de Adviento", lent: "de Cuaresma", easter: "de Pascua", christmas: "de Navidad" };
    const DAYS = { monday: "Lunes", tuesday: "Martes", wednesday: "Miércoles", thursday: "Jueves", friday: "Viernes", saturday: "Sábado" };
    const [season, week] = dayRow;
    let m = /^(\d+)\w\w Sunday (?:in|of)/.exec(en);
    if (m && SEAS[season]) return `${m[1]}.º Domingo ${SEAS[season]}`;
    m = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday) of the (\d+)\w\w Week/.exec(en);
    if (m && SEAS[season]) return `${DAYS[m[1].toLowerCase()]} de la ${m[2]}.ª semana ${SEAS[season]}`;
    m = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday) after Ash Wednesday/.exec(en);
    if (m) return `${DAYS[m[1].toLowerCase()]} después del Miércoles de Ceniza`;
    return null;
  }

  /* ---------- daily reminder ---------- */
  // In the iPhone/Android app (Capacitor) these are real local notifications, one a day for the next 30 days, each
  // naming that day's saint or feast and its Gospel. They are set again every time the app is opened, so if it is
  // not opened they run out by themselves, and the last one says so. Nothing is sent anywhere: the phone keeps them.
  // On the web a repeating calendar event (.ics) is created, which every phone calendar can import.
  const REMIND_DAYS = 30;
  const notifier = () => window.Capacitor?.Plugins?.LocalNotifications;
  function reminderPlan(time, now = new Date(), days = REMIND_DAYS) {
    const ctx = C(), es = window.I18N.lang === "es", [h, m] = String(time || "08:00").split(":").map(Number), out = [];
    const prayed = H()?.summary(dayKey(now)).doneToday;
    for (let i = 0; out.length < days && i <= days; i++) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h || 0, m || 0, 0, 0), dk = dayKey(at), row = CAL?.[dk];
      if (at <= now || (i === 0 && prayed)) continue; // that time has passed, or today is already prayed: no reminder needed
      const rd = row && READ?.[row[5] || row[6]], gospel = rd?.gospel ? ctx.refLabel(rd.gospel) : "";
      // the day's saint or feast: one with a write-up first, else the day itself unless it is a plain weekday
      const cel = row?.[4] || [], c = cel.find((x) => x[3] && SAINTS?.[x[3]]) || (cel[0] && cel[0][2] !== "ferial" ? cel[0] : null);
      const name = c ? (c[3] && SAINTS?.[c[3]] ? window.I18N.L(SAINTS[c[3]]).title : "") || esTitle(c[0], row) || (es ? "" : c[0]) : "";
      const body = out.length === days - 1 ? X("We'll stop the reminders now. The door is always open.", "Dejamos de enviarte recordatorios. La puerta siempre está abierta.")
        : name && gospel ? X(`Today: ${name}. Gospel: ${gospel}. 3 minutes.`, `Hoy: ${name}. Evangelio: ${gospel}. 3 minutos.`)
        : gospel ? X(`Today's Gospel: ${gospel}. 3 minutes.`, `Evangelio de hoy: ${gospel}. 3 minutos.`)
        : name ? X(`Today: ${name}. 3 minutes.`, `Hoy: ${name}. 3 minutos.`)
        : X("Today's readings and saint are ready. 3 minutes.", "Las lecturas y el santo de hoy están listos. 3 minutos.");
      out.push({ id: out.length + 1, title: "The Daily Catholic", body, schedule: { at, allowWhileIdle: true } });
    }
    return out;
  }
  // (re)schedules the reminders if they are switched on; one run at a time
  let syncing = Promise.resolve();
  function syncReminders(ask = false) {
    return (syncing = syncing.catch(() => {}).then(async () => {
      const LN = notifier(), st = C().store.get("bpm.remind", {});
      if (!LN || !st.on) return false;
      // set from Me before Today has loaded: the reminders name each day's saint and Gospel, so load those first
      if (!CAL) { try { [CAL, READ, SAINTS] = await Promise.all([C().getJSON("data/calendar.json"), READ || C().getJSON("data/readings.json").catch(() => ({})), SAINTS || C().getJSON("data/saints.json").catch(() => ({}))]); } catch { return false; } }
      if (ask) { const p = await LN.requestPermissions(); if (p?.display && p.display !== "granted") throw new Error("denied"); }
      // ids 1 to 30 are ours (1 was the old repeating reminder): clear them, then set the days ahead
      await LN.cancel({ notifications: Array.from({ length: REMIND_DAYS }, (_, i) => ({ id: i + 1 })) }).catch(() => {});
      const plan = reminderPlan(st.time);
      if (plan.length) await LN.schedule({ notifications: plan });
      return true;
    }));
  }
  // switches the reminder on at this time and says, in the person's language, what happened
  async function setReminder(time) {
    const T = (k) => window.I18N.T(k), ctx = C(), LN = notifier();
    if (LN) {
      ctx.store.set("bpm.remind", { time, on: true });
      try {
        await syncReminders(true);
        return `${T("reminderSet")} ${time}. ${X("Each one names that day's saint or Gospel. One a day, never more; if you stop opening the app they end by themselves after 30 days.", "Cada uno nombra al santo o el Evangelio de ese día. Uno al día, nunca más; si dejas de abrir la app, terminan solos a los 30 días.")}`;
      } catch {
        ctx.store.set("bpm.remind", { time, on: false });
        return X("Notifications are turned off for this app in your phone's settings.", "Las notificaciones están desactivadas para esta app en los ajustes de tu teléfono.");
      }
    }
    ctx.store.set("bpm.remind", { ...ctx.store.get("bpm.remind", {}), time });
    downloadIcs({ time, title: window.I18N.lang === "es" ? "The Daily Catholic: lecturas y juegos de hoy" : "The Daily Catholic: today's readings and games" });
    return T("reminderIcs");
  }
  // a repeating daily calendar event (.ics) at this time, opening this address; also used by the Rosary's evening reminder
  function downloadIcs({ time, title, hash = "today", uid = "daily-catholic-reminder", file = "daily-catholic-reminder.ics" }) {
    const [h, m] = String(time || "08:00").split(":").map(Number);
    const url = SITE() + "#" + hash;
    const d = new Date(); d.setHours(h, m, 0, 0);
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(h)}${pad(m)}00`;
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Daily Catholic//EN", "BEGIN:VEVENT", `UID:${uid}@scarusillo.github.io`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`, `DTSTART:${stamp}`, "DURATION:PT10M", "RRULE:FREQ=DAILY",
      `SUMMARY:${title}`, `DESCRIPTION:${url}`, `URL:${url}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${title}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = file;
    document.body.append(a); a.click(); a.remove();
  }
  function renderReminder(el) {
    if (!el) return;
    const T = (k) => window.I18N.T(k), ctx = C(), LN = notifier();
    const st = { time: "08:00", ...ctx.store.get("bpm.remind", {}) };
    if (window.claude?.use && !LN) { el.hidden = true; return; } // downloads are blocked in the Claude preview
    el.innerHTML = `<h2>${esc(T("reminders"))}</h2><p class="qmeta">${LN ? X("One reminder a day at the time you choose, naming that day's saint or Gospel. Never more than one.", "Un recordatorio al día a la hora que elijas, con el santo o el Evangelio de ese día. Nunca más de uno.") : esc(T("reminderLede"))}</p>
      <div class="findform"><label for="rtime">${esc(T("reminderTime"))}</label><input id="rtime" type="time" value="${esc(st.time)}"><button class="qnext" id="rset">${LN ? (st.on ? X("Change the time", "Cambiar la hora") : X("Remind me", "Recordármelo")) : esc(T("addToCalendar"))}</button>${LN && st.on ? `<button class="ghost" id="roff">${X("Turn off", "Desactivar")}</button>` : ""}</div>
      <p class="qmeta" id="rmsg" aria-live="polite">${LN && st.on ? `${esc(T("reminderSet"))} ${esc(st.time)}.` : ""}</p>`;
    $("#rset", el).onclick = async () => {
      const msg = await setReminder($("#rtime", el).value || "08:00");
      if (!el.isConnected) return;
      if (LN) renderReminder(el);
      $("#rmsg", el).textContent = msg;
    };
    const off = $("#roff", el);
    if (off) off.onclick = async () => {
      ctx.store.set("bpm.remind", { time: st.time, on: false });
      try { await LN.cancel({ notifications: Array.from({ length: REMIND_DAYS }, (_, i) => ({ id: i + 1 })) }); } catch { /* nothing was set */ }
      renderReminder(el);
      $("#rmsg", el).textContent = X("Reminders are off.", "Los recordatorios están desactivados.");
    };
  }

  /* ---------- corrections (owner inbox) ---------- */
  async function renderInbox(el) {
    const db = await C().db(), user = await C().user();
    if (!db || !user?.isOwner()) return;
    try {
      const snap = await db.collection("corrections").get();
      const items = [];
      snap.docs?.forEach((d) => (d.data?.reports || []).forEach((r) => items.push(r)));
      items.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
      el.hidden = false;
      el.innerHTML = `<h2>Corrections inbox <span class="qmeta">(only you see this)</span></h2>${items.length ? `<ul class="inbox">${items.slice(0, 50).map((r) => `<li>${C().chip(r.person)} <span class="qmeta">${esc(r.field)} · ${esc((r.at || "").slice(0, 10))}</span><p>${esc(r.text)}</p></li>`).join("")}</ul>` : `<p class="qmeta">No corrections yet. Reviewers can send one from any person's page.</p>`}`;
    } catch { /* not readable */ }
  }

  window.BPM_TODAY = { storyData, shareDay, renderToday, renderReminder, renderWelcome, renderJourneys, openRitual, downloadIcs, _nyYear: nyYear, _reminderPlan: reminderPlan, _syncReminders: syncReminders };
})();
