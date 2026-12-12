/* Family mode: a household playing on one phone. In Me, "Family" keeps a short list of first names (one may be marked
   a child, who then starts on the Kids level, with an emoji or an initial for a face). Once there are two people:
   - the games show a "Who's playing?" chip; each person keeps their own results, streaks and boards for the day
   - a finished game offers "Pass to <next>": the same day's puzzle, a fresh board, for the next person
   - a gentle family scoreboard for today (who has played what; no ranking, no losers)
   - Today shows a dinner-table question for the day (data/family.json), with a kids version a tap away.

   Storage, on this phone only. The list lives in "family.v1", outside the "bpm." keys that a backup file, the phone
   app's mirror and the optional account copy, so children's names never leave the device. The first person is the
   phone's owner and keeps the existing keys exactly as they are (bpm.g.<game>, bpm.<game>.<day>, bpm.kids): nothing
   is moved or rewritten. Everyone else plays under "family.p.<id>." + the same key without "bpm." (for example
   family.p.ab3k.g.loaves, family.p.ab3k.loaves.k.2026-12-12, family.p.ab3k.kids). The app's store asks key() for
   the key to use, and only while the Play section is on screen, so Today, Me and the app-wide streak stay the owner's.
   Interface: window.BPM_FAMILY. Loaded before games.js and app.js. */
