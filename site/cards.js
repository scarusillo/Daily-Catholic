/* Holy cards: every saint of the day you meet becomes a card in a small album on Me (#cards).
   A card is the day's saint as Today shows it (the day's saint, else the saint also remembered that date). Saints
   met are already kept by habit.js (bpm.habit → saints); the cards of feasts of the Lord, of Our Lady and the
   other great days, which are not "saints met", are kept here: "bpm.cards" = { v, met: { id: day met }, ann: { id: day } }
   (ann: the day the "New holy card" moment was shown, so it plays once). Both travel in the backup as bpm.* keys.
   Solemnities and the feasts of the Lord and of Our Lady are gold cards. Nothing here leaves the device. */
(() => {
  "use strict";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const L = (o) => window.I18N?.L ? window.I18N.L(o) : (o?.en || {});
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const H = () => window.BPM_HABIT, A = () => window.BPM_ART, S = () => window.BPM_SEASON;
  const count = (n) => window.BPM_COUNT?.event(n);
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const loc = () => window.I18N?.locale?.() || "en-US";
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const KEY = "bpm.cards", V = 1;
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const load = () => { const s = obj(ls.get(KEY, null)); return { ...s, v: Math.max(V, +s.v || 0), met: obj(s.met), ann: obj(s.ann) }; };
  const save = (st) => { ls.set(KEY, st); H()?.saved?.(); };

  /* ---------- data: the calendar, the saints, the paintings ---------- */
  let CAL = null, SAINTS = null, BYDATE = null, BYID = null, ART = null, RANK = null, PLACE = null, readyP = null;
  const get = (u) => (window.BPM?.getJSON ? window.BPM.getJSON(u) : fetch(u).then((r) => (r.ok ? r.json() : null))).catch(() => null);
  function ready() {
    return (readyP ??= Promise.all([get("data/calendar.json"), get("data/saints.json"), get("data/saints_by_date.json"), get("data/art.json"), A()?.ready?.(), S()?.ready?.()])
      .then(([c, s, b, a]) => {
        CAL = c || {}; SAINTS = s || {}; BYDATE = b || {}; ART = a || {};
        BYID = {}; for (const [md, e] of Object.entries(BYDATE)) if (e?.id) BYID[e.id] = { ...e, md };
        RANK = {}; PLACE = {};
        for (const [dk, row] of Object.entries(CAL)) for (const cel of row[4] || []) if (cel[3]) { RANK[cel[3]] ??= cel[2]; (PLACE[cel[3]] ??= []).push(dk); }
        backfill();
        return true;
      }));
  }
  const saintOf = (id) => SAINTS?.[id] || BYID?.[id] || null;
  const isSaint = (s) => !s.kind || s.kind === "saint" || s.kind === "mary";
  const isFeast = (id, s) => !!S()?.isFeastId?.(id, s?.kind);
  // kept as a saint met (habit.js) or as a card here
  const collectable = (id, s) => isSaint(s) && !isFeast(id, s);
  const gold = (id, s) => isFeast(id, s) || RANK?.[id] === "solemnity";
  // the card of a day: the saint Today shows that date
  function dayCard(dk) {
    const row = CAL?.[dk], cel = row?.[4] || [];
    const sotd = cel.filter((c) => c[3] && SAINTS[c[3]]).map((c) => ({ id: c[3], s: SAINTS[c[3]] }));
    const pick = sotd.find(({ s }) => isSaint(s)) || sotd[0];
    if (pick) return { ...pick, dk };
    const also = BYDATE?.[dk.slice(5)];
    return also?.id ? { id: also.id, s: also, dk, also: true } : null;
  }
  const habitSaints = () => { try { return obj(H()?._state?.().saints); } catch { return {}; } };
  // the day a card was met, or null
  const metOn = (id) => habitSaints()[id] || load().met[id] || null;

  /* Back-fill: a feast's card for each day Start today's saint step was taken before there were cards (the
     steps of the last two months are kept). Saints met before are cards already: they are the habit's saints. */
  function backfill() {
    let st = null;
    try { st = H()?._state?.(); } catch { return; }
    if (!st) return;
    const mine = load();
    let changed = false;
    for (const [dk, r] of Object.entries(obj(st.ritual))) {
      if (obj(r).steps?.witness !== "done") continue;
      const c = dayCard(dk);
      if (!c || collectable(c.id, c.s) || mine.met[c.id]) continue;
      mine.met[c.id] = dk; mine.ann[c.id] = dk; changed = true;
    }
    if (changed) save(mine);
  }
  // a card of a day that is not a saint to collect (a feast): kept here; returns true the first time
  function keep(id, dk) {
    const st = load();
    if (st.met[id]) return false;
    st.met[id] = dk; save(st);
    return true;
  }

  /* ---------- names, dates and the line on a card ---------- */
  const cap = (t) => (t ? t[0].toLocaleUpperCase(loc()) + t.slice(1) : "");
  function nameOf(id, s) {
    const t = L(s).title || s.name || "";
    if (s.kind && s.kind !== "saint") return (window.I18N?.lang === "es" ? t : s.name || t).replace(/\s*\[[^\]]*\]\s*/g, " ").trim();
    return window.I18N?.lang === "es" ? t.split(",")[0] : s.name || t.split(",")[0];
  }
  function lineOf(id, s) {
    const p = L(s).patron || s.patron;
    if (p) return cap(p);
    const t = L(s).title || "", i = t.indexOf(",");
    if (i > 0 && (!s.kind || s.kind === "saint")) return cap(t.slice(i + 1).trim());
    return s.years || (gold(id, s) ? X("A solemn feast", "Una gran fiesta") : "");
  }
  const dateOf = (dk, o = { month: "long", day: "numeric" }) => new Date(dk + "T12:00").toLocaleDateString(loc(), o);
  // where a card belongs in this year's album: the day it is that date's card, else its own day in the calendar
  function placeOf(id, y, cards) {
    for (const c of cards) if (c.id === id) return c.dk;
    const p = (PLACE?.[id] || []).find((dk) => dk.startsWith(`${y}-`));
    if (p) return p;
    if (BYID?.[id]) return `${y}-${BYID[id].md}`;
    // kept on a Sunday this year (a memorial gives way): its own date all the same
    const any = PLACE?.[id]?.[0];
    return any && any.slice(5) !== "02-29" ? `${y}-${any.slice(5)}` : null;
  }
  const artOf = (id) => A()?.portrait?.(id) || (ART?.feasts?.[id] && A()?.item?.(ART.feasts[id])) || null;

  /* ---------- the emblem when there is no painting: the saint's attribute, drawn in one line ---------- */
  const PATHS = {
    palm: "M24 58C27 44 31 30 42 8M26 50c-6-2-10-6-12-11M28 43c-6-2-10-7-11-13M30 36c-6-3-9-8-9-14M33 29c-5-3-7-8-7-14M36 22c-4-3-6-8-5-13M28 47c6 0 11-3 14-8M30 40c6-1 11-5 13-11M33 33c5-1 9-5 11-11M36 26c4-1 7-5 9-10",
    keys: "M18 48L40 14M46 48L24 14M14 52a5 5 0 1 0 8-6a5 5 0 1 0-8 6M50 52a5 5 0 1 1-8-6a5 5 0 1 1 8 6M36 20l5 3M33 25l5 3M28 20l-5 3M31 25l-5 3",
    mitre: "M20 52V28C24 20 28 14 32 8C36 14 40 20 44 28V52ZM20 44H44M32 14V40M26 26H38M24 52v8M40 52v8",
    book: "M8 46c8-4 16-4 24 1c8-5 16-5 24-1V20c-8-4-16-4-24 1c-8-5-16-5-24-1ZM32 21v26M14 27c4-1 8-1 12 1M14 33c4-1 8-1 12 1M38 28c4-2 8-2 12-1M38 34c4-2 8-2 12-1",
    lily: "M32 60V30M32 30C25 25 25 14 32 7C39 14 39 25 32 30M32 32C24 34 16 30 16 20C22 21 28 25 32 32M32 32C40 34 48 30 48 20C42 21 36 25 32 32M32 50c-6 0-11-4-12-10M32 44c5 0 9-3 10-8",
    crozier: "M30 60V24C30 12 46 10 46 20C46 28 37 29 36 22M26 40h8M30 24c0-2 1-4 2-5",
    crown: "M14 46L18 20L26 33L32 16L38 33L46 20L50 46ZM14 52H50M32 10v2M18 16v1M46 16v1",
    chalice: "M20 22H44C44 36 39 41 32 41C25 41 20 36 20 22ZM32 41V52M22 58C24 53 28 52 32 52C36 52 40 53 42 58ZM32 6a6 6 0 1 0 0.1 0M32 8v8M28 12h8",
    scroll: "M20 10h26a4 4 0 0 1 0 8h-2v32a4 4 0 0 1-4 4H14a4 4 0 0 1 0-8h2V14a4 4 0 0 1 4-4ZM18 54a4 4 0 0 0 4-4V46M24 22h14M24 28h14M24 34h10",
    cross: "M32 10V56M20 24H44M32 4v-1M14 14l-3-3M50 14l3-3M10 30H6M54 30h4",
    star: "M32 6L36 26L56 30L36 34L32 56L28 34L8 30L28 26ZM32 18l3 9l9 3l-9 3l-3 9l-3-9l-9-3l9-3Z",
    mary: "M18 50V24L32 40L46 24V50M22 18L24 10L28 15L32 8L36 15L40 10L42 18ZM12 30v.5M52 30v.5M14 42v.5M50 42v.5",
  };
  function attr(id, s) {
    if (id === "nativity" || id === "nativity_vigil" || /epiphany/.test(id)) return "star";
    if (s.kind === "mary") return "mary";
    if (s.kind === "lord" || s.kind === "other") return "cross";
    const t = (s.en?.title || s.name || "").toLowerCase(), role = t.slice(t.indexOf(",") + 1);
    if (/\bpope/.test(role)) return "keys";
    if (/martyr/.test(role)) return "palm";
    if (/doctor/.test(role)) return "book";
    if (/bishop/.test(role)) return "mitre";
    if (/virgin|abbess/.test(role)) return "lily";
    if (/abbot|monk|hermit/.test(role)) return "crozier";
    if (/king|queen|empress/.test(role)) return "crown";
    if (/apostle|evangelist/.test(role)) return "book";
    if (/priest|deacon/.test(role)) return "chalice";
    if (/prophet/.test(role)) return "scroll";
    if (/religious/.test(role)) return "cross";
    return null;
  }
  const initial = (n) => String(n || "?").replace(/^(Saints?|Sts?\.?|San(ta|to)?|Santos|Blessed|Beato|Our Lady of|Nuestra Señora de|The|La|El)\s+/i, "").trim()[0] || "✦";
  const tone = (id, s) => (s.kind === "mary" ? "blue" : /martyr/i.test(s.en?.title || "") ? "red" : "gold");
  function emblem(id, s, o = {}) {
    const a = attr(id, s), col = o.color || "currentColor";
    const body = a ? `<path d="${PATHS[a]}" fill="none" stroke="${col}" stroke-width="${o.w || 2.2}" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<text x="32" y="44" text-anchor="middle" font-family="Alegreya SC, Alegreya, Georgia, serif" font-weight="700" font-size="34" fill="${col}">${esc(initial(nameOf(id, s)))}</text>`;
    return `<svg class="hc-emb" viewBox="0 0 64 64" aria-hidden="true"${o.size ? ` width="${o.size}" height="${o.size}" xmlns="http://www.w3.org/2000/svg"` : ""}>${body}</svg>`;
  }
  const SIL = `<svg class="hc-sil" viewBox="0 0 64 80" aria-hidden="true"><circle cx="32" cy="22" r="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.5 3"/><circle cx="32" cy="24" r="7.5" fill="currentColor"/><path d="M14 74C16 50 23 38 32 38S48 50 50 74Z" fill="currentColor"/></svg>`;

  /* ---------- a card in HTML ---------- */
  function cardHtml(c, o = {}) {
    const { id, s } = c, a = artOf(id), g = gold(id, s), name = nameOf(id, s), line = lineOf(id, s), dk = c.dk || c.place;
    const label = `${name}${dk ? `, ${dateOf(dk)}` : ""}${g ? `. ${X("Feast card", "Estampa de fiesta")}` : ""}`;
    const win = a ? `<img src="${esc(a.src)}" alt="" loading="lazy" decoding="async"${a.pos ? ` style="object-position:${esc(a.pos)}"` : ""}>` : emblem(id, s);
    const tag = o.tag || "button";
    return `<${tag} class="hcard${g ? " gold" : ""}${o.cls ? ` ${o.cls}` : ""}"${tag === "button" ? ` type="button" data-saintsheet="${esc(id)}" data-hcard="${esc(id)}"` : ""} aria-label="${esc(label)}"${o.style ? ` style="${o.style}"` : ""}>
      <span class="hc-paper">${g ? `<i class="hc-star" aria-hidden="true">✦</i>` : ""}<span class="hc-win hc-${a ? "art" : tone(id, s)}">${win}</span>
      <span class="hc-name">${esc(name)}</span>${o.mini ? "" : `${dk ? `<span class="hc-date">${esc(dateOf(dk))}</span>` : ""}${line ? `<span class="hc-line">${esc(line)}</span>` : ""}`}</span></${tag}>`;
  }

  /* ---------- the collection ---------- */
  function all() {
    const out = [], seen = new Set();
    const add = (id, dk) => { const s = saintOf(id); if (!s || seen.has(id)) return; seen.add(id); out.push({ id, s, met: dk }); };
    for (const [id, dk] of Object.entries(habitSaints())) add(id, dk);
    for (const [id, dk] of Object.entries(load().met)) add(id, dk);
    return out.sort((a, b) => String(b.met).localeCompare(String(a.met)));
  }
  const nCards = (n) => X(n === 1 ? "1 holy card" : `${n} holy cards`, n === 1 ? "1 estampa" : `${n} estampas`);

  /* ---------- on Me: the counter, the latest cards fanned out, and the way into the album ---------- */
  function meSection() {
    const inner = () => {
      const list = all(), n = list.length, golds = list.filter((c) => gold(c.id, c.s)).length, fan = list.slice(0, 5);
      const fanHtml = fan.length ? fan.map((c, i) => cardHtml(c, { mini: true, cls: "fan", style: `--i:${i};--n:${fan.length}` })).join("")
        : [0, 1, 2].map((i) => `<span class="hcard ghostcard fan" style="--i:${i};--n:3" aria-hidden="true"><span class="hc-paper"><span class="hc-win hc-gold">${SIL}</span></span></span>`).join("");
      return `<div class="hcme-top"><h2>${X("Holy cards", "Estampas")}</h2>${n ? `<p class="hcme-n"><b>${n}</b> ${esc(X(n === 1 ? "holy card" : "holy cards", n === 1 ? "estampa" : "estampas"))}${golds ? ` <span class="hcme-g">· ${esc(X(`${golds} gold`, `${golds} ${golds === 1 ? "dorada" : "doradas"}`))}</span>` : ""}</p>` : ""}</div>
        <div class="hcfan${fan.length ? "" : " empty"}">${fanHtml}</div>
        ${n ? "" : `<p class="empty">${esc(X("Each saint you meet in Start today becomes a holy card here.", "Cada santo que conoces en «Empezar hoy» se vuelve una estampa aquí."))}</p>`}
        <a class="qnext hcme-go" href="#cards">${esc(X("Open my album", "Abrir mi álbum"))} ›</a>`;
    };
    if (!readyP || !CAL) {
      ready().then(() => { const el = document.getElementById("hcme"); if (el) el.innerHTML = inner(); });
      return `<section class="tcard hcme" id="hcme"><div class="hcme-top"><h2>${X("Holy cards", "Estampas")}</h2></div><div class="hcfan empty"></div></section>`;
    }
    return `<section class="tcard hcme" id="hcme">${inner()}</section>`;
  }

  /* ---------- the album: one month at a time, this year's days, met cards and the ones still to come ---------- */
  let month = null;
  async function render(root) {
    if (!root.querySelector(".hcalbum")) root.innerHTML = `<div class="hcalbum"><div class="skel"><i class="tall"></i><i></i></div></div>`;
    await ready();
    count("holycards/opened");
    draw(root);
  }
  function draw(root) {
    const now = new Date(), today = dayKey(now), y = now.getFullYear();
    if (month == null) month = now.getMonth();
    const days = [];
    for (let d = new Date(y, 0, 1, 12); d.getFullYear() === y; d.setDate(d.getDate() + 1)) { const dk = dayKey(d), c = dayCard(dk); if (c) days.push(c); }
    const list = all(), metIds = new Set(list.map((c) => c.id));
    const byMonth = Array.from({ length: 12 }, () => ({ met: [], open: [], n: 0, total: 0 }));
    for (const c of days) { const m = +c.dk.slice(5, 7) - 1; byMonth[m].total++; if (metIds.has(c.id)) byMonth[m].n++; else byMonth[m].open.push(c); }
    for (const c of list) { const p = placeOf(c.id, y, days); const m = p ? +p.slice(5, 7) - 1 : +String(c.met).slice(5, 7) - 1; if (byMonth[m]) byMonth[m].met.push({ ...c, place: p || c.met }); }
    for (const b of byMonth) {
      b.met.sort((a, c) => a.place.localeCompare(c.place));
      // a day already holding a met card shows that card, not also a silhouette
      const held = new Set(b.met.map((c) => c.place));
      const before = b.open.length; b.open = b.open.filter((c) => !held.has(c.dk)); b.n += before - b.open.length;
    }
    const golds = list.filter((c) => gold(c.id, c.s)).length;
    const mName = (m, o = { month: "short" }) => new Date(y, m, 1, 12).toLocaleDateString(loc(), o).replace(".", "");
    const tabs = byMonth.map((b, m) => `<button type="button" class="hcm${m === month ? " on" : ""}${m === now.getMonth() ? " now" : ""}" data-hcmonth="${m}" aria-pressed="${m === month}" aria-label="${esc(`${mName(m, { month: "long" })}: ${b.met.length}`)}"><span>${esc(cap(mName(m)))}</span><b>${b.met.length || "·"}</b></button>`).join("");
    const sections = byMonth.map((b, m) => {
      const sil = b.open.map((c) => {
        const g = gold(c.id, c.s), later = c.dk > today, isToday = c.dk === today, d = +c.dk.slice(8);
        const lab = isToday ? X("Today: meet this saint in Start today", "Hoy: conoce a este santo en «Empezar hoy»") : later ? X(`${dateOf(c.dk)}: still to come`, `${dateOf(c.dk)}: aún por venir`) : X(`${dateOf(c.dk)}: not met yet`, `${dateOf(c.dk)}: aún sin conocer`);
        return isToday ? `<a class="hcsil tday${g ? " gold" : ""}" href="#today" aria-label="${esc(lab)}"><span class="hc-win">${SIL}</span><b>${esc(X("Today", "Hoy"))}</b></a>`
          : `<span class="hcsil${g ? " gold" : ""}${later ? " later" : ""}" role="img" aria-label="${esc(lab)}"><span class="hc-win">${SIL}</span><b>${d}</b></span>`;
      }).join("");
      return `<section class="hcmonth" data-month="${m + 1}"${m === month ? "" : " hidden"} aria-label="${esc(cap(mName(m, { month: "long", year: "numeric" })))}">
        <div class="hcmhead"><h2>${esc(cap(mName(m, { month: "long", year: "numeric" })))}</h2><span class="qmeta">${esc(X(`${b.n} of ${b.total} days`, `${b.n} de ${b.total} días`))}</span></div>
        ${b.met.length ? `<div class="hcgrid">${b.met.map((c) => cardHtml({ ...c, dk: c.place })).join("")}</div>`
          : `<p class="empty">${esc(m > now.getMonth() ? X("These cards are still to come.", "Estas estampas aún están por venir.") : m === now.getMonth() ? X("Meet today's saint in Start today and your first card of the month appears here.", "Conoce al santo de hoy en «Empezar hoy» y tu primera estampa del mes aparecerá aquí.") : X("No cards from this month yet. There is no rush: the saints wait for you.", "Aún no hay estampas de este mes. No hay prisa: los santos te esperan."))}</p>`}
        ${sil ? `<h3 class="hcsub">${esc(m < now.getMonth() ? X("Not met yet", "Aún sin conocer") : X("Still to meet", "Por conocer"))}</h3><div class="hcsils">${sil}</div>` : ""}
      </section>`;
    }).join("");
    root.innerHTML = `<div class="hcalbum">
      <header class="hchead"><span class="eyebrow">${esc(X("Your album", "Tu álbum"))} · ${y}</span><h1>${X("Holy cards", "Estampas")}</h1>
        <p class="lede">${esc(X("Every saint you meet in Start today becomes a holy card. The great feasts give gold ones. Tap a card to read the story again.", "Cada santo que conoces en «Empezar hoy» se vuelve una estampa. Las grandes fiestas dan estampas doradas. Toca una para volver a leer su historia."))}</p>
        <p class="hccount"><b>${list.length}</b> ${esc(X(list.length === 1 ? "holy card" : "holy cards", list.length === 1 ? "estampa" : "estampas"))}${golds ? ` <span>· ${esc(X(`${golds} gold`, `${golds} ${golds === 1 ? "dorada" : "doradas"}`))}</span>` : ""}</p></header>
      <nav class="hcmonths" aria-label="${esc(X("Months", "Meses"))}">${tabs}</nav>
      ${sections}
      <p class="gfoot">${esc(X("Your cards live only on this device and are part of your backup on Me.", "Tus estampas viven solo en este dispositivo y forman parte de tu copia en Perfil."))}</p>
    </div>`;
    root.querySelectorAll("[data-hcmonth]").forEach((b) => b.addEventListener("click", () => {
      month = +b.dataset.hcmonth;
      root.querySelectorAll("[data-hcmonth]").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
      root.querySelectorAll(".hcmonth").forEach((s) => { s.hidden = +s.dataset.month !== month + 1; });
    }));
  }

  /* ---------- "New holy card": a small moment in Start today's saint step ---------- */
  const still = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  async function witness(box, saint, dk) {
    if (!box || !saint?.id) return;
    await ready();
    if (!box.isConnected) return;
    const { id } = saint, s = saintOf(id) || saint.s;
    if (!s) return;
    if (!collectable(id, s)) keep(id, dk);
    const on = metOn(id);
    if (!on) return;
    const st = load(), first = !st.ann[id];
    const isNew = on === dk;
    if (first) { st.ann[id] = dk; save(st); if (isNew) { count("holycards/new"); if (gold(id, s)) count("holycards/new/gold"); } }
    const n = all().length, g = gold(id, s);
    const el = document.createElement("div");
    el.className = `hcnew${g ? " gold" : ""}${first && isNew && !still() ? " play" : ""}`;
    el.setAttribute("role", "status");
    el.innerHTML = `${cardHtml({ id, s, dk }, { mini: true, tag: "span", cls: "tiny" })}<span class="hcnew-t"><b>${esc(isNew ? (g ? X("New gold holy card", "Nueva estampa dorada") : X("New holy card", "Nueva estampa")) : X("In your holy cards", "Ya está en tus estampas"))}</b><span>${esc(nCards(n))} · ${esc(X("on Me", "en Perfil"))}</span></span>`;
    box.querySelector(".hcnew")?.remove();
    const h2 = box.querySelector("h2"), at = h2?.nextElementSibling?.classList?.contains("qmeta") ? h2.nextElementSibling : h2;
    if (at) at.after(el); else box.prepend(el);
  }

  /* ---------- the saint sheet: a feast's card is kept when it is opened on its day; met cards can be shared ---------- */
  async function sheet(id) {
    await ready();
    const s = saintOf(id), body = document.getElementById("pbody");
    if (!s || !body) return;
    const today = dayKey(), c = dayCard(today);
    if (c?.id === id && !collectable(id, s) && keep(id, today)) count("holycards/new");
    const sh = body.querySelector(".sheet");
    if (!sh || sh.querySelector(".hcshare") || !metOn(id)) return;
    const row = document.createElement("div");
    row.className = "hcshare";
    row.innerHTML = `${cardHtml({ id, s }, { mini: true, tag: "span", cls: "tiny" })}<span><b>${esc(X("In your holy cards", "En tus estampas"))}</b><span class="qmeta">${esc(gold(id, s) ? X("A gold feast card", "Una estampa dorada de fiesta") : X(`Met ${dateOf(metOn(id), { month: "long", day: "numeric", year: "numeric" })}`, `Conocido el ${dateOf(metOn(id), { day: "numeric", month: "long", year: "numeric" })}`))}</span></span>
      <button type="button" class="ghost" data-hcshare="${esc(id)}">${esc(X("Share card", "Compartir"))}</button>`;
    const h = sh.querySelector("h2");
    if (h) h.after(row); else sh.prepend(row);
  }

  /* ---------- share one card as a picture (BPM_SHARE's preview: Story 9:16 or a square post) ---------- */
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
  function archPath(g, x, y, w, h) { const r = w / 2; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + r); g.arc(x + r, y + r, r, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); }
  function wrapFit(g, text, font, size, min, max, lines) {
    for (let sz = size; sz >= min; sz -= 2) {
      g.font = font(sz);
      const words = String(text).split(/\s+/), out = []; let line = "";
      for (const w of words) { const t = line ? `${line} ${w}` : w; if (!line || g.measureText(t).width <= max) line = t; else { out.push(line); line = w; } }
      if (line) out.push(line);
      if (out.length <= lines && out.every((l) => g.measureText(l).width <= max)) return { sz, out };
    }
    g.font = font(min);
    const words = String(text).split(/\s+/), out = []; let line = "";
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (!line || g.measureText(t).width <= max) line = t; else { out.push(line); line = w; } }
    if (line) out.push(line);
    if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/[\s,;:.]*\S*$/, "") + "…"; }
    return { sz: min, out };
  }
  const img = (src) => new Promise((res) => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  async function drawCard(id, fmt) {
    await ready();
    const s = saintOf(id); if (!s) return null;
    try { await document.fonts.ready; await Promise.all([`700 80px "Alegreya SC"`, `400 40px "Alegreya"`, `italic 400 40px "Alegreya"`, `500 40px "Alegreya Sans"`, `700 40px "Alegreya Sans"`].map((f) => document.fonts.load(f))); } catch { /* fallback serif */ }
    const P = window.BPM_SHARE?.palette?.("white") || { bg: "#f5efe3", surface: "#fffdf8", ink: "#1f1b16", muted: "#5d5546", gold: "#8a6212", goldb: "#c99a2e", line: "#d9cdb5", mode: "light" };
    const dark = P.mode === "dark", sq = fmt === "square", W = 1080, H = sq ? 1080 : 1920, g0 = gold(id, s);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, P.bg); bg.addColorStop(1, dark ? "#0d0e12" : "#ece3d0"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // the card
    // the card is measured from its window (a painting's portrait shape) and the words under it
    const q = L(s).quote, bw = g0 ? 16 : 3, pad = bw + 46, cw = sq ? 560 : 760, ww = cw - 2 * pad, wh = Math.round(ww * (sq ? 1.08 : 1.16));
    const ch = 2 * pad + wh + (sq ? 200 : 290), cx = (W - cw) / 2, cy = sq ? Math.round((H - 110 - ch) / 2) : q ? 250 : Math.round((H - ch) / 2 - 40);
    g.save(); g.shadowColor = dark ? "rgba(0,0,0,.55)" : "rgba(60,40,10,.22)"; g.shadowBlur = 50; g.shadowOffsetY = 18;
    rrect(g, cx, cy, cw, ch, 26); g.fillStyle = dark ? "#1f2029" : "#fffaf0"; g.fill(); g.restore();
    if (g0) {
      const foil = g.createLinearGradient(cx, cy, cx + cw, cy + ch);
      [["#a8781f", 0], ["#f6e3a1", 0.25], ["#c99a2e", 0.5], ["#fff2c4", 0.72], ["#a8781f", 1]].forEach(([c, t]) => foil.addColorStop(t, c));
      g.lineWidth = bw; g.strokeStyle = foil; rrect(g, cx + bw / 2, cy + bw / 2, cw - bw, ch - bw, 22); g.stroke();
    } else { g.lineWidth = 3; g.strokeStyle = P.line; rrect(g, cx, cy, cw, ch, 26); g.stroke(); }
    g.lineWidth = 2; g.strokeStyle = P.goldb; g.globalAlpha = 0.7; rrect(g, cx + bw + 14, cy + bw + 14, cw - 2 * (bw + 14), ch - 2 * (bw + 14), 14); g.stroke(); g.globalAlpha = 1;
    // the window: the painting, or the emblem on a soft glow
    const wx = cx + pad, wy = cy + pad;
    const a = artOf(id), im = a ? await img(new URL(a.src, location.href).href) : null;
    g.save(); archPath(g, wx, wy, ww, wh); g.clip();
    if (im) {
      const [px, py] = String(a.pos || "50% 25%").split(/\s+/).map((v) => parseFloat(v) / 100);
      const k = Math.max(ww / im.naturalWidth, wh / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
      g.drawImage(im, wx + (ww - dw) * (isNaN(px) ? 0.5 : px), wy + (wh - dh) * (isNaN(py) ? 0.25 : py), dw, dh);
    } else {
      const t = tone(id, s), base = { blue: dark ? "#24335f" : "#dfe6f6", red: dark ? "#4a2224" : "#f4dcd6", gold: dark ? "#3a321f" : "#f6ead0" }[t];
      const rg = g.createRadialGradient(wx + ww / 2, wy + wh * 0.45, 10, wx + ww / 2, wy + wh * 0.45, wh * 0.75);
      rg.addColorStop(0, dark ? "#4a4330" : "#fffaf0"); rg.addColorStop(1, base); g.fillStyle = rg; g.fillRect(wx, wy, ww, wh);
      const e = await img("data:image/svg+xml;charset=utf-8," + encodeURIComponent(emblem(id, s, { color: P.gold, size: 64, w: 2 })));
      const es = ww * 0.62; if (e) g.drawImage(e, wx + (ww - es) / 2, wy + (wh - es) / 2 + wh * 0.04, es, es);
    }
    g.restore();
    archPath(g, wx, wy, ww, wh); g.lineWidth = 3; g.strokeStyle = g0 ? "#c99a2e" : P.goldb; g.stroke();
    // the words
    g.textAlign = "center"; const mid = W / 2, maxW = cw - 2 * pad + 10;
    let y = wy + wh + (sq ? 52 : 74);
    const nm = wrapFit(g, nameOf(id, s), (z) => `700 ${z}px "Alegreya SC", "Alegreya", Georgia, serif`, sq ? 50 : 70, 30, maxW, 2);
    g.fillStyle = P.ink; nm.out.forEach((l, i) => { g.font = `700 ${nm.sz}px "Alegreya SC", "Alegreya", Georgia, serif`; g.fillText(l, mid, y + i * nm.sz * 1.08); });
    y += (nm.out.length - 1) * nm.sz * 1.08 + (sq ? 42 : 60);
    const place = placeOf(id, new Date().getFullYear(), []) || metOn(id);
    if (place) { g.font = `700 ${sq ? 24 : 32}px "Alegreya Sans", sans-serif`; try { g.letterSpacing = "3px"; } catch { /* older */ } g.fillStyle = P.gold; g.fillText(dateOf(place).toLocaleUpperCase(loc()), mid, y); try { g.letterSpacing = "0px"; } catch { /* older */ } y += sq ? 40 : 56; }
    const line = lineOf(id, s);
    if (line) { const ln = wrapFit(g, line, (z) => `italic 400 ${z}px "Alegreya", Georgia, serif`, sq ? 28 : 38, 22, maxW, 2); g.fillStyle = P.muted; ln.out.forEach((l, i) => { g.font = `italic 400 ${ln.sz}px "Alegreya", Georgia, serif`; g.fillText(l, mid, y + i * ln.sz * 1.2); }); }
    if (g0) { g.fillStyle = "#c99a2e"; g.font = `400 ${sq ? 30 : 40}px Georgia, serif`; g.fillText("✦", mid, cy + bw + (sq ? 40 : 52)); }
    // above and below the card
    if (!sq) {
      g.font = `700 34px "Alegreya Sans", sans-serif`; try { g.letterSpacing = "5px"; } catch { /* older */ } g.fillStyle = P.gold;
      g.fillText((g0 ? X("My gold holy card", "Mi estampa dorada") : X("My holy card", "Mi estampa")).toLocaleUpperCase(loc()), mid, cy - 70); try { g.letterSpacing = "0px"; } catch { /* older */ }
      if (q) { const qt = wrapFit(g, `“${q}”`, (z) => `italic 400 ${z}px "Alegreya", Georgia, serif`, 40, 28, W - 200, 3); g.fillStyle = P.ink; qt.out.forEach((l, i) => { g.font = `italic 400 ${qt.sz}px "Alegreya", Georgia, serif`; g.fillText(l, mid, cy + ch + 110 + i * qt.sz * 1.3); }); }
    }
    const host = (window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/").replace(/^https?:\/\//, "").replace(/\/$/, "");
    g.font = `700 ${sq ? 34 : 46}px "Alegreya SC", "Alegreya", Georgia, serif`; g.fillStyle = P.gold; g.fillText("The Daily Catholic", mid, H - (sq ? 60 : 150));
    g.font = `500 ${sq ? 24 : 32}px "Alegreya Sans", sans-serif`; g.fillStyle = P.muted; g.fillText(host, mid, H - (sq ? 26 : 104));
    return new Promise((res) => { try { cv.toBlob(res, "image/png"); } catch { res(null); } });
  }
  function share(id) {
    const s = saintOf(id), SH = window.BPM_SHARE;
    if (!s || !SH?.preview) return;
    count("holycards/share");
    SH.preview((fmt) => drawCard(id, fmt), { title: X("Share this holy card", "Compartir esta estampa"), name: "daily-catholic-holycard", label: X(`Holy card: ${nameOf(id, s)}`, `Estampa: ${nameOf(id, s)}`) });
  }
  document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-hcshare]"); if (b) { e.preventDefault(); share(b.dataset.hcshare); } });

  window.BPM_CARDS = { ready, meSection, render, witness, sheet, share, all, dayCard, _draw: drawCard, _emblem: emblem };
})();
