/* Evening: the Evening Examen, "Tonight" on Today, and the Rosary companion.

   - The Evening Examen: five short steps after St. Ignatius (presence, gratitude, review, sorrow, hope for tomorrow),
     about three minutes, in pray.js's guided-prayer engine (DEV.examen asks for it here). Finishing it is recorded in
     "bpm.prayed" as "examen", like every devotion. The gratitude step has an optional one-line note:
     localStorage "bpm.gratitude" = { "YYYY-MM-DD": "text" }, kept on this device only (account.js DEVICE_ONLY).
   - Tonight: from 7 p.m. local time Today opens with a quiet evening card (the Examen, the Rosary, a prayer before
     sleep) and a dimmer, warmer page; a morning ritual already done steps back. Before 7 p.m. nothing changes.
   - The Rosary companion: people to pray for, "bpm.intentions" = { on, list: [names] } (device only), offered one per
     decade when "on"; Quiet mode ("bpm.rosaryMode" = "quiet" | "guided"): the mystery and a bead counter, the words
     folded away; and an evening reminder as a repeating calendar event (.ics), Today's own mechanism.

   PRIEST REVIEW: the Examen steps, the Examen intro and the "Tonight" lines below are original text, written for
   this app; they are flagged for a priest's review before they are treated as final. */
