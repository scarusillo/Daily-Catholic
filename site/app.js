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
  const QES = () => window.I18N?.lang === "es"; // is the app in Spanish right now
  const nVerses = (n) => (QES() ? `${n} versículo${n === 1 ? "" : "s"}` : `${n} verse${n === 1 ? "" : "s"}`);
  const DEUTERO = new Set(["tob", "jdt", "1ma", "2ma", "wis", "sir", "bar"]);
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const store = {
    // family mode (family.js) may give a game key its own place for whoever is playing; otherwise k is used as it is
    get(k, d) { k = window.BPM_FAMILY?.key(k) ?? k; try { const v = localStorage.getItem(k); return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } },
    // progress changed: the phone app's mirror and the optional account save a copy (debounced there)
    set(k, v) { k = window.BPM_FAMILY?.key(k) ?? k; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } if (k !== "bpm.view" && k !== "bpm.readPath") window.BPM_HABIT?.saved?.(); },
  };

  let HEADINGS = {}, BOOKS = [], BOOK = {}, PEOPLE = [], P = {}, MENTIONS = null, BIBLE = null, biblePromise = null;
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const eraIdx = (e) => { const i = ERAS.indexOf(e); return i < 0 ? 5 : i; };
  const noEra = () => "#888";
  let eraColor = noEra;
  function buildEraColors() {
    if (!window.d3) return;
    const a = cssVar("--gold"), b = cssVar("--lapis");
    const mid = cssVar("--rubric");
    const s = d3.scaleLinear().domain([0, 5, 10]).range([a, mid, b]).interpolate(d3.interpolateLab);
    eraColor = (e) => s(eraIdx(e));
  }

  /* ---------- data ---------- */
  // one request per file: callers that ask at the same time (or later) share it; a failed one is forgotten so the next
  // ask tries again. The map is shared with season.js, which reads the calendar before this file has loaded.
  const JSONS = (window.BPM_JSON ??= {});
  function getJSON(u) {
    return (JSONS[u] ??= fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); })
      .catch((e) => { delete JSONS[u]; throw e; }));
  }
  // d3 (about 90 KB) is only for the map, the canon chart, the people pages and the two map games: it is fetched the
  // first time one of them opens, never on Today
  let d3P = null;
  function loadD3() {
    if (window.d3) { if (eraColor === noEra) buildEraColors(); return Promise.resolve(); }
    return (d3P ??= new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "vendor/d3.min.js";
      s.onload = () => { buildEraColors(); res(); };
      s.onerror = () => { d3P = null; s.remove(); rej(new Error("d3 did not load")); };
      document.head.append(s);
    }));
  }
  function loadBible() {
    biblePromise ??= getJSON("data/bible.json").then((d) => {
      BIBLE = {};
      for (const b of d.books) { BIBLE[b.id] = b.chapters; if (b.headings) HEADINGS[b.id] = b.headings; }
    });
    return biblePromise;
  }
  async function loadMentions() { MENTIONS ??= await getJSON("data/mentions.json"); return MENTIONS; }

  // The Spanish Bible (Torres Amat, scripts/bible_es/build.py): two files, Old and New Testament, fetched only when the
  // app is in Spanish and a passage of that testament is shown. They are laid out on the English grid (the app's
  // references), so chapters[c-1][v-1] is the Spanish for English c:v; null there means "said in the verse before"
  // (where Torres Amat has one verse for two), "" means Torres Amat has nothing at that place.
  const BIBLE_ES = {}, HEADINGS_ES = {}, VULGATE = {}, esParts = {};
  const NT = new Set("mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti 2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud rev".split(" "));
  const esPart = (b) => (NT.has(b) ? "nt" : "ot");
  function loadBibleES(b) {
    return Promise.all((b ? [esPart(b)] : ["ot", "nt"]).map((p) => (esParts[p] ??= getJSON(`data/bible_es_${p}.json`).then((d) => {
      for (const x of d.books) { BIBLE_ES[x.id] = x.chapters; if (x.headings) HEADINGS_ES[x.id] = x.headings; if (x.vulgate) VULGATE[x.id] = x.vulgate; }
    }).catch((e) => { delete esParts[p]; throw e; }))));
  }
  function versesES(r) {
    if (r.segs) { const seen = new Set(); return r.segs.flatMap((s) => versesES({ b: r.b, ...s })).filter((v) => !seen.has(`${v.c}:${v.v}`) && seen.add(`${v.c}:${v.v}`)); }
    const out = [], chs = BIBLE_ES[r.b];
    for (let c = r.c1; c <= r.c2 && c <= chs.length; c++) {
      const ch = chs[c - 1];
      let lo = c === r.c1 ? r.v1 : 1;
      const hi = c === r.c2 ? Math.min(r.v2, ch.length) : ch.length;
      if (lo === 1 && HEADINGS_ES[r.b]?.[c]) out.push({ c, v: "", t: HEADINGS_ES[r.b][c] });
      // a passage that starts inside a verse Torres Amat joins to the one before starts at that verse
      while (lo > 1 && ch[lo - 1] === null) lo--;
      if (ch[lo - 1] === null && c > 1) { const pc = chs[c - 2]; let pv = pc.length; while (pv > 1 && pc[pv - 1] === null) pv--; if (pc[pv - 1]) out.push({ c: c - 1, v: pv, t: pc[pv - 1], to: pv }); }
      for (let v = lo; v <= hi; v++) {
        if (!ch[v - 1]) continue;
        let to = v;
        while (ch[to] === null) to++;
        out.push({ c, v, t: ch[v - 1], to });
      }
    }
    return out;
  }
  // the language Scripture is shown in: the app's, unless a block asks for the English (data-tl="en")
  const textLang = (el) => (el?.dataset?.tl || (QES() ? "es" : "en"));
  const hasText = (lang, b) => (lang === "es" ? !!BIBLE_ES[b] : !!BIBLE);
  const loadText = (lang, b) => (lang === "es" ? loadBibleES(b) : loadBible());
  const textOf = (r, lang = textLang()) => (lang === "es" ? versesES(r) : verses(r));
  const vnum = (v) => (v.to && v.to !== v.v ? `${v.v}–${v.to}` : v.v);
  // a passage as HTML: verse numbers and text, names marked when asked
  const passageHTML = (r, lang, names) => textOf(r, lang).map((v) => `<sup>${vnum(v)}</sup>${names ? highlight(v.t, names) : esc(v.t)}`).join(" ");
  // every <p data-ref> under el that is still empty (or "…") gets its text, once that testament has loaded
  function fillText(el) {
    for (const p of el.querySelectorAll("p[data-ref]")) {
      // not yet what is inside something still closed ("Ver en inglés" under an opened reading)
      if ((p.textContent && p.textContent !== "…") || p.closest("details:not([open])")) continue;
      const r = parseRef(p.dataset.ref), lang = textLang(p);
      if (!r) continue;
      // a quoted line (data-plain) is the words alone, in quotation marks; a passage has its verse numbers
      const put = () => { if (p.hasAttribute("data-plain")) p.textContent = `“${textOf(r, lang).filter((v) => v.v).map((v) => v.t).join(" ")}”`; else p.innerHTML = passageHTML(r, lang); };
      if (hasText(lang, r.b)) { put(); continue; }
      p.textContent = "…";
      loadText(lang, r.b).then(() => { if (p.isConnected && p.textContent === "…") put(); })
        .catch(() => { p.textContent = QES() ? "No se pudo cargar el texto. Revisa tu conexión." : "The text could not load. Check your connection."; });
    }
  }
  // in Spanish, a passage in Spanish with its English behind "Ver en inglés" (filled when opened); in English, the passage
  const textBlock = (ref, { listen = true, head = "" } = {}) => {
    const sp = (tl) => (listen && "speechSynthesis" in window ? `<button class="ghost small" data-speak-ref="${esc(ref)}"${tl ? ` data-tl="${tl}"` : ""}>${esc(window.I18N.T(tl === "en" ? "listenEn" : "listen"))}</button>` : "");
    if (!QES()) return `<div class="passage">${head}<p data-ref="${esc(ref)}"></p>${sp()}</div>`;
    return `<div class="passage">${head}<p data-ref="${esc(ref)}" lang="es"></p>${sp()}</div><details class="enpass"><summary>Ver en inglés</summary><div class="passage"><p data-ref="${esc(ref)}" data-tl="en" lang="en"></p>${sp("en")}</div></details>`;
  };

  // "gen 3:9-15, 20" / "eph 1:3-6, 11-12" / "isa 7:10-14, 8:10": the Lectionary skips verses, so a reference may have
  // several comma-separated pieces (a verse range in the same chapter, or a new chapter:verse). c1..v2 is the whole span;
  // segs (only when there is more than one piece) are the verses actually read.
  // A Lectionary half-verse ("isa 7:10-14a", "luk 1:5b-17") reads as the whole verse: the label keeps the "a"/"b".
  function parseRef(s) {
    s = String(s || "").replace(/(\d)[abc](?=$|[-,])/g, "$1");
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
      // verses the text leaves out (Luke 17:36, Acts 8:37 …) are skipped, as the Lectionary skips them
      for (let v = lo; v <= hi; v++) if (ch[v - 1]) out.push({ c, v, t: ch[v - 1] });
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
  const VIEWS = ["today", "pray", "map", "canon", "people", "journeys", "play", "music", "sacraments", "mass", "about", "me", "read", "cards"];
  const PRAY_VIEWS = ["pray", "rosary", "chaplet", "confession", "massguide", "decade", "angelus", "examen", "stations"];
  const GAME_VIEWS = ["pilgrim", "loaves", "threads", "links", "tap", "picture", "crossword"];
  // games that were retired (the daily quiz, the hidden-name acrostic): old links and bookmarks land on the Play hub
  const RETIRED_GAMES = ["quiz", "acrostic"];
  const BIBLE_SECTIONS = ["read", "journeys", "people", "map", "canon"];
  // which tab of the five lights up for each page
  const TAB_OF = { map: "bible", canon: "bible", people: "bible", read: "bible", journeys: "bible", music: "pray", sacraments: "pray", mass: "pray", about: "me", me: "me", cards: "me" };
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
    if (RETIRED_GAMES.includes(h)) { h = "play"; history.replaceState(null, "", "#play"); }
    if (query && GAME_VIEWS.includes(h)) { try { if (window.BPM_SHARE?.takeChallenge(h, query)) window.BPM_COUNT?.event(`challenge/${h}/opened`); } catch { /* ignored */ } }
    if (query || pm) history.replaceState(null, "", "#" + h);
    if (h === "collection") h = "me"; // the old name of the Me page
    let anchor = null, readPath = null;
    if (h === "privacy" || h === "credits" || h === "backup") { anchor = h; }
    if (/^read\//.test(h)) { readPath = h.slice(5); h = "read"; }
    let view = VIEWS.includes(h) || GAME_VIEWS.includes(h) || PRAY_VIEWS.includes(h) || ["confess", "myparish"].includes(h) ? h : anchor === "backup" ? "me" : anchor ? "about" : null;
    // the first visit draws Today at once; any other page (or a person's address) waits for the people file
    if (!peopleOK && (view ? view !== "today" : !!h)) return waitPeople(view || "today");
    if (!view && P[h]) { openPerson(h, false); view = store.get("bpm.view", "today"); if (view === "read") readPath = store.get("bpm.readPath", null); }
    view ||= "today";
    const section = GAME_VIEWS.includes(view) ? "play" : PRAY_VIEWS.includes(view) ? "pray" : ["confess", "myparish"].includes(view) ? "mass" : view;
    for (const v of VIEWS) $(`#view-${v}`).hidden = v !== section;
    const tab = TAB_OF[section] || section;
    document.querySelectorAll(".tabs a, .dock a").forEach((a) => { const on = a.dataset.view === tab; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    const bh = $("#biblehead");
    bh.hidden = !BIBLE_SECTIONS.includes(section);
    const crumb = ["music", "sacraments", "mass"].includes(section) ? "pray" : section === "about" || section === "cards" ? "me" : null, cb = $("#prayback");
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
    else if (section === "pray") window.BPM_PRAY.render(view, el);
    else if (section === "music") window.BPM_PARISH.renderMusic(el, subReq);
    else if (section === "sacraments") window.BPM_PARISH.renderSacraments(el, subReq);
    else if (section === "about") { window.BPM_ABOUT.renderAbout(el); if (anchor) setTimeout(() => document.getElementById(anchor)?.scrollIntoView(), 0); }
    else if (section === "me") { window.BPM_HABIT.renderCollection(el).then(() => { if (anchor) document.getElementById(anchor)?.scrollIntoView(); }); if (anchor) setTimeout(() => document.getElementById(anchor)?.scrollIntoView(), 0); }
    else if (section === "cards") window.BPM_CARDS?.render(el);
    else if (section === "read") renderRead(el, readPath);
    else if (view === "myparish") { rendered.mass = "parish"; window.BPM_ABOUT.renderParish(el); }
    else if (section === "mass") {
      const mode = view === "confess" ? "confession" : "mass";
      if (rendered.mass !== mode) { rendered.mass = mode; window.BPM_PARISH.renderFinder(el, mode); }
    }
    else if (section === "play") window.BPM_GAMES.mount(view, el);
    else if (!rendered[view]) { rendered[view] = true; loadD3().then(() => { ({ map: renderMap, canon: renderCanon, people: renderPeople })[view](); }).catch(() => { rendered[view] = false; }); }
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
    const from = document.activeElement;
    $("#pbody").innerHTML = html;
    panelShown(from);
    $("#panel").scrollTop = 0;
    $("#panel").classList.remove("enter"); void $("#panel").offsetWidth; $("#panel").classList.add("enter");
    $("#pclose").focus({ preventScroll: true });
  }
  /* the panel is a dialog: named by its heading, modal where it covers the page (phones), and focus goes back where it came from */
  let panelFrom = null, panelFromSel = null;
  function panelShown(a) {
    const pn = $("#panel"), page = a && a !== document.body && a.isConnected && !pn.contains(a); // (a control inside the old content is gone by now)
    if (pn.hidden || page) {
      panelFrom = page ? a : null;
      // the page under the panel can redraw meanwhile: remember how to find the same control again
      const da = panelFrom && [...panelFrom.attributes].find((x) => x.name.startsWith("data-"));
      panelFromSel = !panelFrom ? null : panelFrom.id ? "#" + CSS.escape(panelFrom.id) : da ? `${panelFrom.tagName.toLowerCase()}[${da.name}="${CSS.escape(da.value)}"]` : null;
    }
    pn.hidden = false;
    const es = window.I18N.lang === "es";
    $("#pclose").setAttribute("aria-label", es ? "Cerrar" : "Close");
    pn.setAttribute("aria-label", ($("#pbody h2")?.textContent || $("#pbody h1")?.textContent || "").trim() || (es ? "Detalles" : "Details"));
    if (matchMedia("(max-width: 640px)").matches) pn.setAttribute("aria-modal", "true"); else pn.removeAttribute("aria-modal");
  }
  // Tab stays inside the open modal that has no keyboard handling of its own (Start today, the welcome, the panel on a phone)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.defaultPrevented) return;
    const ds = [...document.querySelectorAll('[aria-modal="true"]')].filter((d) => !d.closest("[hidden]") && d.getClientRects().length), top = ds[ds.length - 1];
    if (!top || !top.matches(".ritual, .welcomex, #panel")) return;
    const f = [...top.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, summary, [tabindex]:not([tabindex="-1"])')].filter((x) => x.getClientRects().length && !x.closest("[hidden]") && !x.closest("details:not([open]) > :not(summary)"));
    if (!f.length) return;
    const i = f.indexOf(document.activeElement), first = f[0], last = f[f.length - 1];
    if (i < 0) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && i === 0) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); first.focus(); }
  });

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
        <div class="ghead"><h1>${X("The Bible", "La Biblia")}</h1><span class="qmeta">${X("73 books · World English Bible, Catholic Edition", "73 libros · Traducción de Torres Amat (1825), dominio público")}</span></div>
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
    const tl = textLang();
    if (!hasText(tl, bk.id)) root.innerHTML = `<div class="reader">${head}<div class="skel"><i></i><i></i><i></i><i></i><i></i></div></div>`;
    try { await loadText(tl, bk.id); } catch { root.innerHTML = `<div class="reader">${head}<p class="loading">${X("The Bible text could not load. Check your connection and try again.", "No se pudo cargar el texto bíblico. Revisa tu conexión e inténtalo de nuevo.")}</p></div>`; return; }
    if (root.hidden || store.get("bpm.readPath", "") !== `${bk.id}/${chs}`) return;
    const vs = textOf({ b: bk.id, c1: c, v1: 1, c2: c, v2: 999 }, tl);
    // Torres Amat numbers the Psalms as the Greek and Latin do (Psalm 23 is its 22); Tobit and Judith follow the Vulgate's
    // own text, which differs from the Greek the English follows, so verse numbers there only roughly match
    const vul = es && bk.id === "psa" ? +(VULGATE.psa?.[c] || c) : c;
    const esNote = !es ? "" : `<p class="qmeta esbible">Traducción de Torres Amat (1825), dominio público. ${vul !== c ? `En esa Biblia ${c === 116 ? "son los Salmos 114 y 115" : c === 147 ? "son los Salmos 146 y 147" : `es el Salmo ${vul}`}; aquí se usa la numeración de la Misa. ` : ""}${bk.id === "tob" || bk.id === "jdt" ? "En este libro sigue el texto de la Vulgata, distinto del griego: la numeración de los versículos es aproximada. " : ""}</p>`;
    const ref = `${bk.id} ${c}`, prev = c > 1 ? `${bk.id}/${c - 1}` : null, next = c < bk.chapters ? `${bk.id}/${c + 1}` : null;
    window.BPM_HABIT?.collect("books", bk.id);
    root.innerHTML = `<article class="reader chapter">${head}
      <h1 class="chtitle">${esc(bookName(bk))} <span>${c}</span></h1>
      <div class="gbtns">${"speechSynthesis" in window ? `<button class="ghost small" data-speak-ref="${esc(ref)}">${esc(window.I18N.T("listen"))}</button>` : ""}</div>
      ${esNote}
      <div class="chtext"${es ? ' lang="es"' : ""}>${vs.map((v) => (v.v === "" ? `<h4 class="chhead">${esc(v.t)}</h4>` : `<span class="vs"><sup>${vnum(v)}</sup>${esc(v.t)} </span>`)).join("")}</div>
      ${es ? `<details class="enpass"><summary>Ver en inglés</summary><div class="passage"><p data-ref="${esc(ref)}" data-tl="en" lang="en"></p></div></details>` : ""}
      <nav class="chnav">${prev ? `<a class="ghost" href="#read/${prev}">‹ ${X("Chapter", "Capítulo")} ${c - 1}</a>` : "<span></span>"}${next ? `<a class="qnext" href="#read/${next}">${X("Chapter", "Capítulo")} ${c + 1} ›</a>` : `<a class="qnext" href="#read">${X("All books", "Todos los libros")}</a>`}</nav>
    </article>`;
  }
  let journeyReq, subReq;

  /* ---------- search ---------- */
  function setupSearch() {
    const q = $("#q"), box = $("#qres");
    let idx = null, idxLang = null;
    q.addEventListener("input", () => {
      if (idxLang !== window.I18N.lang || idx.length !== PEOPLE.length) { idx = PEOPLE.map((p) => ({ p, s: [p.name, ...p.aliases].join(" ").toLowerCase() })); idxLang = window.I18N.lang; }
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
    const max = Math.max(0, ...present.map((d) => d[1])) || 1;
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
    if (!peopleOK) await loadPeople().catch(() => {});
    const p = P[id];
    if (!p) return;
    if (!window.d3) await loadD3().catch(() => {}); // the book strip is drawn in the era colours
    current = id;
    const from = document.activeElement;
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
    panelShown(from);
    $("#panel").scrollTop = 0;
    if (!$("#panel").contains(document.activeElement) || document.activeElement === document.body) $("#pclose").focus({ preventScroll: true });
    focusOnMap(id);

    const tl = textLang();
    await Promise.all([tl === "es" ? loadBibleES() : loadBible(), loadMentions()]);
    if (current !== id) return;
    const kp = $("#kp");
    if (kp) kp.innerHTML = p.keyPassages.map((ref) => {
      const r = parseRef(ref);
      return `<div class="passage"><h4>${esc(refLabel(ref))}</h4><p${tl === "es" ? ' lang="es"' : ""}>${passageHTML(r, tl, names)}</p></div>`;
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
        // in Spanish the verse's Spanish (or the Spanish verse it is part of)
        const t = v === 0 ? (tl === "es" ? HEADINGS_ES : HEADINGS)[b]?.[c] : tl === "es" ? versesES({ b, c1: c, v1: v, c2: c, v2: v })[0]?.t : BIBLE[b][c - 1][v - 1];
        return `<p><b>${v === 0 ? `${c}, ${QES() ? "título" : "title"}` : `${c}:${v}`}</b>${highlight(t || "", names)}</p>`;
      }).join("");
    }));
  }
  function setupPanel() {
    $("#pclose").onclick = closePanel;
    // a passage inside something that opens (a reading, "Ver en inglés", a plan's step) gets its text when it opens
    document.addEventListener("toggle", (e) => { if (e.target.open && e.target.querySelector?.("p[data-ref]")) fillText(e.target); }, true);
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
      if (sr) { const r = parseRef(sr.dataset.speakRef), tl = textLang(sr); await loadText(tl, r.b); return speak(textOf(r, tl).map((v) => v.t).join(" "), sr); }
      if (e.target.closest("#fixbtn")) { $("#fixform").hidden = false; $("#fixtext").focus(); return; }
      if (e.target.closest("#fixcancel")) { $("#fixform").hidden = true; return; }
      const r = e.target.closest(".ref[data-ref]");
      if (r) {
        const ref = parseRef(r.dataset.ref), tl = textLang();
        await loadText(tl, ref.b);
        if (r.nextElementSibling?.classList.contains("passage")) { r.nextElementSibling.remove(); return; }
        const div = document.createElement("div");
        div.className = "passage"; div.style.flexBasis = "100%";
        div.innerHTML = `<p${tl === "es" ? ' lang="es"' : ""}>${passageHTML(ref, tl)}</p>`;
        r.after(div);
      }
    });
  }
  function closePanel() {
    $("#panel").hidden = true; current = null;
    let back = panelFrom; panelFrom = null;
    if (!back?.isConnected && panelFromSel) back = [...document.querySelectorAll(panelFromSel)].find((x) => !x.closest("#panel"));
    if (back?.isConnected && !back.closest("[hidden]")) back.focus({ preventScroll: true });
    if (G) { G.sel = null; G.draw(); }
    const v = store.get("bpm.view", "today"), rp = v === "read" && store.get("bpm.readPath", null);
    history.replaceState(null, "", "#" + (rp ? `read/${rp}` : v));
  }

  function todayKey() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }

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
    u.lang = btn.dataset.speakPerson || (btn.dataset.speakRef && textLang(btn) === "en") ? "en-US" : window.I18N.locale();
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
    const games = ["pilgrim", "loaves", "threads", "links", "acrostic", "tap", "quiz", "picture", "crossword"];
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
    if (!PEOPLE.length) return; // the people file is still on its way: it applies the language itself when it lands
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

  /* ---------- the people of the Bible (about 280 KB): Today is drawn without them, everything else waits ---------- */
  let peopleP = null, peopleOK = false, waiting = null;
  const setBooks = (b) => { BOOKS = b; BOOK = Object.fromEntries(BOOKS.map((x) => [x.id, x])); };
  function loadPeople() {
    if (window.I18N?.lang === "es") getJSON("data/people_es.json").catch(() => {});
    return (peopleP ??= getJSON("data/people.json").then(async (d) => {
      setBooks(d.books);
      PEOPLE = d.people; P = Object.fromEntries(PEOPLE.map((p) => [p.id, p]));
      await applyPeopleLang();
      peopleOK = true;
    }).catch((e) => { peopleP = null; throw e; }));
  }
  // a page other than Today opened before the people have arrived: a quiet placeholder, then the page
  function waitPeople(view) {
    const el = $(`#view-${GAME_VIEWS.includes(view) ? "play" : PRAY_VIEWS.includes(view) ? "pray" : ["confess", "myparish"].includes(view) ? "mass" : view}`) || $("#view-today");
    for (const v of VIEWS) $(`#view-${v}`).hidden = $(`#view-${v}`) !== el;
    if (!el.children.length) el.innerHTML = `<div class="skel bootwait" aria-busy="true"><i class="tall"></i><i></i><i></i></div>`;
    waiting ??= loadPeople().then(() => { waiting = null; el.querySelector(":scope > .bootwait")?.remove(); route(); }, (e) => {
      waiting = null;
      el.innerHTML = `<p class="loading">${QES() ? "No se pudieron cargar los datos. Vuelve a cargar la página para intentarlo de nuevo." : "The data could not load. Reload the page to try again."} <small>(${esc(e.message)})</small></p>`;
    });
  }

  /* ---------- boot ---------- */
  async function boot() {
    // Today's own files start at once; the people file follows once Today is drawn (or now, for any other page)
    const first = location.hash.slice(1);
    if (!first || first === "today") for (const u of ["data/calendar.json", "data/saints_titles.json", "data/readings.json"]) getJSON(u).catch(() => {});
    else loadPeople().catch(() => {});
    // the book names label Today's readings: a few KB, so Today waits for them (the people file brings them too)
    const booksP = getJSON("data/books.json").then((b) => { if (!peopleOK) setBooks(b); }, () => {});
    window.BPM = {
      store, getJSON, loadD3, esc, chip, sheet, newDots, refLabel, bookLabel, eraName, inRef, parseRef, verses, loadBible, loadMentions,
      versesES, loadBibleES, textLang, hasText, loadText, textOf, passageHTML, fillText, textBlock, openPerson, explored, badges, db, user,
      get PEOPLE() { return PEOPLE; }, get P() { return P; }, get BOOKS() { return BOOKS; }, MENTIONS: () => MENTIONS, loadPeople, peopleReady: () => peopleOK, booksReady: () => booksP, bibleReady: () => !!BIBLE && !!MENTIONS, textReady: () => !!BIBLE,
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
    route();
    // the Bible text (about 4.7 MB) is not fetched here: each view that shows Scripture loads it when opened, and the
    // service worker saves a copy in the background on the first visit, for offline use
  }
  boot();
})();
