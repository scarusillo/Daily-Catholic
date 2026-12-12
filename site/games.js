/* Daily games: Five Loaves (word), Lineage Links (group four), Pilgrimage (name the hidden figure),
   Threads (word-path search), Holy Land Tap (map) and In the Picture (sacred art).
   Everything is seeded by the local date so everyone gets the same puzzle. The weekday sets the difficulty:
   Sunday to Wednesday draw only on well-known people, places and themes; Thursday and Friday go a step further;
   Saturday is the hard one. A player may instead choose the Kids level, which the app remembers: every game then
   has its own gentler board for the day (famous names, plain words, more help), the same for every child.
   No two games on the same day give each other's answers away. */
(() => {
  "use strict";
  const C = () => window.BPM; // shared context from app.js
  const SITE = window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const ES = () => window.I18N?.lang === "es";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- seeded helpers ---------- */
  function seedOf(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  const pick = (R, a) => a[Math.floor(R() * a.length)];
  // compare names without accents or case: "Moises" matches "Moisés"
  const plain = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  // a word as a board spells it: capitals, no accents, Ñ kept as a letter of its own
  const boardWord = (t) => String(t).replace(/ñ/gi, "\u0001").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\u0001/g, "Ñ").toUpperCase();
  function shuffle(R, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const mod = (a, n) => ((a % n) + n) % n;
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const EPOCH = "2026-10-20";
  const dayIndex = (dk) => Math.floor((Date.parse(dk) - Date.parse(EPOCH)) / 864e5);
  const dayNumber = () => dayIndex(dayKey()) + 1;
  // whole-name match that also works for accented names, where \b fails ("Moisés", "José"),
  // and whether or not the text carries the accents ("Simon" also finds "Simón")
  const LET = "A-Za-zÀ-ÖØ-öø-ÿ";
  const ACC = { a: "[aáàâä]", e: "[eéèêë]", i: "[iíìîï]", o: "[oóòôö]", u: "[uúùûü]", n: "[nñ]" };
  const nameRe = (n) => new RegExp(`(^|[^${LET}])${plain(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[aeioun]/g, (c) => ACC[c])}(?![${LET}])`, "gi");
  // a hidden name becomes a run of blank marks as long as the name (3 to 9), drawn as a ruled gap, never as boxes
  const BL = "\uE000", GAP = "\uE001";
  const maskNames = (names, t) => names.filter(Boolean).sort((a, b) => b.length - a.length).reduce((acc, n) => acc.replace(nameRe(n), (m, pre) => pre + BL.repeat(Math.max(3, Math.min(9, n.length)))), String(t ?? ""));
  const rich = (t) => esc(t).replace(/\uE000+/g, (m) => `<span class="blank" style="width:${(m.length * 0.62).toFixed(2)}em" role="img" aria-label="${X("blank", "espacio en blanco")}"></span>`).replace(/\uE001/g, `<span class="gap" role="img" aria-label="${X("missing word", "palabra que falta")}">?</span>`);
  const flat = (t) => String(t).replace(/\uE000+/g, "___").replace(/\uE001/g, "_____");

  /* ---------- difficulty by weekday ---------- */
  const DOW = (dk) => new Date(dk + "T12:00").getDay();
  const LEVEL = [1, 1, 1, 1, 2, 2, 3]; // Sunday gentle, Monday-Wednesday easy, Thursday-Friday medium, Saturday hard
  const levelOf = (dk) => LEVEL[DOW(dk)];
  const levelName = (L) => [X("Easy", "Fácil"), X("Medium", "Intermedio"), X("Hard", "Difícil")][L - 1];
  /* The Kids level: chosen by the player, remembered on this device, and the same board for every child that day.
     Each game keeps its own progress for it (bpm.<game>.k.<day>); the day's result counts once, whichever level it came from. */
  const kidsOn = () => { try { return C()?.store.get("bpm.kids", false) === true; } catch { return false; } };
  const KT = () => (kidsOn() ? "k" : "");
  const tierName = (dk) => (kidsOn() ? X("Kids", "Niños") : levelName(levelOf(dk)));
  // Bible stories a child should meet with a parent, not in a puzzle; Easy days keep them out of clues, the Kids level more so
  const MATURE = /concubin|harlot|prostitut|adulter|\brap(e|ed)\b|violat|seduc|incest|naked|bathing|sacrific\w* (his|her) (eldest |own )?(son|daughter)|dismember|circumcis|whore/i;
  const MATURE_KIDS = new RegExp(`${MATURE.source}|\\b(Tamar|Amnon|Bathsheba|Jezebel|Onan|Sodom|Gomorrah|Delilah|killed|murder\\w*|behead\\w*|stoned|slaughter\\w*|massacre|blood|sword|corpse|body of)\\b`, "i");
  const unfit = (t, L) => (L === 0 ? MATURE_KIDS : L === 1 ? MATURE : null)?.test(String(t || "")) || false;
  // each difficulty walks its own rotation: how many earlier days were of this day's kind (levels: the kinds counted together)
  const turns = new Map();
  function turn(dk, levels = [levelOf(dk)]) {
    const k = dk + levels.join("");
    if (turns.has(k)) return turns.get(k);
    const idx = dayIndex(dk), e0 = DOW(EPOCH);
    let n = 0;
    for (let i = 0; i < idx; i++) if (levels.includes(LEVEL[(e0 + i) % 7])) n++;
    turns.set(k, n);
    return n;
  }

  // the days before this one in its block of seven: a theme used on one of them is not used again in the block
  function weekBefore(dk) {
    const out = [], d = new Date(dk + "T12:00");
    for (let k = mod(dayIndex(dk), 7); k > 0; k--) { d.setDate(d.getDate() - 1); out.push(dayKey(d)); }
    return out;
  }

  /* ---------- stats / streaks ---------- */
  function stats(game) { const s = C().store.get(`bpm.g.${game}`, null); return s && s.days && typeof s.days === "object" ? s : { days: {} }; }
  // a result belongs to the day of the puzzle it was earned on (dk), and is written once
  function record(game, result, dk = dayKey()) {
    const s = stats(game);
    if (s.days[dk]) return false;
    s.days[dk] = result;
    C().store.set(`bpm.g.${game}`, s);
    window.BPM_HABIT?.mark("game", dk); // any finished game also earns the day in the app-wide streak
    return true;
  }
  // a streak stays alive until a whole day is missed, so before today's game it still counts through yesterday
  function streak(game) {
    const s = stats(game), d = new Date();
    let n = 0;
    if (!s.days[dayKey(d)]) d.setDate(d.getDate() - 1);
    for (; s.days[dayKey(d)]; d.setDate(d.getDate() - 1)) n++;
    return n;
  }
  const playedToday = (game) => !!stats(game).days[dayKey()];
  // one day's saved progress; a damaged save starts fresh instead of breaking the game
  function load(key, fresh) { const v = C().store.get(key, null); return v && typeof v === "object" && !Array.isArray(v) ? { ...fresh, ...v } : fresh; }
  // per-day progress is only needed for a short while; old days are cleared so storage never fills up
  function prune() {
    try {
      const cut = new Date(); cut.setDate(cut.getDate() - 14);
      for (const k of Object.keys(localStorage)) { const m = /^bpm\.(threads|links|acrostic|tap|loaves|pilgrim|picture|crossword)\.(?:k\.)?(?:es\.)?(\d{4}-\d\d-\d\d)$/.exec(k); if (m && m[2] < dayKey(cut)) localStorage.removeItem(k); }
    } catch { /* storage unavailable */ }
  }
  // what the stats sheet shows for each game: who counts as a win, and how a day's result falls into the bars
  const TALLY = {
    loaves: { win: (r) => !!r.won, head: () => X("Guesses", "Intentos"), bars: ["1", "2", "3", "4", "5", "6", "✕"], at: (r) => (r.won ? Math.min(6, Math.max(1, r.tries)) - 1 : 6) },
    links: { win: (r) => !!r.won, head: () => X("Mistakes", "Errores"), bars: ["0", "1", "2", "3", "✕"], at: (r) => (r.won ? Math.min(3, r.mistakes || 0) : 4) },
    pilgrim: { win: (r) => !!r.won, head: () => X("Candles", "Velas"), bars: ["0", "1", "2", "3", "4", "5", "6"], at: (r) => Math.min(6, Math.max(0, r.candles || 0)) },
    threads: { win: () => true, second: () => X("No hints", "Sin pistas"), secondVal: (rs) => `${rs.length ? Math.round((100 * rs.filter((r) => !r.hints).length) / rs.length) : 0}%`, head: () => X("Hints used", "Pistas usadas"), bars: ["0", "1", "2", "3+"], at: (r) => Math.min(3, r.hints || 0) },
    tap: { win: () => true, second: () => X("Best", "Mejor"), secondVal: (rs) => `${Math.max(0, ...rs.map((r) => Math.round((100 * r.score) / (r.max || 5000))))}%`, head: () => X("Score", "Puntuación"), bars: ["0%", "20%", "40%", "60%", "80%"], at: (r) => Math.min(4, Math.floor((5 * r.score) / (r.max || 5000))) },
    picture: { win: (r) => (r.right || 0) >= 3, head: () => X("Paintings named", "Cuadros acertados"), bars: ["0", "1", "2", "3", "4", "5"], at: (r) => Math.min(5, Math.max(0, r.right || 0)) },
    crossword: { win: () => true, second: () => X("No help", "Sin ayuda"), secondVal: (rs) => `${rs.length ? Math.round((100 * rs.filter((r) => !r.help).length) / rs.length) : 0}%`, head: () => X("Solving time", "Tiempo"), bars: ["<1m", "1–2m", "2–4m", "4–8m", "8m+"], at: (r) => { const t = r.t || 0; return t < 60 ? 0 : t < 120 ? 1 : t < 240 ? 2 : t < 480 ? 3 : 4; } },
  };
  function summary(game) {
    const days = stats(game).days, keys = Object.keys(days).filter((k) => /^\d{4}-\d\d-\d\d$/.test(k) && days[k] && typeof days[k] === "object").sort(), T = TALLY[game];
    let best = 0, run = 0, prev = null;
    for (const k of keys) { run = prev != null && Math.round((Date.parse(k) - Date.parse(prev)) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = k; }
    const rs = keys.map((k) => days[k]), bars = T.bars.map(() => 0);
    for (const r of rs) bars[T.at(r)]++;
    return { played: keys.length, wins: rs.filter(T.win).length, cur: streak(game), best: Math.max(best, streak(game)), bars, rs, today: days[dayKey()] ? T.at(days[dayKey()]) : -1 };
  }

  // the result as text (the phone's share sheet, else copied); the picture has its own button
  const share = (text, btn, card) => window.BPM_HABIT.share(text, btn, card);
  // the result drawn over the day's painting, as a Story or a square post
  function shareImage(o) {
    const S = window.BPM_SHARE; if (!S || !o.card) return;
    S.preview(async (fmt) => S.gameCard({ ...o.card, mine: o.chal, ...(await S.dayLook(o.dk)) }, fmt), { title: X("Share image", "Compartir imagen"), name: `daily-catholic-${o.id}`, label: `${o.card.title}: ${o.card.big || ""}` });
  }
  const IMG_ICON = '<rect x="3.500" y="4.500" width="17" height="15" rx="2.500"/><circle cx="9" cy="10" r="1.800"/><path d="M4 17.500l5-4.500 4 3.500 3-2.500 4.500 3.500"/>';
  const VS_ICON = '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.500a2.500 2.500 0 0 0 2.700 4.500M17 6h2.500a2.500 2.500 0 0 1-2.700 4.500"/>';
  const cardSub = (dk) => `#${dayIndex(dk) + 1} · ${new Date(dk + "T12:00").toLocaleDateString(window.I18N?.locale(), { month: "long", day: "numeric", year: "numeric" })}`;

  /* ---------- data ---------- */
  let THEMES = null, THEMES_ES = null, PLACES = null, PLACES_ES = null, GEO = null, CUR = null, FAME = null, FEAST = null, threadsAbort = null;
  // Spanish place names, notes and questions (places_es.json) are laid over the English data for display only,
  // field by field; which place and which event is picked never depends on the language
  const esPlace = (pl) => { const o = ES() && PLACES_ES?.[pl.id]; return o ? { ...pl, name: o.name || pl.name, note: o.note || pl.note } : pl; };
  const esEvent = (pl, ev) => { const q = ES() && PLACES_ES?.[pl.id]?.events?.[pl.events.indexOf(ev)]; return q ? { ...ev, q } : ev; };
  // everything the games share: the familiarity tiers, the themes and the places. Loaded once; each game needs
  // the others' picks to keep clear of them, so they all wait for the same small set of files.
  let readying = null;
  function ready() {
    return (readying ??= (async () => {
      const J = C().getJSON;
      [CUR, THEMES, THEMES_ES, PLACES, GEO, PLACES_ES, FEAST] = await Promise.all([
        J("data/games.json").catch(() => ({ people: { a: [], b: [] }, short: {}, places: { a: [], b: [] }, labels: { near: [], wide: [] }, loaves: {}, kids: {}, pictures: {}, accents: {} })),
        J("data/themes.json"), J("data/themes_es.json").catch(() => ({})), J("data/places.json"), J("data/geo.json"), J("data/places_es.json").catch(() => ({})),
        // the great feasts (feasts.json), and the calendar that says which day is one
        J("data/feasts.json").catch(() => ({})), Promise.resolve(window.BPM_SEASON?.ready?.()).catch(() => null),
      ]);
      FAME = new Map([...CUR.people.b.map((id) => [id, 2]), ...CUR.people.a.map((id) => [id, 1])]);
    })().catch((e) => { readying = null; throw e; }));
  }
  /* The great feasts (Christmas, Epiphany, Easter, Our Lady's feasts...): the calendar says which day is one, every
     year, and on it Scripture Squares shows the feast's own grid and Five Loaves draws the feast's word (feasts.json).
     The same for everyone that day. The other games stay as they are, so no other day's puzzles move. */
  const feasts = new Map();
  function feastOf(dk) {
    if (!FEAST) return null;
    if (!feasts.has(dk)) { let id = null; try { id = window.BPM_SEASON?.info(dk)?.feast?.id || null; } catch { /* no calendar */ } feasts.set(dk, id && FEAST[id] ? id : null); }
    return feasts.get(dk);
  }
  // the badge a game wears on a feast when its puzzle is the feast's: "Christmas puzzle", "Juego de Navidad"
  function feastFor(id, dk) {
    const f = feastOf(dk); if (!f) return null;
    const kids = kidsOn(), F = FEAST[f];
    let on = false;
    try {
      if (id === "crossword") { const D = ES() ? XW_ES || XW : XW; on = !D || !!D[kids ? "fk" : "f"]?.[f]; }
      else if (id === "loaves") on = !!F[kids ? "kloaves" : "loaves"]?.[lang()]?.length;
    } catch { on = false; }
    return on ? X(F.label.en, F.label.es) : null;
  }
  const FEAST_ICON = '<path d="M12 3.500l2.200 5.300 5.300 2.200-5.300 2.200L12 18.500l-2.200-5.300L4.500 11l5.300-2.200z"/>';
  const feastBadge = (id, dk) => { const t = feastFor(id, dk); return t ? `<p class="gfeast">${svg(FEAST_ICON, "gfi")}<span>${esc(t)}</span></p>` : ""; };
  // 1 = known to almost anyone, 2 = known to most churchgoers, 3 = everyone else
  const fame = (id) => FAME?.get(id) || 3;
  const placeFame = (id) => (CUR.places.a.includes(id) ? 1 : CUR.places.b.includes(id) ? 2 : 3);
  // theme text in the current language (a Kids theme carries both languages itself, as [en, es])
  const tx = (t, f) => (t.kid ? (Array.isArray(t[f]) ? X(t[f][0], t[f][1]) : t[f]) : (ES() && THEMES_ES?.[t.id]?.[f]) || t[f]) || "";
  // a Spanish board word as a tile shows it, accents restored: from the hand list, else from the person's own Spanish name
  function accented(word, person) {
    const a = CUR?.accents?.es?.[word];
    if (a) return a;
    const p = person && C().P[person];
    if (p) for (const n of [p.name, ...(p.aliases || [])]) for (const tok of String(n).split(/[^A-Za-zÀ-ÖØ-öø-ÿ]+/)) if (tok && boardWord(tok) === word) return tok[0].toUpperCase() + tok.slice(1);
    return word[0] + word.slice(1).toLowerCase();
  }
  // one puzzle per day and language is built once and kept
  const memo = new Map();
  const once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
  const lang = () => (ES() ? "es" : "en");

  /* ---------- names, icons ---------- */
  const NAMES = {
    loaves: () => X("Five Loaves", "Cinco Panes"), links: () => X("Lineage Links", "Linajes"), pilgrim: () => X("Pilgrimage", "Peregrinación"),
    threads: () => X("Threads", "Hilos"), tap: () => X("Holy Land Tap", "Toca Tierra Santa"), picture: () => X("In the Picture", "En el cuadro"),
    crossword: () => X("Scripture Squares", "Crucigrama bíblico"),
  };
  const svg = (d, cls = "gi") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const GAME_ICONS = {
    pilgrim: '<path d="M12 2.500c1.600 1.900 2.300 3.200 2.300 4.300a2.300 2.300 0 0 1-4.600 0c0-1.100.7-2.400 2.300-4.300z" fill="currentColor" stroke="none"/><path d="M9 11.500h6v9H9z"/><path d="M6.500 20.500h11"/>',
    loaves: '<path d="M4 13a8 5.500 0 0 1 16 0v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M9 11.500v3M12 10.500v4M15 11.500v3"/>',
    threads: '<circle cx="5" cy="6" r="1.700"/><circle cx="12" cy="12" r="1.700"/><circle cx="19" cy="7" r="1.700"/><circle cx="8" cy="18.500" r="1.700"/><path d="M6.400 7.200l4.200 3.600M13.500 11l4.100-3M11.100 13.500l-2.200 3.600"/>',
    links: '<rect x="3.500" y="3.500" width="7" height="7" rx="1.600"/><rect x="13.500" y="3.500" width="7" height="7" rx="1.600"/><rect x="3.500" y="13.500" width="7" height="7" rx="1.600"/><rect x="13.500" y="13.500" width="7" height="7" rx="1.600" fill="currentColor"/>',
    tap: '<path d="M12 21s-6.500-6.200-6.500-11a6.500 6.500 0 0 1 13 0c0 4.800-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.200"/>',
    picture: '<rect x="3.500" y="3.500" width="17" height="17" rx="1.500"/><rect x="6.500" y="6.500" width="11" height="11" rx=".8"/><circle cx="12" cy="10.200" r="1.700"/><path d="M8.800 17.500c.4-2 1.700-3.200 3.200-3.200s2.800 1.200 3.200 3.200"/>',
    // a little grid: two shaded corners, and a cross in the middle square
    crossword: '<rect x="3.500" y="3.500" width="17" height="17" rx="2.200"/><path d="M9.200 3.500v17M14.800 3.500v17M3.500 9.200h17M3.500 14.800h17"/><rect x="3.500" y="3.500" width="5.700" height="5.700" rx="1.200" fill="currentColor" stroke="none"/><rect x="14.800" y="14.800" width="5.700" height="5.700" rx="1.200" fill="currentColor" stroke="none"/><path d="M12 10.300v3.400M10.400 11.500h3.200" stroke-width="1.500"/>',
  };
  const ICON = {
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.600 9.400a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1.100.9-1.100 1.800"/><path d="M12 16.900v.1"/>',
    stats: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
    share: '<path d="M12 15V4M8 7.500L12 3.500l4 4"/><path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
    check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
    word: '<path d="M4 5.500A2.500 2.500 0 0 1 6.500 3H12v16H6.500A2.500 2.500 0 0 0 4 21.500zM20 5.500A2.500 2.500 0 0 0 17.500 3H12v16h5.500a2.500 2.500 0 0 1 2.500 2.500z"/>',
    place: '<path d="M12 21s-6.500-6.200-6.500-11a6.500 6.500 0 0 1 13 0c0 4.800-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.200"/>',
    verse: '<path d="M6 17c2.500-1 4-3.200 4-6V7H5v5h3M15 17c2.500-1 4-3.200 4-6V7h-5v5h3"/>',
    family: '<circle cx="8" cy="8" r="3"/><circle cx="16.500" cy="9" r="2.400"/><path d="M2.500 20c.4-3.300 2.600-5.500 5.500-5.500s5.100 2.200 5.500 5.500M14.500 14.800c.6-.2 1.300-.3 2-.3 2.500 0 4.400 1.800 5 4.500"/>',
  };
  const candle = (lit, extra = "") => `<span class="cnd${lit ? " lit" : ""}${extra}" aria-hidden="true"><i class="fl"></i><i class="wax"></i></span>`;

  /* ---------- feel: haptics, pacing, celebration ---------- */
  const calm = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  // a pause for an animation to play; none when the player has asked for less motion
  const wait = (ms) => new Promise((r) => setTimeout(r, calm() ? 0 : ms));
  function buzz(kind) {
    try {
      const H = window.Capacitor?.Plugins?.Haptics;
      if (H) { if (kind === "win") H.notification?.({ type: "SUCCESS" }); else if (kind === "bad") H.notification?.({ type: "WARNING" }); else H.impact?.({ style: "LIGHT" }); return; }
      navigator.vibrate?.({ tap: 8, good: [12, 40, 18], bad: [30, 40, 30], win: [14, 50, 14, 50, 40] }[kind] || 8);
    } catch { /* no haptics here */ }
  }
  // a win: warm light rises behind the board and a few sparks drift up, like candles being lit. Brief and quiet.
  function celebrate(root) {
    const g = $(".game", root); if (!g) return;
    buzz("win");
    g.querySelector(".glow")?.remove();
    const el = document.createElement("div");
    el.className = "glow"; el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<i class="halo"></i>${Array.from({ length: 14 }, (_, i) => `<i class="spark" style="--x:${(6 + ((i * 37) % 88))}%;--d:${(i % 7) * 90}ms;--s:${0.7 + ((i * 13) % 6) / 10}"></i>`).join("")}`;
    g.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  /* ---------- sheets: how to play, results ---------- */
  let sheet = null, ticker = null;
  function closeSheet() {
    if (!sheet) return;
    const { el, from, onKey } = sheet; sheet = null;
    document.removeEventListener("keydown", onKey, true);
    el.remove();
    if (from?.isConnected) from.focus({ preventScroll: true });
  }
  function openSheet(html, cls = "") {
    const from = document.activeElement;
    closeSheet();
    const el = document.createElement("div");
    el.className = "gsheet-wrap";
    el.innerHTML = `<div class="gsheet ${cls}" role="dialog" aria-modal="true" tabindex="-1"><button class="gsheet-x" data-close aria-label="${X("Close", "Cerrar")}">×</button>${html}</div>`;
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); closeSheet(); }
      // keep the keyboard inside the sheet while it is open
      else if (e.key === "Tab") { const f = [...el.querySelectorAll("button:not([disabled]),a[href]")]; if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    };
    el.addEventListener("click", (e) => { if (e.target === el || e.target.closest("[data-close]")) closeSheet(); });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(el);
    sheet = { el, from, onKey };
    el.firstElementChild.setAttribute("aria-label", [el.querySelector(".eyebrow")?.textContent, el.querySelector("h2")?.textContent].filter(Boolean).join(": "));
    el.firstElementChild.focus({ preventScroll: true });
    return el.firstElementChild;
  }
  window.addEventListener("hashchange", closeSheet);
  // "Next puzzle in 07:12:33": the time to local midnight, kept current while it is on screen
  function countdown() {
    const now = new Date(), end = new Date(now); end.setHours(24, 0, 0, 0);
    const s = Math.max(0, Math.floor((end - now) / 1000)), p = (n) => String(n).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  }
  function tick() {
    clearInterval(ticker);
    ticker = setInterval(() => {
      const els = document.querySelectorAll("[data-countdown]");
      if (!els.length) return clearInterval(ticker);
      els.forEach((el) => (el.textContent = countdown()));
    }, 1000);
  }
  const RULES = {
    loaves: () => ({ steps: [X("Guess the five-letter word of faith in six tries.", "Adivina la palabra de fe, de cinco letras, en seis intentos."), X("Each guess must be a real word. The loaves change colour to show how close you are.", "Cada intento debe ser una palabra real. Los panes cambian de color para mostrar qué tan cerca estás."), X("It may be a word from the Mass or the Bible, or a person from Scripture.", "Puede ser una palabra de la Misa o de la Biblia, o un personaje bíblico. Los acentos no cuentan.")],
      demo: `<div class="demo-row"><span class="wt correct">${X("G", "S")}</span><span class="wt">${X("R", "A")}</span><span class="wt present">${X("A", "L")}</span><span class="wt">${X("C", "M")}</span><span class="wt absent">${X("E", "O")}</span></div>
        <ul class="demo-key"><li><span class="wt correct sm">${X("G", "S")}</span>${X("right letter, right place", "letra correcta, en su sitio")}</li><li><span class="wt present sm">${X("A", "L")}</span>${X("in the word, another place", "está en la palabra, en otro sitio")}</li><li><span class="wt absent sm">${X("E", "O")}</span>${X("not in the word", "no está en la palabra")}</li></ul>` }),
    links: () => ({ steps: [X("Sixteen tiles hide four groups of four that share something.", "Dieciséis fichas esconden cuatro grupos de cuatro con algo en común."), X("Pick four and press Submit. You may miss four times.", "Elige cuatro y pulsa Enviar. Puedes fallar cuatro veces."), X("Groups run from the plainest (yellow) to the trickiest (purple).", "Los grupos van del más sencillo (amarillo) al más difícil (morado).")],
      demo: `<div class="lgroup c1 demo"><b>${X("Gospel writers", "Evangelistas")}</b><span>${X("Matthew · Mark · Luke · John", "Mateo · Marcos · Lucas · Juan")}</span></div><div class="demo-dots"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i></div>` }),
    pilgrim: () => ({ steps: [X("Someone from Scripture is today's hidden pilgrim. All your candles start lit.", "Un personaje de la Escritura es el peregrino oculto de hoy. Todas tus velas empiezan encendidas."), X("Each station gives a clue. Miss or skip a station and its candle goes out.", "Cada estación da una pista. Si fallas o saltas una estación, su vela se apaga."), X("Name the pilgrim whenever you are ready: stations you never needed keep their candles. A wrong guess or a revealed letter puts one out, and naming the pilgrim only after every station costs one.", "Di quién es cuando quieras: las estaciones que no necesitaste conservan su vela. Un error o una letra revelada apagan una, y acertar solo después de todas las estaciones cuesta una.")],
      demo: `<div class="demo-row candles">${candle(true)}${candle(true)}${candle(true)}${candle(true)}${candle(false)}</div>` }),
    threads: () => ({ steps: [X("Drag across touching letters to spell the words of today's theme.", "Arrastra el dedo por letras que se tocan para formar las palabras del tema de hoy."), X("Every letter is used exactly once. The golden thread names the theme and crosses the whole board.", "Cada letra se usa una sola vez. El hilo de oro nombra el tema y cruza todo el tablero."), X("Stuck? Any other real word you find fills the hint lamp: two words earn a hint.", "¿Sin salida? Cualquier otra palabra real que encuentres llena la lámpara: dos palabras valen una pista.")],
      demo: `<div class="demo-row">${[...X("PETER", "PEDRO")].map((ch) => `<span class="tcell found">${ch}</span>`).join("")}</div><div class="demo-row"><span class="tcell span">${X("T", "D")}</span><span class="tcell span">${X("W", "O")}</span><span class="tcell span">${X("E", "C")}</span><span class="tcell span">${X("L", "E")}</span><span class="tcell span">${X("V", "…")}</span></div>` }),
    tap: () => ({ steps: [X("Three moments from Scripture. Where did each one happen?", "Tres momentos de la Escritura. ¿Dónde ocurrió cada uno?"), X("Tap the map to drop your pin, then lock it in. The labelled towns and seas are there to help you reason.", "Toca el mapa para poner tu marca y confirma. Las ciudades y mares rotulados te ayudan a razonar."), kidsOn() ? X("The closer your pin, the more points: up to 1,000 a round. On the Kids level even a pin a long way off still earns points.", "Cuanto más cerca, más puntos: hasta 1.000 por ronda. En el nivel Niños, incluso una marca lejana suma puntos.") : X("The closer your pin, the more points: up to 1,000 a round.", "Cuanto más cerca, más puntos: hasta 1.000 por ronda.")],
      demo: `<div class="demo-row demo-tap"><span class="dpin you"></span><i></i><span class="dpin ans"></span><b>${X("12 km (7 mi) · 950 pts", "12 km · 950 puntos")}</b></div>` }),
    picture: () => ({ steps: [X("Five paintings from the Church's treasury of sacred art.", "Cinco cuadros del tesoro de arte sacro de la Iglesia."), X("For each one, choose who is in it or which Bible story it shows.", "En cada uno, elige quién aparece o qué historia de la Biblia muestra."), X("At the end, see each painting's story, its artist and the verse it comes from.", "Al final, descubre la historia de cada cuadro, su artista y el versículo del que viene.")],
      demo: `<div class="demo-row demo-pic"><span class="dopt">${X("Saint Peter", "San Pedro")}</span><span class="dopt right">${X("Moses", "Moisés")}</span></div>` }),
    crossword: () => ({ steps: [X("Fill the little grid with words from the Bible and the Church. Answers run across and down.", "Llena la pequeña cuadrícula con palabras de la Biblia y de la Iglesia. Las respuestas van en horizontal y en vertical."), X("Tap a square to choose it; tap it again to switch between across and down. The arrows beside the clue go to the next one.", "Toca una casilla para elegirla; tócala otra vez para cambiar entre horizontal y vertical. Las flechas junto a la pista pasan a la siguiente."), X("Stuck? Check a square or the whole puzzle. You can reveal a square too, but then your result says \"with help\". The timer is gentle: pause it or hide it any time.", "¿Atascado? Comprueba una casilla o todo el crucigrama. También puedes revelar una casilla, pero tu resultado dirá «con ayuda». El tiempo no apura: páusalo u ocúltalo cuando quieras."), X("With a keyboard: type the letters; the arrows move, Tab goes to the next clue and Space switches direction.", "Con teclado: escribe las letras; las flechas te mueven, Tab pasa a la siguiente pista y la barra espaciadora cambia de dirección.")],
      demo: `<div class="demo-row xwdemo"><span class="xc"><sup>1</sup><span>${X("A", "A")}</span></span><span class="xc"><span>${X("R", "R")}</span></span><span class="xc"><span>${X("K", "C")}</span></span><span class="xb"></span><span class="xc rv"><span>${X("S", "A")}</span></span></div>` }),
  };
  function showRules(id, first) {
    const r = RULES[id]?.(); if (!r) return;
    C().store.set(`bpm.seenRules.${id}`, true);
    openSheet(`<span class="eyebrow">${X("How to play", "Cómo se juega")}</span><h2>${svg(GAME_ICONS[id], "gi")}${esc(NAMES[id]())}</h2>
      <ol class="rules">${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><div class="gdemo">${r.demo}</div>
      <p class="qmeta">${kidsOn() ? X("You are playing the Kids level: famous names, plain words and extra help. A new puzzle every day.", "Estás jugando el nivel Niños: nombres conocidos, palabras sencillas y más ayuda. Un juego nuevo cada día.") : X("A new puzzle every day, the same for everyone. Gentle early in the week, hard on Saturday; or choose Kids.", "Un juego nuevo cada día, el mismo para todos. Suave al inicio de la semana, difícil el sábado; o elige Niños.")}</p>
      <button class="qnext big" data-close>${first ? X("Play", "Jugar") : X("Got it", "Entendido")}</button>`, "rules");
  }
  // the level chooser: the day's own level, or the Kids level; the choice is remembered on this device
  function showLevels() {
    const dk = dayKey(), k = kidsOn();
    const who = window.BPM_FAMILY?.on() && window.BPM_FAMILY.active();
    openSheet(`<span class="eyebrow">${X("Level", "Nivel")}</span><h2>${who ? esc(X(`${who.name}'s level`, `Nivel de ${who.name}`)) : X("Who is playing?", "¿Quién juega?")}</h2>
      <div class="glevels">
        <button class="glevel${k ? "" : " on"}" data-tier="std" aria-pressed="${!k}"><b>${X("Today's level", "Nivel del día")} · <span class="glvl l${levelOf(dk)}">${esc(levelName(levelOf(dk)))}</span></b><span>${X("Changes with the day of the week: gentle early in the week, hard on Saturday.", "Cambia según el día: suave al principio de la semana, difícil el sábado.")}</span></button>
        <button class="glevel${k ? " on" : ""}" data-tier="kids" aria-pressed="${k}"><b>${X("Kids", "Niños")}</b><span>${X("For children and families: famous names, plain words, bigger hints and kind scoring.", "Para niños y familias: nombres conocidos, palabras sencillas, más pistas y puntuación generosa.")}</span></button>
      </div>
      <p class="qmeta">${X("Every game follows this choice. Each level has its own puzzle for the day.", "Todos los juegos siguen esta elección. Cada nivel tiene su propio juego del día.")}</p>`, "lvlsheet");
  }
  function setTier(kids) {
    if (kidsOn() === kids) return closeSheet();
    C().store.set("bpm.kids", kids);
    closeSheet();
    window.BPM_COUNT?.event(`game/level/${kids ? "kids" : "standard"}`);
    if (onScreen?.root?.isConnected) mount(onScreen.view, onScreen.root);
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-tier]"); if (b) { e.preventDefault(); setTier(b.dataset.tier === "kids"); } });
  // the header every game shares: back, name, number and difficulty, stats and help (on a great feast, its badge above)
  const head = (id, dk = dayKey()) => `${feastBadge(id, dk)}${window.BPM_FAMILY?.chip() || ""}<div class="ghead"><button class="back" data-go="play" aria-label="${X("Back to games", "Volver a los juegos")}"><span class="gbk" aria-hidden="true">‹</span><span class="gbkt">${X("Games", "Juegos")}</span></button><h1>${esc(NAMES[id]())}</h1>
    <span class="gnum"><span class="gno">#${dayIndex(dk) + 1} · </span><button class="glvl ${kidsOn() ? "lk" : `l${levelOf(dk)}`}" data-act="level" aria-label="${esc(X(`Level: ${tierName(dk)}. Change level`, `Nivel: ${tierName(dk)}. Cambiar nivel`))}">${esc(tierName(dk))}<span class="gcaret" aria-hidden="true">▾</span></button></span>
    ${TALLY[id] ? `<button class="gbtn" data-act="stats" aria-label="${X("Statistics", "Estadísticas")}">${svg(ICON.stats)}</button>` : ""}${RULES[id] ? `<button class="gbtn" data-act="help" aria-label="${X("How to play", "Cómo se juega")}">${svg(ICON.help)}</button>` : ""}</div>`;
  // wires the header buttons; shows the rules once, the first time a game is opened unplayed
  function wireHead(root, id, result) {
    const g = $(".game", root);
    g.style.setProperty("--gdock", dockH() + "px");
    g.style.setProperty("--gtop", topH() + "px");
    g.addEventListener("click", (e) => {
      const a = e.target.closest("[data-act]"); if (!a) return;
      if (a.dataset.act === "help") showRules(id, false);
      else if (a.dataset.act === "level") showLevels();
      else if (a.dataset.act === "stats" || a.dataset.act === "results") (result?.() ? showResult(result()) : showStats(id));
    });
    if (RULES[id] && !C().store.get(`bpm.seenRules.${id}`, false) && !playedToday(id)) showRules(id, true);
  }
  // the height of the phone's bottom bar, however the page defines it (the --dock-h variable, or the bar itself)
  function dockH() {
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dock-h"));
    if (v > 0) return v;
    const d = document.querySelector(".dock");
    return d && getComputedStyle(d).position === "fixed" && getComputedStyle(d).display !== "none" ? d.offsetHeight : 0;
  }
  // the height of a page header that stays at the top of the screen, if there is one showing
  function topH() {
    let h = 0;
    for (const el of document.querySelectorAll("header, .bar")) { const cs = getComputedStyle(el), r = el.getBoundingClientRect(); if ((cs.position === "sticky" || cs.position === "fixed") && cs.display !== "none" && r.height && r.top <= 1 && r.height < 160) h = Math.max(h, r.bottom); }
    return Math.round(h);
  }
  const LEAD = ["loaves", "links", "pilgrim"], MORE = ["threads", "tap", "picture"];
  // the hub's main list: the day's three, then the crossword (the three still make "today's three")
  const MAIN = [...LEAD, "crossword"], ALL = [...MAIN, ...MORE];
  function statsHtml(id) {
    const s = summary(id), T = TALLY[id], top = Math.max(1, ...s.bars);
    const cell = (n, l) => `<div><b>${n}</b><span>${l}</span></div>`;
    return `<div class="gstats">${cell(s.played, X("Played", "Jugados"))}${T.second ? cell(T.secondVal(s.rs), T.second()) : cell(`${s.played ? Math.round((100 * s.wins) / s.played) : 0}%`, X("Won", "Ganados"))}${cell(s.cur, X("Streak", "Racha"))}${cell(s.best, X("Best streak", "Mejor racha"))}</div>
      <div class="ghist" role="img" aria-label="${esc(T.head())}: ${T.bars.map((b, i) => `${b}: ${s.bars[i]}`).join(", ")}"><span class="eyebrow">${esc(T.head())}</span>${T.bars.map((b, i) => `<div class="hrow${i === s.today ? " now" : ""}"><span>${b}</span><i style="width:${Math.max(7, Math.round((100 * s.bars[i]) / top))}%">${s.bars[i]}</i></div>`).join("")}</div>`;
  }
  // what to do next: the day's other games that are still unplayed, or the finish line
  function nextHtml(id) {
    const rest = ALL.filter((g) => g !== id && !playedToday(g));
    const all = LEAD.every((g) => playedToday(g));
    return `<div class="gnextwrap"><p class="gcount">${X("Next puzzle in", "Próximo juego en")} <b data-countdown>${countdown()}</b></p>
      ${rest.length ? `<div class="gnext">${rest.slice(0, 2).map((g, i) => `<button class="${i ? "ghost" : "qnext"}" data-go="${g}">${svg(GAME_ICONS[g])}${esc(NAMES[g]())} ›</button>`).join("")}</div>` : ""}
      ${all ? `<p class="gpeace">${rest.length ? X("Today's three are done.", "Los tres de hoy están hechos.") : X("That is everything for today. Go in peace.", "Eso es todo por hoy. Ve en paz.")}</p>` : ""}</div>`;
  }
  function showStats(id) {
    openSheet(`<span class="eyebrow">${X("Statistics", "Estadísticas")}</span><h2>${svg(GAME_ICONS[id])}${esc(NAMES[id]())}</h2>${statsHtml(id)}${nextHtml(id)}`, "stats");
    tick();
  }
  /* The result sheet every game ends on. o: { id, dk, tone: win|lose, eyebrow, title, sub, grid (html), body (html),
     text (share text), card (share picture spec) } */
  function showResult(o) {
    const canImg = !!(window.BPM_SHARE && o.card), canCh = !!(window.BPM_SHARE?.CODEC[o.id] && o.chal);
    const el = openSheet(`<div class="rhead ${o.tone}"><span class="eyebrow">${esc(o.eyebrow)}</span><h2>${esc(o.title)}</h2>${o.sub ? `<p class="rsub">${esc(o.sub)}</p>` : ""}${o.grid ? `<div class="rgrid" aria-hidden="true">${o.grid}</div>` : ""}</div>
      <div class="gshares${canImg ? "" : " one"}"><button class="qnext big gshare" data-share>${svg(ICON.share)}${X("Share", "Compartir")}</button>${canImg ? `<button class="ghost big" data-shareimg>${svg(IMG_ICON)}${X("Share image", "Compartir imagen")}</button>` : ""}
        ${canCh ? `<button class="ghost gchal" data-challenge aria-expanded="false">${svg(VS_ICON)}${X("Challenge a friend", "Reta a un amigo")}</button><div class="chpanel" hidden></div>` : ""}</div>
      ${window.BPM_FAMILY?.result(o.id) || ""}
      ${canCh ? window.BPM_SHARE.vsHtml(o.id, o.chal) : ""}
      ${o.body ? `<div class="rbody">${o.body}</div>` : ""}${statsHtml(o.id)}${nextHtml(o.id)}`, `result ${o.tone}`);
    el.querySelector("[data-share]").onclick = (e) => share(o.text, e.currentTarget);
    el.querySelector("[data-shareimg]")?.addEventListener("click", () => shareImage(o));
    el.querySelector("[data-challenge]")?.addEventListener("click", (e) => window.BPM_SHARE.challengePanel(e.currentTarget, o.id, o.chal));
    tick();
  }
  // the card left on the page once a game is over, so coming back later still shows the answer and the way on
  function doneCard(o) {
    return `<div class="qcard gdone ${o.tone}"><span class="eyebrow">${esc(o.eyebrow)}</span><h2>${esc(o.title)}</h2>${o.body || ""}
      ${window.BPM_SHARE && o.chal ? window.BPM_SHARE.vsHtml(o.id, o.chal) : ""}
      <div class="gbtns"><button class="qnext" data-act="results">${svg(ICON.stats)}${X("See results", "Ver resultados")}</button><button class="ghost" data-share2>${svg(ICON.share)}${X("Share", "Compartir")}</button>${window.BPM_SHARE && o.card ? `<button class="ghost" data-shareimg2>${svg(IMG_ICON)}${X("Share image", "Compartir imagen")}</button>` : ""}</div>
      ${window.BPM_FAMILY?.result(o.id) || ""}
      <p class="gcount">${X("Next puzzle in", "Próximo juego en")} <b data-countdown>${countdown()}</b></p></div>`;
  }
  // a game has just ended (fresh) or was already over when opened: leave the card; after a fresh finish, celebrate and raise the sheet
  async function conclude(root, slot, o, fresh, delay = 900) {
    const mine = mountId;
    slot.innerHTML = doneCard(o);
    slot.querySelector("[data-share2]").onclick = (e) => share(o.text, e.currentTarget);
    slot.querySelector("[data-shareimg2]")?.addEventListener("click", () => shareImage(o));
    tick();
    if (!fresh) return;
    window.BPM_COUNT?.event(`game/${o.id}/${o.tone === "win" ? "won" : "finished"}`);
    if (o.tone === "win") celebrate(root); else buzz("bad");
    await wait(delay);
    if (mine === mountId && slot.isConnected) showResult(o);
  }
  // a short message over a line of the board; it clears itself, with or without animation
  function say(el, t, tone = "") {
    if (!el) return;
    el.dataset.msg = t; el.dataset.tone = tone; el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse");
    clearTimeout(el._say); el._say = setTimeout(() => el.classList.remove("pulse"), 2100);
  }
  const unbuilt = () => `<p class="loading">${X("Today's puzzle could not be built. Try again tomorrow.", "No se pudo crear el juego de hoy. Vuelve mañana.")}</p>`;
  const skeleton = (kind) => `<div class="game"><div class="gskel ${kind}" aria-busy="true" aria-label="${X("Loading…", "Cargando…")}">${Array.from({ length: kind === "grid" ? 30 : kind === "map" ? 1 : 16 }, () => "<i></i>").join("")}</div></div>`;

  /* ---------- the day's hidden figure (Pilgrimage): everything else keeps clear of this person ---------- */
  const short = (n) => String(n).replace(/\s*\(.*\)\s*$/, "").replace(/,.*$/, "").trim();
  const rel = (p) => [p.father, p.mother, ...(p.spouses || []), ...(p.children || [])].filter((x) => x && C().P[x]);
  const atPlace = () => once("atplace", () => { const m = {}; for (const pl of PLACES) for (const ev of pl.events) for (const id of ev.people || []) (m[id] ??= []).push({ pl, ev }); return m; });
  // well-known people only, each tier in its own fixed shuffled rotation, so nobody repeats until all have had a day
  const pilgrimPools = () => once("ppools", () => {
    const P = C().P, at = atPlace();
    const mk = (ids, seed) => shuffle(rng(seedOf(seed)), ids.filter((id) => P[id] && (P[id]._en || P[id]).summary.length > 100 && (rel(P[id]).length >= 2 || (at[id] || []).some((x) => inBox(x.pl, EXTENTS.wide.box)))).sort());
    return { 1: mk(CUR.people.a, "pilgrim-a-v2"), 2: mk(CUR.people.b, "pilgrim-b-v2") };
  });
  // the Kids level has its own short list of figures every Sunday-school child knows, in its own fixed rotation
  const kidsPilgrims = () => once("kpool", () => shuffle(rng(seedOf("kids-pilgrim-v1")), (CUR.kids?.pilgrim || []).map((x) => x.id).filter((id) => C().P[id]).sort()));
  const kidPilgrim = (id) => (CUR.kids?.pilgrim || []).find((x) => x.id === id);
  function pilgrimId(dk) {
    if (kidsOn()) { const pool = kidsPilgrims(); return pool.length ? pool[mod(dayIndex(dk), pool.length)] : null; }
    const easy = levelOf(dk) === 1, pool = pilgrimPools()[easy ? 1 : 2];
    return pool.length ? pool[mod(turn(dk, easy ? [1] : [2, 3]), pool.length)] : null;
  }
  // every name the pilgrim goes by, in both languages
  const allNames = (id) => { const p = C().P[id]; return p ? [...new Set([p.name, ...(p.aliases || []), p._en?.name, ...(p._en?.aliases || []), ...(CUR.short[id] || [])].filter(Boolean))] : []; };
  // those names as single board words (JOHN, ZECHARIAH): no other game may show a namesake either
  const pilgrimWords = (dk) => once("pwords" + KT() + dk, () => new Set(allNames(pilgrimId(dk)).map(boardWord).filter((w) => /^[A-ZÑ]+$/.test(w))));
  const mentions = (id, text) => !!id && allNames(id).some((n) => nameRe(n).test(text));

  /* =====================================================================
     THREADS — find the theme words hidden as letter paths; the golden thread
     names the theme and touches two opposite sides of the grid.
     ===================================================================== */
  // boards the theme words may fill, roomiest first: [rows, columns]
  const SHAPES = [[7, 7], [6, 7], [8, 6], [6, 6], [5, 7], [5, 6], [8, 5]];
  function hamiltonPath(R, rows, cols) {
    // random Hamiltonian path on a rows×cols grid via backbite moves, worked in place
    const N = rows * cols, path = new Array(N), pos = new Array(N);
    for (let r = 0, k = 0; r < rows; r++) for (let c = 0; c < cols; c++, k++) { const x = r * cols + (r % 2 ? cols - 1 - c : c); path[k] = x; pos[x] = k; }
    const flip = (a, b) => { for (; a < b; a++, b--) { const t = path[a]; path[a] = path[b]; path[b] = t; pos[path[a]] = a; pos[path[b]] = b; } };
    const nb = [];
    for (let it = 0; it < N * 24; it++) {
      const head = R() < 0.5, end = path[head ? 0 : N - 1], prev = path[head ? 1 : N - 2];
      const r = Math.floor(end / cols), c = end % cols;
      nb.length = 0;
      if (r && end - cols !== prev) nb.push(end - cols);
      if (r < rows - 1 && end + cols !== prev) nb.push(end + cols);
      if (c && end - 1 !== prev) nb.push(end - 1);
      if (c < cols - 1 && end + 1 !== prev) nb.push(end + 1);
      const i = pos[pick(R, nb)];
      // turn the stretch between the end and its chosen neighbour around, so the path stays Hamiltonian
      if (head) flip(0, i - 1); else flip(i + 1, N - 1);
    }
    return path;
  }
  // words that exactly fill the board with the golden thread; of the ways to do it, the one that keeps the most of the
  // words the day's closing text names (must: their English forms), so the text never speaks of a word the board left out
  function subsetSum(R, words, spLen, target, must) {
    const idx = shuffle(R, words.map((_, i) => i));
    let best = null, bestN = -1;
    for (let mask = (1 << idx.length) - 1; mask > 0; mask--) {
      const chosen = idx.filter((_, k) => mask & (1 << k));
      if (chosen.length < 3) continue;
      if (chosen.reduce((a, i) => a + words[i].w.length, 0) + spLen !== target) continue;
      if (!must?.size) return chosen.map((i) => words[i]);
      const n = chosen.filter((i) => must.has(words[i].en)).length;
      if (n > bestN) { best = chosen; bestN = n; if (n === must.size) break; }
    }
    return best && best.map((i) => words[i]);
  }
  // the theme words its closing text mentions by name
  const named = (t, words) => { const ex = Array.isArray(t.explain) ? t.explain[0] : t.explain || ""; return new Set(words.filter((w) => new RegExp(`\\b${w.en}\\b`, "i").test(ex)).map((w) => w.en)); };
  // lays a theme's words along one path that fills the board, the golden thread touching two opposite sides
  function layThreads(s, R, L) {
    // of the board sizes the theme fits, the one that keeps the most of the words its closing text names
    const must = named(s.t, s.words);
    const fits = s.shapes.map(([rows, cols]) => { const words = subsetSum(R, s.words, s.span.length, rows * cols, must); return words && { rows, cols, words, n: words.filter((w) => must.has(w.en)).length }; }).filter(Boolean);
    if (must.size) fits.sort((a, b) => b.n - a.n);
    for (const { rows, cols, words } of fits) {
      for (let attempt = 0, path; attempt < 240; attempt++) {
        // a fresh path every few tries; in between, only the order of the words along it changes
        if (attempt % 6 === 0) path = hamiltonPath(R, rows, cols);
        const items = shuffle(R, [...words.map((w) => ({ ...w, span: false })), { w: s.span, span: true }]);
        let k = 0;
        const placed = items.map((it) => { const cells = path.slice(k, k + it.w.length); k += it.w.length; return { ...it, cells }; });
        const sp = placed.find((p) => p.span);
        const rs = sp.cells.map((x) => Math.floor(x / cols)), cs = sp.cells.map((x) => x % cols);
        const spans = (Math.min(...cs) === 0 && Math.max(...cs) === cols - 1) || (Math.min(...rs) === 0 && Math.max(...rs) === rows - 1);
        if (!spans) continue;
        const grid = new Array(rows * cols);
        for (const p of placed) { if (R() < 0.5) p.cells.reverse(); [...p.w].forEach((ch, i) => (grid[p.cells[i]] = ch)); }
        return { theme: s.t, span: s.span, level: L, rows, cols, grid, placed };
      }
    }
    return null;
  }
  // the Kids boards: plain hand-made themes on the smallest boards they fit, so the letters are big
  const KID_SHAPES = [[5, 6], [6, 6], [5, 7], [6, 7], [7, 7], [8, 6]];
  const kidThreadSets = () => once("kthreadsets" + lang(), () => (CUR.kids?.threads || []).map((t) => {
    const i = ES() ? 1 : 0, span = t.span[i], seen = new Set([span]);
    const words = t.words.map((w) => ({ w: w[i], en: w[0], person: null, f: 1 })).filter((w) => !seen.has(w.w) && seen.add(w.w));
    const s = { t: { ...t, kid: true }, span, words };
    s.shapes = KID_SHAPES.filter(([rows, cols]) => span.length > Math.min(rows, cols) && subsetSum(rng(1), words, span.length, rows * cols));
    return s.shapes.length ? s : null;
  }).filter(Boolean));
  function kidsThreads(dk) {
    return once(`kthreads${lang()}${dk}`, () => {
      const order = once("kthreadorder" + lang(), () => shuffle(rng(seedOf("kids-threads-rotation-v1")), kidThreadSets().slice().sort((a, b) => (a.t.id < b.t.id ? -1 : 1)))), n = order.length;
      if (!n) return null;
      const R = rng(seedOf("kthreads" + lang() + dk)), pw = pilgrimWords(dk), links = new Set((buildLinks(dk) || []).map((g) => g.t.id));
      // not the same story as one of today's Lineage Links groups (kt-noah and k-noah), nor one that spells the pilgrim
      const clash = (s) => links.has(s.t.id.replace(/^kt-/, "k-")) || s.words.some((w) => pw.has(w.w) || pw.has(boardWord(w.en))) || pw.has(s.span);
      for (const strict of [true, false]) for (let step = 0; step < n; step++) {
        const s = order[mod(dayIndex(dk) + step, n)];
        if (strict && clash(s)) continue;
        const b = layThreads(s, R, 0);
        if (b) return b;
      }
      return null;
    });
  }
  const themeWords = (t) => t.words.filter((w) => !w.person || C().P[w.person]);
  // how well known a board word is: a person's tier; a thing is as plain as its theme
  const wordFame = (t, w) => (w.person ? fame(w.person) : (t.difficulty || 2) <= 2 ? 1 : 2);
  /* The words a theme can put on a board at this difficulty, in the board's language, or null when it has no place there.
     Easy days: plain themes, well-known words, most of them known to anyone. Medium: one step further. Hard: the deep end.
     Spanish boards exist for the themes that have a Spanish golden thread (themes_es.json). */
  function threadSet(t, L) {
    const o = ES() ? THEMES_ES?.[t.id] : null, d = t.difficulty || 2;
    if ((ES() && !o?.span) || (L === 1 && d > 2) || (L === 2 && d > 3)) return null;
    const span = ES() ? o.span : t.spangram, seen = new Set([span]);
    const words = themeWords(t).map((w) => ({ w: ES() ? o.words?.[w.w] : w.w, en: w.w, person: w.person || null, f: wordFame(t, w) }))
      .filter((w) => w.w && w.w.length >= 3 && (L === 3 || w.f <= 2) && !seen.has(w.w) && seen.add(w.w)).slice(0, 12);
    const known = words.filter((w) => w.f === 1).length;
    if (words.length < 3 || (L === 1 && known * 2 < words.length)) return null;
    if (L === 3 && d < 3 && !words.some((w) => w.f === 3)) return null; // Saturday is not for the plain ones
    const s = { t, span, words };
    s.shapes = SHAPES.filter(([rows, cols]) => span.length > Math.min(rows, cols) && subsetSum(rng(1), words, span.length, rows * cols));
    return s.shapes.length ? s : null;
  }
  // each difficulty has its own fixed shuffled rotation of themes: none returns until all have had a day
  const threadOrder = (L) => once(`torder${lang()}${L}`, () => {
    let sets = THEMES.map((t) => threadSet(t, L)).filter(Boolean);
    // a medium day is not an easy theme again, while there are enough others
    if (L === 2) { const harder = sets.filter((s) => !threadSet(s.t, 1)); if (harder.length >= 10) sets = harder; }
    return shuffle(rng(seedOf("threads-rotation-v2" + L)), sets);
  });
  function buildThreads(dk) {
    if (kidsOn()) return kidsThreads(dk);
    return once(`threads${lang()}${dk}`, () => {
      const L = levelOf(dk), R = rng(seedOf("threads2" + lang() + dk));
      const order = threadOrder(L), n = order.length;
      if (!n) return null;
      const at = mod(turn(dk), n), links = buildLinks(dk) || [], pid = pilgrimId(dk), pw = pilgrimWords(dk);
      const linkThemes = new Set(links.map((g) => g.t.id)), linkPeople = new Set(links.flatMap((g) => g.items.map((w) => w.person).filter(Boolean))), linkWords = new Set(links.flatMap((g) => g.items.map((w) => w.w)));
      // never the day's pilgrim, never one of today's Lineage Links groups; and, while it can be helped, no theme either game
      // has used this week and no more than one of today's sixteen tiles
      const week = weekBefore(dk), weekThemes = new Set([...week.map((d) => buildThreads(d)?.theme.id), ...week.flatMap((d) => (buildLinks(d) || []).map((g) => g.t.id))]);
      const shared = (s) => s.words.filter((w) => (w.person && linkPeople.has(w.person)) || linkWords.has(w.en)).length;
      const clash = (s, strict) => linkThemes.has(s.t.id) || s.t.words.some((w) => w.person === pid) || s.words.some((w) => pw.has(w.w) || pw.has(w.en)) || pw.has(s.span) || (strict && (weekThemes.has(s.t.id) || shared(s) > 1));
      // a theme that must be passed over is replaced from the far side of the rotation, so its stand-in is not due again tomorrow
      const far = Math.floor(n / 2);
      for (const strict of [true, false]) for (let step = 0; step < n; step++) {
        const s = order[mod(at + (step ? far + step - 1 : 0), n)];
        if (clash(s, strict)) continue;
        const b = layThreads(s, R, L);
        if (b) return b;
      }
      return null;
    });
  }
  // real words that are not today's: any five-letter word of the word list, any name in the Bible, any other theme's word
  const DICT = {};
  function dict() {
    const l = lang();
    if (DICT[l]) return DICT[l];
    const set = (DICT[l] = new Set());
    for (const p of C().PEOPLE) { const w = boardWord(short(p.name)); if (/^[A-ZÑ]{4,}$/.test(w)) set.add(w); }
    for (const t of THEMES) for (const w of t.words) { const x = ES() ? THEMES_ES?.[t.id]?.words?.[w.w] : w.w; if (x && x.length >= 4) set.add(x); }
    C().getJSON(l === "es" ? "data/wordle_es.json" : "data/wordle.json").then((W) => { for (const w of W.valid) set.add(w); }).catch(() => {});
    return set;
  }
  const STRAYS_PER_HINT = 2;
  function renderThreads(root) {
    const dk = dayKey();
    const pz = buildThreads(dk);
    if (!pz) { root.innerHTML = unbuilt(); return; }
    const COLS = pz.cols, key = `bpm.threads.${KT() ? "k." : ""}${X("", "es.")}${dk}`;
    const fresh = () => ({ found: [], hints: 0, log: [], hinted: null, strays: [] });
    let st = load(key, fresh());
    // progress saved for a different board (the puzzle data changed) cannot be shown on this one
    const byWord = new Map(pz.placed.map((p) => [p.w, p]));
    if (!Array.isArray(st.found) || !Array.isArray(st.log) || !Array.isArray(st.strays) || st.found.some((w) => !byWord.has(w)) || new Set(st.found).size !== st.found.length || (st.hinted && !byWord.has(st.hinted))) st = fresh();
    const save = () => C().store.set(key, st);
    const words = dict();
    let sel = [], wasOver = st.found.length === pz.placed.length;
    const adj = (a, b) => Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS)) <= 1 && Math.abs((a % COLS) - (b % COLS)) <= 1 && a !== b;
    const total = pz.placed.length;
    // one hint to begin with; every two other real words found earn another
    const bank = () => 1 + Math.floor(st.strays.length / STRAYS_PER_HINT) - st.hints;
    root.innerHTML = `
      <div class="game threads">
        ${head("threads", dk)}
        <div class="tclue"><span class="eyebrow">${X("Today's theme", "Tema de hoy")}</span><b>${esc(tx(pz.theme, "clue") || tx(pz.theme, "title"))}</b></div>
        <div class="tword" id="tword" aria-live="polite">&nbsp;</div>
        <div class="tgrid-wrap" style="--cols:${COLS};--rows:${pz.rows}"><svg class="tlines" id="tlines" aria-hidden="true"></svg><div class="tgrid" id="tgrid" role="group" aria-label="${X("Letter board", "Tablero de letras")}" style="grid-template-columns:repeat(${COLS},1fr);grid-template-rows:repeat(${pz.rows},1fr)">${pz.grid.map((ch, i) => `<button class="tcell" data-i="${i}" aria-label="${ch}">${ch}</button>`).join("")}</div></div>
        <div class="tbar"><span class="tprog" id="tprog" aria-live="polite"></span>
          <span class="gbtns"><button id="tclear" class="ghost">${X("Clear", "Borrar")}</button><button id="thint" class="ghost thint"></button></span></div>
        <p class="gfoot" id="tfoot">${X("Drag across touching letters, or tap them one by one and tap the last again.", "Arrastra por letras que se tocan, o tócalas una a una y toca otra vez la última.")}</p>
        <div id="tdone"></div>
      </div>`;
    const cells = [...root.querySelectorAll(".tcell")];
    const svgEl = $("#tlines", root);
    function center(i) { const el = cells[i], g = $("#tgrid", root).getBoundingClientRect(), r = el.getBoundingClientRect(); return [r.left - g.left + r.width / 2, r.top - g.top + r.height / 2]; }
    const over = () => st.found.length === total;
    function draw(just) {
      if (!$("#tgrid", root)) return; // navigated away
      const foundCells = new Map();
      for (const w of st.found) { const p = byWord.get(w); p.cells.forEach((c) => foundCells.set(c, p.span ? "span" : "found")); }
      const hintP = st.hinted && !st.found.includes(st.hinted) ? byWord.get(st.hinted) : null;
      const justP = just ? byWord.get(just) : null;
      cells.forEach((el, i) => {
        const f = foundCells.get(i), on = sel.includes(i), k = justP ? justP.cells.indexOf(i) : -1;
        el.className = "tcell" + (f ? " " + f : "") + (on ? " sel" : "") + (hintP?.cells.includes(i) ? " hinted" : "") + (k >= 0 ? " pop" : "");
        el.style.setProperty("--i", Math.max(0, k));
        el.setAttribute("aria-label", pz.grid[i] + (f ? `, ${X("found", "encontrada")}` : on ? `, ${X("selected", "seleccionada")}` : ""));
        el.disabled = !!f;
      });
      const g = $("#tgrid", root).getBoundingClientRect();
      svgEl.setAttribute("viewBox", `0 0 ${g.width} ${g.height}`);
      let lines = "";
      const seg = (arr, cls, fresh) => { for (let k = 1; k < arr.length; k++) { const [x1, y1] = center(arr[k - 1]), [x2, y2] = center(arr[k]); lines += `<line class="${cls}${fresh ? " new" : ""}" style="--i:${k - 1}" pathLength="1" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; } };
      for (const w of st.found) { const p = byWord.get(w); seg(p.cells, p.span ? "ls" : "lf", w === just); }
      seg(sel, "lsel");
      svgEl.innerHTML = lines;
      if (!just) $("#tword", root).textContent = sel.map((i) => pz.grid[i]).join("") || " ";
      const toNext = STRAYS_PER_HINT - (st.strays.length % STRAYS_PER_HINT);
      $("#tprog", root).innerHTML = `<b>${st.found.length}</b> / ${total} ${X("words", "palabras")}`;
      const hb = $("#thint", root);
      hb.innerHTML = `${X("Hint", "Pista")} <span class="hbank${bank() > 0 ? " has" : ""}">${Math.max(0, bank())}</span><span class="hmeter" aria-hidden="true">${Array.from({ length: STRAYS_PER_HINT }, (_, i) => `<i class="${i < st.strays.length % STRAYS_PER_HINT ? "on" : ""}"></i>`).join("")}</span>`;
      hb.setAttribute("aria-label", X(`Hint. ${Math.max(0, bank())} available. ${toNext} more other words earn the next one.`, `Pista. ${Math.max(0, bank())} disponibles. ${toNext} palabras más para ganar otra.`));
      hb.disabled = over() || !!hintP || bank() <= 0;
      $("#tclear", root).disabled = !sel.length;
      $("#tfoot", root).hidden = st.found.length > 0 || over();
      if (over()) finish();
    }
    function submit() {
      if (sel.length < 3) { sel = []; draw(); return; }
      const word = sel.map((i) => pz.grid[i]).join("");
      // the word counts however it was traced: a repeated letter next door is as good as the one we laid down
      const hit = byWord.get(word);
      if (hit && !st.found.includes(word)) {
        st.found.push(hit.w); st.log.push(hit.span ? "S" : "W"); save();
        sel = []; buzz(hit.span ? "win" : "good");
        $("#tword", root).textContent = word;
        flash(hit.span ? X("The golden thread!", "¡El hilo de oro!") : X("Found", "¡Encontrada!"), hit.span ? "gold" : "good");
        draw(hit.w);
      } else if (!hit && word.length >= 4 && words.has(word) && !st.strays.includes(word)) {
        st.strays.push(word); save(); sel = []; buzz("tap");
        const earned = st.strays.length % STRAYS_PER_HINT === 0;
        draw();
        flash(earned ? X("A hint earned!", "¡Ganaste una pista!") : X("A real word, though not today's. One more earns a hint.", "Palabra real, aunque no del tema. Una más y ganas una pista."), "good");
      } else {
        const again = hit || st.strays.includes(word);
        sel = []; draw(); flash(again ? X("Already found", "Ya la encontraste") : X("Not a theme word", "No es una palabra del tema"), "bad");
      }
    }
    const flash = (t, tone = "") => say($("#tword", root), t, tone);
    let down = false, moved = false, tapSubmit = false, lastPointer = -1e9;
    threadsAbort?.abort(); threadsAbort = new AbortController();
    const sig = { signal: threadsAbort.signal };
    const cellAt = (x, y) => { const el = document.elementFromPoint(x, y)?.closest(".tcell"); return el && root.contains(el) ? +el.dataset.i : null; };
    const used = (i) => st.found.some((w) => byWord.get(w).cells.includes(i));
    // one tap: start, extend, or (on the last letter again) submit
    function tap(i) {
      const again = sel.length > 1 && sel[sel.length - 1] === i;
      if (!again) { if (sel.length && adj(sel[sel.length - 1], i) && !sel.includes(i)) sel.push(i); else sel = [i]; buzz("tap"); }
      draw();
      return again;
    }
    $("#tgrid", root).addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || e.button) return;
      lastPointer = e.timeStamp;
      const i = cellAt(e.clientX, e.clientY); if (i == null || used(i)) return;
      e.preventDefault(); down = true; moved = false;
      tapSubmit = tap(i);
    });
    // keyboard and screen-reader activation arrives as a click with no pointer behind it
    // (a finger's click follows its pointer events, which have already done the work)
    $("#tgrid", root).addEventListener("click", (e) => {
      const el = e.target.closest(".tcell"); if (!el || e.detail !== 0 || e.pointerType || e.timeStamp - lastPointer < 700 || used(+el.dataset.i)) return;
      if (tap(+el.dataset.i)) submit();
    });
    window.addEventListener("pointermove", (e) => {
      if (!down || !e.isPrimary) return;
      const i = cellAt(e.clientX, e.clientY);
      if (i == null || used(i)) return;
      const last = sel[sel.length - 1];
      if (i === last) return;
      // only the middle of a letter counts, so a diagonal stroke does not catch the letters beside it
      const r = cells[i].getBoundingClientRect();
      if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) > r.width * 0.42) return;
      if (sel.length > 1 && i === sel[sel.length - 2]) { sel.pop(); moved = true; draw(); return; }
      if (!sel.includes(i) && adj(last, i)) { sel.push(i); moved = true; draw(); }
    }, sig);
    window.addEventListener("pointerup", (e) => {
      if (!down || !e.isPrimary) return; down = false; lastPointer = e.timeStamp;
      if (moved || tapSubmit) submit();
    }, sig);
    window.addEventListener("pointercancel", () => { if (down) { down = false; sel = []; draw(); } }, sig);
    $("#tclear", root).onclick = () => { sel = []; draw(); };
    $("#thint", root).onclick = () => {
      if ((st.hinted && !st.found.includes(st.hinted)) || bank() <= 0) return; // the last hint is still on the board
      const left = pz.placed.filter((p) => !st.found.includes(p.w) && !p.span);
      const target = left[0] || pz.placed.find((p) => !st.found.includes(p.w));
      if (!target) return;
      st.hinted = target.w; st.hints++; st.log.push("H"); save(); draw();
      flash(X(`${target.w.length} letters, lit in gold`, `${target.w.length} letras, iluminadas en oro`), "gold");
    };
    const result = () => {
      if (!over()) return null;
      const t = pz.theme, n = dayIndex(dk) + 1;
      const emoji = st.log.map((x) => (x === "S" ? "✨" : x === "H" ? "🕯️" : "🧵")).join("");
      const people = pz.placed.filter((p) => p.person).map((p) => C().chip(p.person)).join("");
      const hints = st.hints ? X(`${st.hints} ${st.hints > 1 ? "hints" : "hint"}`, `${st.hints} ${st.hints > 1 ? "pistas" : "pista"}`) : X("No hints", "Sin pistas");
      // a word the closing text speaks of that did not fit on today's board is named as such, never left a puzzle
      const on = new Set(pz.placed.map((p) => p.en || p.w)), ex = Array.isArray(t.explain) ? t.explain[0] : t.explain || "";
      const absent = (t.kid ? t.words.map((w) => ({ en: w[0], show: ES() ? accented(w[1]) : w[0][0] + w[0].slice(1).toLowerCase() })) : themeWords(t).map((w) => ({ en: w.w, show: ES() ? accented(THEMES_ES?.[t.id]?.words?.[w.w] || w.w, w.person) : w.w[0] + w.w.slice(1).toLowerCase() })))
        .filter((w) => !on.has(w.en) && new RegExp(`\\b${w.en}\\b`, "i").test(ex)).map((w) => w.show);
      const also = absent.length ? `<p class="qmeta">${esc(X(`Also part of this theme, though not on today's board: ${absent.join(", ")}.`, `También forma parte de este tema, aunque hoy no salió en el tablero: ${absent.join(", ")}.`))}</p>` : "";
      const body = `<p>${esc(tx(t, "explain"))} ${t.ref ? `<button class="ref" data-ref="${esc(t.ref)}">${esc(C().refLabel(t.ref))}</button>` : ""}</p>${also}${people ? `<div class="chips">${people}</div>` : ""}`;
      return { id: "threads", dk, tone: "win", eyebrow: `${X("Every thread found", "Todos los hilos encontrados")} · ${hints}`, title: tx(t, "title"), grid: `<span class="emo">${emoji}</span>`, body,
        // the clue the board opens with, never the theme's name (the golden thread spells that)
        text: `The Daily Catholic · ${NAMES.threads()} #${n}\n“${tx(t, "clue") || tx(t, "title")}”\n${emoji}\n${SITE}#threads`,
        chal: { log: st.log.map((x) => (x === "S" ? "s" : x === "H" ? "h" : "w")).join(""), ...(kidsOn() ? { k: 1 } : {}) },
        card: { id: "threads", title: NAMES.threads(), sub: cardSub(dk), big: hints } };
    };
    function finish() {
      if ($("#tdone", root).childElementCount) return;
      const isNew = record("threads", { hints: st.hints, ...(kidsOn() ? { k: 1 } : {}) }, dk) && !wasOver;
      root.querySelector(".tbar").hidden = true;
      conclude(root, $("#tdone", root), result(), isNew, 1100);
    }
    wireHead(root, "threads", result);
    watchSize($("#tgrid", root), () => draw());
    draw();
  }

  /* =====================================================================
     LINEAGE LINKS — sixteen tiles, four hidden groups of four.
     ===================================================================== */
  /* Each board is laid out by the day's difficulty. A group has a grade: 1 = a plain idea and four names anyone knows;
     2 = names most churchgoers know; 3 = a subtler idea or a lesser-known name; 4 = the deep end.
     Easy days are two 1s and two 2s; medium 1-2-2-3; Saturday 1-2-3-4. The colours follow the grades. */
  /* The Kids board: four of the hand-made groups (two plain ones, two a little harder), never two that a child could
     argue a tile between (each group names the ones it must not meet), in a fixed rotation so a group rests a few days. */
  function kidsLinks(dk) {
    return once("klinks" + dk, () => {
      const all = CUR.kids?.links || [];
      if (all.length < 4) return null;
      const R = rng(seedOf("kidslinks" + dk)), pw = pilgrimWords(dk);
      const order = shuffle(rng(seedOf("kids-links-rotation-v1")), all.slice().sort((a, b) => (a.id < b.id ? -1 : 1)));
      const clear = (g) => !g.items.some(([en, es]) => pw.has(boardWord(en)) || pw.has(boardWord(es)));
      for (let step = 0; step < order.length; step++) {
        const at = mod(dayIndex(dk) * 4 + step, order.length), out = [];
        for (const want of [1, 1, 2, 2, 0, 0, 0, 0]) {
          if (out.length === 4) break;
          for (let i = 0; i < order.length; i++) {
            const g = order[mod(at + i, order.length)];
            if ((want && g.g !== want) || out.includes(g) || !clear(g) || out.some((h) => h.avoid.includes(g.id) || g.avoid.includes(h.id))) continue;
            out.push(g); break;
          }
        }
        if (out.length < 4) continue;
        const groups = out.map((g) => ({ t: { id: g.id, kid: true, title: g.title, explain: g.explain, ref: g.ref }, grade: g.g,
          items: shuffle(R, g.items).slice(0, 4).map(([en, es]) => ({ w: en, show: [en, es], person: null })) }));
        groups.sort((a, b) => a.grade - b.grade);
        groups.forEach((g, i) => (g.c = i + 1));
        return groups;
      }
      return null;
    });
  }
  function buildLinks(dk) {
    if (kidsOn()) return kidsLinks(dk);
    return once("links" + dk, () => {
      const R = rng(seedOf("links2" + dk)), L = levelOf(dk), pid = pilgrimId(dk);
      const pw = pilgrimWords(dk);
      const weekThemes = new Set(weekBefore(dk).flatMap((d) => (buildLinks(d) || []).map((g) => g.t.id)));
      const base = THEMES.filter((t) => t.conn).map((t) => ({ t, words: themeWords(t).filter((w) => w.person !== pid && !pw.has(w.w) && !pw.has(THEMES_ES?.[t.id]?.words?.[w.w])) })).filter((x) => x.words.length >= 4 && !x.t.words.some((w) => w.person === pid));
      const slots = { 1: [1, 1, 2, 2], 2: [1, 2, 2, 3], 3: [1, 2, 3, 4] }[L];
      const gradeOf = (t, items) => { const d = t.difficulty || 2, f = Math.max(...items.map((w) => wordFame(t, w))); return d <= 2 && f === 1 ? 1 : d <= 3 && f <= 2 ? 2 : d <= 3 || f <= 2 ? 3 : 4; };
      // four tiles of this theme that make a group no harder than the slot allows
      const draw = (x, g) => {
        const d = x.t.difficulty || 2;
        if ((g === 1 && d > 2) || (g === 2 && d > 3)) return null;
        const cap = g === 1 ? 1 : g === 2 || (g === 3 && d === 4) ? 2 : 3;
        const c = x.words.filter((w) => wordFame(x.t, w) <= cap);
        return c.length >= 4 ? shuffle(R, c).slice(0, 4) : null;
      };
      const esLabel = (t, w) => THEMES_ES?.[t.id]?.words?.[w.w] || w.w;
      // first without any theme already used this week; only if no board comes of that, with them
      for (const pool of [base.filter((x) => !weekThemes.has(x.t.id)), base]) for (let attempt = 0; attempt < 500; attempt++) {
        const groups = [];
        for (const g of slots) {
          let found = null;
          // as hard as the slot asks where a theme can be, otherwise anything that fits under it
          for (const exact of [true, false]) {
            for (const x of shuffle(R, pool)) {
              if (groups.some((h) => h.t === x.t)) continue;
              const items = draw(x, g); if (!items) continue;
              const grade = gradeOf(x.t, items);
              if (exact && grade < g) continue;
              found = { t: x.t, items, grade }; break;
            }
            if (found) break;
          }
          if (!found) break;
          groups.push(found);
        }
        if (groups.length < 4 || groups.filter((g) => g.t.kind === "things").length > 2) continue;
        const all = groups.flatMap((g) => g.items);
        if (new Set(all.map((w) => w.w)).size !== 16 || new Set(groups.flatMap((g) => g.items.map((w) => esLabel(g.t, w)))).size !== 16) continue;
        // a tile may not also fit another chosen group
        const ok = groups.every((g) => groups.every((h) => h === g || h.items.every((w) => !g.t.words.some((x) => x.w === w.w || (w.person && x.person === w.person)) && !(w.person && (g.t.excl || []).includes(w.person)))));
        if (!ok) continue;
        // yellow, green, blue, purple: from the plainest group to the trickiest
        groups.sort((a, b) => a.grade - b.grade || (a.t.difficulty || 2) - (b.t.difficulty || 2));
        groups.forEach((g, i) => (g.c = i + 1));
        return groups;
      }
      return null;
    });
  }
  function renderLinks(root) {
    const dk = dayKey();
    const groups = buildLinks(dk);
    if (!groups) { root.innerHTML = unbuilt(); return; }
    const key = `bpm.links.${KT() ? "k." : ""}${dk}`;
    const ids = groups.flatMap((g) => g.items.map((w) => w.w));
    const fresh = () => ({ solved: [], mistakes: 0, guesses: [], tried: [], order: shuffle(rng(seedOf("linksorder" + dk)), ids) });
    let st = load(key, fresh());
    // progress saved for a different set of sixteen (the puzzle data changed) cannot be shown on this one
    if (!Array.isArray(st.order) || st.order.length !== 16 || st.order.some((id) => !ids.includes(id)) || new Set(st.order).size !== 16 || !Array.isArray(st.solved) || !Array.isArray(st.guesses) || !Array.isArray(st.tried)) st = fresh();
    const save = () => C().store.set(key, st);
    let sel = [], busy = false, shown = null, wasOver = st.solved.length === 4 || st.mistakes >= 4;
    const mine = mountId;
    const groupOf = (id) => groups.findIndex((g) => g.items.some((w) => w.w === id));
    const item = (id) => groups[groupOf(id)].items.find((w) => w.w === id);
    // in Spanish the tiles carry the Spanish names, with their accents (Rebeca, Isaías, Caifás, Bautismo)
    const cap = (w) => w[0] + w.slice(1).toLowerCase();
    const label = (id) => {
      const w = item(id); if (w.show) return X(w.show[0], w.show[1]);
      const es = ES() && THEMES_ES?.[groups[groupOf(id)].t.id]?.words?.[id];
      return es ? accented(es, w.person) : cap(id);
    };
    const over = () => st.solved.length === 4 || st.mistakes >= 4;
    root.innerHTML = `<div class="game links">
      ${head("links", dk)}
      <p class="gintro" id="lintro">${kidsOn() ? X("Find four groups of four things that go together.", "Encuentra cuatro grupos de cuatro cosas que van juntas.") : X("Find four groups of four that belong together.", "Encuentra cuatro grupos de cuatro que van juntos.")}</p>
      <div id="lsolved" class="lsolved"></div><div id="lgrid" class="lgrid"></div>
      <div class="lmist" id="lmist" aria-live="polite"></div>
      <div class="gbtns lbtns"><button id="lshuf" class="ghost">${X("Shuffle", "Mezclar")}</button><button id="ldes" class="ghost">${X("Deselect", "Quitar")}</button><button id="lsub" class="qnext">${X("Submit", "Enviar")}</button></div>
      <div id="ldone"></div></div>`;
    const here = () => mine === mountId && !!$("#lgrid", root);
    function draw(fresh) {
      const done = over();
      const rest = [0, 1, 2, 3].filter((g) => !st.solved.includes(g));
      // after a loss the groups that were left are shown one by one (shown counts them); a finished day shows all
      const shownGroups = done ? [...st.solved, ...rest.slice(0, shown ?? rest.length)] : st.solved;
      $("#lsolved", root).innerHTML = shownGroups.map((gi) => {
        const g = groups[gi], missed = !st.solved.includes(gi);
        return `<div class="lgroup c${g.c}${gi === fresh ? " new" : ""}${missed ? " missed" : ""}"><b>${esc(tx(g.t, "title"))}</b><span>${g.items.map((w) => esc(label(w.w))).join(" · ")}</span></div>`;
      }).join("");
      const left = st.order.filter((id) => !shownGroups.includes(groupOf(id)));
      $("#lgrid", root).innerHTML = left.map((id) => `<button class="ltile${sel.includes(id) ? " on" : ""}${Math.max(...label(id).split(" ").map((x) => x.length)) > 9 ? " long" : ""}" data-w="${esc(id)}" aria-pressed="${sel.includes(id)}">${esc(label(id))}</button>`).join("");
      $("#lgrid", root).hidden = !left.length;
      $("#lmist", root).innerHTML = done ? "" : `<span>${X("Mistakes left", "Errores restantes")}</span><span class="mdots" role="img" aria-label="${4 - st.mistakes}">${[0, 1, 2, 3].map((i) => `<i class="${i < 4 - st.mistakes ? "" : "off"}"></i>`).join("")}</span>`;
      $("#lsub", root).disabled = sel.length !== 4 || done;
      $("#ldes", root).disabled = !sel.length;
      root.querySelector(".lbtns").hidden = done;
    }
    $("#lgrid", root).onclick = (e) => {
      const b = e.target.closest(".ltile"); if (!b || busy) return;
      const id = b.dataset.w;
      if (sel.includes(id)) sel = sel.filter((x) => x !== id); else if (sel.length < 4) sel.push(id); else return;
      buzz("tap");
      // only this tile changes, so the others do not flicker and the keyboard stays where it was
      b.classList.toggle("on", sel.includes(id)); b.setAttribute("aria-pressed", sel.includes(id));
      $("#lsub", root).disabled = sel.length !== 4; $("#ldes", root).disabled = !sel.length;
    };
    $("#lshuf", root).onclick = () => { if (busy) return; st.order = shuffle(Math.random, st.order); save(); draw(); };
    $("#ldes", root).onclick = () => { if (busy) return; sel = []; draw(); };
    $("#lsub", root).onclick = async () => {
      if (busy || sel.length !== 4 || over()) return;
      // the same four again costs nothing
      const sig = sel.slice().sort().join("|");
      if (st.tried.includes(sig)) return toast(X("Already guessed", "Ya lo intentaste"));
      const gs = sel.map(groupOf);
      const counts = {}; gs.forEach((g) => (counts[g] = (counts[g] || 0) + 1));
      const best = Math.max(...Object.values(counts)), hit = best === 4;
      st.guesses.push(gs); st.tried.push(sig);
      if (hit) st.solved.push(gs[0]); else st.mistakes++;
      save(); // settled at once: leaving mid-animation loses nothing
      busy = true;
      const tiles = sel.map((id) => [...root.querySelectorAll(".ltile")].find((b) => b.dataset.w === id)).filter(Boolean);
      tiles.forEach((el, i) => { el.style.setProperty("--i", i); el.classList.add("jump"); });
      await wait(620);
      if (!here()) return;
      if (hit) { buzz("good"); tiles.forEach((el) => el.classList.add("gone")); await wait(240); if (!here()) return; sel = []; draw(gs[0]); }
      else {
        buzz("bad"); tiles.forEach((el) => { el.classList.remove("jump"); el.classList.add("shake"); });
        toast(best === 3 ? X("One away…", "Te falta uno…") : X("Not a group", "No es un grupo"));
        await wait(460); if (!here()) return;
        if (over()) sel = [];
        draw();
        root.querySelector(".mdots i.off")?.classList.add("pop");
      }
      busy = false;
      if (over()) end(true);
    };
    const toast = (t) => say($("#lintro", root), t, "bad");
    const result = () => {
      if (!over()) return null;
      const won = st.solved.length === 4, n = dayIndex(dk) + 1;
      const sq = ["", "🟨", "🟩", "🟦", "🟪"];
      const grid = st.guesses.map((gs) => gs.map((g) => sq[groups[g].c]).join("")).join("\n");
      const body = groups.map((g) => `<details class="why c${g.c}"><summary><i></i>${esc(tx(g.t, "title"))}</summary><p>${esc(tx(g.t, "explain"))} ${g.t.ref ? `<button class="ref" data-ref="${esc(g.t.ref)}">${esc(C().refLabel(g.t.ref))}</button>` : ""}</p>${g.items.some((w) => w.person) ? `<div class="chips">${g.items.map((w) => (w.person ? C().chip(w.person) : "")).join("")}</div>` : ""}</details>`).join("");
      return { id: "links", dk, tone: won ? "win" : "lose", eyebrow: `${NAMES.links()} #${n}`,
        title: won ? (st.mistakes ? X("Solved!", "¡Resuelto!") : X("Perfect!", "¡Perfecto!")) : X("So close", "Casi"),
        sub: won ? (st.mistakes ? X(`${st.mistakes} ${st.mistakes > 1 ? "mistakes" : "mistake"}`, `${st.mistakes} ${st.mistakes > 1 ? "errores" : "error"}`) : X("No mistakes", "Sin errores")) : X("Here is how they belong together. A new board tomorrow.", "Así es como van juntos. Mañana hay tablero nuevo."),
        grid: st.guesses.map((gs) => `<div class="sqrow">${gs.map((g) => `<i class="c${groups[g].c}"></i>`).join("")}</div>`).join(""), body,
        text: `The Daily Catholic · ${NAMES.links()} #${n}\n${grid}\n${SITE}#links`,
        chal: { rows: st.guesses.map((gs) => gs.map((g) => groups[g].c - 1)), ...(kidsOn() ? { k: 1 } : {}) },
        card: { id: "links", title: NAMES.links(), sub: cardSub(dk), big: won ? (st.mistakes ? X(`Solved · ${st.mistakes} ${st.mistakes > 1 ? "mistakes" : "mistake"}`, `Resuelto · ${st.mistakes} ${st.mistakes > 1 ? "errores" : "error"}`) : X("Perfect", "Perfecto")) : X(`${st.solved.length} of 4 groups`, `${st.solved.length} de 4 grupos`) } };
    };
    async function end(fresh) {
      const won = st.solved.length === 4;
      const isNew = record("links", { won, mistakes: st.mistakes, ...(kidsOn() ? { k: 1 } : {}) }, dk) && fresh && !wasOver;
      if (isNew && !won) {
        // the groups that were missed come up one at a time, so the day still teaches
        const rest = 4 - st.solved.length;
        for (shown = 0; shown <= rest; shown++) { const gi = [0, 1, 2, 3].filter((g) => !st.solved.includes(g))[shown - 1]; draw(gi); if (shown < rest) await wait(800); if (!here()) return; }
      }
      shown = null;
      if (!isNew) draw();
      conclude(root, $("#ldone", root), result(), isNew, won ? 1000 : 700);
    }
    wireHead(root, "links", result);
    draw();
    if (over()) end(false);
  }

  function firstSentence(t) { const m = /^(.{40,220}?[.!?])(\s|$)/.exec(t); return m ? m[1] : t.slice(0, 200); }

  /* =====================================================================
     HOLY LAND TAP — three events a day; tap where they happened.
     ===================================================================== */
  // full: within this many km scores 1,000; zero: beyond this scores nothing; hide: a labelled town this close to the answer is left off the map
  const EXTENTS = {
    near: { box: [33.6, 29.3, 37.2, 33.9], full: 8, zero: 150, hide: 12 },
    wide: { box: [9, 21, 56, 44], full: 40, zero: 1500, hide: 150 },
  };
  function haversine(a, b) {
    const R = 6371, t = Math.PI / 180;
    const dLat = (b[1] - a[1]) * t, dLon = (b[0] - a[0]) * t;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * t) * Math.cos(b[1] * t) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function inBox(p, box) { return p.lon >= box[0] && p.lon <= box[2] && p.lat >= box[1] && p.lat <= box[3]; }
  const isNear = (p) => inBox(p, EXTENTS.near.box);
  // sea, land and lakes, drawn only where the map data reaches; a tall phone shows blank margin beyond it instead of
  // a false sea over Europe and Arabia. (The data's straight southern edge bows up to 19.8°N when projected.)
  function mapBase(g, proj, path, W, H, clipId) {
    const b = GEO.box, [x0, y1] = proj([b[0], Math.max(b[1], 19.8)]), [x1, y0] = proj([b[2], b[3]]);
    g.append("rect").attr("class", "off").attr("x", -W * 5).attr("y", -H * 5).attr("width", W * 11).attr("height", H * 11);
    g.append("clipPath").attr("id", clipId).append("rect").attr("x", x0).attr("y", y0).attr("width", x1 - x0).attr("height", y1 - y0);
    const m = g.append("g").attr("clip-path", `url(#${clipId})`);
    m.append("rect").attr("class", "sea").attr("x", x0).attr("y", y0).attr("width", x1 - x0).attr("height", y1 - y0);
    m.append("path").attr("class", "land").attr("d", path(GEO.land));
    m.selectAll(".lake").data(GEO.water.features).join("path").attr("class", "lake").attr("d", path);
    m.append("path").attr("class", "river").attr("d", d3.line()(GEO.jordan.map((p) => proj(p))));
    return m;
  }
  /* The labels that turn guessing into reasoning: regions, waters and a few anchor towns, always the same ones.
     A town that would sit on top of the answer (hide: [lon, lat] points) is left off. k = the current zoom. */
  const LABEL_SIZE = { c: 11.5, r: 10, w: 10.5 };
  function mapLabels(g, proj, ext, hide = [], k = 1, small = false) {
    const e = EXTENTS[ext], L = g.append("g").attr("class", "mlabels");
    for (const [kind, en, es, lon, lat, side] of CUR.labels?.[ext] || []) {
      if (kind === "c" && hide.some((h) => haversine(h, [lon, lat]) < e.hide)) continue;
      if (small && kind === "r") continue;
      const [x, y] = proj([lon, lat]), left = side === "l";
      if (kind === "c") L.append("circle").attr("class", "mdot").attr("cx", x).attr("cy", y).attr("data-r", 2.6).attr("r", 2.6 / k);
      const t = L.append("text").attr("class", `mlabel ${kind}`).attr("data-s", LABEL_SIZE[kind] * (small ? 0.9 : 1)).attr("font-size", (LABEL_SIZE[kind] * (small ? 0.9 : 1)) / k)
        .attr("x", x).attr("y", y).attr("dx", kind === "c" ? (left ? -6 : 6) / k : 0).attr("dy", kind === "c" ? 3.5 / k : 0).attr("data-dx", kind === "c" ? (left ? -6 : 6) : 0).attr("data-dy", kind === "c" ? 3.5 : 0)
        .attr("text-anchor", kind === "c" ? (left ? "end" : "start") : side === "s" ? "start" : "middle");
      // a long water name sits on two lines
      const words = X(en, es).split(" ");
      if (kind === "w" && words.length > 1 && X(en, es).length > 9 && side !== "s") { t.append("tspan").attr("x", x).text(words.slice(0, -1).join(" ")); t.append("tspan").attr("x", x).attr("dy", "1.15em").text(words.at(-1)); }
      else t.text(X(en, es));
    }
  }
  /* The answer's name on a small plate, so it reads over whatever lies under it. It goes on whichever side covers no
     town name (right, left, above, below); where every side would, the towns it would cover step aside while it shows. */
  function placeLabel(g, a, W, name, size, k = 1) {
    const left = a[0] > W * 0.6, pad = 11 / k, m = 3 / k, base = (size * 0.35) / k;
    const t = g.append("text").attr("class", "plabel").attr("font-size", size / k).text(name);
    g.selectAll(".plhide").classed("plhide", false);
    const towns = [];
    g.selectAll(".mlabel.c").each(function () { try { const b = this.getBBox(); if (b.width) towns.push({ el: this, b }); } catch { /* not laid out */ } });
    const sides = [[left ? "end" : "start", left ? -pad : pad, base], [left ? "start" : "end", left ? pad : -pad, base], ["middle", 0, -pad - base], ["middle", 0, pad + base * 2.6]];
    let best = null;
    for (const [anchor, dx, dy] of sides) {
      t.attr("text-anchor", anchor).attr("x", a[0] + dx).attr("y", a[1] + dy);
      let b; try { b = t.node().getBBox(); } catch { break; }
      const box = { x: b.x - m * 1.6, y: b.y - m * 0.4, w: b.width + m * 3.2, h: b.height + m * 0.8 };
      if (k === 1 && (box.x < 0 || box.x + box.w > W)) continue;
      const hits = towns.filter(({ b: o }) => o.x < box.x + box.w && o.x + o.width > box.x && o.y < box.y + box.h && o.y + o.height > box.y);
      if (!best || hits.length < best.hits.length) best = { anchor, dx, dy, box, hits };
      if (!hits.length) break;
    }
    if (!best) return;
    t.attr("text-anchor", best.anchor).attr("x", a[0] + best.dx).attr("y", a[1] + best.dy);
    g.insert("rect", () => t.node()).attr("class", "plbg").attr("x", best.box.x).attr("y", best.box.y).attr("width", best.box.w).attr("height", best.box.h).attr("rx", 5 / k);
    for (const { el } of best.hits) { el.classList.add("plhide"); if (el.previousElementSibling?.classList.contains("mdot")) el.previousElementSibling.classList.add("plhide"); }
  }
  function scaleLabels(g, k) {
    g.selectAll(".mlabel").each(function () { const s = +this.dataset.s; this.setAttribute("font-size", s / k); this.setAttribute("dx", +this.dataset.dx / k); this.setAttribute("dy", +this.dataset.dy / k); });
    g.selectAll(".mdot").each(function () { this.setAttribute("r", +this.dataset.r / k); });
  }
  // L: 0 Kids (a pin hundreds of km off still earns something), 1 an Easy day, 2-3 the rest
  const KID_EXT = { near: { full: 15, zero: 400 }, wide: { full: 120, zero: 2600 } };
  const tapScore = (d, ext, L = 2) => {
    const e = L === 0 ? KID_EXT[ext] : EXTENTS[ext], zero = L === 1 && ext === "near" ? 250 : e.zero;
    if (d <= e.full) return 1000;
    return Math.round(1000 * Math.max(0, 1 - (d - e.full) / (zero - e.full)) ** (L === 0 ? 1 : 1.3));
  };
  // where on the map part of the pilgrim's story happened (the Place station of Pilgrimage); Holy Land Tap never asks it
  const pilgrimSpot = (dk) => once("spot" + KT() + lang() + dk, () => {
    const id = pilgrimId(dk), L = kidsOn() ? 0 : levelOf(dk);
    const list = (atPlace()[id] || []).filter((x) => inBox(x.pl, EXTENTS.wide.box) && !unfit(x.ev.q, L));
    // a child gets a question in plain words where one of the Kids map questions is about this person's places
    if (L === 0) {
      const own = new Set((atPlace()[id] || []).map((x) => x.pl.id)), kid = (CUR.kids?.tap || []).filter((t) => own.has(t.p));
      if (kid.length) { const t = pick(rng(seedOf("kidspilgrimspot" + dk)), kid), pl = PLACES.find((x) => x.id === t.p); if (pl) return { pl, ev: { q: X(t.q[0], t.q[1]), ref: t.ref, people: [id] } }; }
    }
    if (!list.length) return null;
    const known = list.filter((x) => placeFame(x.pl.id) <= 2);
    return pick(rng(seedOf("pilgrimspot" + dk)), known.length ? known : list);
  });
  // an event fits the day when, on easy days, everyone in it is known and someone is known to all; on medium days, someone is known
  const evLo = (ev) => (ev.people?.length ? Math.min(...ev.people.map(fame)) : 2), evHi = (ev) => (ev.people?.length ? Math.max(...ev.people.map(fame)) : 2);
  const evFits = (ev, L) => (L === 1 ? evLo(ev) === 1 && evHi(ev) <= 2 : L === 2 ? evLo(ev) <= 2 : true);
  // places by difficulty, near (the Holy Land map) and far (the wider biblical world), each in a fixed shuffled rotation
  const tapOrder = (L, near) => once(`taporder${L}${near}`, () => shuffle(rng(seedOf(`tap-rotation-v2${L}${near}`)),
    PLACES.filter((p) => (near ? isNear(p) : !isNear(p) && inBox(p, EXTENTS.wide.box)) && (L === 3 || placeFame(p.id) <= L) && p.events.some((ev) => evFits(ev, L))).sort((a, b) => (a.id < b.id ? -1 : 1))));
  // an event at this place that fits the day: on easy days it must involve someone anyone knows; never the day's pilgrim
  function tapEvent(pl, L, pid, R) {
    const evs = pl.events.filter((ev, i) => !(ev.people || []).includes(pid) && !mentions(pid, ev.q) && !mentions(pid, PLACES_ES?.[pl.id]?.events?.[i] || ""));
    const fit = evs.filter((ev) => evFits(ev, L) && !unfit(ev.q, L));
    return fit.length ? pick(R, fit) : L === 1 || !evs.length ? null : pick(R, evs);
  }
  const TAP_ROUNDS = 3;
  // the Kids map: famous places, asked in plain words; two on the Holy Land map and one in the wider world
  function kidsTap(dk) {
    return once(`ktap${lang()}${dk}`, () => {
      const all = (CUR.kids?.tap || []).map((x) => ({ ...x, pl: PLACES.find((p) => p.id === x.p) })).filter((x) => x.pl && inBox(x.pl, EXTENTS.wide.box));
      const R = rng(seedOf("ktap" + dk)), spot = pilgrimSpot(dk)?.pl.id, out = [];
      const take = (list, count, start, km) => {
        const order = shuffle(rng(seedOf(`kids-tap-rotation-v1${km}`)), list);
        for (let i = 0; i < order.length && count; i++) {
          const x = order[mod(start + i, order.length)];
          if (x.p === spot || out.some((o) => haversine([o.pl.lon, o.pl.lat], [x.pl.lon, x.pl.lat]) < km)) continue;
          out.push(x); count--;
        }
      };
      take(all.filter((x) => isNear(x.pl)), 2, 2 * dayIndex(dk), 15);
      take(all.filter((x) => !isNear(x.pl)), 1, dayIndex(dk), 150);
      return shuffle(R, out).map((x) => ({ place: esPlace(x.pl), event: { q: X(x.q[0], x.q[1]), ref: x.ref, people: [] }, ext: isNear(x.pl) ? "near" : "wide" }));
    });
  }
  function buildTap(dk) {
    if (kidsOn()) return kidsTap(dk);
    return once(`tap${lang()}${dk}`, () => {
      const R = rng(seedOf("tap2" + dk)), L = levelOf(dk), pid = pilgrimId(dk), spot = pilgrimSpot(dk)?.pl.id, t = turn(dk);
      const take = (near, count, start, level = L) => {
        const order = tapOrder(level, near), out = [];
        // a place that must be passed over is replaced from the far side of the rotation, not by tomorrow's
        for (let i = 0, far = Math.floor(order.length / 2); i < order.length && out.length < count; i++) {
          const pl = order[mod(start + (i < count ? i : far + i - count), order.length)];
          // two rounds of one day are never the same neighbourhood
          if (pl.id === spot || out.some((o) => haversine([o.pl.lon, o.pl.lat], [pl.lon, pl.lat]) < (near ? 15 : 150))) continue;
          const ev = tapEvent(pl, level, pid, R);
          if (ev) out.push({ pl, ev });
        }
        return out;
      };
      // two on the Holy Land map and one in the wider world
      let picks = [...take(true, 2, 2 * t), ...take(false, 1, t)];
      if (picks.length < TAP_ROUNDS) picks = [...take(true, 2, 2 * t, 3), ...take(false, 1, t, 3)];
      return shuffle(R, picks).map(({ pl, ev }) => ({ place: esPlace(pl), event: esEvent(pl, ev), ext: isNear(pl) ? "near" : "wide" }));
    });
  }
  async function renderTap(root) {
    const mine = mountId;
    const dk = dayKey();
    const rounds = buildTap(dk);
    if (!rounds.length) { root.innerHTML = unbuilt(); return; }
    const MAX = rounds.length * 1000;
    const key = `bpm.tap.${KT() ? "k." : ""}${dk}`;
    const fresh = () => ({ i: 0, guesses: [] });
    let st = load(key, fresh());
    if (!Array.isArray(st.guesses) || st.guesses.length > rounds.length || st.guesses.some((x) => !x || !Array.isArray(x.pin) || !isFinite(x.d) || !isFinite(x.s)) || !(st.i >= 0)) st = fresh();
    st.i = Math.min(st.i, st.guesses.length, rounds.length); // never past the first unanswered round
    const save = () => C().store.set(key, st);
    const wasOver = st.guesses.length >= rounds.length && st.i >= rounds.length;
    const LABEL = { near: X("The Holy Land", "Tierra Santa"), wide: X("The biblical world", "El mundo bíblico") };
    const num = (v) => v.toLocaleString(window.I18N?.locale());
    root.innerHTML = `<div class="game tap">
      ${head("tap", dk)}
      <div class="tapq" id="tapq" aria-live="polite"></div>
      <div class="tapmap" id="tapmap"><svg id="gmap" role="img" aria-label="${X("Map", "Mapa")}"></svg><div class="mtag" id="mtag"></div></div>
      <div class="tapbar" id="tapbar" aria-live="polite"></div>
      <div id="tapdone"></div></div>`;
    const svgEl = $("#gmap", root), mapEl = $("#tapmap", root);
    const svg = d3.select(svgEl);
    let pin = null, proj, path, zoomT = d3.zoomIdentity, shown = null;
    const g = svg.append("g");
    const zoom = d3.zoom().scaleExtent([1, 12]).on("zoom", (e) => { zoomT = e.transform; g.attr("transform", zoomT); g.selectAll(".pin,.ans").attr("r", 7 / zoomT.k).attr("stroke-width", 2.5 / zoomT.k); g.selectAll(".gline").attr("stroke-width", 2.5 / zoomT.k); scaleLabels(g, zoomT.k); if (g.select(".plabel").size() && answered() && e.sourceEvent) { const r = rounds[st.i]; g.selectAll(".plabel,.plbg").remove(); placeLabel(g, proj([r.place.lon, r.place.lat]), svgEl.clientWidth || 600, r.place.name, 13.5, zoomT.k); } });
    // a second quick tap moves the pin; it must not zoom the map out from under the finger
    svg.call(zoom).on("dblclick.zoom", null);
    const answered = () => st.guesses.length > st.i;
    const total = () => st.guesses.reduce((a, x) => a + x.s, 0);
    // the map takes the room that is left on the screen, so the question above it and the button below it are both in view
    function fit() {
      if (!mapEl.isConnected || mapEl.hidden) return;
      const top = mapEl.getBoundingClientRect().top + window.scrollY, bar = Math.max(64, $("#tapbar", root).offsetHeight);
      let h = Math.max(230, Math.min(620, window.innerHeight - top - bar - dockH() - 22));
      if (rounds[Math.min(st.i, rounds.length - 1)].ext === "wide") h = Math.min(h, Math.max(230, mapEl.clientWidth / 1.25)); // the wide map is a landscape strip
      mapEl.style.height = h + "px";
    }
    // the map for the round on screen, with its pin or its answer; redrawn as it is when the map changes size
    function drawMap(keepZoom) {
      const r = rounds[st.i], ext = r.ext;
      const W = svgEl.clientWidth || 600, H = svgEl.clientHeight || 500;
      svgEl.setAttribute("viewBox", `0 0 ${W} ${H}`);
      zoom.extent([[0, 0], [W, H]]).translateExtent([[-W / 2, -H / 2], [W * 1.5, H * 1.5]]);
      const b = EXTENTS[ext].box;
      const boxGeo = { type: "MultiPoint", coordinates: [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]] };
      proj = d3.geoMercator().fitSize([W, H], boxGeo);
      path = d3.geoPath(proj);
      g.selectAll("*").remove();
      mapBase(g, proj, path, W, H, "tapclip");
      if (!keepZoom) svg.call(zoom.transform, d3.zoomIdentity);
      mapLabels(g, proj, ext, [[r.place.lon, r.place.lat]], zoomT.k);
      $("#mtag", root).textContent = `${LABEL[ext]} · ${X("pinch to zoom", "pellizca para acercar")}`;
      if (answered()) drawAnswer(false); else if (pin) drawPin(false);
      shown = `${W}x${H}`;
    }
    function drawPin(fresh = true) {
      const [x, y] = proj(pin);
      g.selectAll(".pin").remove();
      g.append("circle").attr("class", "pin" + (fresh ? " drop" : "")).attr("cx", x).attr("cy", y).attr("r", 7 / zoomT.k).attr("stroke-width", 2.5 / zoomT.k).style("transform-origin", `${x}px ${y}px`);
    }
    const band = (s) => (s >= 700 ? "good" : s >= 300 ? "mid" : "low");
    function drawAnswer(fresh = true) {
      const r = rounds[st.i], gs = st.guesses[st.i];
      const a = proj([r.place.lon, r.place.lat]), p = proj(gs.pin);
      g.selectAll(".pin,.ans,.gline,.plabel,.plbg").remove();
      g.append("line").attr("class", `gline ${band(gs.s)}${fresh ? " new" : ""}`).attr("pathLength", 1).attr("x1", p[0]).attr("y1", p[1]).attr("x2", a[0]).attr("y2", a[1]).attr("stroke-width", 2.5 / zoomT.k);
      g.append("circle").attr("class", "pin").attr("cx", p[0]).attr("cy", p[1]).attr("r", 7 / zoomT.k).attr("stroke-width", 2.5 / zoomT.k);
      g.append("circle").attr("class", "ans" + (fresh ? " drop" : "")).attr("cx", a[0]).attr("cy", a[1]).attr("r", 7 / zoomT.k).attr("stroke-width", 2.5 / zoomT.k).style("transform-origin", `${a[0]}px ${a[1]}px`);
      placeLabel(g, a, svgEl.clientWidth || 600, r.place.name, 13.5, zoomT.k);
    }
    const dots = () => rounds.map((_, i) => `<i class="${i < st.guesses.length ? band(st.guesses[i].s) : i === st.i ? "now" : ""}"></i>`).join("");
    function show() {
      if (st.guesses.length >= rounds.length && st.i >= rounds.length) return finish();
      const r = rounds[st.i];
      $("#tapq", root).innerHTML = `<span class="tapmeta"><span class="eyebrow">${X(`Round ${st.i + 1} of ${rounds.length}`, `Ronda ${st.i + 1} de ${rounds.length}`)}</span><span class="rdots" aria-hidden="true">${dots()}</span><span class="tapsum">${num(total())} ${X("pts", "puntos")}</span></span><b>${esc(r.event.q)}</b>`;
      pin = null;
      mapEl.classList.toggle("wideext", r.ext === "wide");
      if (answered()) reveal(false);
      else {
        $("#tapbar", root).innerHTML = `<span class="qmeta" id="taphint">${X("Tap the map to drop your pin.", "Toca el mapa para poner tu marca.")}</span><button class="qnext big" id="tapok" disabled>${X("Lock in", "Confirmar")}</button>`;
        $("#tapok", root).onclick = lock;
      }
      fit(); drawMap();
    }
    svg.on("click", (e) => {
      if (answered() || st.i >= rounds.length) return;
      const [mx, my] = zoomT.invert(d3.pointer(e, svgEl));
      pin = proj.invert([mx, my]);
      drawPin(); buzz("tap");
      const b = $("#tapok", root); if (b) b.disabled = false;
      const h = $("#taphint", root); if (h) h.textContent = X("Tap again to move it.", "Toca otra vez para moverla.");
    });
    function lock() {
      if (!pin || answered()) return;
      const r = rounds[st.i];
      const d = haversine(pin, [r.place.lon, r.place.lat]);
      st.guesses.push({ pin, d, s: tapScore(d, r.ext, kidsOn() ? 0 : levelOf(dk)) }); save();
      window.BPM_HABIT?.collect("places", r.place.id); // seen on the map: a stamp in My pilgrimage
      if (st.guesses.length === rounds.length) record("tap", { score: total(), max: MAX, ...(kidsOn() ? { k: 1 } : {}) }, dk);
      svg.call(zoom.transform, d3.zoomIdentity); // step back so the pin and the answer are both in view
      buzz(st.guesses.at(-1).s >= 700 ? "good" : "tap");
      reveal(true); fit(); drawMap(); drawAnswer(true);
    }
    // English readers see miles too
    const dist = (d) => X(`${num(Math.round(d))} km (${num(Math.round(d * 0.621371))} mi)`, `${num(Math.round(d))} km`);
    const km = (d) => (d < 1 ? X("spot on", "justo en el punto") : X(`${dist(d)} away`, `a ${dist(d)}`));
    const CERT = { probable: X("probable location", "ubicación probable"), traditional: X("traditional location", "ubicación tradicional") };
    function reveal(fresh) {
      const r = rounds[st.i], gs = st.guesses[st.i];
      const people = (r.event.people || []).filter((id) => C().P[id]).map((id) => C().chip(id)).join("");
      $("#tapbar", root).innerHTML = `<div class="tapres ${band(gs.s)}"><div class="tapline"><b>${esc(r.place.name)}</b><span>${km(gs.d)}</span><span class="tappts"><b id="tappts">${fresh && !calm() ? 0 : gs.s}</b> ${X("pts", "puntos")}</span></div>
        <p class="qmeta">${esc(r.place.note || "")}${CERT[r.place.certainty] ? ` (${CERT[r.place.certainty]})` : ""}</p>
        <div class="tapend"><div class="chips">${people}<button class="ref" data-ref="${esc(r.event.ref)}">${esc(C().refLabel(r.event.ref))}</button></div>
        <button class="qnext big" id="tapnext">${st.i + 1 < rounds.length ? X("Next round", "Siguiente ronda") : X("See score", "Ver puntuación")} ›</button></div></div>`;
      $("#tapnext", root).onclick = () => { if (!answered()) return; st.i++; save(); show(); if (st.i < rounds.length) window.scrollTo(0, 0); };
      $("#tapq .tapsum", root).textContent = `${num(total())} ${X("pts", "puntos")}`;
      $("#tapq .rdots", root).innerHTML = dots();
      // the points count up
      if (fresh && !calm()) { const el = $("#tappts", root), t0 = performance.now(); const step = (t) => { if (!el.isConnected) return; const k = Math.min(1, (t - t0) / 700); el.textContent = Math.round(gs.s * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
    }
    const result = () => {
      if (st.guesses.length < rounds.length) return null;
      const sum = total(), n = dayIndex(dk) + 1;
      const bar = (s) => (s >= 900 ? "📍" : s >= 500 ? "🧭" : s > 0 ? "🐾" : "▫️");
      const marks = st.guesses.map((x) => bar(x.s)).join("");
      const good = sum >= MAX / 2;
      const body = rounds.map((r, i) => `<p class="taprow ${band(st.guesses[i].s)}"><i></i><span><b>${esc(r.place.name)}</b> <span class="qmeta">${dist(st.guesses[i].d)} · ${st.guesses[i].s} ${X("pts", "puntos")}</span><br>${esc(r.event.q)}${r.event.ref && C().parseRef(r.event.ref) ? ` <button class="ref" data-ref="${esc(r.event.ref)}">${esc(C().refLabel(r.event.ref))}</button>` : ""}</span></p>`).join("");
      return { id: "tap", dk, tone: good ? "win" : "lose", eyebrow: sum >= MAX * 0.8 ? X("A true pilgrim", "Todo un peregrino") : good ? X("Well travelled", "Buen viajero") : X("The map grows familiar with time", "El mapa se vuelve familiar con el tiempo"),
        title: `${num(sum)} / ${num(MAX)}`, grid: `<span class="emo">${marks}</span>`, body,
        text: `The Daily Catholic · ${NAMES.tap()} #${n}\n${marks} ${sum}/${MAX}\n${SITE}#tap`,
        chal: { s: st.guesses.map((x) => Math.max(0, Math.min(1000, Math.round(x.s) || 0))), ...(kidsOn() ? { k: 1 } : {}) },
        card: { id: "tap", title: NAMES.tap(), sub: cardSub(dk), big: `${num(sum)} / ${num(MAX)}` } };
    };
    // the day on one map: every pin, every answer and the line between them
    function summaryMaps(slot) {
      for (const ext of ["near", "wide"]) {
        const idx = rounds.map((r, i) => i).filter((i) => rounds[i].ext === ext);
        if (!idx.length) continue;
        const box = document.createElement("div"); box.className = `tapmap sum ${ext}`;
        box.innerHTML = `<svg role="img" aria-label="${esc(LABEL[ext])}"></svg><div class="mtag">${esc(LABEL[ext])}</div>`;
        slot.appendChild(box);
        const el = box.firstElementChild, W = el.clientWidth || 320, H = el.clientHeight || 200, b = EXTENTS[ext].box, s = d3.select(el);
        el.setAttribute("viewBox", `0 0 ${W} ${H}`);
        const pr = d3.geoMercator().fitSize([W, H], { type: "MultiPoint", coordinates: [[b[0], b[1]], [b[2], b[3]]] });
        mapBase(s, pr, d3.geoPath(pr), W, H, "tapsum" + ext);
        mapLabels(s, pr, ext, idx.map((i) => [rounds[i].place.lon, rounds[i].place.lat]), 1, true);
        for (const i of idx) {
          const a = pr([rounds[i].place.lon, rounds[i].place.lat]), p = pr(st.guesses[i].pin);
          s.append("line").attr("class", `gline ${band(st.guesses[i].s)}`).attr("x1", p[0]).attr("y1", p[1]).attr("x2", a[0]).attr("y2", a[1]).attr("stroke-width", 2);
          s.append("circle").attr("class", "pin").attr("cx", p[0]).attr("cy", p[1]).attr("r", 5).attr("stroke-width", 2);
          s.append("circle").attr("class", "ans").attr("cx", a[0]).attr("cy", a[1]).attr("r", 5).attr("stroke-width", 2);
          placeLabel(s, a, W, rounds[i].place.name, 12);
        }
      }
    }
    function finish() {
      const isNew = record("tap", { score: total(), max: MAX, ...(kidsOn() ? { k: 1 } : {}) }, dk) || !wasOver;
      $("#tapq", root).innerHTML = "";
      mapEl.hidden = true;
      $("#tapbar", root).innerHTML = ""; $("#tapbar", root).hidden = true;
      const slot = $("#tapdone", root);
      if (slot.childElementCount) return;
      slot.innerHTML = `<div class="tapsums"></div><div id="tapcard"></div>`;
      summaryMaps(slot.firstElementChild);
      conclude(root, $("#tapcard", root), result(), isNew && !wasOver, 700);
    }
    wireHead(root, "tap", result);
    // a phone's address bar sliding away resizes the map; redraw it in place and keep the player's pin and zoom
    watchSize(svgEl, () => { if (mine === mountId && svgEl.isConnected && svgEl.clientWidth && st.i < rounds.length && shown !== `${svgEl.clientWidth}x${svgEl.clientHeight}`) drawMap(true); });
    show();
  }

  /* =====================================================================
     FIVE LOAVES — guess the five-letter word of the day in six tries.
     ===================================================================== */
  let WORDLE = null, WORDLE_ES = null, loavesAbort = null;
  function scoreGuess(g, ans) {
    const res = Array(5).fill("absent"), left = {};
    for (let i = 0; i < 5; i++) if (g[i] === ans[i]) res[i] = "correct"; else left[ans[i]] = (left[ans[i]] || 0) + 1;
    for (let i = 0; i < 5; i++) if (res[i] !== "correct" && left[g[i]]) { res[i] = "present"; left[g[i]]--; }
    return res;
  }
  // every word the day's other games hide: the pilgrim's names, the Lineage Links tiles, the Threads words, the map's places
  function dayWords(dk) {
    const out = new Set(), add = (t) => { for (const w of boardWord(t).split(/[^A-ZÑ]+/)) if (w) out.add(w); };
    allNames(pilgrimId(dk)).forEach(add);
    for (const g of buildLinks(dk) || []) for (const w of g.items) { add(w.w); add(w.show?.[1] || THEMES_ES?.[g.t.id]?.words?.[w.w] || ""); }
    const th = buildThreads(dk); if (th) for (const p of th.placed) add(p.w);
    for (const r of buildTap(dk)) { add(r.place.name); add(PLACES.find((p) => p.id === r.place.id)?.name || ""); }
    const spot = pilgrimSpot(dk); if (spot) add(spot.pl.name);
    return out;
  }
  /* The word of the day. Only words chosen by hand may be the answer (no plurals, no verb forms, nothing odd), in three
     lists by difficulty; each list is walked in its own fixed shuffled order. A word another of today's games hides is passed over. */
  function loavesAnswer(W, l, dk) {
    /* On a great feast the word is the feast's: its own short list (feasts.json), one word a year, so the feast does not
       repeat its word in the years nearby; a word the day's other games hide, or the feast's crossword at this level holds, is passed over. */
    const f = feastOf(dk), fl = f && FEAST[f][kidsOn() ? "kloaves" : "loaves"]?.[l];
    if (fl?.length) {
      const avoid = dayWords(dk), D = l === "es" ? XW_ES : XW, y = +dk.slice(0, 4);
      for (const g of [D?.[kidsOn() ? "fk" : "f"]?.[f]]) if (g) for (const w of xwSlots(g.g.split("|"))) avoid.add(w.cells.map((x) => g.g.replace(/\|/g, "")[x]).join(""));
      for (let i = 0; i < fl.length; i++) { const x = fl[mod(y + i, fl.length)]; if (W.valid.includes(x.w) && !avoid.has(x.w)) return { ...x, shown: x.shown || x.w, person: null, feast: f }; }
    }
    if (kidsOn()) {
      // the Kids word: a short list of words a child knows, each with its own clue; the accents come from the word list
      const kids = (CUR.kids?.loaves?.[l] || []).filter((x) => W.valid.includes(x.w));
      if (kids.length) {
        const list = once(`kloaves${l}`, () => shuffle(rng(seedOf("kids-loaves-v1" + l)), kids.slice().sort((a, b) => (a.w < b.w ? -1 : 1))));
        const avoid = dayWords(dk), shown = (w) => W.answers.find((a) => a.w === w)?.shown || w;
        for (let i = 0; i < list.length; i++) { const x = list[mod(dayIndex(dk) + i, list.length)]; if (!avoid.has(x.w)) return { ...x, shown: shown(x.w), person: null }; }
        return { ...list[0], shown: shown(list[0].w), person: null };
      }
    }
    const tiers = CUR.loaves?.[l], by = new Map(W.answers.map((a) => [a.w, a]));
    if (!tiers?.easy?.length) return W.answers[mod(dayIndex(dk), W.answers.length)];
    const L = levelOf(dk);
    const list = once(`loaves${l}${L}`, () => shuffle(rng(seedOf("loaves-v2" + l + L)), tiers[["easy", "medium", "hard"][L - 1]].filter((w) => by.has(w))));
    const avoid = dayWords(dk), pid = pilgrimId(dk);
    // the stand-in for a passed-over word comes from the far side of the rotation, so it is not met again next week
    for (let i = 0, at = turn(dk), far = Math.floor(list.length / 2); i < list.length; i++) { const a = by.get(list[mod(at + (i ? far + i - 1 : 0), list.length)]); if (!(a.person && a.person === pid) && !avoid.has(a.w)) return a; }
    return by.get(list[0]);
  }
  async function renderLoaves(root) {
    const mine = mountId;
    const es = ES();
    let W;
    if (es) { WORDLE_ES ??= await C().getJSON("data/wordle_es.json").catch(() => null); W = WORDLE_ES; }
    if (!W) { WORDLE ??= await C().getJSON("data/wordle.json"); W = WORDLE; }
    if (feastOf(dayKey())) await xwData(es).catch(() => null); // a feast's word keeps clear of the feast's crossword
    if (mine !== mountId) return; // another view was opened while the words loaded
    const spanish = W === WORDLE_ES;
    const VALID = new Set(W.valid);
    const dk = dayKey(), n = dayIndex(dk) + 1;
    const ans = loavesAnswer(W, spanish ? "es" : "en", dk);
    const key = `bpm.loaves.${KT() ? "k." : ""}${spanish ? "es." : ""}${dk}`;
    let st = load(key, { guesses: [], w: ans.w });
    // progress made on a different word (the word list changed) starts again
    if (!Array.isArray(st.guesses) || st.guesses.length > 6 || st.guesses.some((g) => typeof g !== "string" || g.length !== 5) || (st.guesses.length && st.w !== ans.w)) st = { guesses: [], w: ans.w };
    st.w = ans.w;
    const save = () => C().store.set(key, st);
    let cur = "", busy = false;
    const KB = spanish ? ["QWERTYUIOP", "ASDFGHJKLÑ", "↵ZXCVBNM⌫"] : ["QWERTYUIOP", "ASDFGHJKL", "↵ZXCVBNM⌫"];
    root.innerHTML = `<div class="game loaves${ans.hint ? " hinted" : ""}">
      ${head("loaves", dk)}
      ${ans.hint ? `<p class="whint" id="whint" aria-live="polite"></p>` : ""}
      <p class="tword wmsg" id="wmsg" aria-live="assertive">&nbsp;</p>
      <div class="wgrid" id="wgrid"></div>
      <div class="kb" id="kb">${KB.map((r) => `<div class="kbrow">${[...r].map((k) => `<button data-k="${k}" class="${k === "↵" || k === "⌫" ? "wide" : ""}" aria-label="${k === "↵" ? X("Enter", "Enviar") : k === "⌫" ? X("Delete", "Borrar") : k}">${k === "↵" ? X("Enter", "Enviar") : k}</button>`).join("")}</div>`).join("")}</div>
      <div id="wdone"></div></div>`;
    const won = () => st.guesses.includes(ans.w);
    const over = () => won() || st.guesses.length >= 6;
    const wasOver = over();
    const NAME = { correct: X("correct", "correcta"), present: X("in the word, wrong place", "en otra posición"), absent: X("not in the word", "no está") };
    // fx: { flip: row just guessed, pop: a letter was just typed, shake: the row was refused, bounce: the winning row }
    function draw(fx = {}) {
      const rows = [];
      for (let r = 0; r < 6; r++) {
        const g = st.guesses[r], live = r === st.guesses.length && !over();
        const letters = g ? [...g] : live ? [...cur.padEnd(5)] : [..."     "];
        const sc = g ? scoreGuess(g, ans.w) : [];
        const said = g ? `${X("Guess", "Intento")} ${r + 1}: ${letters.map((ch, i) => `${ch} ${NAME[sc[i]]}`).join(", ")}` : live ? `${X("Guess", "Intento")} ${r + 1}: ${cur || X("empty", "vacío")}` : "";
        const rowFx = (fx.flip === r ? " flip" : "") + (fx.bounce === r ? " bounce" : "") + (live && fx.shake ? " shake" : "");
        if (!g && over()) continue;
        rows.push(`<div class="wrow${rowFx}"${said ? ` role="img" aria-label="${said}"` : ` aria-hidden="true"`}>${letters.map((ch, i) => `<span class="wt ${sc[i] || (ch.trim() ? "filled" : "")}${live && fx.pop && i === cur.length - 1 ? " pop" : ""}" style="--i:${i}">${ch.trim()}</span>`).join("")}</div>`);
      }
      $("#wgrid", root).innerHTML = rows.join("");
      const hint = $("#whint", root);
      if (hint) hint.innerHTML = over() ? "" : `<b>${X("Clue", "Pista")}:</b> ${esc(ans.hint)}${st.guesses.length >= 3 ? ` <span class="wfirst">${X("It starts with", "Empieza por")} <i>${esc((ans.shown || ans.w)[0])}</i></span>` : ""}`;
      if (fx.flip == null) keys();
    }
    // the keyboard takes its colours once the loaves have turned, not before
    function keys() {
      const best = {}, rank = { correct: 3, present: 2, absent: 1 };
      for (const g of st.guesses) scoreGuess(g, ans.w).forEach((v, i) => { if ((rank[v] || 0) > (rank[best[g[i]]] || 0)) best[g[i]] = v; });
      root.querySelectorAll("#kb button").forEach((b) => {
        b.className = (b.className.includes("wide") ? "wide " : "") + (best[b.dataset.k] || "");
        if (best[b.dataset.k]) b.setAttribute("aria-label", `${b.dataset.k}, ${NAME[best[b.dataset.k]]}`);
      });
    }
    function msg(t, tone = "") { const el = $("#wmsg", root); el.textContent = t; el.dataset.tone = tone; el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse"); }
    const refuse = (t) => { msg(t, "bad"); buzz("bad"); draw({ shake: true }); };
    async function press(k) {
      if (over() || busy) return;
      if (k !== "↵") $("#wmsg", root).textContent = " "; // typing on clears the last message
      if (k === "⌫") { cur = cur.slice(0, -1); return draw(); }
      if (k !== "↵") { if (!(spanish ? /^[A-ZÑ]$/ : /^[A-Z]$/).test(k) || cur.length >= 5) return; cur += k; buzz("tap"); return draw({ pop: true }); }
      if (cur.length < 5) return refuse(X("Not enough letters", "Faltan letras"));
      if (!VALID.has(cur)) return refuse(X("Not in the word list", "No está en la lista de palabras"));
      if (st.guesses.includes(cur)) return refuse(X("Already tried", "Ya la probaste"));
      st.guesses.push(cur); cur = ""; save();
      const row = st.guesses.length - 1;
      busy = true;
      draw({ flip: row });
      await wait(5 * 230 + 340);
      if (mine !== mountId || !$("#wgrid", root)) return;
      busy = false; keys();
      if (won()) { draw({ bounce: row }); msg((spanish ? ["¡Milagroso!", "¡Glorioso!", "¡Maravilloso!", "¡Muy bien!", "¡Bien!", "¡Uf!"] : ["Miraculous!", "Glorious!", "Wonderful!", "Well done!", "Good!", "Phew!"])[row], "good"); }
      else { buzz("tap"); if (over()) msg(ans.shown || ans.w, "bad"); }
      if (over()) finish(true);
    }
    $("#kb", root).addEventListener("click", (e) => { const b = e.target.closest("button[data-k]"); if (b) press(b.dataset.k); });
    loavesAbort?.abort(); loavesAbort = new AbortController();
    window.addEventListener("keydown", (e) => {
      if (!root.isConnected || !$("#wgrid", root) || root.closest("[hidden]") || sheet || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input,textarea,select")) return;
      // Enter on a focused link or button (Back, the language switch, Share) must still press that control
      if (e.key === "Enter" && e.target.closest?.("a,button,summary") && !e.target.closest("#kb")) return;
      if (e.key === "Enter") { if (!e.repeat) press("↵"); }
      else if (e.key === "Backspace") press("⌫");
      // a Spanish keyboard types Á or Ü; the board is unaccented, and only Ñ is a letter of its own
      else if (e.key.length === 1 && /\p{L}/u.test(e.key)) press(/ñ/i.test(e.key) ? "Ñ" : plain(e.key).toUpperCase());
      else return;
      e.preventDefault();
    }, { signal: loavesAbort.signal });
    const result = () => {
      if (!over()) return null;
      const w = won(), tries = st.guesses.length;
      const grid = st.guesses.map((g) => scoreGuess(g, ans.w).map((v) => (v === "correct" ? "🍞" : v === "present" ? "🐟" : "▫️")).join("")).join("\n");
      const body = `<p>${esc(ans.explain)}</p><div class="chips">${ans.person ? C().chip(ans.person) : ""}${ans.ref ? `<button class="ref" data-ref="${esc(ans.ref)}">${esc(C().refLabel(ans.ref))}</button>` : ""}</div>`;
      return { id: "loaves", dk, tone: w ? "win" : "lose", eyebrow: w ? X(`Solved in ${tries}`, `Resuelto en ${tries}`) : X("Today's word was", "La palabra de hoy era"), title: ans.shown || ans.w,
        grid: st.guesses.map((g) => `<div class="sqrow">${scoreGuess(g, ans.w).map((v) => `<i class="${v}"></i>`).join("")}</div>`).join(""), body,
        text: `The Daily Catholic · ${NAMES.loaves()} #${n} ${w ? tries : "X"}/6\n${grid}\n${SITE}#loaves`,
        chal: { rows: st.guesses.map((g) => scoreGuess(g, ans.w).map((v) => (v === "correct" ? 2 : v === "present" ? 1 : 0))), ...(kidsOn() ? { k: 1 } : {}) },
        card: { id: "loaves", title: NAMES.loaves(), sub: cardSub(dk), big: `${w ? tries : "X"}/6` } };
    };
    function finish(fresh) {
      if ($("#wdone", root).childElementCount) return;
      const isNew = record("loaves", { won: won(), tries: st.guesses.length, ...(kidsOn() ? { k: 1 } : {}) }, dk) && fresh && !wasOver;
      $("#kb", root).hidden = true;
      conclude(root, $("#wdone", root), result(), isNew, won() ? 1500 : 1100);
    }
    wireHead(root, "loaves", result);
    draw();
    if (over()) finish(false);
  }

  /* =====================================================================
     PILGRIMAGE — our own daily game. A hidden figure from Scripture; four
     stations (Word, Place, Verse, Family) each light a candle and give a clue.
     Name the pilgrim as early as you can; candles measure how well you did.
     ===================================================================== */
  const WORD_RE = /[A-Za-zÀ-ÿ]+/g;
  // words that can stand in for one another in a verse: the missing word and its three wrong choices come from one family
  const FAMILIES = ["father mother brother sister husband wife servant cousin friend neighbor master uncle",
    "sons daughters brothers servants children fathers elders priests prophets disciples angels enemies kings shepherds",
    "mountain river desert city temple house garden field wilderness valley sea land tent well vineyard village palace tomb road gate altar",
    "bread water wine stone sword staff fire cloud crown gold silver oil blood honey milk robe ark",
    "lamb lion sheep serpent dove donkey ram fish raven camel goat calf eagle wolf",
    "king queen prophet priest judge shepherd angel prince captain governor scribe carpenter",
    "one two three four five six seven ten twelve forty hundred thousand",
    "heart hand eyes face voice mouth feet head soul spirit name",
    "morning evening night day sabbath year hour week",
    "heaven earth kingdom covenant glory mercy peace wisdom truth faith love grace salvation righteousness judgment",
    "dream vision sign word commandment blessing promise prayer song law"].map((f) => f.split(" "));
  const STOP = new Set(["which", "their", "there", "about", "after", "later", "first", "where", "would", "under", "whose", "other", "being", "these", "those", "should", "could", "shall", "before", "because", "against", "among", "every", "while", "until", "upon", "unto", "therefore", "himself", "herself", "themselves", "people", "great", "things", "again", "whom", "what", "when", "also", "into", "from", "with", "said", "says", "saying"]);
  // the name the boxes spell: short and plain ("Mary", "John the Baptist"), in the player's language
  const pilgrimName = (p) => CUR.short[p.id]?.[ES() ? 1 : 0] || short(p.name).replace(/\s+(of|de|del|the|el|la|son|hijo|hija|daughter|wife|king|rey)\b.*$/i, "");
  function pickPilgrim(dk) {
    let R = rng(seedOf("pilgrim2" + dk));
    const P = C().P, p = P[pilgrimId(dk)];
    if (!p) return null;
    const shown = pilgrimName(p);
    const names = [...new Set([...allNames(p.id), shown, shown.split(" ")[0]].filter((n) => n && n.length >= 3))];
    const mask = (t) => maskNames(names, t);
    // Word station: a telling word from their role or story (not their name)
    const pool = [...(p.role.match(WORD_RE) || []), ...(p.summary.match(WORD_RE) || [])].filter((w) => w.length >= 5 && w.length <= 9 && !STOP.has(w.toLowerCase()) && !names.some((n) => n.toLowerCase() === w.toLowerCase()) && w[0] === w[0].toLowerCase() || /^(King|Prophet|Patriarch|Judge|Priest|Apostle|Queen|Matriarch)$/.test(w));
    const roleWords = (p.role.match(WORD_RE) || []).filter((w) => w.length >= 4 && w.length <= 10 && !names.some((n) => plain(n) === plain(w)) && !/^(of|the|and|son|daughter|wife|husband|father|mother|brother|sister|hijo|hija|esposa|esposo|padre|madre|hermano|hermana)$/i.test(w));
    const handy = (a, b) => (a.length > 8) - (b.length > 8) || (a.length < 5) - (b.length < 5) || b.length - a.length;
    const kid = kidsOn() ? kidPilgrim(p.id) : null;
    const word = kid ? boardWord(X(kid.word[0], kid.word[1])) : boardWord(roleWords.sort(handy)[0] || pool.sort((a, b) => b.length - a.length)[Math.floor(R() * Math.min(4, pool.length))] || X("faith", "creer"));
    let scr = word; for (let i = 0; i < 20 && scr === word; i++) scr = shuffle(R, [...word]).join("");
    // Place station (a place beyond the edge of the map cannot be tapped; the station is then left out)
    const spot = pilgrimSpot(dk);
    const { pl, ev } = spot || {};
    // Verse station: a key-passage verse naming them, with one word missing and four choices of the same kind
    const en = [...new Set([(p._en || p).name, ...((p._en || p).aliases || []), CUR.short[p.id]?.[0], short((p._en || p).name)].filter(Boolean))];
    const verses = [];
    const L = kidsOn() ? 0 : levelOf(dk);
    for (const ref of p.keyPassages || []) { const r = C().parseRef(ref); if (r) for (const v of C().verses(r) || []) if (v.t.length <= 240 && en.some((n) => nameRe(n).test(v.t)) && !unfit(v.t, L)) verses.push({ ...v, b: r.b }); }
    let verse = null;
    // the verse and the family are drawn on their own, so they are the same in both languages whatever the word station used
    R = rng(seedOf("pilgrimverse" + dk));
    const lower = (v) => (v.t.toLowerCase().match(/[a-z]+/g) || []);
    const famOf = (w) => FAMILIES.find((f) => f.includes(w));
    const usable = (v) => lower(v).filter((w) => famOf(w) && !en.some((n) => plain(n) === w));
    const withFam = verses.filter((v) => usable(v).length);
    const vv = withFam.length ? pick(R, withFam) : verses.length ? pick(R, verses) : null;
    if (vv) {
      const inVerse = new Set(lower(vv));
      let ans = null, decoys = [];
      const fam = usable(vv);
      if (fam.length) {
        const w = pick(R, fam);
        ans = vv.t.match(new RegExp(`\\b${w}\\b`, "i"))[0];
        decoys = shuffle(R, famOf(w).filter((x) => !inVerse.has(x))).slice(0, 3);
      } else {
        // no such word in the verse: take a telling word, and wrong choices of the same shape from the same stories
        const words = (vv.t.match(/[A-Za-z]{5,}/g) || []).filter((w) => !en.includes(w) && !STOP.has(w.toLowerCase()));
        if (words.length) {
          ans = pick(R, words);
          const shape = (w) => (/ing$/.test(w) ? 1 : /ed$/.test(w) ? 2 : /ly$/.test(w) ? 3 : /s$/.test(w) ? 4 : 0), cap = ans[0] !== ans[0].toLowerCase();
          const near = (p.keyPassages || []).flatMap((ref) => { const r = C().parseRef(ref); return r ? (C().verses(r) || []).flatMap((v) => v.t.match(/[A-Za-z]{4,}/g) || []) : []; })
            .filter((w) => (w[0] !== w[0].toLowerCase()) === cap && !inVerse.has(w.toLowerCase()) && !STOP.has(w.toLowerCase()) && shape(w.toLowerCase()) === shape(ans.toLowerCase()) && Math.abs(w.length - ans.length) <= 3 && !en.some((n) => plain(n) === plain(w)));
          decoys = [...new Set(shuffle(R, near).map((w) => w.toLowerCase()))].slice(0, 3);
        }
      }
      if (ans && decoys.length === 3) {
        const text = mask(vv.t).replace(new RegExp(`\\b${ans}\\b`), "_____");
        const up = ans[0] !== ans[0].toLowerCase();
        if (text.includes("_____")) verse = { ref: `${vv.b} ${vv.c}:${vv.v}`, text, raw: vv.t, ans, opts: shuffle(R, [ans, ...decoys.map((d) => (up ? d[0].toUpperCase() + d.slice(1) : d))]) };
      }
    }
    // in Spanish there is no Spanish Bible text to quote, so the station asks for the book of the same passage (reference
    // only): the wrong books are ones that belong to other eras, so the era from the Word station is a fair way in
    if (verse && ES()) {
      const Rb = rng(seedOf("pilgrimbook" + dk));
      const booksOf = (xs) => new Set(xs.flatMap((x) => (x.keyPassages || []).map((ref) => C().parseRef(ref)?.b)).filter(Boolean));
      const own = booksOf([p]), sameEra = booksOf(C().PEOPLE.filter((x) => x.era === p.era));
      const away = [...booksOf(C().PEOPLE.filter((x) => x.era !== p.era))].filter((b) => !own.has(b)).sort();
      const far = away.filter((b) => !sameEra.has(b));
      const wrongB = [...shuffle(Rb, far), ...shuffle(Rb, away.filter((b) => !far.includes(b)))].slice(0, 3);
      if (wrongB.length === 3) verse = { ref: verse.ref, es: true, ans: vv.b, opts: shuffle(Rb, [vv.b, ...wrongB]) };
    }
    // Family station
    R = rng(seedOf("pilgrimfamily" + dk));
    const fam = rel(p);
    const famIds = new Set(fam);
    // a wrong choice must be plainly wrong: no brother, grandparent, grandchild or in-law, nobody whose listing names the pilgrim, no namesake
    const kin = new Set(fam.flatMap((id) => [id, ...rel(P[id])]));
    // shown without the "(son of …)" that would point at the pilgrim, or at the family
    const label = (x) => { const t = x.name.replace(/\s*\(.*\)\s*$/, "").replace(/,?\s+(son|daughter|wife|husband|father|mother|brother|sister|hijo|hija|esposa|mujer|esposo|marido|padre|madre|hermano|hermana)\s+(of|de)\s.*$/i, ""); return mask(t) === t && t ? t : mask(x.name); };
    const famPickNames = new Set();
    // the wrong choices are people a newcomer has heard of too, so the station is about the family, not about obscure names
    const others = C().PEOPLE.filter((x) => x.id !== p.id && !famIds.has(x.id) && !rel(x).includes(p.id) && !kin.has(x.id) && mask(x.name) === x.name);
    const sameEra = others.filter((x) => x.era === p.era && fame(x.id) <= 2), anyEra = others.filter((x) => fame(x.id) <= 2);
    const decoyPeople = [...shuffle(R, sameEra), ...shuffle(R, anyEra), ...shuffle(R, others.filter((x) => x.era === p.era && x.mentions >= 5))]
      .filter((x) => !fam.some((id) => plain(label(P[id])) === plain(label(x))) && !famPickNames.has(plain(label(x))) && famPickNames.add(plain(label(x))))
      .slice(0, 6 - Math.min(fam.length, 3));
    // the best-known relatives are the ones asked for
    const famSeen = new Set();
    const famPick = shuffle(R, fam).sort((a, b) => fame(a) - fame(b)).filter((id) => !famSeen.has(plain(label(P[id]))) && famSeen.add(plain(label(P[id])))).slice(0, 3);
    const opts = shuffle(R, [...famPick, ...decoyPeople.map((x) => x.id)]);
    const family = famPick.length >= 2 ? { right: famPick, opts, label: Object.fromEntries(opts.map((id) => [id, label(P[id])])) } : null;
    return { p, shown, names, mask, word, scr, pl: pl && esPlace(pl), ev: ev && esEvent(pl, ev), verse, family, level: L, kid };
  }
  function renderPilgrimage(root) {
    const mine = mountId;
    const dk = dayKey(), n = dayIndex(dk) + 1;
    const g = pickPilgrim(dk);
    if (!g) { root.innerHTML = unbuilt(); return; }
    const key = `bpm.pilgrim.${KT() ? "k." : ""}${dk}`;
    const fresh = () => ({ done: {}, good: {}, guesses: [], won: false, letters: 0, who: g.p.id });
    let st = load(key, fresh());
    if ((st.who && st.who !== g.p.id) || !Array.isArray(st.guesses) || typeof st.done !== "object" || !st.done || typeof st.good !== "object" || !st.good) st = fresh();
    st.who = g.p.id; st.letters = Math.max(0, +st.letters || 0);
    const save = () => C().store.set(key, st);
    const STATIONS = [
      { id: "word", icon: ICON.word, name: X("The Word", "La Palabra"), hint: X(`Unscramble this ${g.word.length}-letter word from their story.`, `Ordena esta palabra de ${g.word.length} letras de su historia.`) },
      { id: "place", icon: ICON.place, name: X("The Place", "El Lugar"), hint: X("Find on the map where part of their story happened.", "Encuentra en el mapa dónde ocurrió parte de su historia.") },
      { id: "verse", icon: ICON.verse, name: X("The Verse", "El Pasaje"), hint: g.verse?.es ? "¿En qué libro de la Biblia está este pasaje sobre esta persona? Su época te puede orientar." : X("Choose the word missing from a verse that speaks of them.", "Elige la palabra que falta en un versículo que habla de esta persona.") },
      { id: "family", icon: ICON.family, name: X("The Family", "La Familia"), hint: X("Pick out their relatives.", "Elige a sus familiares.") },
    ].filter((x) => (x.id !== "verse" || g.verse) && (x.id !== "place" || g.pl) && (x.id !== "family" || g.family));
    const MAX_WRONG = 3;
    const LETTERS = [...boardWord(g.shown)].filter((ch) => ch !== " ");
    const wrong = () => st.guesses.filter((x) => x !== "✓");
    const allDone = () => STATIONS.every((x) => st.done[x.id]);
    /* Every candle starts lit and they only ever go out, so the count never jumps up and down: one per station (out when
       it is missed or skipped; a station never needed keeps its light) and two for the pilgrim (one goes out when the name
       comes only after every station, both when the day ends unnamed); a wrong guess or a revealed letter puts out one more. */
    const lost = () => over() && !st.won;
    const lit = (x) => !!st.good[x.id] || (!st.done[x.id] && !lost());
    const candles = () => Math.max(0, STATIONS.filter(lit).length + (st.won ? (st.wonEarly ? 2 : 1) : lost() ? 0 : 2) - wrong().length - st.letters);
    const maxC = STATIONS.length + 2;
    // the day ends when the pilgrim is named, the three guesses are spent, or the player asks to be told
    const over = () => st.won || wrong().length >= MAX_WRONG || !!st.gaveUp;
    const wasOver = over();
    // a clue hides the name while the day is open, and says it once the day is over
    const hid = (t) => (over() ? t : g.mask(t));
    const quoted = (t) => (/[“”]/.test(t) ? t.trim() : `“${t.trim()}”`);
    const clue = (id) => ({
      word: `${X("Role", "Función")}: ${hid(g.p.role)} · ${X("Era", "Época")}: ${C().eraName(g.p.era)}`,
      place: g.pl ? `${hid(g.ev.q)} ${X("Answer", "Respuesta")}: ${g.pl.name}.` : "",
      verse: !g.verse ? "" : g.verse.es ? `Se habla de esta persona en ${C().refLabel(g.verse.ref)}.` : `${quoted(over() ? g.verse.raw : g.verse.text.replace("_____", g.verse.ans))} (${C().refLabel(g.verse.ref)})`,
      family: g.family ? `${X("Relatives", "Familiares")}: ${g.family.right.map((id) => g.family.label[id]).join(", ")}` : "",
    }[id]);
    root.innerHTML = `<div class="game pilgrim">
      ${head("pilgrim", dk)}
      <div class="pboard">
        <div class="candles" id="pcand" role="img"></div>
        <div class="pname" id="pname" aria-hidden="true"></div>
        <div class="pguess" id="pguess"></div>
      </div>
      <ol class="stations" id="pst"></ol>
      <div id="pdone"></div></div>`;
    const here = () => root.contains($("#pst", root)) && mine === mountId; // still this game on screen
    let lastC = candles();
    function drawCandles() {
      const c = candles(), el = $("#pcand", root);
      el.setAttribute("aria-label", `${c} / ${maxC} ${X("candles", "velas")}`);
      el.innerHTML = Array.from({ length: maxC }, (_, i) => candle(i < c, i < c && i >= lastC ? " new" : i >= c && i < lastC ? " out" : "")).join("") + `<span class="ccount" aria-hidden="true"><b>${c}</b> / ${maxC}</span>`;
      if (c > lastC) buzz("good");
      lastC = c;
    }
    // the name as boxes: revealed letters in gold, what is being typed in ink; everything once the day is over
    function drawName() {
      const typed = [...boardWord($("#pgi", root)?.value || "")].filter((ch) => /[A-ZÑ]/.test(ch));
      let k = 0;
      $("#pname", root).innerHTML = boardWord(g.shown).split(" ").map((w) => `<span class="pw">${[...w].map((ch) => { const i = k++; return over() ? `<i class="${st.won ? "won" : "told"}">${ch}</i>` : typed[i] ? `<i class="typed">${typed[i]}</i>` : i < st.letters ? `<i class="rev">${ch}</i>` : "<i></i>"; }).join("")}</span>`).join("");
    }
    const stIcon = (x, done) => (done ? candle(lit(x)) : svg(x.icon, "sti"));
    function drawStations() {
      $("#pst", root).innerHTML = STATIONS.map((x, i) => {
        const done = st.done[x.id] || over();
        return `<li class="station${done ? " done" : ""}${st.good[x.id] ? " good" : ""}${!done && i === firstOpen() ? " open" : ""}" data-st="${x.id}">
          <div class="sthead">${stIcon(x, done)}<b>${esc(x.name)}</b>${done ? `<span class="stnote">${st.good[x.id] ? X("candle lit", "vela encendida") : st.done[x.id] ? X("clue only", "solo la pista") : st.won ? X("not needed", "no hizo falta") : X("not visited", "sin visitar")}</span>` : !done && i !== firstOpen() ? `<span class="stnote">${X("next", "después")}</span>` : ""}</div>
          ${done ? `<p class="pclue">${rich(clue(x.id))}</p>` : i === firstOpen() ? `<p class="sthint">${esc(x.hint)}</p><div class="stbody"></div><button class="stskip" data-skip="${x.id}">${X("Skip this station: just show the clue", "Saltar esta estación: solo mostrar la pista")}</button>` : ""}</li>`;
      }).join("");
      const open = root.querySelector(".station.open .stbody");
      if (open) mountStation(open.closest(".station").dataset.st, open);
    }
    const firstOpen = () => STATIONS.findIndex((x) => !st.done[x.id]);
    function finishStation(id, good) { if (st.done[id] || over()) return; st.done[id] = true; st.good[id] = good; save(); if (!good) buzz("tap"); refresh(); }
    $("#pst", root).addEventListener("click", (e) => { const b = e.target.closest("[data-skip]"); if (b) finishStation(b.dataset.skip, false); });
    function mountStation(id, el) {
      if (id === "word") {
        let cur = [];
        const letters = [...g.scr];
        const draw = (missed) => {
          el.innerHTML = `<div class="tiles">${letters.map((ch, i) => `<button class="lt${cur.includes(i) ? " used" : ""}" data-i="${i}"${cur.includes(i) ? " disabled" : ""}>${ch}</button>`).join("")}</div>
            <div class="wans${missed ? " shake" : ""}" aria-live="polite">${letters.map((_, k) => `<i>${cur[k] != null ? letters[cur[k]] : ""}</i>`).join("")}<button class="ghost small" id="wback" aria-label="${X("Delete", "Borrar")}"${cur.length ? "" : " disabled"}>⌫</button></div>
            ${missed ? `<p class="qmeta">${X("Not that; try again.", "Así no; prueba otra vez.")}</p>` : ""}`;
          el.querySelectorAll(".lt").forEach((b) => b.onclick = () => {
            const i = +b.dataset.i; if (cur.includes(i)) return;
            cur.push(i); buzz("tap");
            if (cur.length < letters.length) return draw();
            if (cur.map((k) => letters[k]).join("") === g.word) return finishStation("word", true);
            cur = []; buzz("bad"); draw(true);
          });
          el.querySelector("#wback").onclick = () => { cur.pop(); draw(); };
        };
        draw();
      } else if (id === "place") {
        el.innerHTML = `<p class="stq">${rich(g.mask(g.ev.q))}</p><div class="tapmap small"><svg role="img" aria-label="${X("Map", "Mapa")}"></svg></div><div class="gbtns"><button class="qnext" disabled>${X("Lock in", "Confirmar")}</button><span class="qmeta">${X("Tap the map to drop your pin.", "Toca el mapa para poner tu marca.")}</span></div>`;
        const svgEl = el.querySelector("svg"), btn = el.querySelector("button");
        const near = isNear(g.pl), ext = near ? "near" : "wide";
        const b = EXTENTS[ext].box;
        const s = d3.select(svgEl);
        let pin = null, locked = false, proj = null;
        // drawn to the size the map has now; a turned phone or a resized window redraws it with the pin kept
        const paint = () => {
          const W = svgEl.clientWidth, H = svgEl.clientHeight;
          if (!W || !H) return;
          svgEl.setAttribute("viewBox", `0 0 ${W} ${H}`);
          proj = d3.geoMercator().fitSize([W, H], { type: "MultiPoint", coordinates: [[b[0], b[1]], [b[2], b[3]]] });
          s.selectAll("*").remove();
          mapBase(s, proj, d3.geoPath(proj), W, H, "pilclip");
          mapLabels(s, proj, ext, [[g.pl.lon, g.pl.lat]], 1, true);
          if (pin) { const [x, y] = proj(pin); s.append("circle").attr("class", "pin").attr("cx", x).attr("cy", y).attr("r", 6); }
          if (locked) { const a = proj([g.pl.lon, g.pl.lat]); s.append("circle").attr("class", "ans").attr("cx", a[0]).attr("cy", a[1]).attr("r", 6); placeLabel(s, a, W, g.pl.name, 13); }
        };
        watchSize(svgEl, paint);
        s.on("click", (e) => { if (locked || !proj) return; pin = proj.invert(d3.pointer(e, svgEl)); paint(); btn.disabled = false; buzz("tap"); });
        btn.onclick = () => {
          if (!pin || locked) return;
          locked = true; btn.disabled = true; paint();
          window.BPM_HABIT?.collect("places", g.pl.id);
          const good = haversine(pin, [g.pl.lon, g.pl.lat]) <= (near ? 30 : 350);
          // a moment to see where it was; if the player has left by then, the station is still settled
          setTimeout(() => { if (here()) finishStation("place", good); else if (!st.done.place && !over()) { st.done.place = true; st.good.place = good; save(); } }, calm() ? 500 : 1300);
        };
      } else if (id === "verse") {
        const vref = C().parseRef(g.verse.ref);
        el.innerHTML = g.verse.es
          ? `<p class="vq">Capítulo ${vref.c1}, versículo ${vref.v1} de…</p><div class="vopts">${g.verse.opts.map((o) => `<button data-o="${esc(o)}">${esc(C().bookLabel(o))}</button>`).join("")}</div>`
          : `<p class="vq">${rich(quoted(g.verse.text.replace("_____", GAP)))} <span class="qmeta">${esc(C().refLabel(g.verse.ref))}</span></p><div class="vopts">${g.verse.opts.map((o) => `<button data-o="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
        let picked = false;
        el.querySelectorAll("[data-o]").forEach((b) => b.onclick = async () => {
          if (picked) return; picked = true;
          const good = b.dataset.o === g.verse.ans;
          b.classList.add(good ? "right" : "wrong");
          if (!good) [...el.querySelectorAll("[data-o]")].find((x) => x.dataset.o === g.verse.ans)?.classList.add("right");
          buzz(good ? "good" : "bad");
          // settled at once; shown for a moment
          st.done.verse = true; st.good.verse = good; save();
          await wait(800);
          if (here()) refresh();
        });
      } else if (id === "family") {
        const sel = new Set(), need = g.family.right.length;
        const draw = (focus) => {
          el.innerHTML = `<p class="stq">${X(`Choose the ${need} who belong to the pilgrim's family.`, `Elige a los ${need} que son de la familia del peregrino.`)}</p>
            <div class="chips">${g.family.opts.map((id) => `<button class="pchip${sel.has(id) ? " on" : ""}" data-f="${id}" aria-pressed="${sel.has(id)}">${rich(g.family.label[id])}</button>`).join("")}</div>
            <div class="gbtns"><button class="qnext" id="fok" ${sel.size === need ? "" : "disabled"}>${X("Check", "Comprobar")}</button><span class="qmeta">${sel.size} / ${need}</span></div>`;
          el.querySelectorAll("[data-f]").forEach((b) => b.onclick = () => { const id = b.dataset.f; if (sel.has(id)) sel.delete(id); else if (sel.size < need) sel.add(id); else return; buzz("tap"); draw(id); });
          el.querySelector("#fok").onclick = () => finishStation("family", g.family.right.every((id) => sel.has(id)));
          if (focus) el.querySelector(`[data-f="${focus}"]`)?.focus({ preventScroll: true });
        };
        draw();
      }
    }
    function drawGuess(note, tone) {
      if (over()) { $("#pguess", root).innerHTML = ""; drawName(); return; }
      const typed = $("#pgi", root)?.value || "", left = MAX_WRONG - wrong().length;
      const canReveal = st.letters < LETTERS.length - 1;
      $("#pguess", root).innerHTML = `<form id="pgf" class="pgform"><input id="pgi" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" enterkeyhint="send" maxlength="${Math.max(...g.names.map((x) => x.length))}" placeholder="${X("Who is the pilgrim?", "¿Quién es el peregrino?")}" aria-label="${X(`Who is the pilgrim? ${LETTERS.length} letters`, `¿Quién es el peregrino? ${LETTERS.length} letras`)}"><button class="qnext">${X("Guess", "Adivinar")}</button></form>
        <p class="pnote" id="pgnote" aria-live="polite"><span>${X(left === 1 ? "1 guess left" : `${left} guesses left`, left === 1 ? "queda 1 intento" : `quedan ${left} intentos`)}${wrong().length ? ` · <s>${wrong().map(esc).join("</s>, <s>")}</s>` : ""}</span>
          <span class="plinks">${canReveal ? `<button type="button" class="linkish" id="plet">${X("Reveal a letter", "Revelar una letra")} <small>−1 ${X("candle", "vela")}</small></button>` : ""}${allDone() ? `<button type="button" class="linkish" id="pgive">${X("Show me", "Mostrar respuesta")}</button>` : ""}</span></p>`;
      $("#pgi", root).value = typed;
      $("#pgi", root).oninput = drawName;
      drawName();
      if (note) say($("#pgnote", root), note, tone);
      $("#pgf", root).onsubmit = (e) => {
        e.preventDefault();
        const v = $("#pgi", root).value.trim();
        if (!v || over()) return;
        if (g.names.some((nm) => plain(nm) === plain(v))) { st.won = true; st.wonEarly = !allDone(); st.guesses.push("✓"); }
        else if (wrong().some((x) => plain(x) === plain(v))) { $("#pgi", root).value = ""; return drawGuess(X("Already guessed", "Ya lo intentaste"), "bad"); }
        else st.guesses.push(v);
        save(); $("#pgi", root).value = "";
        // a miss only costs a candle; the station in progress is left as the player has it
        if (over()) refresh(true);
        else { buzz("bad"); drawCandles(); drawGuess(X("Not the pilgrim. A candle goes out.", "No es el peregrino. Se apaga una vela."), "bad"); $("#pname", root).classList.remove("shake"); void $("#pname", root).offsetWidth; $("#pname", root).classList.add("shake"); $("#pgi", root).focus({ preventScroll: true }); }
      };
      const let1 = $("#plet", root);
      if (let1) let1.onclick = () => { if (over() || st.letters >= LETTERS.length - 1) return; st.letters++; save(); buzz("tap"); drawCandles(); drawGuess(); };
      const give = $("#pgive", root);
      if (give) give.onclick = () => { st.gaveUp = true; save(); refresh(true); };
    }
    const result = () => {
      if (!over()) return null;
      const c = candles();
      const about = g.kid ? `${X(g.kid.about[0], g.kid.about[1])} <button class="ref" data-ref="${esc(g.kid.ref)}">${esc(C().refLabel(g.kid.ref))}</button>` : esc(firstSentence(g.p.summary));
      const body = `<p>${about}</p><div class="chips">${C().chip(g.p.id)}</div>${STATIONS.map((x) => `<p class="rclue">${candle(lit(x))}<span><b>${esc(x.name)}.</b> ${rich(clue(x.id))}</span></p>`).join("")}`;
      return { id: "pilgrim", dk, tone: st.won ? "win" : "lose", eyebrow: st.won ? X("You found today's pilgrim", "Encontraste al peregrino de hoy") : X("Today's pilgrim was", "El peregrino de hoy era"), title: short(g.p.name),
        sub: `${c} / ${maxC} ${X("candles", "velas")}${st.won && st.wonEarly ? ` · ${X("named early", "antes de terminar")}` : ""}`,
        grid: `<span class="candles mini">${Array.from({ length: maxC }, (_, i) => candle(i < c)).join("")}</span>`, body,
        text: `The Daily Catholic · ${NAMES.pilgrim()} #${n}\n${STATIONS.map((x) => (lit(x) ? "🕯️" : "▫️")).join("")}${st.won ? (st.wonEarly ? " ✨" : " ✝️") : " ✖️"}  ${c}/${maxC}\n${SITE}#pilgrim`,
        chal: { c, m: maxC, w: st.won ? (st.wonEarly ? 2 : 1) : 0, s: STATIONS.map((x) => (lit(x) ? 1 : 0)), ...(kidsOn() ? { k: 1 } : {}) },
        card: { id: "pilgrim", title: NAMES.pilgrim(), sub: cardSub(dk), big: `${c} / ${maxC} ${X("candles", "velas")}`, note: st.won ? (st.wonEarly ? X("Named early", "Acertado antes de tiempo") : X("Pilgrim found", "Peregrino encontrado")) : "" } };
    };
    function finish(fresh) {
      if (!over()) { $("#pdone", root).innerHTML = ""; return; }
      if ($("#pdone", root).childElementCount) return;
      const isNew = record("pilgrim", { won: st.won, candles: candles(), ...(kidsOn() ? { k: 1 } : {}) }, dk) && fresh && !wasOver;
      conclude(root, $("#pdone", root), result(), isNew, 1300);
    }
    function refresh(fresh) { drawCandles(); drawStations(); drawGuess(); finish(fresh); }
    wireHead(root, "pilgrim", result);
    refresh(false);
  }

  /* =====================================================================
     IN THE PICTURE — five paintings from the app's sacred-art collection: who is in each one, or which Bible story
     it shows. Only paintings with one plain answer are used (games.json "pictures"), each with the verse it comes from.
     ===================================================================== */
  const PIC_ROUNDS = 5;
  // a choice's name: a story (its Kids wording on the Kids level) or a person
  function picName(key) {
    const P = CUR.pictures || {};
    if (key.startsWith("scene:")) { const sc = P.scenes?.[key.slice(6)]; if (!sc) return key; return kidsOn() ? X(sc[2], sc[3]) : X(sc[0], sc[1]); }
    const w = P.who?.[key]; return w ? X(w[0], w[1]) : key;
  }
  // the words two names share, beyond titles: "Saint Francis of Assisi" and "Saint Francis Xavier" both say Francis
  const picWords = (key) => { const w = CUR.pictures?.who?.[key]; return new Set((w ? w[0] : "").toLowerCase().split(/[^a-z]+/).filter((t) => t.length > 2 && !["saint", "king", "the", "mother", "husband", "apostle"].includes(t))); };
  function buildPicture(dk) {
    const A = window.BPM_ART, P = CUR?.pictures;
    if (!A || !P?.rounds?.length) return null;
    return once(`picture${KT()}${dk}`, () => {
      const kids = kidsOn(), choices = kids ? 3 : 4, hidden = pilgrimId(dk);
      // the rounds this level may use: stories and people, each in its own fixed shuffled order, taken in turn
      // (story, person, story... or the other way round on alternate days), so a day always has some of both
      const pool = P.rounds.filter((r) => A.item(r.a) && (!kids || r.k !== 0) && (r.s ? P.scenes?.[r.s] : P.who?.[r.p]));
      const ord = (list, tag) => shuffle(rng(seedOf(`picture-rotation-v1${KT()}${tag}`)), list.slice().sort((x, y) => (x.a < y.a ? -1 : 1)));
      const lists = { s: ord(pool.filter((r) => r.s), "s"), p: ord(pool.filter((r) => !r.s), "p") };
      const at = { s: dayIndex(dk) * 3, p: dayIndex(dk) * 3 };
      const R = rng(seedOf(`picture${KT()}${dk}`)), out = [], used = new Set();
      // one painting of a subject a day, and never the day's hidden pilgrim
      const fits = (r) => !used.has(r.s ? `scene:${r.s}` : r.p) && !(r.p && r.p === hidden);
      const next = (kind) => { const list = lists[kind]; for (let t = 0; t < list.length; t++) { const r = list[mod(at[kind]++, list.length)]; if (fits(r)) return r; } return null; };
      const kinds = dayIndex(dk) % 2 ? ["p", "s", "p", "s", "p"] : ["s", "p", "s", "p", "s"];
      for (const kind of kinds) {
        const r = next(kind) || next(kind === "s" ? "p" : "s");
        if (!r) break;
        const ans = r.s ? `scene:${r.s}` : r.p;
        used.add(ans);
        let others;
        if (r.s) {
          // other stories, never one from the same part of the Gospel (a Nativity painting also shows the shepherds)
          const g = P.scenes[r.s][5];
          others = Object.keys(P.scenes).filter((k) => k !== r.s && P.scenes[k][5] !== g).map((k) => `scene:${k}`);
        } else {
          // people of the same kind (figures of the Bible, or later saints), none the painting also shows, none of the same name
          const saint = /^[sx]:/.test(r.p), mine = picWords(r.p);
          others = Object.keys(P.who).filter((k) => k !== r.p && /^[sx]:/.test(k) === saint && !(r.not || []).includes(k) && ![...picWords(k)].some((t) => mine.has(t)));
        }
        const opts = shuffle(R, [ans, ...shuffle(R, others.sort()).slice(0, choices - 1)]);
        const sc = r.s && P.scenes[r.s];
        out.push({ a: r.a, ans, opts, ref: r.ref || (sc && sc[4]) || "", scene: !!r.s, person: r.p || null });
      }
      return out.length === PIC_ROUNDS ? out : null;
    });
  }
  async function renderPicture(root) {
    const mine = mountId, A = window.BPM_ART;
    await A?.ready();
    if (mine !== mountId) return;
    const dk = dayKey(), rounds = buildPicture(dk);
    if (!rounds) { root.innerHTML = unbuilt(); return; }
    const key = `bpm.picture.${KT() ? "k." : ""}${dk}`;
    const fresh = () => ({ i: 0, picks: [] });
    let st = load(key, fresh());
    if (!Array.isArray(st.picks) || st.picks.length > rounds.length || st.picks.some((x, i) => !rounds[i].opts.includes(x)) || !(st.i >= 0)) st = fresh();
    st.i = Math.min(st.i, st.picks.length, rounds.length);
    const save = () => C().store.set(key, st);
    const wasOver = st.picks.length >= rounds.length && st.i >= rounds.length;
    const art = (r) => A.item(r.a);
    const right = (i) => st.picks[i] === rounds[i].ans;
    const score = () => st.picks.filter((_, i) => right(i)).length;
    const answered = () => st.picks.length > st.i;
    root.innerHTML = `<div class="game picture">
      ${head("picture", dk)}
      <div class="tapq picq" id="picq" aria-live="polite"></div>
      <figure class="picart" id="picart"></figure>
      <div class="picopts" id="picopts" role="group"></div>
      <div class="picbar" id="picbar" aria-live="polite"></div>
      <div id="picdone"></div></div>`;
    const dots = () => rounds.map((_, i) => `<i class="${i < st.picks.length ? (right(i) ? "good" : "low") : i === st.i ? "now" : ""}"></i>`).join("");
    // what the round's answer links to: the person's page, or the saint's story
    const who = (r) => (!r.person ? "" : r.person.startsWith("s:") ? `<button class="pchip" data-saintsheet="${esc(r.person.slice(2))}">${esc(picName(r.person))}</button>` : C().P[r.person] ? C().chip(r.person) : "");
    const verse = (r) => (r.ref && C().parseRef(r.ref) ? `<button class="ref" data-ref="${esc(r.ref)}">${esc(C().refLabel(r.ref))}</button>` : "");
    function show() {
      if (st.picks.length >= rounds.length && st.i >= rounds.length) return finish();
      const r = rounds[st.i], a = art(r), done = answered();
      $("#picq", root).innerHTML = `<span class="tapmeta"><span class="eyebrow">${X(`Painting ${st.i + 1} of ${rounds.length}`, `Cuadro ${st.i + 1} de ${rounds.length}`)}</span><span class="rdots" aria-hidden="true">${dots()}</span><span class="tapsum">${score()} ${X("right", score() === 1 ? "acierto" : "aciertos")}</span></span>
        <b>${r.scene ? X("Which Bible story does this painting show?", "¿Qué historia de la Biblia muestra este cuadro?") : X("Who is in this painting?", "¿Quién aparece en este cuadro?")}</b>`;
      // the picture's own title would give the answer away, so until the round is answered it is just "the painting"
      const fig = $("#picart", root);
      fig.classList.remove("noart");
      fig.innerHTML = `<img src="${esc(a.src)}" alt="${esc(done ? `${A.title(a)}, ${a.artist}` : X(`Painting ${st.i + 1}`, `Cuadro ${st.i + 1}`))}" fetchpriority="high" decoding="async" onload="this.classList.add('in')" onerror="this.parentNode.classList.add('noart')">`;
      $("#picopts", root).classList.toggle("three", r.opts.length === 3);
      $("#picopts", root).setAttribute("aria-label", X("Choices", "Opciones"));
      $("#picopts", root).innerHTML = r.opts.map((o) => {
        const cls = done ? (o === r.ans ? " right" : o === st.picks[st.i] ? " wrong" : " dim") : "";
        return `<button class="popt${cls}" data-pick="${esc(o)}"${done ? " disabled" : ""}>${esc(picName(o))}</button>`;
      }).join("");
      $(".game", root).classList.toggle("answered", done);
      if (done) reveal(false); else $("#picbar", root).innerHTML = "";
      // the next painting loads while this one is looked at
      const nx = rounds[st.i + 1]; if (nx) { const im = new Image(); im.src = art(nx).src; }
    }
    function reveal(freshly) {
      const r = rounds[st.i], a = art(r), ok = right(st.i);
      $("#picbar", root).innerHTML = `<div class="picres ${ok ? "good" : "low"}">
        <p class="picline"><b>${ok ? X("Right!", "¡Correcto!") : X("Not quite.", "No esta vez.")}</b> ${ok ? "" : `${X("It is", "Es")} <b>${esc(picName(r.ans))}</b>.`}</p>
        <button class="artabout picabout" data-artabout="${esc(r.a)}"><span>${esc(A.caption(a))}${a.date ? ` · ${esc(a.date)}` : ""}</span><i aria-hidden="true">i</i></button>
        <div class="tapend"><div class="chips">${who(r)}${verse(r)}</div>
        <button class="qnext big" id="picnext">${st.i + 1 < rounds.length ? X("Next painting", "Siguiente cuadro") : X("See score", "Ver puntuación")} ›</button></div></div>`;
      $("#picnext", root).onclick = () => { if (!answered()) return; st.i++; save(); show(); if (st.i < rounds.length) window.scrollTo(0, 0); };
      if (freshly) $("#picnext", root).focus({ preventScroll: true });
    }
    $("#picopts", root).addEventListener("click", (e) => {
      const b = e.target.closest("[data-pick]");
      if (!b || answered() || st.i >= rounds.length) return;
      st.picks.push(b.dataset.pick); save();
      if (st.picks.length === rounds.length) record("picture", { right: score(), ...(kidsOn() ? { k: 1 } : {}) }, dk);
      buzz(right(st.i) ? "good" : "bad");
      show(); reveal(true);
    });
    const result = () => {
      if (st.picks.length < rounds.length) return null;
      const n = dayIndex(dk) + 1, sc = score(), marks = rounds.map((_, i) => (right(i) ? "🖼️" : "▫️")).join("");
      const body = rounds.map((r, i) => { const a = art(r); return `<div class="picrow ${right(i) ? "good" : "low"}"><button class="picthumb" data-artabout="${esc(r.a)}" aria-label="${esc(X(`About this painting: ${A.caption(a)}`, `Sobre esta obra: ${A.caption(a)}`))}"><img src="${esc(a.src)}" alt="" loading="lazy" decoding="async"${a.pos ? ` style="object-position:${esc(a.pos)}"` : ""}></button>
        <div><b>${esc(picName(r.ans))}</b>${right(i) ? "" : ` <span class="qmeta">· ${X("you chose", "elegiste")} ${esc(picName(st.picks[i]))}</span>`}<p class="qmeta">${esc(A.credit(a))}</p><div class="chips">${who(r)}${verse(r)}</div></div></div>`; }).join("");
      return { id: "picture", dk, tone: sc >= 3 ? "win" : "lose",
        eyebrow: sc === rounds.length ? X("A true connoisseur", "Todo un experto") : sc >= 3 ? X("A good eye", "Buen ojo") : X("Every painting tells a story", "Cada cuadro cuenta una historia"),
        title: X(`${sc} of ${rounds.length} paintings`, `${sc} de ${rounds.length} cuadros`), grid: `<span class="emo">${marks}</span>`, body,
        text: `The Daily Catholic · ${NAMES.picture()} #${n}\n${marks} ${sc}/${rounds.length}\n${SITE}#picture`,
        chal: { r: rounds.map((_, i) => (right(i) ? 1 : 0)), ...(kidsOn() ? { k: 1 } : {}) },
        card: { id: "picture", title: NAMES.picture(), sub: cardSub(dk), cells: [rounds.map((_, i) => (right(i) ? "on" : "off"))], big: `${sc} / ${rounds.length}` } };
    };
    function finish() {
      const isNew = record("picture", { right: score(), ...(kidsOn() ? { k: 1 } : {}) }, dk) || !wasOver;
      for (const id of ["#picq", "#picart", "#picopts", "#picbar"]) { const el = $(id, root); el.innerHTML = ""; el.hidden = true; }
      const slot = $("#picdone", root);
      if (slot.childElementCount) return;
      conclude(root, slot, result(), isNew && !wasOver, 700);
    }
    wireHead(root, "picture", result);
    show();
  }

  /* =====================================================================
     SCRIPTURE SQUARES — a small daily crossword of words from the Bible and
     the Church. The grids and clues are made ahead of time and checked
     (scripts/crossword/build.py, validate.py); the date picks the day's grid
     from its level's pool, the same for everyone.
     ===================================================================== */
  let XW = null, XW_ES = null, xwAbort = null;
  async function xwData(es) {
    if (es) { XW_ES ??= await C().getJSON("data/crossword_es.json").catch(() => null); if (XW_ES) return XW_ES; }
    XW ??= await C().getJSON("data/crossword.json");
    return XW;
  }
  // the answers: across, row by row, then down, column by column (the order build.py writes the clue choices in);
  // a square can sit in one answer only, so every run of three or more is an answer and a single square is not
  function xwSlots(rows) {
    const n = rows.length, out = [], white = (r, c) => rows[r][c] !== "#";
    for (let r = 0; r < n; r++) for (let c = 0; c < n;) { if (!white(r, c)) { c++; continue; } const s = c; while (c < n && white(r, c)) c++; if (c - s >= 3) out.push({ dir: "a", cells: Array.from({ length: c - s }, (_, i) => r * n + s + i) }); }
    for (let c = 0; c < n; c++) for (let r = 0; r < n;) { if (!white(r, c)) { r++; continue; } const s = r; while (r < n && white(r, c)) r++; if (r - s >= 3) out.push({ dir: "d", cells: Array.from({ length: r - s }, (_, i) => (s + i) * n + c) }); }
    // the numbers: each square that begins an answer, in reading order
    const starts = [...new Set(out.map((s) => s.cells[0]))].sort((a, b) => a - b);
    for (const s of out) s.num = starts.indexOf(s.cells[0]) + 1;
    return out;
  }
  // the day's puzzle for a level: Kids walks its own pool day by day; the other levels each walk theirs
  function buildCrossword(dk, D, kids) {
    if (!D) return null;
    // a great feast has its own grid (and a Kids one), the clues written in with it
    const f = feastOf(dk), fx = f && D[kids ? "fk" : "f"]?.[f];
    if (fx) {
      const rows = fx.g.split("|"), n = rows.length, slots = xwSlots(rows);
      slots.forEach((s, i) => { const [shown, clue, link] = fx.a[i] || []; s.ans = s.cells.map((x) => rows[Math.floor(x / n)][x % n]).join(""); s.clue = clue || ""; s.link = link || ""; s.shown = shown || s.ans; });
      slots.sort((a, b) => (a.dir === b.dir ? a.num - b.num : a.dir === "a" ? -1 : 1));
      return { dk, n, rows, sol: rows.join(""), slots, id: `${kids ? "fk" : "f"}.${f}`, feast: f };
    }
    const pool = D[kids ? "k" : `l${levelOf(dk)}`] || [];
    if (!pool.length) return null;
    const at = kids ? mod(dayIndex(dk), pool.length) : mod(turn(dk), pool.length);
    const [grid, ci = ""] = pool[at].split("/"), rows = grid.split("|"), n = rows.length, words = (kids ? D.kwords : D.words) || {};
    const slots = xwSlots(rows);
    slots.forEach((s, i) => {
      s.ans = s.cells.map((x) => rows[Math.floor(x / n)][x % n]).join("");
      const w = words[s.ans], c = w?.c?.[+ci[i] || 0] || w?.c?.[0] || ["", ""];
      s.clue = c[0]; s.link = c[1] || ""; s.shown = w?.s || s.ans;
    });
    // once each answer has its clue, the clues go in the usual order: across by number, then down by number
    slots.sort((a, b) => (a.dir === b.dir ? a.num - b.num : a.dir === "a" ? -1 : 1));
    return { dk, n, rows, sol: rows.join(""), slots, id: `${kids ? "k" : "l" + levelOf(dk)}.${at}` };
  }
  const clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  const xwDir = (d) => (d === "a" ? X("Across", "Horizontal") : X("Down", "Vertical"));
  const XW_ICON = {
    pause: '<path d="M9 6v12M15 6v12"/>', play: '<path d="M8 5.500v13l10-6.500z"/>',
    eye: '<path d="M2.500 12s3.500-6.500 9.500-6.500S21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
    check: ICON.check, reveal: '<path d="M12 3.500l2.200 5.300 5.300 2.200-5.300 2.200L12 18.500l-2.200-5.300L4.500 11l5.300-2.200z"/>',
    grid: '<rect x="3.500" y="3.500" width="17" height="17" rx="2"/><path d="M3.500 12h17M12 3.500v17"/>',
  };
  async function renderCrossword(root) {
    const mine = mountId, es = ES();
    const D = await xwData(es);
    if (mine !== mountId) return;
    const spanish = es && D === XW_ES, kids = kidsOn(), dk = dayKey(), n = dayIndex(dk) + 1;
    const P = buildCrossword(dk, D, kids);
    if (!P) { root.innerHTML = `<div class="game">${head("crossword", dk)}${unbuilt()}</div>`; wireHead(root, "crossword"); return; }
    const N = P.n, SOL = P.sol, key = `bpm.crossword.${kids ? "k." : ""}${spanish ? "es." : ""}${dk}`;
    const empty = () => ({ p: P.id, g: SOL.replace(/[^#]/g, " "), t: 0, help: 0, rv: [], ok: [], bad: [], done: 0, at: -1, dir: "a" });
    let st = load(key, empty());
    // a save made on another grid (the pool changed) starts again
    if (st.p !== P.id || typeof st.g !== "string" || st.g.length !== SOL.length || [...st.g].some((ch, i) => (ch === "#") !== (SOL[i] === "#"))) st = empty();
    for (const k of ["rv", "ok", "bad"]) if (!Array.isArray(st[k])) st[k] = [];
    st.t = Math.max(0, Math.min(359999, Math.floor(+st.t || 0)));
    const save = () => C().store.set(key, st);
    const g = [...st.g];
    const hideT = () => C().store.get("bpm.crossword.hideTimer", false) === true;
    const wasDone = !!st.done;
    const isWhite = (i) => Number.isInteger(i) && i >= 0 && i < SOL.length && SOL[i] !== "#";
    const slotOf = (i, d) => P.slots.find((s) => s.dir === d && s.cells.includes(i));
    const firstWhite = P.slots[0].cells[0];
    let at = isWhite(st.at) ? st.at : firstWhite, dir = st.dir === "d" ? "d" : "a", paused = false;
    if (!slotOf(at, dir)) dir = dir === "a" ? "d" : "a";
    const KB = spanish ? ["QWERTYUIOP", "ASDFGHJKLÑ", "ZXCVBNM⌫"] : ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM⌫"];
    const numAt = {}; for (const s of P.slots) numAt[s.cells[0]] = s.num;
    root.innerHTML = `<div class="game xw${kids ? " kids" : ""}">
      ${head("crossword", dk)}
      <div class="xwtools">
        <span class="xwtime"><button class="xwbtn" data-x="pause" aria-label="${X("Pause", "Pausa")}">${svg(XW_ICON.pause)}</button><b id="xwclock" aria-label="${X("Time", "Tiempo")}"></b><button class="xwbtn" data-x="hide" aria-pressed="false" aria-label="${X("Hide timer", "Ocultar el tiempo")}">${svg(XW_ICON.eye)}</button></span>
        <span class="xwhelp" role="group" aria-label="${X("Check and reveal", "Comprobar y revelar")}"><span class="xwlbl" aria-hidden="true">${X("Check", "Comprobar")}</span><button class="xwbtn txt" data-x="cksq" aria-label="${X("Check square", "Comprobar casilla")}">${svg(XW_ICON.check)}<span>${X("Square", "Casilla")}</span></button><button class="xwbtn txt" data-x="ckall" aria-label="${X("Check puzzle", "Comprobar todo")}">${svg(XW_ICON.grid)}<span>${X("Puzzle", "Todo")}</span></button><button class="xwbtn txt" data-x="reveal" aria-label="${X("Reveal square", "Revelar casilla")}">${svg(XW_ICON.reveal)}<span>${X("Reveal", "Revelar")}</span></button></span>
      </div>
      <p class="xwmsg" id="xwmsg" aria-live="polite"></p>
      <div class="xwwrap"><div class="xwgrid" id="xwgrid" role="grid" aria-label="${esc(X(`Crossword, ${N} by ${N}`, `Crucigrama de ${N} por ${N}`))}" style="--n:${N}">
        ${Array.from({ length: N }, (_, r) => `<div class="xwrow" role="row">${Array.from({ length: N }, (_, c) => { const i = r * N + c; return isWhite(i) ? `<button class="xc" role="gridcell" data-i="${i}" tabindex="-1">${numAt[i] ? `<sup>${numAt[i]}</sup>` : ""}<span></span></button>` : `<span class="xb" role="gridcell" aria-label="${X("black square", "casilla negra")}"></span>`; }).join("")}</div>`).join("")}
      </div><div class="xwpause" id="xwpause" hidden><p>${X("Paused", "En pausa")}</p><button class="qnext" data-x="resume">${svg(XW_ICON.play)}${X("Resume", "Seguir")}</button></div></div>
      <div class="xwclue" id="xwclue"><button class="xwarr" data-x="prev" aria-label="${X("Previous clue", "Pista anterior")}">‹</button><button class="xwq" data-x="turn" aria-label="${X("Switch between across and down", "Cambiar entre horizontal y vertical")}"><b id="xwnum"></b><span id="xwtext"></span></button><button class="xwarr" data-x="next" aria-label="${X("Next clue", "Pista siguiente")}">›</button></div>
      <p class="sr" id="xwsay" aria-live="polite"></p>
      <div class="kb" id="kb">${KB.map((r) => `<div class="kbrow">${[...r].map((k) => `<button data-k="${k}" class="${k === "⌫" ? "wide" : ""}" aria-label="${k === "⌫" ? X("Delete", "Borrar") : k}">${k}</button>`).join("")}</div>`).join("")}</div>
      <div id="xwdone"></div></div>`;
    const $g = $("#xwgrid", root), cells = {};
    root.querySelectorAll(".xc").forEach((b) => (cells[b.dataset.i] = b));
    const full = () => g.every((ch, i) => !isWhite(i) || ch !== " ");
    const solved = () => g.join("") === SOL;
    const locked = (i) => st.rv.includes(i) || st.ok.includes(i);
    const label = (i) => {
      const r = Math.floor(i / N) + 1, c = (i % N) + 1, ss = ["a", "d"].map((d) => slotOf(i, d)).filter(Boolean);
      return `${ss.map((s) => `${s.num} ${xwDir(s.dir)}`).join(", ")}; ${X(`row ${r}, column ${c}`, `fila ${r}, columna ${c}`)}: ${g[i] !== " " ? g[i] : X("blank", "vacía")}${st.rv.includes(i) ? `, ${X("revealed", "revelada")}` : st.bad.includes(i) ? `, ${X("wrong", "incorrecta")}` : st.ok.includes(i) ? `, ${X("checked", "comprobada")}` : ""}`;
    };
    function msg(t, tone = "") { const el = $("#xwmsg", root); if (!el) return; el.textContent = t; el.dataset.tone = tone; el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse"); }
    function draw(focus = false) {
      const s = slotOf(at, dir), inw = new Set(s?.cells || []);
      for (const [i, b] of Object.entries(cells)) {
        const k = +i;
        b.lastChild.textContent = g[k] === " " ? "" : g[k];
        b.className = `xc${inw.has(k) ? " inw" : ""}${k === at && !st.done ? " cur" : ""}${st.rv.includes(k) ? " rv" : ""}${st.bad.includes(k) ? " bad" : ""}${st.ok.includes(k) && !st.rv.includes(k) ? " ok" : ""}`;
        b.tabIndex = k === at ? 0 : -1;
        b.setAttribute("aria-label", label(k));
        b.setAttribute("aria-selected", String(k === at));
      }
      if (s) { $("#xwnum", root).textContent = `${s.num}${spanish ? (s.dir === "a" ? "H" : "V") : (s.dir === "a" ? "A" : "D")}`; $("#xwtext", root).textContent = s.clue; $("#xwnum", root).setAttribute("aria-label", `${s.num} ${xwDir(s.dir)}`); }
      if (focus && !st.done && root.contains(document.activeElement) && document.activeElement?.classList.contains("xc")) cells[at]?.focus({ preventScroll: true });
    }
    // what a screen reader hears on moving to another answer: its number, direction, clue and length
    let lastSaid = null;
    function announce() {
      const s = slotOf(at, dir); if (!s || s === lastSaid) return;
      lastSaid = s;
      $("#xwsay", root).textContent = `${s.num} ${xwDir(s.dir)}: ${s.clue} (${X(`${s.cells.length} letters`, `${s.cells.length} letras`)})`;
    }
    function go(i, d = dir) {
      if (!isWhite(i)) return;
      at = i; dir = slotOf(i, d) ? d : d === "a" ? "d" : "a";
      st.at = at; st.dir = dir; save(); draw(true); announce();
    }
    const order = () => P.slots; // across by number, then down by number
    function jumpSlot(step, wantEmpty = false) {
      const all = order(), s = slotOf(at, dir);
      let k = Math.max(0, all.indexOf(s));
      for (let t = 0; t < all.length; t++) {
        k = mod(k + step, all.length);
        const c = all[k], e = c.cells.find((x) => g[x] === " ");
        if (!wantEmpty || e != null) { at = wantEmpty ? e : (c.cells.find((x) => g[x] === " ") ?? c.cells[0]); dir = c.dir; break; }
      }
      st.at = at; st.dir = dir; save(); draw(true); announce();
    }
    function type(ch) {
      if (st.done || paused) return;
      if (!locked(at)) { g[at] = ch; st.bad = st.bad.filter((x) => x !== at); }
      st.g = g.join(""); buzz("tap");
      cells[at]?.classList.add("pop"); setTimeout(() => cells[at]?.classList.remove("pop"), 160);
      // on to the next empty square of this answer; with this answer full, to the next answer with a gap
      const s = slotOf(at, dir), idx = s.cells.indexOf(at);
      const next = s.cells.slice(idx + 1).find((x) => g[x] === " ") ?? s.cells.slice(0, idx).find((x) => g[x] === " ");
      if (next != null) { at = next; st.at = at; save(); draw(true); }
      else if (!full()) jumpSlot(1, true);
      else { save(); draw(true); }
      after();
    }
    function erase() {
      if (st.done || paused) return;
      const s = slotOf(at, dir), idx = s.cells.indexOf(at);
      if (g[at] !== " " && !locked(at)) { g[at] = " "; }
      else if (idx > 0) { at = s.cells[idx - 1]; if (!locked(at)) g[at] = " "; }
      else { jumpSlot(-1); const p = slotOf(at, dir); at = p.cells[p.cells.length - 1]; if (!locked(at)) g[at] = " "; }
      st.bad = st.bad.filter((x) => x !== at || g[x] !== " ");
      st.g = g.join(""); st.at = at; save(); draw(true); announce();
    }
    function move(dr, dc) {
      if (st.done || paused) return;
      const want = dc ? "a" : "d";
      // the first press of an arrow across the answer's direction turns the cursor; the next one moves it
      if (dir !== want && slotOf(at, want)) { dir = want; st.dir = dir; save(); draw(true); announce(); return; }
      let r = Math.floor(at / N), c = at % N;
      for (;;) { r += dr; c += dc; if (r < 0 || c < 0 || r >= N || c >= N) return; if (isWhite(r * N + c)) return go(r * N + c, want); }
    }
    let nudged = false;
    function after() {
      if (!full()) { nudged = false; return; }
      if (solved()) return finish(true);
      if (!nudged) { nudged = true; msg(X("Not quite: a square or two is off. Try Check.", "Casi: hay alguna casilla mal. Prueba Comprobar."), "bad"); buzz("bad"); }
    }
    function tool(x) {
      if (st.done || paused) return;
      if (x === "cksq") {
        if (g[at] === " ") return msg(X("Fill the square first.", "Primero llena la casilla."));
        if (g[at] === SOL[at]) { if (!st.ok.includes(at)) st.ok.push(at); msg(X("That square is right.", "Esa casilla está bien."), "good"); }
        else { if (!st.bad.includes(at)) st.bad.push(at); msg(X("That square is not right.", "Esa casilla no está bien."), "bad"); }
      } else if (x === "ckall") {
        let wrong = 0, filled = 0;
        g.forEach((ch, i) => { if (!isWhite(i) || ch === " ") return; filled++; if (ch === SOL[i]) { if (!st.ok.includes(i)) st.ok.push(i); } else { wrong++; if (!st.bad.includes(i)) st.bad.push(i); } });
        msg(!filled ? X("Nothing to check yet.", "Aún no hay nada que comprobar.") : wrong ? X(`${wrong} ${wrong > 1 ? "squares are" : "square is"} not right.`, `${wrong} ${wrong > 1 ? "casillas no están" : "casilla no está"} bien.`) : X("Everything so far is right.", "Todo lo que llevas está bien."), wrong ? "bad" : "good");
      } else if (x === "reveal") {
        if (!st.rv.includes(at)) st.rv.push(at);
        g[at] = SOL[at]; st.bad = st.bad.filter((v) => v !== at); st.help = 1; st.g = g.join("");
        msg(X("Square revealed. Your result will show you had help.", "Casilla revelada. Tu resultado dirá que tuviste ayuda."));
        const s = slotOf(at, dir), nx = s.cells.find((v) => g[v] === " ");
        if (nx != null) at = nx;
      }
      save(); draw(true);
      if (x === "reveal") after();
    }
    // the clock: it runs while the puzzle is on screen and not paused, and stops while a sheet is open or the app is away
    function showClock() {
      const el = $("#xwclock", root), h = hideT();
      if (!el) return;
      el.textContent = h ? "–:––" : clock(st.t);
      el.setAttribute("aria-label", h ? X("Timer hidden", "Tiempo oculto") : `${X("Time", "Tiempo")} ${clock(st.t)}`);
      const hb = root.querySelector('[data-x="hide"]'); hb.setAttribute("aria-pressed", String(h)); hb.setAttribute("aria-label", h ? X("Show timer", "Mostrar el tiempo") : X("Hide timer", "Ocultar el tiempo"));
    }
    const timer = setInterval(() => {
      if (mine !== mountId || !$g.isConnected) return clearInterval(timer);
      if (st.done || paused || sheet || document.hidden) return;
      st.t = Math.min(359999, st.t + 1); showClock();
      if (st.t % 5 === 0) save();
    }, 1000);
    function pause(on) {
      if (st.done) return;
      paused = on;
      $g.classList.toggle("paused", on); $("#xwpause", root).hidden = !on;
      $("#xwclue", root).classList.toggle("paused", on);
      const b = root.querySelector('[data-x="pause"]'); b.innerHTML = svg(on ? XW_ICON.play : XW_ICON.pause); b.setAttribute("aria-label", on ? X("Resume", "Seguir") : X("Pause", "Pausa"));
      if (on) { save(); $("#xwpause button", root).focus({ preventScroll: true }); } else cells[at]?.focus({ preventScroll: true });
    }
    root.querySelector(".xw").addEventListener("click", (e) => {
      const b = e.target.closest("[data-x]"); if (!b) return;
      const x = b.dataset.x;
      if (x === "pause") pause(!paused);
      else if (x === "resume") pause(false);
      else if (x === "hide") { C().store.set("bpm.crossword.hideTimer", !hideT()); showClock(); }
      else if (x === "prev") jumpSlot(-1);
      else if (x === "next") jumpSlot(1);
      else if (x === "turn") { if (slotOf(at, dir === "a" ? "d" : "a")) go(at, dir === "a" ? "d" : "a"); }
      else tool(x);
    });
    // a tap on a square chooses it; a second tap on the chosen square turns between across and down
    $g.addEventListener("click", (e) => {
      const b = e.target.closest(".xc"); if (!b || st.done || paused) return;
      const i = +b.dataset.i;
      if (i === at) { if (slotOf(i, dir === "a" ? "d" : "a")) go(i, dir === "a" ? "d" : "a"); }
      else go(i, dir);
    });
    $("#kb", root).addEventListener("click", (e) => { const b = e.target.closest("button[data-k]"); if (!b) return; b.dataset.k === "⌫" ? erase() : type(b.dataset.k); });
    xwAbort?.abort(); xwAbort = new AbortController();
    window.addEventListener("keydown", (e) => {
      if (!root.isConnected || !$g.isConnected || root.closest("[hidden]") || sheet || st.done || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input,textarea,select")) return;
      const inGrid = !!e.target.closest?.(".xwgrid"), onCtl = !inGrid && e.target.closest?.("a,button,summary");
      if (paused) return;
      if (e.key === "Backspace" || e.key === "Delete") erase();
      else if (e.key === "ArrowLeft" && !onCtl) move(0, -1);
      else if (e.key === "ArrowRight" && !onCtl) move(0, 1);
      else if (e.key === "ArrowUp" && !onCtl) move(-1, 0);
      else if (e.key === "ArrowDown" && !onCtl) move(1, 0);
      // Tab moves between answers only while the grid has the focus, so the page's own controls stay reachable
      // (and past the last answer, or before the first, Tab leaves the grid as usual)
      else if (e.key === "Tab" && inGrid) { const k = P.slots.indexOf(slotOf(at, dir)); if (e.shiftKey ? k <= 0 : k >= P.slots.length - 1) return; jumpSlot(e.shiftKey ? -1 : 1); }
      else if ((e.key === " " || e.key === "Enter") && inGrid) { if (slotOf(at, dir === "a" ? "d" : "a")) go(at, dir === "a" ? "d" : "a"); }
      // a Spanish keyboard types Á or Ü; the grid is unaccented, and only Ñ is a letter of its own
      else if (e.key.length === 1 && /\p{L}/u.test(e.key)) { const k = /ñ/i.test(e.key) ? "Ñ" : plain(e.key).toUpperCase(); if ((spanish ? /^[A-ZÑ]$/ : /^[A-Z]$/).test(k)) type(k); else return; }
      else return;
      e.preventDefault();
    }, { signal: xwAbort.signal });
    document.addEventListener("visibilitychange", () => { if (document.hidden) save(); }, { signal: xwAbort.signal });
    const mask = () => { let m = 0; for (let i = 0; i < N * N; i++) if (SOL[i] === "#") m |= 1 << i; return m; };
    const result = () => {
      if (!st.done) return null;
      const t = st.t, h = !!st.help;
      const link = (s) => (s.link.startsWith("@") ? C().chip(s.link.slice(1)) : s.link && C().parseRef(s.link) ? `<button class="ref" data-ref="${esc(s.link)}">${esc(C().refLabel(s.link))}</button>` : "");
      const list = (d) => `<h3>${esc(xwDir(d))}</h3><ol class="xwlist">${P.slots.filter((s) => s.dir === d).map((s) => `<li><span class="xwn">${s.num}</span><div><b>${esc(s.shown)}</b><p>${esc(s.clue)}</p>${link(s) ? `<div class="chips">${link(s)}</div>` : ""}</div></li>`).join("")}</ol>`;
      const shape = Array.from({ length: N }, (_, r) => `<div class="sqrow">${Array.from({ length: N }, (_, c) => { const i = r * N + c; return `<i class="${SOL[i] === "#" ? "xb" : st.rv.includes(i) ? "present" : "correct"}"></i>`; }).join("")}</div>`).join("");
      return { id: "crossword", dk, tone: "win", eyebrow: h ? X("Solved, with help", "Resuelto, con ayuda") : X("Solved", "Resuelto"), title: X(`in ${clock(t)}`, `en ${clock(t)}`),
        sub: h ? X(`${st.rv.length} ${st.rv.length === 1 ? "square" : "squares"} revealed`, `${st.rv.length} ${st.rv.length === 1 ? "casilla revelada" : "casillas reveladas"}`) : X("No help needed", "Sin ninguna ayuda"),
        grid: shape, body: `<div class="xwans">${list("a")}${list("d")}</div>`,
        text: `The Daily Catholic · ${NAMES.crossword()} #${n}\n${X("Solved in", "Resuelto en")} ${clock(t)}${h ? X(" (with help)", " (con ayuda)") : ""}\n${SITE}#crossword`,
        chal: { s: mask(), t, h: h ? 1 : 0, ...(kids ? { k: 1 } : {}) },
        card: { id: "crossword", title: NAMES.crossword(), sub: cardSub(dk), big: clock(t), note: h ? X("with help", "con ayuda") : X("no help", "sin ayuda") } };
    };
    function finish(fresh) {
      if ($("#xwdone", root).childElementCount) return;
      if (!st.done) { st.done = 1; st.g = SOL; save(); }
      clearInterval(timer);
      const isNew = record("crossword", { t: st.t, help: st.help ? 1 : 0, ...(kids ? { k: 1 } : {}) }, dk) && fresh && !wasDone;
      for (const id of ["#kb", "#xwclue", "#xwmsg"]) $(id, root).hidden = true;
      root.querySelector(".xwtools").classList.add("over");
      draw();
      if (isNew && !calm()) $g.classList.add("won");
      showClock();
      conclude(root, $("#xwdone", root), result(), isNew, 1300);
    }
    wireHead(root, "crossword", result);
    draw(); showClock();
    if (st.done) { for (let i = 0; i < g.length; i++) g[i] = SOL[i]; finish(false); }
    else announce();
  }

  /* =====================================================================
     HUB — three games lead the day; three more wait underneath.
     ===================================================================== */
  const DESC = {
    loaves: () => X("Guess the five-letter word of faith in six tries.", "Adivina la palabra de fe de cinco letras en seis intentos."),
    links: () => X("Sixteen tiles, four hidden groups. Find what connects them.", "Dieciséis fichas, cuatro grupos ocultos. Descubre qué los une."),
    pilgrim: () => X("Four stations, four clues, one hidden figure from Scripture.", "Cuatro estaciones, cuatro pistas, un personaje bíblico oculto."),
    threads: () => X("Trace the hidden words through a board of letters.", "Sigue las palabras ocultas por un tablero de letras."),
    tap: () => X("Three moments from Scripture. Tap where they happened.", "Tres momentos de la Escritura. Toca dónde ocurrieron."),
    picture: () => X("Five sacred paintings. Who is in each one?", "Cinco cuadros sagrados. ¿Quién aparece en cada uno?"),
    crossword: () => X("A little crossword of Bible and Church words, new each day.", "Un pequeño crucigrama de palabras de la Biblia y de la Iglesia, nuevo cada día."),
  };
  const GAMES = ALL.map((id) => ({ id, lead: MAIN.includes(id), get name() { return NAMES[id](); }, get desc() { return DESC[id](); } }));
  // One game is the day's headline, in turn through the week (Sunday first), so there is one clear thing to play.
  // The crossword leads on Monday (easy grid) and Friday (medium), never on the hard Saturday. Same for everyone.
  const WEEK = ["pilgrim", "crossword", "links", "loaves", "picture", "crossword", "loaves"];
  const featured = (dk = dayKey()) => GAMES.find((g) => g.id === WEEK[DOW(dk)]);
  // today's result in two or three words, for the game's card
  function resultLine(id, r = stats(id).days[dayKey()]) {
    if (!r) return "";
    if (id === "loaves") return r.won ? X(`Solved in ${r.tries}`, `Resuelto en ${r.tries}`) : X("Played", "Jugado");
    if (id === "links") return r.won ? (r.mistakes ? X(`Solved · ${r.mistakes} ${r.mistakes > 1 ? "mistakes" : "mistake"}`, `Resuelto · ${r.mistakes} ${r.mistakes > 1 ? "errores" : "error"}`) : X("Perfect", "Perfecto")) : X("Played", "Jugado");
    if (id === "pilgrim") return `${r.candles} ${X(r.candles === 1 ? "candle" : "candles", r.candles === 1 ? "vela" : "velas")}`;
    if (id === "threads") return r.hints ? X(`Done · ${r.hints} ${r.hints > 1 ? "hints" : "hint"}`, `Hecho · ${r.hints} ${r.hints > 1 ? "pistas" : "pista"}`) : X("Done · no hints", "Hecho · sin pistas");
    if (id === "tap") return `${(r.score || 0).toLocaleString(window.I18N?.locale())} ${X("pts", "puntos")}`;
    if (id === "picture") return X(`${r.right || 0} of 5 paintings`, `${r.right || 0} de 5 cuadros`);
    if (id === "crossword") return `${X("Solved", "Resuelto")} · ${clock(r.t || 0)}${r.help ? ` · ${X("with help", "con ayuda")}` : ""}`;
    return X("Played", "Jugado");
  }
  function renderHub(root) {
    prune();
    const dk = dayKey(), feat = featured(dk), L = levelOf(dk);
    const doneN = LEAD.filter(playedToday).length, allFive = ALL.every(playedToday);
    const card = (g) => {
      const done = playedToday(g.id), s = streak(g.id);
      let fe;
      return `<button class="gcard g-${g.id}${g.lead ? " lead" : ""}${done ? " done" : ""}${g === feat && !done ? " featured" : ""}" data-go="${g.id}" aria-label="${esc(g.name)}. ${done ? esc(resultLine(g.id)) : X("Ready to play", "Listo para jugar")}">
        <span class="gbadge">${svg(GAME_ICONS[g.id])}${done ? `<i class="gtick">${svg(ICON.check)}</i>` : ""}</span>
        <span class="gtext"><span class="gname">${esc(g.name)}${g === feat && !done ? `<em>${X("Today's pick", "El de hoy")}</em>` : ""}${(fe = feastFor(g.id, dk)) ? `<em class="gfe">${svg(FEAST_ICON, "gfi")}${esc(fe)}</em>` : ""}</span><span class="gdesc">${done ? esc(resultLine(g.id)) : esc(g.desc)}</span>${s >= 2 ? `<span class="gstreak">${X(`${s} days in a row`, `${s} días seguidos`)}</span>` : ""}</span>
        <span class="ggo" aria-hidden="true">${done ? "" : "›"}</span></button>`;
    };
    const weekday = new Date().toLocaleDateString(window.I18N?.locale(), { weekday: "long" });
    root.innerHTML = `<div class="hub">
      <div class="hubhead"><div><span class="eyebrow">${new Date().toLocaleDateString(window.I18N?.locale(), { weekday: "long", month: "long", day: "numeric" })}</span><h1>${X("Play", "Jugar")}</h1></div>
        <div class="hdots" role="img" aria-label="${X(`${doneN} of today's three played`, `${doneN} de los tres de hoy jugados`)}">${LEAD.map((id) => `<i class="g-${id}${playedToday(id) ? " on" : ""}"></i>`).join("")}</div></div>
      <p class="hubline">${kidsOn() ? X("Kids level: famous names, plain words and extra help.", "Nivel Niños: nombres conocidos, palabras sencillas y más ayuda.") : [X(`${weekday[0].toUpperCase() + weekday.slice(1)}'s puzzles are gentle: well-known names only.`, `Los juegos de hoy son suaves: solo nombres conocidos.`), X("Today's puzzles go a step further.", "Los juegos de hoy van un paso más allá."), X("Saturday: the tough ones.", "Sábado: los difíciles.")][L - 1]}</p>
      <div class="hubtier" role="group" aria-label="${X("Level", "Nivel")}"><button data-tier="std" aria-pressed="${!kidsOn()}"${kidsOn() ? "" : ' class="on"'}>${X("Today's level", "Nivel del día")} · ${esc(levelName(L))}</button><button data-tier="kids" aria-pressed="${kidsOn()}"${kidsOn() ? ' class="on"' : ""}>${X("Kids", "Niños")}</button></div>
      ${window.BPM_FAMILY?.hub() || ""}
      <div class="gcards leads">${GAMES.filter((g) => g.lead).map(card).join("")}</div>
      <h2>${X("More games", "Más juegos")}</h2>
      <div class="gcards mores">${GAMES.filter((g) => !g.lead).map(card).join("")}</div>
      <p class="gcount">${doneN === 3 ? `<span class="gpeace">${allFive ? X("That is everything for today. Go in peace.", "Eso es todo por hoy. Ve en paz.") : X("Today's three are done. Well played.", "Los tres de hoy están hechos. ¡Bien jugado!")}</span><br>` : ""}${X("New puzzles in", "Nuevos juegos en")} <b data-countdown>${countdown()}</b></p>
    </div>`;
    tick();
  }

  // counts every mount, so a game that was still loading when the player moved on does not draw over the next view
  let mountId = 0, watched = [], onScreen = null;
  // size observers belong to the game on screen; they are stopped when it leaves
  function watchSize(el, f) { const ro = new ResizeObserver(f); ro.observe(el); watched.push(ro); }
  async function mount(view, root) {
    const mine = ++mountId;
    onScreen = { view, root };
    // the last game's listeners go with it (letter keys, drag tracking, size observers, the quiz's answer buttons)
    threadsAbort?.abort(); loavesAbort?.abort(); xwAbort?.abort(); root.onclick = null; closeSheet();
    for (const ro of watched.splice(0)) ro.disconnect();
    try {
      if (view === "play") {
        renderHub(root);
        // the feast badges need the shared data; the hub is drawn again once it is in
        if (!FEAST) ready().then(() => { if (mine === mountId && FEAST && feastOf(dayKey())) renderHub(root); }).catch(() => {});
        return;
      }
      const render = { threads: renderThreads, links: renderLinks, loaves: renderLoaves, pilgrim: renderPilgrimage, tap: renderTap, picture: renderPicture, crossword: renderCrossword }[view];
      if (!render) return;
      if (!CUR || (view === "pilgrim")) root.innerHTML = skeleton(view === "tap" || view === "picture" ? "map" : view === "loaves" || view === "crossword" ? "grid" : "tiles");
      await ready();
      if (view === "pilgrim") await C().loadBible();
      if (view === "tap" || view === "pilgrim") await C().loadD3(); // the two map games draw with d3
      if (mine !== mountId) return; // another view was opened while the data loaded
      await render(root);
      // a friend's challenge from a link: what they did, over the board (nothing of the answer)
      if (mine === mountId) window.BPM_SHARE?.banner(view, root, playedToday(view));
      return;
    } catch (e) {
      if (mine === mountId) root.innerHTML = `<p class="loading">${X("This game could not load", "Este juego no se pudo cargar")} (${esc(e.message)}). ${X("Reload to try again.", "Recarga la página para intentarlo de nuevo.")}</p>`;
    }
  }
  // the test hooks build the same puzzles the screens show; they answer null until the shared data has loaded (_ready)
  const loaded = (f) => (...a) => (CUR && THEMES && PLACES ? f(...a) : null);
  window.BPM_GAMES = { mount, playedToday, streak, GAMES, dayKey, featured, resultLine, sheet: openSheet, closeSheet, icon: (id) => svg(GAME_ICONS[id] || "", "gico"), onMap: (p) => inBox(p, EXTENTS.wide.box),
    _score: scoreGuess, _pilgrim: loaded((d) => pickPilgrim(d)), _build: { threads: loaded(buildThreads), links: loaded(buildLinks), tap: loaded(buildTap), picture: loaded(buildPicture) },
    _feast: async (dk) => { await ready(); return feastOf(dk); },
    _crossword: async (dk, l = "en", kids = false) => { await ready(); const D = await C().getJSON(l === "es" ? "data/crossword_es.json" : "data/crossword.json"); const p = buildCrossword(dk, D, kids); return p && { id: p.id, rows: p.rows, slots: p.slots.map(({ num, dir, ans, clue, link }) => ({ num, dir, ans, clue, link })) }; },
    _tapScore: tapScore, _kids: kidsOn, _picName: (k) => picName(k),
    _ready: ready, _level: levelOf, _fame: (id) => fame(id), _names: loaded(allNames), _spot: loaded(pilgrimSpot), _dayWords: loaded(dayWords),
    _loaves: async (dk, l) => { await ready(); await xwData(l === "es").catch(() => null); const W = await C().getJSON(l === "es" ? "data/wordle_es.json" : "data/wordle.json"); return loavesAnswer(W, l, dk); } };
})();