(() => {
  "use strict";
  const C = () => window.BPM;
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const L = (o) => window.I18N.L(o);
  const T = (k) => window.I18N.T(k);
  const count = (e) => { try { window.BPM_COUNT?.event(e); } catch { /* counting is optional */ } };
  const store = {
    get: (k, d) => (C()?.store ? C().store.get(k, d) : d),
    set: (k, v) => C()?.store?.set(k, v),
  };
  const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const prayed = () => { const a = store.get("bpm.prayed", {})?.[iso()]; return Array.isArray(a) ? a : []; };
  const EVENING_HOUR = 19;
  const isTonight = (d = new Date()) => d.getHours() >= EVENING_HOUR;
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    moon: '<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>',
    beads: '<circle cx="12" cy="5" r="1.6"/><circle cx="17" cy="7.5" r="1.6"/><circle cx="18.6" cy="12.6" r="1.6"/><circle cx="7" cy="7.5" r="1.6"/><circle cx="5.4" cy="12.6" r="1.6"/><path d="M12 15v6M9.8 17.6h4.4"/>',
    candle: '<path d="M12 3c1.6 2 2.6 3.4 2.6 5a2.6 2.6 0 0 1-5.2 0c0-1.6 1-3 2.6-5z"/><path d="M9 12.5h6v8.5H9z"/><path d="M6 21h12"/>',
    people: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"/><circle cx="16.5" cy="9" r="2.5"/><path d="M15.5 14.2c2.4-.3 4.4 1.3 5 4.3"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  };

  /* ---------- the Evening Examen ---------- */
  const examenTitle = () => X("Evening Examen", "Examen de la noche");
  const STEPS = [
    { title: { en: "Be still with God", es: "Quédate en calma con Dios" },
      body: { en: "Settle where you are and take a slow breath. God has been with you all day long, and he is here now, glad that you came.",
        es: "Quédate quieto donde estás y respira despacio. Dios ha estado contigo todo el día, y ahora está aquí, contento de que hayas venido." },
      say: { en: "Lord, here I am. Thank you for staying with me.", es: "Señor, aquí estoy. Gracias por quedarte conmigo." } },
    { title: { en: "Give thanks", es: "Da gracias" }, grat: true,
      body: { en: "Let one or two gifts of today come back to you: a face, a word, a meal, a small mercy. Rest on them for a moment, and thank him.",
        es: "Deja que vuelvan a ti uno o dos regalos de hoy: un rostro, una palabra, una comida, un pequeño gesto de bondad. Quédate un momento con ellos y dale gracias." },
      say: { en: "Thank you, Lord, for every good thing you gave me today.", es: "Gracias, Señor, por todo lo bueno que me diste hoy." } },
    { title: { en: "Look back on the day", es: "Repasa el día" },
      body: { en: "Ask the Holy Spirit for light. Then let the day pass before you, hour by hour. Where did you feel close to God? Where did you drift away? Simply notice, without hurry and without fear.",
        es: "Pídele luz al Espíritu Santo. Luego deja que el día pase ante ti, hora por hora. ¿Dónde te sentiste cerca de Dios? ¿Dónde te alejaste? Solo obsérvalo, sin prisa y sin miedo." },
      say: { en: "Come, Holy Spirit. Show me my day as you see it.", es: "Ven, Espíritu Santo. Muéstrame mi día como tú lo ves." } },
    { title: { en: "Ask for mercy", es: "Pide misericordia" },
      body: { en: "If something today was unloving, in what you did or failed to do, tell him simply. He is not surprised, and he does not stop loving you. If something serious weighs on you, bring it to Confession.",
        es: "Si hoy algo no fue de amor, por lo que hiciste o dejaste de hacer, díselo con sencillez. No le sorprende, y no deja de amarte. Si algo grave te pesa, llévalo a la Confesión." },
      say: { en: "Jesus, I am sorry. Heal what I have hurt, and help me begin again.", es: "Jesús, perdóname. Sana lo que he herido y ayúdame a empezar de nuevo." } },
    { title: { en: "Hope for tomorrow", es: "Esperanza para mañana" },
      body: { en: "Picture tomorrow for a moment. Where will you need his help? Choose one small thing to do with love, and place the whole day in his hands. Then rest.",
        es: "Imagina por un momento el día de mañana. ¿Dónde vas a necesitar su ayuda? Elige una cosa pequeña para hacer con amor y pon todo el día en sus manos. Después, descansa." },
      say: { en: "Into your hands, Lord, I place tomorrow. Keep me in your peace tonight.", es: "En tus manos, Señor, pongo el día de mañana. Guárdame en tu paz esta noche." } },
  ];
  // the gratitude note: one line, kept on this device
  const notes = () => { const o = store.get("bpm.gratitude", {}); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; };
  let counted = "";
  function saveNote(text) {
    const all = notes(), dk = iso(), t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (t) all[dk] = t; else delete all[dk];
    // the last 60 days are plenty for a glance back
    const keep = Object.keys(all).sort().slice(-60), out = {};
    for (const k of keep) out[k] = all[k];
    store.set("bpm.gratitude", out);
    if (t && counted !== dk) { counted = dk; count("examen/gratitude"); }
  }
  function gratHtml() {
    const all = notes(), dk = iso(), loc = window.I18N.locale();
    const past = Object.keys(all).filter((k) => k < dk).sort().reverse().slice(0, 5);
    return `<div class="gratbox"><label for="evgrat">${esc(X("One thing I'm grateful for today", "Algo por lo que hoy doy gracias"))} <span class="qmeta">${esc(X("(optional, kept only on this device)", "(opcional, se queda solo en este dispositivo)"))}</span></label>
      <input id="evgrat" type="text" maxlength="120" autocomplete="off" enterkeyhint="done" value="${esc(all[dk] || "")}" placeholder="${esc(X("A walk, a phone call, a quiet moment…", "Una caminata, una llamada, un rato de paz…"))}">
      <p class="qmeta gratsaved" aria-live="polite"></p>
      ${past.length ? `<details class="gratpast"><summary>${esc(X("Earlier thanks", "Gracias de otros días"))}</summary><ul>${past.map((k) => `<li><span class="qmeta">${esc(new Date(k + "T12:00").toLocaleDateString(loc, { weekday: "short", month: "short", day: "numeric" }))}</span> ${esc(all[k])}</li>`).join("")}</ul>
        <button class="ref" id="evgratclear">${esc(X("Forget my notes", "Borrar mis notas"))}</button></details>` : ""}</div>`;
  }
  function examen() {
    const n = STEPS.length;
    const steps = STEPS.map((s, i) => {
      const st = { title: s.title, body: s.body, say: s.say, bead: "large", eyebrow: X(`Step ${i + 1} of ${n}`, `Paso ${i + 1} de ${n}`) };
      // the note comes after the words of thanks, drawn fresh each time the step is shown
      if (s.grat) { delete st.say; Object.defineProperty(st, "html", { get: () => `<p class="say">${esc(L(s.say))}</p>${gratHtml()}`, enumerable: true }); }
      return st;
    });
    return { kind: "examen", nav: "pray", back: true, title: examenTitle(),
      intro: X("A gentle way to end the day, taught by St. Ignatius of Loyola: five short steps with God, about three minutes. Find a quiet corner, or simply close your eyes where you are.",
        "Una forma serena de terminar el día, enseñada por san Ignacio de Loyola: cinco pasos breves con Dios, unos tres minutos. Busca un rincón tranquilo, o simplemente cierra los ojos donde estés."),
      set: null, steps: () => [...steps, { step: "our-father" }] };
  }
  let noteT = 0;
  document.addEventListener("input", (e) => {
    if (e.target.id !== "evgrat") return;
    clearTimeout(noteT);
    const v = e.target.value, box = e.target.closest(".gratbox");
    noteT = setTimeout(() => { saveNote(v); const m = box && $(".gratsaved", box); if (m) m.textContent = v.trim() ? X("Saved on this device.", "Guardado en este dispositivo.") : ""; }, 350);
  });
  document.addEventListener("keydown", (e) => { if (e.target.id === "evgrat" && e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
  document.addEventListener("change", (e) => { if (e.target.id === "evgrat") { clearTimeout(noteT); saveNote(e.target.value); } });

  /* ---------- Tonight, on Today ---------- */
  function todayCard() {
    if (!isTonight()) return "";
    const p = prayed(), mode = getMode();
    const row = (href, attrs, icon, name, sub, done) => `<${href ? `a href="${href}"` : "button"} class="rowlink" ${attrs}><span class="ricon">${svg(ICON[icon])}</span><span><b>${esc(name)}</b><span class="s">${done ? `✓ ${esc(X("Prayed tonight", "Rezado esta noche"))}` : esc(sub)}</span></span><span class="chev" aria-hidden="true">›</span></${href ? "a" : "button"}>`;
    return `<section class="tcard evecard" aria-labelledby="evetitle">
      <div class="evehead"><span class="evemoon">${svg(ICON.moon)}</span><span><span class="eyebrow">${esc(X("Tonight", "Esta noche"))}</span><h2 id="evetitle">${esc(X("End the day with God", "Termina el día con Dios"))}</h2></span></div>
      ${row("#examen", `data-tonight="examen"`, "moon", examenTitle(), X("Look back on the day with him · about 3 min", "Repasa el día con él · unos 3 min"), p.includes("examen"))}
      ${row("#rosary", `data-tonight="rosary"`, "beads", X("The Rosary", "El Rosario"), mode === "quiet" ? X("Quiet: the mysteries and the beads", "En silencio: los misterios y las cuentas") : X("Prayer by prayer, or switch to Quiet", "Oración por oración, o en silencio"), p.includes("rosary") || p.includes("decade"))}
      ${row("", `data-prayer="evening-prayer" data-tonight="prayer"`, "candle", X("A prayer before sleep", "Una oración antes de dormir"), X("Keep me safe through this night", "Guárdame esta noche"), false)}
    </section>`;
  }
  document.addEventListener("click", (e) => { const t = e.target.closest("[data-tonight]"); if (t) count(`tonight/${t.dataset.tonight}`); });
  // the page itself: dimmer and warmer on Today after 7 p.m. (app.css scopes it to body.on-today)
  const paint = () => document.documentElement.classList.toggle("tonight", isTonight());
  paint();
  let tick = 0;
  function mount() {
    paint();
    clearTimeout(tick);
    // at 7 p.m. (or midnight, when the evening ends) Today redraws itself if it is open
    const now = new Date(), next = new Date(now);
    if (isTonight(now)) next.setHours(24, 0, 5, 0); else next.setHours(EVENING_HOUR, 0, 1, 0);
    tick = setTimeout(redraw, Math.max(1000, Math.min(next - now, 2 ** 31 - 1)));
  }
  function redraw() {
    paint();
    const el = document.getElementById("view-today");
    if (el && !el.hidden && !document.querySelector(".ritual") && !el.querySelector("details[open]")) window.BPM_TODAY?.renderToday(el);
    else mount();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    const el = document.getElementById("view-today"), shown = !!el?.querySelector(".today.tonight");
    if (el && !el.hidden && el.querySelector(".today") && shown !== isTonight()) redraw(); else paint();
  });

  /* ---------- the Rosary companion ---------- */
  const getMode = () => (store.get("bpm.rosaryMode", "guided") === "quiet" ? "quiet" : "guided");
  function setMode(m) {
    m = m === "quiet" ? "quiet" : "guided";
    if (m === getMode()) return;
    store.set("bpm.rosaryMode", m);
    count(`rosary/mode/${m}`);
  }
  const modeToggle = () => { const m = getMode(); return `<div class="rmodes" role="group" aria-label="${esc(X("How to pray", "Cómo rezar"))}">${[["guided", X("Guided", "Guiado")], ["quiet", X("Quiet", "En silencio")]].map(([id, label]) => `<button data-rmode="${id}" class="${m === id ? "on" : ""}" aria-pressed="${m === id}">${esc(label)}</button>`).join("")}<span class="rmhint">${esc(m === "quiet" ? X("The mystery and the beads; the words fold away.", "El misterio y las cuentas; las palabras se pliegan.") : X("Every prayer written out, one at a time.", "Cada oración escrita, una por una."))}</span></div>`; };

  const intentions = () => { const o = store.get("bpm.intentions", null); return { on: o?.on !== false, list: Array.isArray(o?.list) ? o.list.filter((x) => typeof x === "string" && x.trim()).slice(0, 15) : [] }; };
  const saveInt = (o) => store.set("bpm.intentions", { on: !!o.on, list: o.list.slice(0, 15) });
  const doy = (d = new Date()) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 864e5);
  // who this decade is offered for: decade n of the Rosary takes the nth name (moving on by five a day when there are
  // more than five, so everyone has their turn); the single decade takes one name a day, in turn
  function forDecade(n, name) {
    const { on, list } = intentions();
    if (!on || !list.length || !n) return null;
    if (name === "decade") return list[doy() % list.length];
    const rot = list.length > 5 ? (doy() * 5) % list.length : 0;
    return list[(n - 1 + rot) % list.length];
  }
  const forLine = (n, name) => { const who = forDecade(n, name); return who ? `<p class="fordec">${esc(X("This decade for", "Este misterio lo rezo por"))} <b>${esc(who)}</b></p>` : ""; };

  // Quiet mode: the mystery, the bead counter, the prayer's name; its words wait behind "Show the words"
  function quietCard(st, { name, P }) {
    if (!st) return "";
    if (st.step === "announce-mystery" && st.mys) {
      return `<div class="beadcard qcard"><span class="eyebrow">${st.of ? `${esc(st.of)} · ${esc(T("mystery"))} ${st.decadeNo}` : `${esc(T("decade"))} ${st.decadeNo} · ${esc(T("mystery"))}`}</span>
        <h2 class="qmys">${esc(L(st.mys))}</h2>${forLine(st.decadeNo, name)}${st.mys.fruit ? `<p class="qmeta">${esc(T("fruit"))}: ${esc(L(st.mys.fruit))}</p>` : ""}</div>`;
    }
    const p = st.step ? P(st.step) : null, title = p ? L(p).title : st.title ? L(st.title) : "";
    const eyebrow = st.mys ? (st.of ? L(st.mys) : `${T("decade")} ${st.decadeNo} · ${L(st.mys)}`) : st.intention ? L(st.intention) : "";
    const n = st.n || 1, i = st.i || 1;
    const counter = n > 1 ? `<div class="qcount" role="img" aria-label="${esc(`${i} ${T("of")} ${n}`)}">${Array.from({ length: n }, (_, k) => `<i class="${k < i ? "on" : ""}${k === i - 1 ? " now" : ""}"></i>`).join("")}</div><p class="qnum">${i}<span> / ${n}</span></p>` : "";
    const text = p ? L(p).text : st.text ? L(st.text) : null;
    return `<div class="beadcard qcard">${eyebrow ? `<span class="eyebrow">${esc(eyebrow)}</span>` : ""}${st.mys ? forLine(st.decadeNo, name) : ""}
      <h2>${esc(title)}</h2>${counter}
      ${text && text.length ? `<details class="qwords"><summary>${esc(X("Show the words", "Ver las palabras"))}</summary><div class="ptext">${text.map((x) => `<p>${esc(x)}</p>`).join("")}</div></details>` : ""}</div>`;
  }
  // in Quiet mode a tap anywhere on the card goes on, like a bead slipping through the fingers
  document.addEventListener("click", (e) => {
    const card = e.target.closest(".beads.quiet .qcard");
    if (!card || e.target.closest("button, a, summary, details, input")) return;
    document.getElementById("bnext")?.click();
  });

  // the tools under the Rosary's first screen: people to pray for, and an evening reminder
  const toolsOpen = { int: false, rem: false };
  // on the web a repeating calendar event (.ics); in the phone app a local notification every evening (id 800)
  const notifier = () => window.Capacitor?.Plugins?.LocalNotifications;
  const ROSARY_ID = 800;
  const canRemind = () => !!notifier() || (!window.claude?.use && !!window.BPM_TODAY?.downloadIcs);
  function intBody(name) {
    const { on, list } = intentions();
    return `<p class="qmeta">${esc(X("Names stay on this device only. Write them as you say them to God.", "Los nombres se quedan solo en este dispositivo. Escríbelos como se los dices a Dios."))}</p>
      ${list.length ? `<ul class="intlist">${list.map((n, i) => `<li><span>${esc(n)}</span><button class="intdel" data-intdel="${i}" aria-label="${esc(X(`Remove ${n}`, `Quitar a ${n}`))}">×</button></li>`).join("")}</ul>` : ""}
      ${list.length < 15 ? `<form class="intform" id="intform"><label for="intname" class="sr">${esc(X("A name or an intention", "Un nombre o una intención"))}</label><input id="intname" type="text" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="${esc(X("Grandma, a friend who is ill…", "Abuela, un amigo enfermo…"))}"><button class="ghost" type="submit">${esc(X("Add", "Agregar"))}</button></form>` : ""}
      <label class="intper"><input type="checkbox" id="intper"${on ? " checked" : ""}${list.length ? "" : " disabled"}> ${esc(name === "decade" ? X("Offer this decade for one of them, in turn", "Ofrecer este misterio por uno de ellos, por turno") : X("Offer one decade for each, in turn", "Ofrecer un misterio por cada uno, por turno"))}</label>`;
  }
  function remBody() {
    const st = store.get("bpm.rosaryRemind", {}) || {}, t = st.time || "20:00";
    if (notifier()) return `<p class="qmeta">${esc(X("A notification each evening, to pray the Rosary. Your phone keeps it; nothing is sent to us.", "Una notificación cada noche, para rezar el Rosario. La guarda tu teléfono; a nosotros no nos llega nada."))}</p>
      <div class="findform"><label for="rrtime">${esc(T("reminderTime"))}</label><input id="rrtime" type="time" value="${esc(t)}"><button class="ghost" id="rrset">${esc(st.on ? X("Change the time", "Cambiar la hora") : X("Remind me", "Recordármelo"))}</button>${st.on ? `<button class="ghost" id="rroff">${esc(X("Turn off", "Desactivar"))}</button>` : ""}</div>
      <p class="qmeta" id="rrmsg" aria-live="polite">${st.on ? esc(X(`Set for ${t} each evening.`, `Programado cada noche a las ${t}.`)) : ""}</p>`;
    return `<p class="qmeta">${esc(X("A calendar event each evening, to pray the Rosary. Your calendar keeps it; nothing is sent to us.", "Un evento en tu calendario cada noche, para rezar el Rosario. Lo guarda tu calendario; a nosotros no nos llega nada."))}</p>
      <div class="findform"><label for="rrtime">${esc(T("reminderTime"))}</label><input id="rrtime" type="time" value="${esc(t)}"><button class="ghost" id="rrset">${esc(T("addToCalendar"))}</button></div>
      <p class="qmeta" id="rrmsg" aria-live="polite"></p>`;
  }
  function rosaryTools(name) {
    const n = intentions().list.length;
    return `<div class="rtools" data-rtools="${esc(name)}">
      <details class="rtool" data-tool="int"${toolsOpen.int ? " open" : ""}><summary><span class="ricon">${svg(ICON.people)}</span><span>${esc(X("People I'm praying for", "Personas por las que rezo"))}<span class="rtn">${n ? ` · ${n}` : ""}</span></span></summary><div class="rtbody" id="intbody">${intBody(name)}</div></details>
      ${name === "rosary" && canRemind() ? `<details class="rtool" data-tool="rem"${toolsOpen.rem ? " open" : ""}><summary><span class="ricon">${svg(ICON.bell)}</span><span>${esc(X("Evening reminder", "Recordatorio por la noche"))}</span></summary><div class="rtbody">${remBody()}</div></details>` : ""}
    </div>`;
  }
  const redrawInt = (box) => {
    const name = box.dataset.rtools, b = $("#intbody", box);
    if (b) b.innerHTML = intBody(name);
    const n = intentions().list.length, c = $(".rtn", box);
    if (c) c.textContent = n ? ` · ${n}` : "";
  };
  document.addEventListener("toggle", (e) => { const d = e.target; if (d.classList?.contains("rtool")) toolsOpen[d.dataset.tool] = d.open; }, true);
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "intform") return;
    e.preventDefault();
    const box = e.target.closest("[data-rtools]"), inp = $("#intname", e.target), v = String(inp.value || "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!v) return inp.focus();
    const o = intentions();
    if (!o.list.some((x) => x.toLowerCase() === v.toLowerCase())) { o.list.push(v); if (o.list.length === 1) o.on = true; saveInt(o); count("rosary/intention/added"); }
    redrawInt(box);
    $("#intname", box)?.focus();
  });
  document.addEventListener("click", (e) => {
    const del = e.target.closest("[data-intdel]");
    if (del) {
      const box = del.closest("[data-rtools]"), o = intentions();
      o.list.splice(+del.dataset.intdel, 1); saveInt(o); redrawInt(box);
      return $("#intname", box)?.focus();
    }
    if (e.target.closest("#evgratclear")) {
      store.set("bpm.gratitude", {});
      const past = e.target.closest(".gratpast");
      if (past) past.outerHTML = `<p class="qmeta">${esc(X("Your earlier notes are gone from this device.", "Tus notas anteriores se borraron de este dispositivo."))}</p>`;
      return;
    }
    if (e.target.closest("#rroff")) {
      store.set("bpm.rosaryRemind", { ...store.get("bpm.rosaryRemind", {}), on: false });
      notifier()?.cancel({ notifications: [{ id: ROSARY_ID }] }).catch(() => {});
      const b = e.target.closest(".rtbody"); if (b) b.innerHTML = remBody();
      const m = $("#rrmsg"); if (m) m.textContent = X("The evening reminder is off.", "El recordatorio de la noche está desactivado.");
      return;
    }
    if (e.target.closest("#rrset") && notifier()) {
      const time = $("#rrtime")?.value || "20:00", b = e.target.closest(".rtbody"), LN = notifier(), [h, mi] = time.split(":").map(Number);
      (async () => {
        let msg;
        try {
          const p = await LN.requestPermissions(); if (p?.display && p.display !== "granted") throw new Error("denied");
          await LN.cancel({ notifications: [{ id: ROSARY_ID }] }).catch(() => {});
          await LN.schedule({ notifications: [{ id: ROSARY_ID, title: X("Time for the Rosary", "Hora del Rosario"), body: X("Five decades, or just one. We'll count the beads with you.", "Cinco misterios, o solo uno. Contamos las cuentas contigo."),
            schedule: { on: { hour: h || 0, minute: mi || 0 }, allowWhileIdle: true }, extra: { hash: "rosary" } }] });
          store.set("bpm.rosaryRemind", { time, on: true });
          count("rosary/reminder");
          msg = X(`Set for ${time} each evening.`, `Programado cada noche a las ${time}.`);
        } catch {
          store.set("bpm.rosaryRemind", { time, on: false });
          msg = X("Notifications are turned off for this app in your phone's settings.", "Las notificaciones están desactivadas para esta app en los ajustes de tu teléfono.");
        }
        if (b?.isConnected) b.innerHTML = remBody();
        const m = $("#rrmsg"); if (m) m.textContent = msg;
      })();
      return;
    }
    if (e.target.closest("#rrset")) {
      const time = $("#rrtime")?.value || "20:00";
      store.set("bpm.rosaryRemind", { time });
      window.BPM_TODAY.downloadIcs({ time, hash: "rosary", uid: "daily-catholic-rosary", file: "daily-catholic-rosary.ics",
        title: X("Time for the Rosary · The Daily Catholic", "Hora del Rosario · The Daily Catholic") });
      count("rosary/reminder");
      const m = $("#rrmsg"); if (m) m.textContent = X("A calendar file was created. Open it to add an evening reminder for the Rosary.", "Se creó un archivo de calendario. Ábrelo para agregar un recordatorio del Rosario por la noche.");
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id !== "intper") return;
    const o = intentions(); o.on = e.target.checked; saveInt(o);
    count(`rosary/per-decade/${o.on ? "on" : "off"}`);
  });

  window.BPM_EVENING = { isTonight, todayCard, mount, examen, examenTitle, mode: getMode, setMode, modeToggle, quietCard, forDecade, forLine, rosaryTools, EVENING_HOUR };
})();