(() => {
  "use strict";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const z = (n) => String(n).padStart(2, "0");
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  const count = (e) => { try { window.BPM_COUNT?.event(e); } catch { /* counting never gets in the way */ } };
  const G = () => window.BPM_GAMES;

  /* ---------- the household, on this phone only ---------- */
  const KEY = "family.v1", NS = "family.p.", MAX = 8, NAME_MAX = 20;
  const AVATARS = ["", "🕊️", "🐑", "🦁", "🐟", "🌻", "⭐", "🍞", "🌈", "🎵"];
  const raw = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } },
    keys() { try { return Object.keys(localStorage); } catch { return []; } },
  };
  const cleanName = (s) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
  // whatever is in storage is checked before it is used; a damaged list is simply no family
  function sane(v) {
    const ps = Array.isArray(v?.people) ? v.people : [], seen = new Set(), people = [];
    for (const p of ps) {
      const id = String(p?.id || ""), name = cleanName(p?.name);
      if (!/^(me|p[a-z0-9]{3,12})$/.test(id) || seen.has(id) || !name) continue;
      seen.add(id); people.push({ id, name, kid: p.kid === true, av: AVATARS.includes(p.av) ? p.av : "" });
    }
    // the phone's owner comes first, always
    people.sort((a, b) => (a.id === "me" ? -1 : b.id === "me" ? 1 : 0));
    if (people.length && people[0].id !== "me") people.length = 0;
    const a = v?.active, active = a && typeof a.id === "string" && typeof a.dk === "string" ? { id: a.id, dk: a.dk } : null;
    return { people: people.slice(0, MAX), active };
  }
  let FAM = null;
  const fam = () => (FAM ??= sane(raw.get(KEY, null)));
  function save(f) { FAM = sane(f); if (FAM.people.length) raw.set(KEY, FAM); else raw.del(KEY); }
  window.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) FAM = null; });
  const on = () => fam().people.length >= 2;
  const person = (id) => fam().people.find((p) => p.id === id) || null;
  // who is playing: chosen for today; a new day starts again with the phone's owner
  function activeId() {
    if (!on()) return "me";
    const a = fam().active;
    return a && a.dk === dayKey() && person(a.id) ? a.id : "me";
  }
  const active = () => person(activeId()) || fam().people[0] || null;
  function setActive(id) { const f = fam(); if (!person(id)) return; save({ ...f, active: { id, dk: dayKey() } }); }

  /* ---------- the key each person's games use ---------- */
  // a game's stats (bpm.g.<game>), the level choice (bpm.kids) and any game's board for a day (bpm.<game>[.k][.es].<day>),
  // written generally so a game added later is kept apart for each person too
  const GAME_KEY = /^bpm\.(g\.\w+|kids|[a-z]+\.(?:k\.)?(?:es\.)?\d{4}-\d\d-\d\d)$/;
  const inPlay = () => { const v = document.getElementById("view-play"); return !!v && !v.hidden; };
  function key(k) {
    if (typeof k !== "string" || !k.startsWith("bpm.") || !FAM_ANY()) return k;
    const id = activeId();
    if (id === "me" || !inPlay()) return k;
    const m = GAME_KEY.exec(k);
    return m ? `${NS}${id}.${m[1]}` : k;
  }
  // the fast path for everyone without a family: one cached check
  const FAM_ANY = () => fam().people.length >= 2;
  const keyFor = (pid, rest) => (pid === "me" ? `bpm.${rest}` : `${NS}${pid}.${rest}`);
  // one person's result for one game on one day, read straight from storage
  function resultOf(pid, game, dk = dayKey()) {
    const s = raw.get(keyFor(pid, `g.${game}`), null), r = s?.days?.[dk];
    return r && typeof r === "object" ? r : null;
  }
  const gamesList = () => (G()?.GAMES || []).map((g) => g.id);
  const playedN = (pid, dk = dayKey()) => gamesList().filter((g) => resultOf(pid, g, dk)).length;
  // per-day boards are kept two weeks, like the owner's
  function prune() {
    const cut = new Date(); cut.setDate(cut.getDate() - 14);
    const c = dayKey(cut), ids = new Set(fam().people.map((p) => p.id));
    for (const k of raw.keys()) {
      if (!k.startsWith(NS)) continue;
      const m = /^family\.p\.([a-z0-9]+)\.(.+)$/.exec(k);
      if (!m) continue;
      if (!ids.has(m[1])) { raw.del(k); continue; } // someone who was removed
      const d = /(\d{4}-\d\d-\d\d)$/.exec(m[2]);
      if (d && !m[2].startsWith("g.") && d[1] < c) raw.del(k);
    }
  }

  /* ---------- faces ---------- */
  const initial = (n) => (String(n || "?").trim()[0] || "?").toUpperCase();
  const tone = (p) => { const i = fam().people.findIndex((x) => x.id === p.id); return `c${(i < 0 ? 0 : i) % 6}`; };
  const face = (p, big) => `<span class="fav ${tone(p)}${p.av ? " emo" : ""}${big ? " big" : ""}" aria-hidden="true">${p.av ? esc(p.av) : esc(initial(p.name))}</span>`;

  /* ---------- Play: "Who's playing?" ---------- */
  function chip() {
    if (!on()) return "";
    const p = active();
    return `<div class="fwhorow"><span class="fwl">${X("Who's playing?", "¿Quién juega?")}</span><button class="fwho" data-fam="who" aria-haspopup="dialog" aria-label="${esc(X(`Who's playing: ${p.name}. Change player`, `Juega: ${p.name}. Cambiar de jugador`))}">${face(p)}<span class="fwn">${esc(p.name)}</span><span class="gcaret" aria-hidden="true">▾</span></button></div>`;
  }
  const progress = (pid) => { const n = playedN(pid); return n ? X(`${n} ${n === 1 ? "game" : "games"} today`, `${n} ${n === 1 ? "juego" : "juegos"} hoy`) : X("Not played yet today", "Aún no juega hoy"); };
  function showPicker() {
    const cur = activeId();
    G()?.sheet(`<span class="eyebrow">${X("Family", "Familia")}</span><h2>${X("Who's playing?", "¿Quién juega?")}</h2>
      <div class="fpick" role="group" aria-label="${esc(X("Players", "Jugadores"))}">${fam().people.map((p) => `<button class="fpp${p.id === cur ? " on" : ""}" data-fam="pick" data-pid="${p.id}" aria-pressed="${p.id === cur}">${face(p, true)}<span><b>${esc(p.name)}</b><small>${esc(progress(p.id))}</small></span>${p.id === cur ? `<i class="fcheck" aria-hidden="true">✓</i>` : ""}</button>`).join("")}</div>
      <p class="qmeta">${X("Each person has their own boards, results and streaks. Change the family in Me.", "Cada persona tiene sus propios tableros, resultados y rachas. Cambia la familia en Yo.")} <a href="#me" data-fam="tome">${X("Family settings", "Ajustes de familia")}</a></p>`, "fsheet");
  }
  // draws the open game (or the games list) again for whoever is playing now
  function redraw() { try { window.dispatchEvent(new HashChangeEvent("hashchange")); } catch { window.dispatchEvent(new Event("hashchange")); } }
  function switchTo(id, how) {
    if (!person(id)) return;
    const changed = id !== activeId();
    setActive(id);
    G()?.closeSheet();
    if (changed) { count(`family/${how}`); redraw(); }
  }
  // the next person to hand the phone to: after the current one, someone who has not finished this game today
  function nextFor(game) {
    const ps = fam().people, i = ps.findIndex((p) => p.id === activeId());
    for (let k = 1; k < ps.length; k++) { const p = ps[(i + k) % ps.length]; if (!resultOf(p.id, game)) return p; }
    return null;
  }
  const line = (game, r) => { try { return G()?.resultLine?.(game, r) || X("Played", "Jugado"); } catch { return X("Played", "Jugado"); } };
  // the family's results for one game today: everyone who has played, then whoever is still to come
  function board(game) {
    const ps = fam().people, cur = activeId(), done = ps.filter((p) => resultOf(p.id, game)), all = done.length === ps.length;
    return `<div class="fboard"><span class="eyebrow">${X("Today at home", "Hoy en casa")}</span>
      <ul>${ps.map((p) => { const r = resultOf(p.id, game); return `<li class="${r ? "done" : "todo"}${p.id === cur ? " me" : ""}">${face(p)}<b>${esc(p.name)}</b><span>${r ? esc(line(game, r)) : esc(X("Still to play", "Le falta jugar"))}</span></li>`; }).join("")}</ul>
      ${all ? `<p class="fcheer">${esc(X("Everyone has played. Well done, family!", "Todos han jugado. ¡Bien hecho, familia!"))}</p>` : ""}</div>`;
  }
  // under a finished game: the family's results and the hand-over
  function result(game) {
    if (!on()) return "";
    const nx = nextFor(game);
    return `<div class="ffam">${nx ? `<button class="qnext big fpass" data-fam="pass" data-pid="${nx.id}">${face(nx)}<span>${esc(X(`Pass to ${nx.name}`, `Pásale a ${nx.name}`))}</span><span aria-hidden="true">›</span></button>` : ""}${board(game)}</div>`;
  }
  // the hand-over: a moment for the phone to change hands before the fresh board shows
  function handoff(p) {
    const kids = raw.get(keyFor(p.id, "kids"), false) === true;
    G()?.sheet(`<div class="fhand">${face(p, true)}<span class="eyebrow">${X("Pass the phone", "Pasa el teléfono")}</span><h2>${esc(X(`${p.name}'s turn!`, `¡Te toca, ${p.name}!`))}</h2>
      <p class="rsub">${kids ? X("Same day, a fresh board on the Kids level.", "El mismo día, un tablero nuevo en el nivel Niños.") : X("Same puzzle, a fresh board. Have fun!", "El mismo juego, un tablero nuevo. ¡Que te diviertas!")}</p>
      <button class="qnext big" data-close>${X("Let's go", "¡Vamos!")}</button></div>`, "fsheet fhandsheet");
  }
  // the family card at the top of the games list: who is playing, and everyone's day so far
  function hub() {
    if (!on()) return "";
    prune();
    const ps = fam().people, ids = gamesList(), lead = (G()?.GAMES || []).filter((g) => g.lead).map((g) => g.id);
    const everyone = ps.every((p) => playedN(p.id) > 0);
    return `<section class="fhub">${chip()}
      <ul class="fday" aria-label="${esc(X("Today at home", "Hoy en casa"))}">${ps.map((p) => { const n = playedN(p.id); return `<li>${face(p)}<span class="fdn">${esc(p.name)}</span><span class="fdots" aria-hidden="true">${lead.map((g) => `<i class="g-${g}${resultOf(p.id, g) ? " on" : ""}"></i>`).join("")}</span><span class="fdc">${esc(n ? X(`${n} of ${ids.length}`, `${n} de ${ids.length}`) : "–")}</span><span class="sr">${esc(progress(p.id))}</span></li>`; }).join("")}</ul>
      ${everyone ? `<p class="fcheer">${esc(X("Everyone has played today. What a family!", "Hoy todos han jugado. ¡Qué familia!"))}</p>` : ""}</section>`;
  }

  /* ---------- Me: the family list ---------- */
  let editing = false, confirmId = null, pickAv = "";
  function meCard() {
    const ps = fam().people;
    if (!ps.length && !editing) return `<section class="tcard fam" id="famcard"><button class="rowlink famrow" data-fam="start"><span class="ricon fico" aria-hidden="true">${FAM_ICON}</span><span><b>${X("Family", "Familia")}</b><span class="s">${X("Play together on this phone, each with your own results", "Jueguen juntos en este teléfono, cada uno con sus resultados")}</span></span><span class="chev" aria-hidden="true">›</span></button></section>`;
    const first = !ps.length;
    return `<section class="tcard fam" id="famcard"><h2>${X("Family", "Familia")}</h2>
      ${first ? `<p class="qmeta">${X("Playing together on one phone? Add first names, and each person gets their own game results and streaks for the day. Start with yourself: your games so far stay yours.", "¿Juegan juntos en un solo teléfono? Agrega nombres de pila y cada persona tendrá sus propios resultados y rachas del día. Empieza por ti: tus juegos hasta ahora siguen siendo tuyos.")}</p>` : ""}
      ${ps.length ? `<ul class="fpeople">${ps.map((p) => `<li>${face(p, true)}<span class="fpn"><b>${esc(p.name)}</b><small>${esc([p.id === "me" ? X("You", "Tú") : "", p.kid ? X("Kids level", "Nivel Niños") : ""].filter(Boolean).join(" · ") || X("Today's level", "Nivel del día"))}</small></span>
        ${p.id === "me" ? "" : `<button class="ghost small fdel${confirmId === p.id ? " sure" : ""}" data-fam="del" data-pid="${p.id}" aria-label="${esc(confirmId === p.id ? X(`Tap again to remove ${p.name}`, `Toca otra vez para quitar a ${p.name}`) : X(`Remove ${p.name}`, `Quitar a ${p.name}`))}">${confirmId === p.id ? X("Remove?", "¿Quitar?") : "×"}</button>`}</li>`).join("")}</ul>` : ""}
      ${ps.length < MAX ? `<form class="fadd" data-famform novalidate>
        <label class="fl"><span>${first ? X("Your first name", "Tu nombre") : X("Add someone: first name", "Agrega a alguien: nombre")}</span><input name="n" maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="${esc(first ? X("e.g. Anna", "p. ej. Ana") : X("e.g. Lucas", "p. ej. Lucas"))}" required></label>
        <fieldset class="favs"><legend>${X("Face", "Cara")}</legend>${AVATARS.map((a, i) => `<label class="favopt"><input type="radio" name="av" value="${esc(a)}"${a === pickAv ? " checked" : ""}><span class="fav ${a ? "emo" : "c" + (ps.length % 6)}" aria-hidden="true">${a ? esc(a) : X("A", "A")}</span><span class="sr">${a ? esc(a) : X("First letter of the name", "Primera letra del nombre")}</span></label>`).join("")}</fieldset>
        <label class="fkid"><input type="checkbox" name="kid"><span>${X("A child: starts on the Kids level", "Un niño o niña: empieza en el nivel Niños")}</span></label>
        <p class="ferr" role="alert" hidden></p>
        <div class="gbtns"><button class="qnext" type="submit">${first ? X("Add me", "Agregarme") : X("Add", "Agregar")}</button>${first ? `<button class="ghost" type="button" data-fam="cancel">${X("Not now", "Ahora no")}</button>` : ""}</div>
      </form>` : `<p class="qmeta">${X(`That is the most for one phone (${MAX}).`, `Es el máximo para un teléfono (${MAX}).`)}</p>`}
      ${ps.length === 1 ? `<p class="fhint">${X("Now add the others who play on this phone.", "Ahora agrega a los demás que juegan en este teléfono.")}</p>` : ""}
      <p class="fpriv">${X("Kept only on this phone. No accounts, nothing sent anywhere, and not part of a backup file.", "Se guarda solo en este teléfono. Sin cuentas, no se envía a ningún lado y no forma parte de la copia de seguridad.")}</p>
      ${ps.length ? `<button class="linkbtn fclear${confirmId === "*" ? " sure" : ""}" data-fam="clear">${confirmId === "*" ? X("Tap again: remove the family list (your own games stay)", "Toca otra vez: quitar la lista de familia (tus juegos se quedan)") : X("Remove family", "Quitar familia")}</button>` : ""}
    </section>`;
  }
  const FAM_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="7.5" r="2.6"/><circle cx="16.500" cy="9" r="2.100"/><path d="M3.500 19.500c0-3 2-5.200 4.500-5.200s4.500 2.200 4.500 5.200"/><path d="M12.800 19.500c.2-2.400 1.700-4.100 3.700-4.100s3.500 1.700 3.700 4.100"/></svg>`;
  function redrawMe(focusSel) {
    const el = document.getElementById("famcard"); if (!el) return;
    const t = document.createElement("template"); t.innerHTML = meCard().trim();
    el.replaceWith(t.content.firstElementChild);
    if (focusSel) document.querySelector(focusSel)?.focus({ preventScroll: true });
  }
  const newId = () => { let id; do { id = "p" + Math.random().toString(36).slice(2, 8).padEnd(6, "0"); } while (person(id)); return id; };
  function add(form) {
    const n = cleanName(form.n.value), err = form.querySelector(".ferr"), f = fam();
    if (!n) { err.hidden = false; err.textContent = X("Type a first name.", "Escribe un nombre."); form.n.focus(); return; }
    if (f.people.some((p) => p.name.toLowerCase() === n.toLowerCase())) { err.hidden = false; err.textContent = X("That name is already in the family.", "Ese nombre ya está en la familia."); form.n.focus(); return; }
    const kid = form.kid.checked, av = AVATARS.includes(form.av.value) ? form.av.value : "", id = f.people.length ? newId() : "me";
    // a child starts on the Kids level; the owner's own level choice is only changed when the owner is marked a child
    if (kid) raw.set(keyFor(id, "kids"), true);
    else if (id !== "me") raw.set(keyFor(id, "kids"), false);
    save({ ...f, people: [...f.people, { id, name: n, kid, av }] });
    pickAv = ""; editing = false; confirmId = null;
    count(f.people.length ? `family/add${kid ? "/kid" : ""}` : "family/start");
    redrawMe("#famcard input[name=n]");
  }
  function remove(id) {
    const f = fam();
    if (id === "*") {
      for (const k of raw.keys()) if (k.startsWith(NS)) raw.del(k);
      save({ people: [], active: null }); count("family/clear");
    } else {
      for (const k of raw.keys()) if (k.startsWith(`${NS}${id}.`)) raw.del(k);
      save({ ...f, people: f.people.filter((p) => p.id !== id) }); count("family/remove");
    }
    confirmId = null; redrawMe();
  }

  /* ---------- Today: the dinner-table question ---------- */
  let QDATA = null, READ = null, SAINTS = null;
  const J = (u) => (window.BPM?.getJSON ? window.BPM.getJSON(u) : fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); }));
  const loadQ = () => (QDATA ? Promise.resolve(QDATA) : J("data/family.json").then((d) => (QDATA = d)));
  function seedOf(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  // "luk 1:26-38" / "jhn 1:6-8, 19-28" / "mat 1:18-2:3" → { b, spans: [[from, to]] } with verse = chapter * 1000 + verse
  function parseRef(ref) {
    const m = /^\s*(\w+)\s+(.+)$/.exec(String(ref || "")); if (!m) return null;
    let ch = 0; const spans = [];
    for (const part of m[2].split(/[,;]/)) {
      const p = part.trim().replace(/[a-z]$/i, "");
      const r = /^(?:(\d+):)?(\d+)[a-z]?(?:\s*-\s*(?:(\d+):)?(\d+)[a-z]?)?$/i.exec(p); if (!r) continue;
      if (r[1]) ch = +r[1];
      if (!ch) { ch = +r[2]; spans.push([ch * 1000, ch * 1000 + 999]); continue; }
      const a = ch * 1000 + +r[2];
      if (r[3]) ch = +r[3];
      spans.push([a, r[4] ? ch * 1000 + +r[4] : a]);
    }
    return spans.length ? { b: m[1].toLowerCase(), spans } : null;
  }
  const overlaps = (a, b) => !!a && !!b && a.b === b.b && a.spans.some(([x, y]) => b.spans.some(([u, v]) => x <= v && u <= y));
  // the day's Gospel: today's own readings when the calendar has them
  async function gospelOf(dk) {
    try {
      const S = window.BPM_SEASON; await S?.ready?.();
      READ ??= await J("data/readings.json").catch(() => ({}));
      const row = (await J("data/calendar.json").catch(() => ({})))[dk];
      return (row && (READ[row[5]] || READ[row[6]])?.gospel) || null;
    } catch { return null; }
  }
  async function saintOf(SI) {
    const c = (SI?.celebrations || []).find((x) => x.id && /memorial|feast|solemnity/i.test(x.rank || ""));
    if (!c) return null;
    SAINTS ??= await J("data/saints.json").catch(() => ({}));
    const s = SAINTS[c.id];
    if (!s || s.kind !== "saint") return null;
    return { en: s.name || s.en?.title, es: String(s.es?.title || s.name || "").replace(/,.*$/, "") };
  }
  // the day's question: a feast's own, else one that fits today's Gospel, else (by turns) the Gospel or the saint of
  // the day, else one for the season. The same for every family on a given day.
  async function question(dk = dayKey()) {
    const D = await loadQ(), SI = (() => { try { return window.BPM_SEASON?.info(dk) || null; } catch { return null; } })();
    const qs = D.q || [], ids = new Set((SI?.celebrations || []).map((c) => c.id).filter(Boolean));
    const feast = qs.find((q) => (q.f || []).some((f) => ids.has(f)));
    if (feast) return { q: feast, src: "feast", fid: feast.f.find((f) => ids.has(f)) };
    const gref = await gospelOf(dk), g = parseRef(gref);
    const byGospel = g && qs.find((q) => (q.refs || []).some((r) => overlaps(parseRef(r), g)));
    if (byGospel) return { q: byGospel, src: "gospel", ref: gref };
    const turn = seedOf("family-turn" + dk) % 4;
    if (turn === 1 && gref && D.gospel) return { q: { id: "gospel", en: D.gospel.en, es: D.gospel.es, k: D.gospel.k }, src: "gospel", ref: gref, fill: "ref" };
    if (turn === 3 && D.saint) { const s = await saintOf(SI); if (s) return { q: { id: "saint", en: D.saint.en, es: D.saint.es, k: D.saint.k }, src: "saint", saint: s, fill: "saint" }; }
    const season = SI?.season || null;
    const pool = qs.filter((q) => !q.f && (!q.s || q.s.includes(season))), seasonal = pool.filter((q) => q.s);
    const R = seedOf("family-q" + dk), from = seasonal.length && R % 10 < 6 ? seasonal : pool.filter((q) => !q.s);
    return { q: from[Math.floor(R / 10) % from.length], src: from === seasonal ? "season" : "any", season };
  }
  const SEASON = { advent: ["Advent", "Adviento"], christmas: ["Christmas", "Navidad"], lent: ["Lent", "Cuaresma"], easter: ["Easter", "Pascua"], ordinary: ["Ordinary Time", "Tiempo Ordinario"] };
  let dinnerKids = false;
  function dinnerHtml(Q) {
    const es = window.I18N?.lang === "es", ref = Q.ref ? window.BPM?.refLabel?.(Q.ref) || Q.ref : "";
    const fill = (t) => String(t || "").replace("{ref}", ref).replace("{saint}", Q.saint ? (es ? Q.saint.es : Q.saint.en) : "");
    const text = fill(dinnerKids ? Q.q.k?.[es ? 1 : 0] : es ? Q.q.es : Q.q.en);
    const src = Q.src === "feast" ? (window.BPM_SEASON?.label?.(Q.fid) || X("Today's feast", "La fiesta de hoy"))
      : Q.src === "gospel" ? X(`From today's Gospel · ${ref}`, `Del Evangelio de hoy · ${ref}`)
      : Q.src === "saint" ? X("For the saint of the day", "Por el santo del día")
      : Q.src === "season" && SEASON[Q.season] ? X(`For ${SEASON[Q.season][0]}`, `Para ${SEASON[Q.season][1]}`) : X("For any day", "Para cualquier día");
    return `<span class="eyebrow">${X("At the dinner table", "Para la mesa")}</span>
      <p class="fq${dinnerKids ? " kid" : ""}" aria-live="polite">${esc(text)}</p>
      <div class="fqfoot"><span class="fsrc">${esc(src)}</span><button class="ghost small fkidq" data-fam="kidq" aria-pressed="${dinnerKids}">${dinnerKids ? X("Show the grown-up version", "Ver la versión para grandes") : X("Tap for a kids version", "Toca para la versión de niños")}</button></div>`;
  }
  let lastQ = null;
  function todaySlot() { return on() ? `<section class="tcard fdinner" id="fdinner" aria-label="${esc(X("Dinner-table question", "Pregunta para la mesa"))}" hidden></section>` : ""; }
  async function mountToday(root) {
    const el = root?.querySelector?.("#fdinner"); if (!el) return;
    try {
      const dk = dayKey();
      if (lastQ?.dk !== dk) { dinnerKids = false; lastQ = { dk, Q: await question(dk) }; }
      if (!el.isConnected || !lastQ.Q?.q) return;
      el.innerHTML = dinnerHtml(lastQ.Q); el.hidden = false;
    } catch { /* no question today: the card stays hidden */ }
  }

  /* ---------- clicks and the add form ---------- */
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-fam]"); if (!b) return;
    const a = b.dataset.fam, pid = b.dataset.pid;
    if (a === "who") { e.preventDefault(); showPicker(); }
    else if (a === "pick") { e.preventDefault(); switchTo(pid, "switch"); }
    else if (a === "pass") { e.preventDefault(); const p = person(pid); if (!p) return; switchTo(pid, "pass"); setTimeout(() => handoff(p), 60); }
    else if (a === "tome") { G()?.closeSheet(); }
    else if (a === "start") { e.preventDefault(); editing = true; redrawMe("#famcard input[name=n]"); }
    else if (a === "cancel") { e.preventDefault(); editing = false; redrawMe(".famrow"); }
    else if (a === "del") { e.preventDefault(); if (confirmId === pid) remove(pid); else { confirmId = pid; redrawMe(`[data-fam=del][data-pid="${pid}"]`); } }
    else if (a === "clear") { e.preventDefault(); if (confirmId === "*") remove("*"); else { confirmId = "*"; redrawMe(".fclear"); } }
    else if (a === "kidq") {
      e.preventDefault(); dinnerKids = !dinnerKids;
      const el = document.getElementById("fdinner"); if (el && lastQ?.Q) { el.innerHTML = dinnerHtml(lastQ.Q); el.querySelector("[data-fam=kidq]")?.focus({ preventScroll: true }); }
      if (dinnerKids) count("family/dinner/kids");
    }
  });
  document.addEventListener("submit", (e) => { const f = e.target.closest?.("[data-famform]"); if (f) { e.preventDefault(); add(f); } });
  document.addEventListener("change", (e) => { if (e.target.matches?.("[data-famform] input[name=av]")) pickAv = e.target.value; });

  window.BPM_FAMILY = {
    on, key, chip, hub, result, meCard, todaySlot, mount: mountToday, active, activeId,
    people: () => fam().people.map((p) => ({ ...p })), resultOf,
    _question: question, _parseRef: parseRef, _reset: () => { FAM = null; lastQ = null; },
  };
})();
