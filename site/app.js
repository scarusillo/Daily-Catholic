/* The Daily Catholic — vanilla JS + d3 (force layout, zoom). */
(() => {
  "use strict";
  const ERAS = ["Primeval", "Patriarchs", "Exodus & Wilderness", "Conquest & Judges", "United Monarchy",
    "Divided Kingdom", "Exile", "Return & Restoration", "Maccabean", "Life of Christ", "Apostolic Church"];
  const ERA_SHORT = ["Primeval", "Patriarchs", "Exodus", "Judges", "Monarchy", "Divided", "Exile", "Return", "Maccabees", "Christ", "Church"];
  const ERAS_ES = ["Los orígenes", "Patriarcas", "Éxodo y desierto", "Conquista y Jueces", "Monarquía unida",
    "Reino dividido", "Destierro", "Regreso y restauración", "Macabeos", "Vida de Cristo", "Iglesia apostólica"];
  const ERA_SHORT_ES = ["Orígenes", "Patriarcas", "Éxodo", "Jueces", "Monarquía", "División", "Destierro", "Regreso", "Macabeos", "Cristo", "Iglesia"];
  // an era's name in the reader's language (the data keeps the English name)
  const eraName = (e, short) => { const i = ERAS.indexOf(e), es = window.I18N?.lang === "es"; if (i < 0) return e || ""; return (short ? (es ? ERA_SHORT_ES : ERA_SHORT) : es ? ERAS_ES : ERAS)[i]; };
  const nVerses = (n) => (QES() ? `${n} versículo${n === 1 ? "" : "s"}` : `${n} verse${n === 1 ? "" : "s"}`);
  const DEUTERO = new Set(["tob", "jdt", "1ma", "2ma", "wis", "sir", "bar"]);
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } },
    // progress changed: the phone app's mirror and the optional account save a copy (debounced there)
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } if (k !== "bpm.view" && k !== "bpm.readPath") window.BPM_HABIT?.saved?.(); },
  };

  let HEADINGS = {}, BOOKS = [], BOOK = {}, PEOPLE = [], P = {}, MENTIONS = null, BIBLE = null, biblePromise = null;
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const eraIdx = (e) => { const i = ERAS.indexOf(e); return i < 0 ? 5 : i; };
  let eraColor = () => "#888";
  function buildEraColors() {
    const a = cssVar("--gold"), b = cssVar("--lapis");
    const mid = cssVar("--rubric");
    const s = d3.scaleLinear().domain([0, 5, 10]).range([a, mid, b]).interpolate(d3.interpolateLab);
    eraColor = (e) => s(eraIdx(e));
  }

  /* ---------- data ---------- */
  async function getJSON(u) {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`${u}: ${r.status}`);
    return r.json();
  }
  function loadBible() {
    biblePromise ??= getJSON("data/bible.json").then((d) => {
      BIBLE = {};
      for (const b of d.books) { BIBLE[b.id] = b.chapters; if (b.headings) HEADINGS[b.id] = b.headings; }
    });
    return biblePromise;
  }
  async function loadMentions() { MENTIONS ??= await getJSON("data/mentions.json"); return MENTIONS; }

  // "gen 3:9-15, 20" / "eph 1:3-6, 11-12" / "isa 7:10-14, 8:10": the Lectionary skips verses, so a reference may have
  // several comma-separated pieces (a verse range in the same chapter, or a new chapter:verse). c1..v2 is the whole span;
  // segs (only when there is more than one piece) are the verses actually read.
  function parseRef(s) {
    const m = /^([1-3]?[a-z]{2,3}) (\d+)(?::(\d+))?(?:-(?:(\d+):)?(\d+))?((?:, ?(?:\d+:)?\d+(?:-(?:\d+:)?\d+)?)*)$/.exec(s || "");
    if (!m) return null;
    const [, b, c1, v1, c2, v2, more] = m;
    if (!v1) return more ? null : { b, c1: +c1, v1: 1, c2: +c1, v2: 999 };
    const first = { c1: +c1, v1: +v1, c2: c2 ? +c2 : +c1, v2: v2 ? +v2 : +v1 };
    if (!more) return { b, ...first };
    const segs = [first];
    let c = first.c2;
    for (const p of more.split(",").slice(1)) {
      const q = /^ ?(?:(\d+):)?(\d+)(?:-(?:(\d+):)?(\d+))?$/.exec(p);
      if (!q) return null;
      const sc = q[1] ? +q[1] : c, ec = q[3] ? +q[3] : sc;
      segs.push({ c1: sc, v1: +q[2], c2: ec, v2: q[4] ? +q[4] : +q[2] });
      c = ec;
    }
    const last = segs[segs.length - 1];
    return { b, c1: first.c1, v1: first.v1, c2: last.c2, v2: last.v2, segs };
  }
  // true when chapter c, verse v is read in the reference (each piece of a reference that skips verses)
  const inRef = (r, c, v) => (r.segs || [r]).some((s) => (c > s.c1 || (c === s.c1 && v >= s.v1)) && (c < s.c2 || (c === s.c2 && v <= s.v2)));
  // a book's name in the reader's language
  function bookLabel(b) {
    const es = window.I18N?.lang === "es" ? window.I18N.T("books." + b) : null;
    return es && es !== "books." + b ? es : BOOK[b]?.name || b;
  }
  // "Psalm 98:1-4" (one psalm; "Psalms" is the book), "Genesis 3:9-15, 20"; Spanish writes chapter and verse the way
  // the Leccionario does: "Salmo 98, 1-4", "Génesis 3, 9-15. 20", "Lucas 1, 39–2, 5"
  function refLabel(s) {
    const r = parseRef(s);
    if (!r || !BOOK[r.b]) return s;
    const es = window.I18N?.lang === "es";
    let tail = s.slice(s.indexOf(" ") + 1).replace(/, ?/g, ", ");
    if (es) tail = tail.replace(/, /g, ". ").replace(/(\d)-(\d+):/g, "$1–$2:").replace(/:/g, ", ");
    const name = r.b === "psa" && r.c1 === r.c2 ? (es ? "Salmo" : "Psalm") : bookLabel(r.b);
    return `${name} ${tail}`;
  }
  function verses(r) {
    if (r.segs) return r.segs.flatMap((s) => verses({ b: r.b, ...s }));
    const out = [], chs = BIBLE[r.b];
    for (let c = r.c1; c <= r.c2 && c <= chs.length; c++) {
      const ch = chs[c - 1];
      const lo = c === r.c1 ? r.v1 : 1, hi = c === r.c2 ? Math.min(r.v2, ch.length) : ch.length;
      if (lo === 1 && HEADINGS[r.b]?.[c]) out.push({ c, v: "", t: HEADINGS[r.b][c] });
      for (let v = lo; v <= hi; v++) out.push({ c, v, t: ch[v - 1] });
    }
    return out;
  }

  function highlight(text, names) {
    let h = esc(text);
    for (const n of names) {
      if (!n || n.length < 2) continue;
      h = h.replace(new RegExp(`(?<![\\w’'])(${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?!\\w)`, "g"), "<mark>$1</mark>");
    }
    return h;
  }

  /* ---------- routing ---------- */
  const VIEWS = ["today", "pray", "map", "canon", "people", "journeys", "play", "music", "sacraments", "mass", "about", "me", "read"];
  const PRAY_VIEWS = ["pray", "rosary", "chaplet", "confession", "massguide", "decade", "angelus", "examen", "stations"];
  const GAME_VIEWS = ["pilgrim", "loaves", "threads", "links", "acrostic", "tap", "quiz"];
  const BIBLE_SECTIONS = ["read", "journeys", "people", "map", "canon"];
  // which tab of the five lights up for each page
  const TAB_OF = { map: "bible", canon: "bible", people: "bible", read: "bible", journeys: "bible", music: "pray", sacraments: "pray", mass: "pray", about: "me", me: "me" };
  const rendered = {};
  let routedDay = null, lastSection = null;
  function route() {
    routedDay = todayKey();
    // "#play/loaves?c=…&d=…" is a friend's challenge: the game opens, the challenge is kept, the address is tidied
    let raw = location.hash.slice(1), query = "";
    const qi = raw.indexOf("?");
    if (qi >= 0) { query = raw.slice(qi + 1); raw = raw.slice(0, qi); }
    let h = raw;
    try { h = decodeURIComponent(raw); } catch { /* a malformed address opens Today */ }
    const pm = /^play\/([a-z]+)$/.exec(h);
    if (pm) h = GAME_VIEWS.includes(pm[1]) ? pm[1] : "play";
    if (query && GAME_VIEWS.includes(h)) { try { if (window.BPM_SHARE?.takeChallenge(h, query)) window.BPM_COUNT?.event(`challenge/${h}/opened`); } catch { /* ignored */ } }
    if (query || pm) history.replaceState(null, "", "#" + h);
    if (h === "collection") h = "me"; // the old name of the Me page
    let anchor = null, readPath = null;
    if (h === "privacy" || h === "credits" || h === "backup") { anchor = h; }
    if (/^read\//.test(h)) { readPath = h.slice(5); h = "read"; }
    let view = VIEWS.includes(h) || GAME_VIEWS.includes(h) || PRAY_VIEWS.includes(h) || ["confess", "myparish"].includes(h) ? h : anchor === "backup" ? "me" : anchor ? "about" : null;
    if (!view && P[h]) { openPerson(h, false); view = store.get("bpm.view", "today"); if (view === "read") readPath = store.get("bpm.readPath", null); }
    view ||= "today";
    const section = GAME_VIEWS.includes(view) ? "play" : PRAY_VIEWS.includes(view) ? "pray" : ["confess", "myparish"].includes(view) ? "mass" : view;
    for (const v of VIEWS) $(`#view-${v}`).hidden = v !== section;
    const tab = TAB_OF[section] || section;
    document.querySelectorAll(".tabs a, .dock a").forEach((a) => { const on = a.dataset.view === tab; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    const bh = $("#biblehead");
    bh.hidden = !BIBLE_SECTIONS.includes(section);
    const crumb = ["music", "sacraments", "mass"].includes(section) ? "pray" : section === "about" ? "me" : null, cb = $("#prayback");
    cb.hidden = !crumb;
    if (crumb) { cb.querySelector("a").href = "#" + crumb; const t = cb.querySelector("[data-t]"); t.dataset.t = crumb; t.textContent = window.I18N.T(crumb); }
    document.querySelectorAll(".subnav a[data-sub]").forEach((a) => a.classList.toggle("on", a.dataset.sub === section));
    const B = document.body.classList;
    B.toggle("in-game", GAME_VIEWS.includes(view));
    B.toggle("show-foot", section === "about" || section === "me");
    B.toggle("in-map", section === "map");
    B.toggle("on-me", section === "me");
    B.toggle("on-today", section === "today");
    B.toggle("reading-ch", view === "read" && /\/\d+$/.test(readPath || ""));
    store.set("bpm.view", view);
    if (view === "read") store.set("bpm.readPath", readPath);
    const el = $(`#view-${section}`);
    if (section !== lastSection) { el.classList.remove("enter"); void el.offsetWidth; el.classList.add("enter"); lastSection = section; }
    if (section === "today") window.BPM_TODAY.renderToday(el);
    else if (section === "journeys") window.BPM_TODAY.renderJourneys(el, journeyReq);
    else if (view === "quiz") renderQuiz(el);
    else if (section === "pray") window.BPM_PRAY.render(view, el);
    else if (section === "music") window.BPM_PARISH.renderMusic(el, subReq);
    else if (section === "sacraments") window.BPM_PARISH.renderSacraments(el, subReq);
    else if (section === "about") { window.BPM_ABOUT.renderAbout(el); if (anchor) setTimeout(() => document.getElementById(anchor)?.scrollIntoView(), 0); }
    else if (section === "me") { window.BPM_HABIT.renderCollection(el).then(() => { if (anchor) document.getElementById(anchor)?.scrollIntoView(); }); if (anchor) setTimeout(() => document.getElementById(anchor)?.scrollIntoView(), 0); }
    else if (section === "read") renderRead(el, readPath);
    else if (view === "myparish") { rendered.mass = "parish"; window.BPM_ABOUT.renderParish(el); }
    else if (section === "mass") {
      const mode = view === "confess" ? "confession" : "mass";
      if (rendered.mass !== mode) { rendered.mass = mode; window.BPM_PARISH.renderFinder(el, mode); }
    }
    else if (section === "play") window.BPM_GAMES.mount(view, el);
    else if (!rendered[view]) { rendered[view] = true; ({ map: renderMap, canon: renderCanon, people: renderPeople })[view](); }
    window.BPM_COUNT?.page(view === "read" && readPath ? "read/" + String(readPath).split("/")[0] : view);
    journeyReq = undefined; subReq = undefined;
    if (view === "map") resizeMap();
    if (section !== "map" && !anchor) window.scrollTo(0, 0);
    newDots();
  }
  /* "something new today": a small gold dot on a tab until today's thing there is done. Never a number. */
  function newDots() {
    const H = window.BPM_HABIT, G = window.BPM_GAMES, dk = todayKey();
    let rit = false, game = false;
    try { rit = !H.ritual(dk).done; } catch { /* habit not ready */ }
    try { const f = G.featured(dk); game = !!f && !G.playedToday(f.id); } catch { /* games not ready */ }
    const want = { today: rit, play: game };
    H?.redrawFlame?.();
    document.querySelectorAll(".tabs a, .dock a").forEach((a) => {
      const d = a.querySelector(".newdot"), on = !!want[a.dataset.view];
      if (d) d.hidden = !on;
      a.dataset.new = on ? "1" : "";
      const lbl = a.querySelector("[data-t]")?.textContent || "";
      a.setAttribute("aria-label", on ? `${lbl} (${window.I18N?.lang === "es" ? "nuevo hoy" : "new today"})` : lbl);
    });
  }
  window.addEventListener("bpm:habit", () => setTimeout(newDots, 0));

  /* ---------- a sheet that slides up over the page (the person panel's frame, for any content) ---------- */
  function sheet(html) {
    current = null;
    $("#pbody").innerHTML = html;
    $("#panel").hidden = false; $("#panel").scrollTop = 0;
    $("#panel").classList.remove("enter"); void $("#panel").offsetWidth; $("#panel").classList.add("enter");
    $("#pclose").focus({ preventScroll: true });
  }

  /* ---------- the Bible reader: books, then chapters, then the text ---------- */
  const SEC_ES = { Pentateuch: "Pentateuco", Historical: "Libros históricos", Wisdom: "Libros sapienciales", Prophets: "Profetas", Gospels: "Evangelios", Acts: "Hechos", Letters: "Cartas", Revelation: "Apocalipsis" };
  // the Books chart has a few columns per section: short labels so they do not run into each other
  const SEC_ES_SHORT = { Pentateuch: "Pentateuco", Historical: "Históricos", Wisdom: "Sapienciales", Prophets: "Profetas", Gospels: "Evang.", Acts: "Hch", Letters: "Cartas", Revelation: "Ap" };
  const SEC_EN = { Historical: "History", Wisdom: "Wisdom", Letters: "Letters" };
  const bookName = (b) => { const es = window.I18N.lang === "es" ? window.I18N.T("books." + b.id) : null; return es && es !== "books." + b.id ? es : b.name; };
  async function renderRead(root, path) {
    const es = window.I18N.lang === "es", X = (en, sp) => (es ? sp : en);
    const [bid, chs] = String(path || "").split("/"), bk = BOOK[bid], ch = +chs || 0;
    const last = store.get("bpm.read", null);
    if (!bk) {
      const secs = [];
      for (const b of BOOKS) { let s = secs.find((x) => x.name === b.section); if (!s) secs.push(s = { name: b.section, t: b.testament, books: [] }); s.books.push(b); }
      const lb = last && BOOK[last.b];
      root.innerHTML = `<div class="reader">
        <div class="ghead"><h1>${X("The Bible", "La Biblia")}</h1><span class="qmeta">${X("73 books · World English Bible, Catholic Edition", "73 libros · World English Bible, edición católica (en inglés)")}</span></div>
        ${lb ? `<a class="contcard" href="#read/${lb.id}/${last.c}"><span class="eyebrow">${X("Continue reading", "Seguir leyendo")}</span><b>${esc(bookName(lb))} ${last.c}</b><span class="chev" aria-hidden="true">›</span></a>`
          : `<div class="startread"><a class="contcard" href="#read/luk/1"><span class="eyebrow">${X("New to the Bible? Start here", "¿Nuevo en la Biblia? Empieza aquí")}</span><b>${X("The Gospel of Luke", "El Evangelio de Lucas")}</b><span class="chev" aria-hidden="true">›</span></a><a class="contcard" href="#read/psa/23"><span class="eyebrow">${X("A prayer to begin", "Una oración para empezar")}</span><b>${X("Psalm 23", "Salmo 23")}</b><span class="chev" aria-hidden="true">›</span></a></div>`}
        ${["OT", "NT"].map((t) => `<section class="tsec"><h2>${t === "OT" ? X("Old Testament", "Antiguo Testamento") : X("New Testament", "Nuevo Testamento")}</h2>
          ${secs.filter((s) => s.t === t).map((s) => `<h3 class="secname">${esc(es ? SEC_ES[s.name] || s.name : SEC_EN[s.name] || s.name)}</h3><div class="bookbtns">${s.books.map((b) => `<a class="bookbtn" href="#read/${b.id}">${esc(bookName(b))}</a>`).join("")}</div>`).join("")}</section>`).join("")}
      </div>`;
      return;
    }
    if (!ch) {
      root.innerHTML = `<div class="reader"><div class="ghead"><a class="back" href="#read">‹ ${X("Books", "Libros")}</a><h1>${esc(bookName(bk))}</h1><span class="qmeta">${X(`${bk.chapters} chapters`, `${bk.chapters} capítulos`)}</span></div>
        <div class="chapgrid">${Array.from({ length: bk.chapters }, (_, i) => `<a class="chapbtn${last?.b === bk.id && last.c === i + 1 ? " on" : ""}" href="#read/${bk.id}/${i + 1}">${i + 1}</a>`).join("")}</div></div>`;
      return;
    }
    const c = Math.min(ch, bk.chapters);
    store.set("bpm.read", { b: bk.id, c });
    const head = `<div class="ghead"><a class="back" href="#read/${bk.id}">‹ ${esc(bookName(bk))}</a></div>`;
    const ready = !!BIBLE;
    if (!ready) root.innerHTML = `<div class="reader">${head}<div class="skel"><i></i><i></i><i></i><i></i><i></i></div></div>`;
    try { await loadBible(); } catch { root.innerHTML = `<div class="reader">${head}<p class="loading">${X("The Bible text could not load. Check your connection and try again.", "No se pudo cargar el texto bíblico. Revisa tu conexión e inténtalo de nuevo.")}</p></div>`; return; }
    if (root.hidden || store.get("bpm.readPath", "") !== `${bk.id}/${chs}`) return;
    const vs = verses({ b: bk.id, c1: c, v1: 1, c2: c, v2: 999 });
    const ref = `${bk.id} ${c}`, prev = c > 1 ? `${bk.id}/${c - 1}` : null, next = c < bk.chapters ? `${bk.id}/${c + 1}` : null;
    window.BPM_HABIT?.collect("books", bk.id);
    root.innerHTML = `<article class="reader chapter">${head}
      <h1 class="chtitle">${esc(bookName(bk))} <span>${c}</span></h1>
      <div class="gbtns">${"speechSynthesis" in window ? `<button class="ghost small" data-speak-ref="${esc(ref)}">${esc(window.I18N.T("listen"))}</button>` : ""}${es ? `<a class="ghost small" href="https://bible.usccb.org/es/bible" target="_blank" rel="noopener">Biblia en español (USCCB) ↗</a>` : ""}</div>
      ${es ? `<p class="qmeta">${esc(window.I18N.T("scriptureEnglish"))}</p>` : ""}
      <div class="chtext">${vs.map((v) => (v.v === "" ? `<h4 class="chhead">${esc(v.t)}</h4>` : `<span class="vs"><sup>${v.v}</sup>${esc(v.t)} </span>`)).join("")}</div>
      <nav class="chnav">${prev ? `<a class="ghost" href="#read/${prev}">‹ ${X("Chapter", "Capítulo")} ${c - 1}</a>` : "<span></span>"}${next ? `<a class="qnext" href="#read/${next}">${X("Chapter", "Capítulo")} ${c + 1} ›</a>` : `<a class="qnext" href="#read">${X("All books", "Todos los libros")}</a>`}</nav>
    </article>`;
  }
  let journeyReq, subReq;

  /* ---------- search ---------- */
  function setupSearch() {
    const q = $("#q"), box = $("#qres");
    let idx = null, idxLang = null;
    q.addEventListener("input", () => {
      if (idxLang !== window.I18N.lang) { idx = PEOPLE.map((p) => ({ p, s: [p.name, ...p.aliases].join(" ").toLowerCase() })); idxLang = window.I18N.lang; }
      const t = q.value.trim().toLowerCase();
      if (!t) { box.hidden = true; return; }
      const hits = idx.filter((x) => x.s.includes(t))
        .sort((a, b) => (b.s.startsWith(t) - a.s.startsWith(t)) || b.p.mentions - a.p.mentions).slice(0, 12);
      box.innerHTML = hits.length ? hits.map(({ p }) => `<button data-id="${p.id}">${esc(p.name)} <small>${esc(p.role)}</small></button>`).join("")
        : `<button disabled>No one named “${esc(q.value)}”</button>`;
      box.hidden = false;
    });
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-id]");
      if (b) { openPerson(b.dataset.id); box.hidden = true; q.value = ""; }
    });
    q.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { const b = box.querySelector("button[data-id]"); if (b) b.click(); }
      if (e.key === "Escape") box.hidden = true;
    });
    document.addEventListener("click", (e) => { if (!e.target.closest(".search")) box.hidden = true; });
  }

  /* ---------- network map ---------- */
  let G = null;
  function renderMap() {
    const canvas = $("#graph");
    const nodes = PEOPLE.map((p) => ({ id: p.id, p, r: 2.5 + Math.sqrt(p.mentions || 1) * 0.9 }));
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
    const links = [], seen = new Set();
    const add = (a, b, kind) => {
      if (!byId[a] || !byId[b]) return;
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seen.has(k)) return;
      seen.add(k); links.push({ source: a, target: b, kind });
    };
    for (const p of PEOPLE) {
      if (p.father) add(p.id, p.father, "family");
      if (p.mother) add(p.id, p.mother, "family");
      p.spouses.forEach((s) => add(p.id, s, "family"));
      p.relations.forEach((r) => add(p.id, r.to, "other"));
    }
    const W = 2600, H = 1500;
    const xs = d3.scaleLinear().domain([0, ERAS.length - 1]).range([-W / 2 + 120, W / 2 - 120]);
    const sim = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id((d) => d.id).distance((l) => (l.kind === "family" ? 22 : 60)).strength((l) => (l.kind === "family" ? 0.7 : 0.08)))
      .force("charge", d3.forceManyBody().strength(-26).distanceMax(260))
      .force("x", d3.forceX((d) => xs(eraIdx(d.p.era))).strength(0.22))
      .force("y", d3.forceY(0).strength(0.035))
      .force("collide", d3.forceCollide((d) => d.r + 1.5))
      .stop();
    for (let i = 0; i < 320; i++) sim.tick();

    const neighbors = {};
    for (const l of links) {
      (neighbors[l.source.id] ??= new Set()).add(l.target.id);
      (neighbors[l.target.id] ??= new Set()).add(l.source.id);
    }
    G = { canvas, nodes, links, neighbors, t: d3.zoomIdentity, sel: null, hover: null, W, H, xs };
    const ctx = canvas.getContext("2d");

    const zoom = d3.zoom().scaleExtent([0.15, 8]).on("zoom", (e) => { G.t = e.transform; draw(); });
    G.zoom = zoom;
    d3.select(canvas).call(zoom).on("dblclick.zoom", null);
    $("#zin").onclick = () => d3.select(canvas).transition().duration(250).call(zoom.scaleBy, 1.5);
    $("#zout").onclick = () => d3.select(canvas).transition().duration(250).call(zoom.scaleBy, 1 / 1.5);
    $("#zfit").onclick = fit;

    const pick = (ev) => {
      const [mx, my] = d3.pointer(ev, canvas);
      const [x, y] = G.t.invert([mx, my]);
      let best = null, bd = Infinity;
      for (const n of nodes) {
        const d = (n.x - x) ** 2 + (n.y - y) ** 2;
        const rr = Math.max(n.r, 7 / G.t.k);
        if (d < rr * rr && d < bd) { bd = d; best = n; }
      }
      return best;
    };
    const tip = $("#tip");
    canvas.addEventListener("mousemove", (ev) => {
      const n = pick(ev);
      if (n !== G.hover) { G.hover = n; draw(); }
      canvas.style.cursor = n ? "pointer" : "grab";
      if (n) {
        const [mx, my] = d3.pointer(ev, canvas);
        tip.innerHTML = `<b>${esc(n.p.name)}</b><br>${esc(n.p.role)} · ${esc(n.p.era)}`;
        tip.style.left = Math.min(mx + 14, canvas.clientWidth - 270) + "px";
        tip.style.top = my + 14 + "px";
        tip.hidden = false;
      } else tip.hidden = true;
    });
    canvas.addEventListener("mouseleave", () => { tip.hidden = true; G.hover = null; draw(); });
    canvas.addEventListener("click", (ev) => { const n = pick(ev); if (n) openPerson(n.id); });

    function draw() {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const { t } = G;
      ctx.save();
      ctx.translate(t.x, t.y); ctx.scale(t.k, t.k);
      const focus = G.sel || G.hover?.id;
      const nb = focus ? G.neighbors[focus] || new Set() : null;
      const lineC = cssVar("--line"), fg = cssVar("--fg"), muted = cssVar("--muted"), lapis = cssVar("--lapis"), gold = cssVar("--gold");

      for (const l of links) {
        const on = focus && (l.source.id === focus || l.target.id === focus);
        ctx.globalAlpha = focus ? (on ? 0.95 : 0.08) : 0.45;
        ctx.strokeStyle = on ? lapis : lineC;
        ctx.lineWidth = (on ? 1.8 : 1) / Math.sqrt(t.k);
        ctx.setLineDash(l.kind === "other" ? [4 / t.k, 3 / t.k] : []);
        ctx.beginPath(); ctx.moveTo(l.source.x, l.source.y); ctx.lineTo(l.target.x, l.target.y); ctx.stroke();
      }
      ctx.setLineDash([]);
      for (const n of nodes) {
        const dim = focus && n.id !== focus && !nb.has(n.id);
        ctx.globalAlpha = dim ? 0.15 : 1;
        ctx.fillStyle = eraColor(n.p.era);
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 2 * Math.PI); ctx.fill();
        if (n.id === focus) { ctx.strokeStyle = fg; ctx.lineWidth = 2 / t.k; ctx.stroke(); }
      }
      // labels: big nodes always, small ones as you zoom, focused neighborhood always
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      for (const n of nodes) {
        const show = (focus && (n.id === focus || nb.has(n.id))) || (!focus && n.r * t.k > 9) || (focus && n.r * t.k > 14);
        if (!show) continue;
        ctx.globalAlpha = 1;
        ctx.font = `${n.id === focus ? 700 : 500} ${Math.max(11, Math.min(15, n.r * t.k * 0.9)) / t.k}px "Alegreya Sans", sans-serif`;
        ctx.lineWidth = 3 / t.k; ctx.strokeStyle = cssVar("--surface");
        ctx.strokeText(n.p.name, n.x + n.r + 3 / t.k, n.y);
        ctx.fillStyle = n.id === focus ? gold : fg;
        ctx.fillText(n.p.name, n.x + n.r + 3 / t.k, n.y);
      }
      ctx.restore();
      // era labels in screen space, so they stay legible at any zoom
      ctx.globalAlpha = 1; ctx.fillStyle = muted; ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.font = `600 11px "Alegreya Sans", sans-serif`;
      const gap = t.k * (xs(1) - xs(0));
      const every = gap < 55 ? 3 : gap < 80 ? 2 : 1;
      ERAS.forEach((e, i) => {
        const x = t.applyX(xs(i));
        if (x < -60 || x > w + 60 || i % every) return;
        ctx.fillText(eraName(e, gap < 120).toUpperCase(), x, 12);
      });
    }
    G.draw = draw;
    function fit() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const k = Math.min(w / W, h / H) * 1.05;
      d3.select(canvas).transition().duration(400).call(zoom.transform, d3.zoomIdentity.translate(w / 2, h / 2).scale(k));
    }
    G.fit = fit;
    resizeMap(); fit();
    window.addEventListener("resize", resizeMap);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { buildEraColors(); draw(); });

    $("#legend").innerHTML = ERAS.map((e) => `<span><i style="background:${eraColor(e)}"></i>${esc(eraName(e))}</span>`).join("") +
      `<span><span class="ln"></span>${QES() ? "Familia" : "Family"}</span><span><span class="ln d"></span>${QES() ? "Otro vínculo" : "Other link"}</span>`;
  }
  function resizeMap() { if (G) { G.canvas.width = 0; G.draw(); } }
  function focusOnMap(id) {
    if (!G) return;
    G.sel = id;
    const n = G.nodes.find((x) => x.id === id);
    if (n && !$("#view-map").hidden) {
      const w = G.canvas.clientWidth, h = G.canvas.clientHeight, k = Math.max(G.t.k, 1.4);
      d3.select(G.canvas).transition().duration(500).call(G.zoom.transform, d3.zoomIdentity.translate(w / 2 - n.x * k - (w > 900 ? 200 : 0), h / 2 - n.y * k).scale(k));
    }
    G.draw();
  }

  /* ---------- canon matrix ---------- */
  function renderCanon() {
    const sel = $("#canonFilter"), es = window.I18N.lang === "es";
    const OPT = { top: ["Most mentioned", "Más mencionados"], cross: ["Cross the Testaments", "En ambos Testamentos"], deutero: ["In the deuterocanonical books", "En los libros deuterocanónicos"], women: ["Women", "Mujeres"] };
    sel.querySelectorAll("option").forEach((o) => { o.textContent = OPT[o.value][es ? 1 : 0]; });
    if (sel.parentNode.firstChild.nodeType === 3) sel.parentNode.firstChild.textContent = es ? "Mostrar " : "Show ";
    sel.value = store.get("bpm.canon", "top");
    const draw = () => {
      store.set("bpm.canon", sel.value);
      let rows = PEOPLE.filter((p) => p.mentions > 0);
      if (sel.value === "cross") rows = rows.filter((p) => Object.keys(p.books).some((b) => BOOK[b]?.testament === "OT") && Object.keys(p.books).some((b) => BOOK[b]?.testament === "NT"));
      if (sel.value === "deutero") rows = rows.filter((p) => Object.keys(p.books).some((b) => DEUTERO.has(b)));
      if (sel.value === "women") rows = rows.filter((p) => p.gender === "f");
      rows = rows.slice(0, 80);
      const cw = 13, rh = 20, left = 178, top = 120;
      const W = left + BOOKS.length * cw + 20, H = top + rows.length * rh + 10;
      const max = d3.max(rows, (p) => d3.max(Object.values(p.books))) || 1;
      const rs = d3.scaleSqrt().domain([0, max]).range([0, cw / 2 - 0.5]);
      let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="People by book">`;
      let lastSec = null;
      BOOKS.forEach((b, i) => {
        const x = left + i * cw + cw / 2;
        if (b.section !== lastSec) {
          svg += `<line x1="${x - cw / 2}" x2="${x - cw / 2}" y1="${top - 100}" y2="${H}" stroke="var(--line)"/>`;
          // a one-book section in the middle (Acts) has no room for its name: the book name below says it
          if (i === BOOKS.length - 1 || BOOKS[i + 1].section === b.section) svg += `<text x="${x - cw / 2 + 3}" y="${top - 92}" font-size="10" style="fill:var(--gold)" font-weight="700">${esc((es ? SEC_ES_SHORT[b.section] || b.section : b.section).toUpperCase())}</text>`;
          lastSec = b.section;
        }
        svg += `<text transform="translate(${x + 3},${top - 6}) rotate(-60)" font-size="10.5"${DEUTERO.has(b.id) ? ' style="fill:var(--rubric)"' : ""}>${esc(bookLabel(b.id))}</text>`;
      });
      rows.forEach((p, j) => {
        const y = top + j * rh;
        svg += `<g class="row" data-id="${p.id}"><rect class="hl" x="0" y="${y}" width="${W}" height="${rh}" fill="transparent"/>`;
        const nm = p.name.length > 24 ? p.name.slice(0, 23) + "…" : p.name;
        svg += `<text x="${left - 8}" y="${y + rh / 2 + 4}" text-anchor="end" font-size="12.5">${esc(nm)}</text>`;
        const c = eraColor(p.era);
        for (const [b, n] of Object.entries(p.books)) {
          const i = BOOKS.findIndex((x) => x.id === b);
          if (i < 0) continue;
          svg += `<circle cx="${left + i * cw + cw / 2}" cy="${y + rh / 2}" r="${Math.max(1.6, rs(n))}" fill="${c}"><title>${esc(p.name)} · ${esc(bookLabel(b))}: ${nVerses(n)}</title></circle>`;
        }
        svg += `</g>`;
      });
      $("#canon").innerHTML = svg + "</svg>";
    };
    sel.onchange = draw;
    $("#canon").onclick = (e) => { const g = e.target.closest(".row"); if (g) openPerson(g.dataset.id); };
    draw();
  }

  /* ---------- people directory ---------- */
  function renderPeople() {
    const es = window.I18N.lang === "es";
    $("#pera").innerHTML = `<option value="">${es ? "Todas las épocas" : "All eras"}</option>` + ERAS.map((e) => `<option value="${esc(e)}">${esc(eraName(e))}</option>`).join("");
    $("#pbook").innerHTML = `<option value="">${es ? "Todos los libros" : "All books"}</option>` + BOOKS.map((b) => `<option value="${b.id}">${esc(es ? window.I18N.T("books." + b.id) : b.name)}</option>`).join("");
    const draw = () => {
      const t = $("#pf").value.trim().toLowerCase(), era = $("#pera").value, bk = $("#pbook").value;
      const rows = PEOPLE.filter((p) => (!era || p.era === era) && (!bk || bk in p.books) &&
        (!t || p.name.toLowerCase().includes(t) || p.role.toLowerCase().includes(t) || p.aliases.some((a) => a.toLowerCase().includes(t))));
      rows.sort((a, b) => (bk ? (b.books[bk] || 0) - (a.books[bk] || 0) : 0) || b.mentions - a.mentions);
      $("#pcount").textContent = es ? `${rows.length} de ${PEOPLE.length} personas` : `${rows.length} of ${PEOPLE.length} people`;
      $("#plist").innerHTML = rows.slice(0, 400).map((p) => `<li><button data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.role)}${p.role && p.era ? " · " : ""}${esc(eraName(p.era))} · ${p.mentions} ${es ? "versículos" : "verses"}</span></button></li>`).join("");
    };
    ["#pf", "#pera", "#pbook"].forEach((s) => $(s).addEventListener("input", draw));
    $("#plist").onclick = (e) => { const b = e.target.closest("button[data-id]"); if (b) openPerson(b.dataset.id); };
    draw();
  }

  /* ---------- person panel ---------- */
  function chip(id, extra = "") {
    const p = P[id];
    return p ? `<button class="chip ${extra}" data-id="${id}">${esc(p.name)}</button>` : "";
  }
  function siblings(p) {
    const s = new Set();
    for (const par of [p.father, p.mother]) if (par && P[par]) P[par].children.forEach((c) => c !== p.id && s.add(c));
    return [...s];
  }
  function bookStrip(p) {
    const cw = 7, h = 90, base = 70, W = BOOKS.length * cw + 8;
    const idx = BOOKS.map((b) => b.id);
    const present = idx.map((id, i) => [i, p.books[id]]).filter(([, n]) => n !== undefined);
    const max = d3.max(present, (d) => d[1]) || 1;
    let svg = `<svg width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="Books ${esc(p.name)} appears in">`;
    // arcs weave each appearance to the next one in canonical order
    for (let k = 1; k < present.length; k++) {
      const x1 = 4 + present[k - 1][0] * cw + cw / 2, x2 = 4 + present[k][0] * cw + cw / 2;
      const r = (x2 - x1) / 2;
      svg += `<path d="M${x1},${base} A${r},${Math.min(r, base - 6)} 0 0 1 ${x2},${base}" fill="none" stroke="${eraColor(p.era)}" stroke-width="1.3" opacity=".75"/>`;
    }
    BOOKS.forEach((b, i) => {
      const n = p.books[b.id];
      const x = 4 + i * cw;
      const hh = n === undefined ? 3 : 4 + (n / max) * 14;
      svg += `<rect x="${x + 1}" y="${base + 2}" width="${cw - 2}" height="${hh}" rx="1" fill="${n === undefined ? "var(--line)" : eraColor(p.era)}"><title>${esc(bookLabel(b.id))}${n !== undefined ? `: ${nVerses(n)}` : ""}</title></rect>`;
    });
    const ntX = 4 + BOOKS.findIndex((b) => b.testament === "NT") * cw;
    svg += `<text x="4" y="${h - 1}" font-size="9">${esc(bookLabel("gen"))}</text><text x="${ntX}" y="${h - 1}" font-size="9">${esc(bookLabel("mat"))}</text><text x="${W - 4}" y="${h - 1}" font-size="9" text-anchor="end">${esc(bookLabel("rev"))}</text>`;
    return svg + "</svg>";
  }

  let current = null;
  const T = (k) => window.I18N.T(k);
  async function openPerson(id, push = true) {
    const p = P[id];
    if (!p) return;
    current = id;
    const seen = store.get("bpm.seen", {});
    if (!seen[id]) { seen[id] = 1; store.set("bpm.seen", seen); }
    if (push && location.hash.slice(1) !== id) history.replaceState(null, "", "#" + id);
    const names = [p.name, ...p.aliases];
    const sib = siblings(p);
    const fam = [
      [T("panel.parents"), [p.father, p.mother].filter(Boolean)],
      [T("panel.siblings"), sib],
      [T("panel.spouses"), p.spouses],
      [T("panel.children"), p.children],
    ].filter(([, a]) => a.length);
    const booksIn = Object.keys(p.books);
    $("#pbody").innerHTML = `
      <div class="p-eyebrow">${esc(p.role || (QES() ? "Persona" : "Person"))} · ${esc(eraName(p.era))}</div>
      <h2 class="p-name">${esc(p.name)}</h2>
      ${p.aliases.length ? `<div class="p-alias">${QES() && p.gender === "f" ? "También llamada" : T("panel.alias")} ${esc(p.aliases.join(", "))}</div>` : ""}
      ${p.feast ? `<div class="feast">${T("panel.feast")}: ${esc(p.feast)}</div>` : ""}
      <div class="p-actions">${"speechSynthesis" in window ? `<button class="ghost small" data-speak-person="${p.id}">${T("listen")}</button>` : ""}${window.claude?.use ? `<button class="ghost small" id="fixbtn">${T("panel.correction")}</button>` : ""}</div>
      <form id="fixform" class="fixform" hidden>
        <label for="fixfield">What needs fixing?</label>
        <select id="fixfield"><option>Summary</option><option>Catholic teaching</option><option>Family links</option><option>Passages</option><option>Feast day</option><option>Other</option></select>
        <label for="fixtext">Your correction (cite Scripture or the Catechism if you can)</label>
        <textarea id="fixtext" rows="4" required></textarea>
        <div class="gbtns"><button class="qnext" type="submit">Send correction</button><button class="ghost" type="button" id="fixcancel">Cancel</button></div>
        <p class="qmeta" id="fixmsg"></p>
      </form>
      ${p.summary ? `<div class="p-sec"><p>${esc(p.summary)}</p></div>` : ""}
      ${fam.length ? `<div class="p-sec"><h3>${T("panel.family")}</h3><div class="tree">${fam.map(([l, a]) => `<div class="gen"><span class="lbl">${l}</span>${a.map((x) => chip(x)).join("")}</div>`).join("")}</div></div>` : ""}
      ${p.relations.length ? `<div class="p-sec"><h3>${T("panel.connections")}</h3><ul class="rels">${p.relations.map((r) => `<li><span class="t">${esc(relType(r.type, p))}</span>${chip(r.to)}${r.ref ? `<button class="ref" data-ref="${esc(r.ref)}">${esc(refLabel(r.ref))}</button>` : ""}</li>`).join("")}</ul></div>` : ""}
      <div class="p-sec"><h3>${T("panel.across")}</h3>
        <p class="qmeta">${p.mentions
          ? (QES() ? `Nombrad${p.gender === "f" ? "a" : "o"} en ${nVerses(p.mentions)} de ${booksIn.length} libro${booksIn.length === 1 ? "" : "s"}.` : `Named in ${nVerses(p.mentions)} across ${booksIn.length} book${booksIn.length === 1 ? "" : "s"}.`)
          : `${QES() ? "Aparece en" : "Appears in"} ${booksIn.map((b) => bookLabel(b)).join(", ")}.`}</p>
        <div class="strip">${bookStrip(p)}</div></div>
      ${p.catholic ? `<div class="p-sec"><h3>${T("panel.catholic")}</h3><p class="catholic">${esc(p.catholic)}</p></div>` : ""}
      ${p.know.length ? `<div class="p-sec"><h3>${T("panel.know")}</h3><ul class="know">${p.know.map((k) => `<li>${esc(k)}</li>`).join("")}</ul></div>` : ""}
      ${p.keyPassages.length ? `<div class="p-sec"><h3>${T("panel.key")}</h3><div id="kp" class="p-sec" style="margin:0"><p class="loading">${QES() ? "Cargando la Escritura…" : "Loading Scripture…"}</p></div></div>` : ""}
      <div class="p-sec"><h3>${T("panel.every")} ${esc(p.name)}</h3><div id="allm"><p class="loading">${QES() ? "Cargando…" : "Loading…"}</p></div></div>`;
    $("#panel").hidden = false;
    $("#panel").scrollTop = 0;
    focusOnMap(id);

    await Promise.all([loadBible(), loadMentions()]);
    if (current !== id) return;
    const kp = $("#kp");
    if (kp) kp.innerHTML = p.keyPassages.map((ref) => {
      const r = parseRef(ref);
      return `<div class="passage"><h4>${esc(refLabel(ref))}</h4><p>${verses(r).map((v) => `<sup>${v.v}</sup>${highlight(v.t, names)}`).join(" ")}</p></div>`;
    }).join("");
    const m = MENTIONS[id] || {};
    const bks = Object.keys(m);
    $("#allm").innerHTML = bks.length ? bks.map((b) => {
      const refs = m[b].split(" ");
      return `<details class="bk" data-b="${b}"><summary>${esc(bookLabel(b))} <span>${refs.length}</span></summary><div class="vv"></div></details>`;
    }).join("") : `<p class="qmeta">${QES() ? `Ningún versículo nombra directamente a ${esc(p.name)} en esta traducción; mira los pasajes clave de arriba.` : `No verse names ${esc(p.name)} directly in this translation; see the key passages above.`}</p>`;
    $("#allm").querySelectorAll("details").forEach((d) => d.addEventListener("toggle", () => {
      const box = d.querySelector(".vv");
      if (!d.open || box.childElementCount) return;
      const b = d.dataset.b;
      box.innerHTML = m[b].split(" ").map((cv) => {
        const [c, v] = cv.split(":").map(Number);
        const t = v === 0 ? HEADINGS[b]?.[c] : BIBLE[b][c - 1][v - 1];
        return `<p><b>${v === 0 ? `${c}, ${QES() ? "título" : "title"}` : `${c}:${v}`}</b>${highlight(t || "", names)}</p>`;
      }).join("");
    }));
  }
  function setupPanel() {
    $("#pclose").onclick = closePanel;
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#panel").hidden) closePanel(); });
    $("#pbody").addEventListener("submit", sendCorrection);
    document.addEventListener("click", async (e) => {
      const go = e.target.closest("[data-go]");
      // a new hash routes by itself (hashchange); only a tap on the view already open needs routing by hand
      if (go) { e.preventDefault(); if (location.hash.slice(1) === go.dataset.go) route(); else location.hash = go.dataset.go; return; }
      const jr = e.target.closest("[data-journey]");
      if (jr) { journeyReq = jr.dataset.journey || null; store.set("bpm.journeyOpen", journeyReq); if (location.hash !== "#journeys") location.hash = "journeys"; else route(); return; }
      const sg = e.target.closest("[data-song]");
      if (sg) { subReq = sg.dataset.song || null; if (location.hash !== "#music") location.hash = "music"; else route(); return; }
      const sc = e.target.closest("[data-sac]");
      if (sc) { subReq = sc.dataset.sac || null; if (location.hash !== "#sacraments") location.hash = "sacraments"; else route(); return; }
      const c = e.target.closest(".chip[data-id], .potd[data-id], .rowlink[data-id]");
      if (c && !c.classList.contains("self")) return openPerson(c.dataset.id);
      const lg = e.target.closest("[data-lang]");
      if (lg) { window.I18N.set(lg.dataset.lang); return; }
      const stx = e.target.closest("[data-speak-text]");
      if (stx) return speak(stx.dataset.speakText, stx);
      const sp = e.target.closest("[data-speak-person]");
      if (sp) { const p = P[sp.dataset.speakPerson]; return speak(`${p.name}. ${p.summary} ${p.catholic}`, sp); }
      const sr = e.target.closest("[data-speak-ref]");
      if (sr) { await loadBible(); return speak(verses(parseRef(sr.dataset.speakRef)).map((v) => v.t).join(" "), sr); }
      if (e.target.closest("#fixbtn")) { $("#fixform").hidden = false; $("#fixtext").focus(); return; }
      if (e.target.closest("#fixcancel")) { $("#fixform").hidden = true; return; }
      const r = e.target.closest(".ref[data-ref]");
      if (r) {
        await loadBible();
        const ref = parseRef(r.dataset.ref);
        if (r.nextElementSibling?.classList.contains("passage")) { r.nextElementSibling.remove(); return; }
        const div = document.createElement("div");
        div.className = "passage"; div.style.flexBasis = "100%";
        div.innerHTML = `<p>${verses(ref).map((v) => `<sup>${v.v}</sup>${esc(v.t)}`).join(" ")}</p>`;
        r.after(div);
      }
    });
  }
  function closePanel() {
    $("#panel").hidden = true; current = null;
    if (G) { G.sel = null; G.draw(); }
    const v = store.get("bpm.view", "today"), rp = v === "read" && store.get("bpm.readPath", null);
    history.replaceState(null, "", "#" + (rp ? `read/${rp}` : v));
  }

  /* ---------- daily quiz ---------- */
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function todayKey() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
  const QES = () => window.I18N?.lang === "es";
  const QX = (en, es) => (QES() ? es : en);
  const LEVELS = { easy: { min: 40, get label() { return QX("Easy", "Fácil"); } }, medium: { min: 10, get label() { return QX("Medium", "Medio"); } }, hard: { min: 3, get label() { return QX("Hard", "Difícil"); } } };
  function makeQuiz(dateKey, level = "medium") {
    const R = rng([...(dateKey + level)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
    const pickFrom = (arr) => arr[Math.floor(R() * arr.length)];
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const lv = LEVELS[level];
    const notable = PEOPLE.filter((p) => p.summary.length > 80 && p.mentions >= lv.min && (level !== "hard" || p.mentions < 60));
    // four different choices: no repeats, and none that differs from another only by capitals or accents
    const flat = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const distract = (right, pool, n = 3) => {
      const opts = [right], seen = new Set([flat(right)]);
      let guard = 0;
      while (opts.length < n + 1 && pool.length && guard++ < 200) { const o = pickFrom(pool); if (!seen.has(flat(o))) { seen.add(flat(o)); opts.push(o); } }
      return shuffle(opts);
    };
    // blank the person's name as a whole word (so "Dan" leaves "Daniel" alone), accents and capitals included
    const LET = "A-Za-zÀ-ÖØ-öø-ÿ", ACC = { a: "[aáàâä]", e: "[eéèêë]", i: "[iíìîï]", o: "[oóòôö]", u: "[uúùûü]", n: "[nñ]" };
    const mask = (p, text) => {
      let t = text;
      for (const n of [p.name, ...p.aliases].filter(Boolean).sort((a, b) => b.length - a.length)) t = t.replace(new RegExp(`(^|[^${LET}])${flat(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[aeioun]/g, (c) => ACC[c])}(?![${LET}])`, "gi"), "$1____");
      return t;
    };
    const makers = [
      () => { // who is described
        const p = pickFrom(notable);
        const pool = notable.filter((x) => x.era === p.era && x.id !== p.id).map((x) => x.name);
        if (pool.length < 3) return null;
        return { prompt: `${QX("Who is this?", "¿Quién es?")} “${mask(p, p.summary)}”`, opts: distract(p.name, pool), answer: p.name, id: p.id };
      },
      () => { // parent
        const kids = notable.filter((p) => p.father && P[p.father]);
        const p = pickFrom(kids);
        const pool = PEOPLE.filter((x) => x.gender === "m" && x.children.length && x.era === P[p.father].era && x.id !== p.father).map((x) => x.name);
        if (pool.length < 3) return null;
        return { prompt: QX(`Who was the father of ${p.name}?`, `¿Quién fue el padre de ${p.name}?`), opts: distract(P[p.father].name, pool), answer: P[p.father].name, id: p.id };
      },
      () => { // spouse
        const ps = notable.filter((p) => p.spouses.length === 1);
        const p = pickFrom(ps); const s = p && P[p.spouses[0]];
        if (!s) return null;
        const pool = PEOPLE.filter((x) => x.gender === s.gender && x.spouses.length && x.id !== s.id).map((x) => x.name);
        return { prompt: QX(`Who was married to ${p.name}?`, `¿Con quién estuvo casado/a ${p.name}?`), opts: distract(s.name, pool), answer: s.name, id: p.id };
      },
      () => { // book most mentioned
        const p = pickFrom(notable.filter((x) => Object.keys(x.books).length >= 2));
        const [best] = Object.entries(p.books).sort((a, b) => b[1] - a[1]);
        const bn = (id) => (QES() ? window.I18N.T("books." + id) : BOOK[id].name);
        // a book that ties for the most mentions would be a second right answer, so it is not offered
        return { prompt: QX(`In which book is ${p.name} mentioned most often?`, `¿En qué libro se menciona más a ${p.name}?`), opts: distract(bn(best[0]), BOOKS.filter((b) => (p.books[b.id] || 0) < best[1]).map((b) => bn(b.id))), answer: bn(best[0]), id: p.id };
      },
      () => { // feast
        const fs = PEOPLE.filter((p) => p.feast);
        if (fs.length < 4) return null;
        const p = pickFrom(fs);
        return { prompt: QX(`On what day does the Church celebrate ${p.name}?`, `¿Qué día celebra la Iglesia a ${p.name}?`), opts: distract(p.feast, [...new Set(fs.map((x) => x.feast))]), answer: p.feast, id: p.id };
      },
      () => { // fact
        const p = pickFrom(notable.filter((x) => x.know.length));
        const pool = notable.filter((x) => x.id !== p.id && x.era === p.era).map((x) => x.name);
        if (pool.length < 3) return null;
        return { prompt: `${QX("Which person fits this fact?", "¿Qué persona corresponde a este dato?")} “${mask(p, pickFrom(p.know))}”`, opts: distract(p.name, pool), answer: p.name, id: p.id };
      },
    ];
    const qs = [], used = new Set();
    let guard = 0;
    // five questions about five different people, each with a full set of four choices
    while (qs.length < 5 && guard++ < 300) {
      const q = makers[qs.length % makers.length === 4 && R() < 0.5 ? 4 : Math.floor(R() * makers.length)]();
      if (q && !used.has(q.prompt) && !used.has(q.id) && q.opts.length === 4) { used.add(q.prompt); used.add(q.id); qs.push(q); }
    }
    return qs;
  }
  function renderQuiz(root) {
    const key = todayKey();
    const level = store.get("bpm.quizLevel", "medium");
    const qs = makeQuiz(key, level);
    // today's progress is kept per level and language, so trying another level does not wipe a finished round
    let saved = store.get("bpm.quiz", null);
    if (!saved || saved.day !== key || typeof saved.runs !== "object" || !saved.runs) saved = { day: key, runs: {} };
    const run = `${level}.${window.I18N.lang}`;
    let st = saved.runs[run];
    if (!st || !Array.isArray(st.picks) || st.picks.length > qs.length || !(st.i >= 0)) st = { i: 0, picks: [] };
    st.i = Math.min(st.i, st.picks.length);
    saved.runs[run] = st;
    const hist = store.get("bpm.quizHist", {});
    const save = () => store.set("bpm.quiz", saved);
    const draw = () => {
      // the last answer gets its "Correct" or "The answer is…" like the others; results come after See results
      const full = st.picks.length >= qs.length, done = full && st.i >= qs.length;
      const score = st.picks.filter((x, i) => x === qs[i].answer).length;
      const dots = qs.map((q, i) => `<i class="${i < st.picks.length ? (st.picks[i] === q.answer ? "ok" : "no") : i === st.i ? "cur" : ""}"></i>`).join("");
      let body;
      if (full && qs.length) {
        // the day's first finished round is the one that counts; replaying another level does not rewrite it
        if (hist[key] === undefined) { hist[key] = score; store.set("bpm.quizHist", hist); }
        const gs = store.get("bpm.g.quiz", { days: {} }); if (!gs.days || typeof gs.days !== "object") gs.days = {}; if (!gs.days[key]) { gs.days[key] = { score, level }; store.set("bpm.g.quiz", gs); window.BPM_HABIT?.mark("game", key); }
      }
      const streak = window.BPM_GAMES.streak("quiz");
      if (done) {
        body = `<div class="qcard"><h2>${QX(`${score} of ${qs.length} today`, `${score} de ${qs.length} hoy`)}</h2>
          <p class="qexp">${score === qs.length ? QX("A perfect round.", "¡Ronda perfecta!") : QX("Open the people you missed to read their stories.", "Abre las personas que fallaste para leer su historia.")} ${QX("A new quiz arrives tomorrow.", "Mañana llega un nuevo quiz.")}</p>
          <div class="tree">${qs.map((q, i) => `<div class="gen"><span class="lbl">${st.picks[i] === q.answer ? QX("Right", "Bien") : QX("Missed", "Fallada")}</span>${chip(q.id)}</div>`).join("")}</div>
          <button class="qnext" id="qshare">${QX("Share result", "Compartir resultado")}</button></div>`;
      } else {
        const q = qs[st.i];
        const answered = st.picks.length > st.i;
        body = `<div class="qcard"><div class="qprompt">${esc(q.prompt)}</div>
          <div class="qopts">${q.opts.map((o) => {
            const cls = answered ? (o === q.answer ? "right" : o === st.picks[st.i] ? "wrong" : "") : "";
            return `<button class="${cls}" data-o="${esc(o)}" ${answered ? "disabled" : ""}>${esc(o)}</button>`;
          }).join("")}</div>
          ${answered ? `<p class="qexp">${st.picks[st.i] === q.answer ? QX("Correct.", "¡Correcto!") : QX(`The answer is ${esc(q.answer)}.`, `La respuesta es ${esc(q.answer)}.`)} ${chip(q.id)}</p><button class="qnext">${st.i + 1 < qs.length ? QX("Next question", "Siguiente pregunta") : QX("See results", "Ver resultados")}</button>` : ""}
        </div>`;
      }
      const focused = document.activeElement?.closest?.(".quiz") ? document.activeElement : null;
      root.innerHTML = `<div class="quiz game"><div class="ghead"><button class="back" data-go="play">‹ ${QX("Games", "Juegos")}</button><h1>${QX("Daily Quiz", "Quiz diario")}</h1><span class="qmeta">${QX(streak === 1 ? "1 day streak" : `${streak} day streak`, streak === 1 ? "racha de 1 día" : `racha de ${streak} días`)}</span></div>
        <div class="levels" role="group" aria-label="${QX("Difficulty", "Dificultad")}">${Object.entries(LEVELS).map(([k, v]) => `<button class="${k === level ? "on" : ""}" data-level="${k}" aria-pressed="${k === level}">${v.label}</button>`).join("")}</div>
        <div class="dots" role="img" aria-label="${QX(`Question ${Math.min(st.i + 1, qs.length)} of ${qs.length}, ${score} right so far`, `Pregunta ${Math.min(st.i + 1, qs.length)} de ${qs.length}, ${score} correctas`)}">${dots}</div><div aria-live="polite">${body}</div></div>`;
      // the page is redrawn on every answer; put the keyboard back on what comes next
      if (focused) (root.querySelector(".qnext") || root.querySelector(".qopts button:not(:disabled)") || root.querySelector(".back"))?.focus({ preventScroll: true });
    };
    // (the Play view is shared with the other games, which clear this handler when they mount)
    root.onclick = (e) => {
      if (!root.querySelector(".quiz")) return;
      const sh = e.target.closest("#qshare");
      if (sh) {
        // right and wrong in order, never the questions or the answers
        const n = Math.floor((Date.parse(key) - Date.parse("2026-10-20")) / 864e5) + 1, score = st.picks.filter((x, i) => x === qs[i].answer).length;
        window.BPM_HABIT.share(`The Daily Catholic · ${QX("Daily Quiz", "Quiz diario")} #${n}\n${qs.map((q, i) => (st.picks[i] === q.answer ? "✝️" : "▫️")).join("")} ${score}/${qs.length}\n${window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/"}`, sh,
          { title: QX("Daily Quiz", "Quiz diario"), sub: `#${n} · ${new Date(key + "T12:00").toLocaleDateString(window.I18N.locale(), { month: "long", day: "numeric", year: "numeric" })}`, cells: [qs.map((q, i) => (st.picks[i] === q.answer ? "on" : "off"))], big: `${score} / ${qs.length}` });
        return;
      }
      const lv = e.target.closest("[data-level]");
      if (lv) { store.set("bpm.quizLevel", lv.dataset.level); renderQuiz(root); return; }
      const o = e.target.closest(".qopts button[data-o]");
      if (o && st.picks.length === st.i && st.i < qs.length) { st.picks.push(o.dataset.o); save(); draw(); return; }
      if (e.target.closest(".qnext") && st.picks.length > st.i) { st.i++; save(); draw(); return; }
    };
    draw();
  }

  /* ---------- listen (text to speech) ---------- */
  let speaking = null;
  function speak(text, btn) {
    const ss = window.speechSynthesis;
    if (!ss) return;
    const L0 = window.I18N.T("listen"), S0 = window.I18N.T("stop");
    if (speaking === btn) { ss.cancel(); btn.textContent = L0; speaking = null; return; }
    ss.cancel();
    if (speaking) speaking.textContent = L0;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = btn.dataset.speakRef || btn.dataset.speakPerson ? "en-US" : window.I18N.locale();
    u.rate = 0.95;
    u.onend = () => { if (speaking === btn) { btn.textContent = L0; speaking = null; } };
    speaking = btn; btn.textContent = S0;
    ss.speak(u);
  }

  /* ---------- corrections ---------- */
  let dbP = null, userP = null;
  const useCap = (n) => (window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null));
  const db = () => (dbP ??= useCap("db"));
  const user = () => (userP ??= useCap("user"));
  async function sendCorrection(e) {
    if (e.target.id !== "fixform") return;
    e.preventDefault();
    const msg = $("#fixmsg"), text = $("#fixtext").value.trim();
    if (!text) return;
    const [d, u] = await Promise.all([db(), user()]);
    const uid = u && (await u.id());
    if (!d || !uid) { msg.textContent = "Corrections can only be sent while signed in to Claude on this page."; return; }
    msg.textContent = "Sending…";
    try {
      const ref = d.doc(`corrections/${uid}`);
      const snap = await ref.get();
      const reports = (snap.exists && Array.isArray(snap.data?.reports) ? snap.data.reports : []).slice(-199);
      reports.push({ person: current, field: $("#fixfield").value, text: text.slice(0, 2000), at: new Date().toISOString() });
      await ref.set({ reports });
      $("#fixtext").value = "";
      msg.textContent = "Thank you. Your correction was sent for review.";
    } catch {
      msg.textContent = "Your correction could not be sent. Your sharing level may not allow it; ask the owner for Contributor access.";
    }
  }

  /* ---------- progress ---------- */
  const explored = () => Object.keys(store.get("bpm.seen", {})).length;
  function badges() {
    const n = explored(), seen = store.get("bpm.seen", {});
    const games = ["pilgrim", "loaves", "threads", "links", "acrostic", "tap", "quiz"];
    const plays = games.reduce((a, g) => a + Object.keys(store.get(`bpm.g.${g}`, { days: {} }).days).length, 0);
    const best = Math.max(0, ...games.map((g) => window.BPM_GAMES?.streak(g) || 0));
    const apostles = ["peter", "andrew", "james-son-of-zebedee", "john-apostle", "philip-apostle", "bartholomew", "matthew", "thomas", "james-son-of-alphaeus", "jude-thaddeus", "simon-the-zealot", "matthias"];
    const deutero = PEOPLE.filter((p) => ["restoration"].includes(p.section) && p.mentions >= 5).map((p) => p.id);
    const B = (en, es) => (window.I18N.lang === "es" ? es : en);
    return [
      { name: B("First Steps", "Primeros pasos"), desc: B("Open your first person", "Abre tu primera persona"), got: n >= 1 },
      { name: B("Disciple", "Discípulo"), desc: B("Open 25 people", "Abre 25 personas"), got: n >= 25 },
      { name: B("Scribe", "Escriba"), desc: B("Open 100 people", "Abre 100 personas"), got: n >= 100 },
      { name: B("Doctor of the Church", "Doctor de la Iglesia"), desc: B("Open 400 people", "Abre 400 personas"), got: n >= 400 },
      { name: B("The Twelve", "Los Doce"), desc: B("Meet every apostle", "Conoce a todos los apóstoles"), got: apostles.every((a) => seen[a]) },
      { name: B("Deuterocanon", "Deuterocanónicos"), desc: B("Meet 15 people from Tobit to Maccabees", "Conoce a 15 personas de Tobías a Macabeos"), got: deutero.filter((id) => seen[id]).length >= 15 },
      { name: B("Faithful", "Fiel"), desc: B("A 7-day game streak", "Una racha de 7 días en un juego"), got: best >= 7 },
      { name: B("Pilgrim", "Peregrino"), desc: B("Play 30 daily games", "Juega 30 juegos diarios"), got: plays >= 30 },
    ];
  }

  /* ---------- Spanish profiles: swap display fields in place, keep English for search/masking ---------- */
  let PEOPLE_ES = null, RELS_ES = null;
  // a connection label ("killed by") in the reader's language; "{o}"/"{a}" agree with the person the panel is about
  const relType = (t, p) => { const s = QES() && RELS_ES?.[t]; if (!s) return t; const f = p?.gender === "f"; return s.replace(/\{o\}/g, f ? "a" : "o").replace(/\{a\}/g, f ? "a" : ""); };
  async function applyPeopleLang() {
    const es = window.I18N.lang === "es";
    if (es && !PEOPLE_ES) { try { [PEOPLE_ES, RELS_ES] = await Promise.all([getJSON("data/people_es.json"), getJSON("data/relations_es.json").catch(() => ({}))]); } catch { PEOPLE_ES = {}; } }
    for (const p of PEOPLE) {
      if (es) {
        const o = PEOPLE_ES[p.id];
        if (!o) continue;
        p._en ??= { name: p.name, role: p.role, summary: p.summary, catholic: p.catholic, know: p.know, feast: p.feast, aliases: p.aliases };
        Object.assign(p, { name: o.name || p._en.name, role: o.role || p._en.role, summary: o.summary || p._en.summary, catholic: o.catholic || p._en.catholic,
          know: o.know?.length ? o.know : p._en.know, feast: o.feast ?? p._en.feast,
          aliases: o.name && o.name !== p._en.name ? [...p._en.aliases, p._en.name] : p._en.aliases });
      } else if (p._en) Object.assign(p, p._en);
    }
  }

  /* ---------- boot ---------- */
  async function boot() {
    buildEraColors();
    try {
      const d = await getJSON("data/people.json");
      BOOKS = d.books; BOOK = Object.fromEntries(BOOKS.map((b) => [b.id, b]));
      PEOPLE = d.people; P = Object.fromEntries(PEOPLE.map((p) => [p.id, p]));
    } catch (e) {
      $("main").innerHTML = `<p class="loading">The people data could not load (${esc(e.message)}). Reload the page to try again.</p>`;
      return;
    }
    window.BPM = {
      store, getJSON, esc, chip, sheet, newDots, refLabel, bookLabel, eraName, inRef, parseRef, verses, loadBible, loadMentions, openPerson, explored, badges, db, user, _quiz: makeQuiz,
      get PEOPLE() { return PEOPLE; }, get P() { return P; }, get BOOKS() { return BOOKS; }, MENTIONS: () => MENTIONS, bibleReady: () => !!BIBLE && !!MENTIONS, textReady: () => !!BIBLE,
    };
    if (window.BPM_CONFIG?.donateUrl) { const g = document.getElementById("givelink"); if (g) g.hidden = false; }
    setupSearch(); setupPanel();
    window.addEventListener("hashchange", route);
    // the app left open overnight, or reopened from the background: show the new day, not yesterday's page and puzzles
    const newDay = () => { if (document.visibilityState === "visible" && routedDay && routedDay !== todayKey()) route(); };
    document.addEventListener("visibilitychange", newDay);
    window.addEventListener("focus", newDay);
    window.addEventListener("pageshow", newDay);
    window.I18N.on(async () => {
      await applyPeopleLang();
      rendered.mass = false; rendered.canon = rendered.people = false;
      if (G) { buildEraColors(); G.draw(); }
      if (current) openPerson(current, false);
      route();
    });
    await applyPeopleLang();
    route();
    // the Bible text (about 4.7 MB) is not fetched here: each view that shows Scripture loads it when opened, and the
    // service worker saves a copy in the background on the first visit, for offline use
  }
  boot();
})();
