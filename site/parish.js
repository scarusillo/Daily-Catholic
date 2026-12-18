/* Parish life: Music at Mass, Sacraments (what you'll need), Find a Mass (churches near you). */
(() => {
  "use strict";
  const C = () => window.BPM;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PUBLIC_SITE = window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/";
  const inClaude = () => !!window.claude?.use;
  const ES = () => window.I18N?.lang === "es";
  const X = (en, es) => (ES() ? es : en);

  /* =====================================================================
     MUSIC
     ===================================================================== */
  let MUSIC_EN = null, MUSIC_ES = null, MUSIC = null;
  // Spanish overlay: names/descriptions from music_es.json, titles unchanged
  function localMusic() {
    if (!ES() || !MUSIC_ES) return MUSIC_EN;
    const o = MUSIC_ES;
    return {
      parts: MUSIC_EN.parts.map((p) => ({ ...p, ...(o.parts?.[p.id] || {}) })),
      seasons: MUSIC_EN.seasons.map((x) => ({ ...x, ...(o.seasons?.[x.id] || {}) })),
      songs: MUSIC_EN.songs.map((x) => ({ ...x, about: o.songs?.[x.id]?.about || x.about })),
    };
  }
  async function renderMusic(root, songId) {
    const ctx = C();
    root.innerHTML = `<div class="skel" aria-busy="true"><i class="tall"></i><i></i><i></i><i></i></div>`;
    try {
      MUSIC_EN ??= await ctx.getJSON("data/music.json");
      if (ES()) MUSIC_ES ??= await ctx.getJSON("data/music_es.json").catch(() => null);
      MUSIC = localMusic();
    } catch { root.innerHTML = `<h1>${X("Music at Mass", "Música en la Misa")}</h1><p class="loading">…</p>`; return; }
    const S = Object.fromEntries(MUSIC.songs.map((s) => [s.id, s]));
    if (songId && S[songId]) return renderSong(root, S[songId], S);
    // which season is it?
    let season = null;
    try {
      const cal = await ctx.getJSON("data/calendar.json");
      const d = new Date(), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      season = { ordinary: "ordinary", advent: "advent", christmas: "christmas", lent: "lent", triduum: "holy-week", easter: "easter" }[cal[k]?.[0]];
    } catch { /* calendar optional */ }
    const filt = ctx.store.get("bpm.musicFilter", "");
    const groups = [...MUSIC.parts.map((p) => ({ id: p.id, name: p.name })), ...MUSIC.seasons.map((s) => ({ id: s.id, name: s.name }))];
    const cur = MUSIC.seasons.find((s) => s.id === season);
    root.innerHTML = `<div class="hub">
      <div class="ghead"><h1>${X("Music at Mass", "Música en la Misa")}</h1></div>
      <p class="lede">${X("The hymns, chants and songs you hear at church: what each part of the Mass is for, the Latin chants with their words, the classic hymns and the modern songs most parishes sing.", "Los himnos, cantos y canciones que se escuchan en la iglesia: para qué sirve cada parte de la Misa, los cantos latinos con su letra, los himnos clásicos y las canciones modernas que se cantan en la mayoría de las parroquias.")}</p>
      ${cur ? `<section class="tsec"><h2>${X("Now in", "Ahora en")} ${esc(cur.name)}</h2><p>${esc(cur.about)}</p><div class="chips">${cur.songs.filter((id) => S[id]).slice(0, 12).map((id) => `<button class="chip" data-song="${id}">${esc(S[id].title)}</button>`).join("")}</div></section>` : ""}
      <details class="mparts"><summary><h2>${X("The sung parts of the Mass", "Las partes cantadas de la Misa")}</h2></summary>
        <ol class="partlist">${MUSIC.parts.map((p) => `<li><b>${esc(p.name)}</b> <span class="qmeta">${esc(p.when || "")}</span><p>${esc(p.about)}</p>
          ${(p.examples || []).filter((id) => S[id]).length ? `<div class="chips">${p.examples.filter((id) => S[id]).slice(0, 8).map((id) => `<button class="chip" data-song="${id}">${esc(S[id].title)}</button>`).join("")}</div>` : ""}</li>`).join("")}</ol>
      </details>
      <div class="people-tools">
        <input id="mq" type="search" placeholder="${X("Search songs, composers, scripture", "Buscar canciones, compositores, Escritura")}" autocomplete="off">
        <select id="mf" aria-label="Filter"><option value="">${X("All songs", "Todas las canciones")}</option>${groups.map((g) => `<option value="${g.id}" ${g.id === filt ? "selected" : ""}>${esc(g.name)}</option>`).join("")}<option value="pd" ${filt === "pd" ? "selected" : ""}>${X("Latin chants with words", "Cantos latinos con letra")}</option></select>
      </div>
      <p class="count" id="mcount"></p>
      <ul class="plist" id="mlist"></ul>
      <p class="gfoot">${X("Latin chants are shown with their words and an English translation. For hymns, follow the link to Hymnary.org or use your parish hymnal; modern songs are listed with their composer and publisher.", "Los cantos latinos aparecen con su letra y una traducción al inglés. Para los himnos, sigue el enlace a Hymnary.org o usa el himnario de tu parroquia; las canciones modernas aparecen con su compositor y editorial.")}</p>
    </div>`;
    const draw = () => {
      const q = $("#mq", root).value.trim().toLowerCase(), f = $("#mf", root).value;
      ctx.store.set("bpm.musicFilter", f);
      const inGroup = (s) => !f || (f === "pd" ? !!s.lyrics : (s.uses || []).includes(f) || MUSIC.seasons.find((x) => x.id === f)?.songs.includes(s.id) || MUSIC.parts.find((x) => x.id === f)?.examples?.includes(s.id));
      const rows = MUSIC.songs.filter((s) => inGroup(s) && (!q || [s.title, s.latinTitle, s.composer, s.textAuthor, s.about, ...(s.scripture || [])].join(" ").toLowerCase().includes(q)));
      $("#mcount", root).textContent = `${rows.length} ${X("of", "de")} ${MUSIC.songs.length} ${X("songs", "canciones")}`;
      $("#mlist", root).innerHTML = rows.map((s) => `<li><button data-song="${s.id}"><b>${esc(s.title)}</b><span>${esc([s.composer || s.textAuthor, s.year].filter(Boolean).join(" · "))}${s.lyrics ? X(" · words", " · letra") : ""}</span></button></li>`).join("");
    };
    $("#mq", root).addEventListener("input", draw);
    $("#mf", root).addEventListener("change", draw);
    draw();
  }
  function renderSong(root, s, S) {
    const ctx = C();
    const tags = (s.uses || []).map((u) => MUSIC.parts.find((p) => p.id === u)?.name || MUSIC.seasons.find((x) => x.id === u)?.name).filter(Boolean);
    const verse = (v) => `<p>${v.map(esc).join("<br>")}</p>`;
    root.innerHTML = `<div class="game song">
      <div class="ghead"><button class="back" data-song="">‹ ${X("All music", "Toda la música")}</button></div>
      <h1>${esc(s.title)}</h1>
      ${s.latinTitle && s.latinTitle !== s.title ? `<p class="p-alias">${esc(s.latinTitle)}</p>` : ""}
      <p class="qmeta">${esc([s.textAuthor && `${X("Words", "Letra")}: ${s.textAuthor}`, s.composer && `${X("Music", "Música")}: ${s.composer}`, s.year, s.publisher].filter(Boolean).join(" · "))}</p>
      ${tags.length ? `<div class="chips">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : ""}
      ${s.about ? `<p>${esc(s.about)}</p>` : ""}
      ${(s.scripture || []).length ? `<div class="chips"><span class="qmeta">${X("Scripture:", "Escritura:")}</span>${s.scripture.map((r) => `<button class="ref" data-ref="${esc(r)}">${esc(ctx.refLabel(r))}</button>`).join("")}</div>` : ""}
      ${s.lyrics ? `<div class="lyrics${s.translation ? " two" : ""}"><div>${s.lyrics.map(verse).join("")}</div>${s.translation ? `<div class="tr"><span class="eyebrow">${X("In English", "En inglés")}</span>${s.translation.map(verse).join("")}</div>` : ""}</div>`
        : s.publicDomain
          ? `<p class="gfoot">${X("Read the words and hear the tune on", "Lee la letra y escucha la melodía en")} <a href="https://hymnary.org/search?qu=${encodeURIComponent(s.title)}" target="_blank" rel="noopener">Hymnary.org</a>${X(", a free hymn library.", ", una biblioteca gratuita de himnos.")}</p>`
          : `<p class="gfoot">${X("This song is under copyright, so its words aren't shown here. Find it in your parish hymnal or missalette", "Esta canción tiene derechos de autor, por eso su letra no aparece aquí. Búscala en el himnario o misalito de tu parroquia")}${s.publisher ? ` (${X("published by", "editorial")} ${esc(s.publisher)})` : ""}.</p>`}
    </div>`;
    window.scrollTo(0, 0);
  }

  /* =====================================================================
     SACRAMENTS
     ===================================================================== */
  let SAC_EN = null, SAC_ES = null;
  const LEVELS = {
    en: { "church-law": "Required by Church law", common: "Usually required", "if-applicable": "Only if it applies" },
    es: { "church-law": "Obligatorio por ley de la Iglesia", common: "Normalmente requerido", "if-applicable": "Solo si aplica" },
  };
  async function renderSacraments(root, id) {
    const ctx = C();
    root.innerHTML = `<div class="skel" aria-busy="true"><i class="tall"></i><i></i><i></i><i></i></div>`;
    let SAC;
    try {
      SAC_EN ??= await ctx.getJSON("data/sacraments.json");
      if (ES()) SAC_ES ??= await ctx.getJSON("data/sacraments_es.json").catch(() => null);
      SAC = ES() && SAC_ES ? SAC_ES : SAC_EN;
    } catch { root.innerHTML = `<h1>${X("Sacraments", "Sacramentos")}</h1><p class="loading">…</p>`; return; }
    const LEVEL = LEVELS[ES() ? "es" : "en"];
    const s = SAC.find((x) => x.id === id);
    if (!s) {
      root.innerHTML = `<div class="hub"><div class="ghead"><h1>${X("Sacraments: what you'll need", "Sacramentos: lo que necesitas")}</h1></div>
        <p class="lede">${X("Planning a baptism, wedding, confirmation, First Communion or funeral, or thinking about becoming Catholic? Pick one to see the paperwork to gather, who to call and what to expect. Tick items off as you go; your progress is saved on this device.", "¿Planeas un bautizo, una boda, una confirmación, una Primera Comunión o un funeral, o piensas hacerte católico? Elige uno para ver los documentos que debes reunir, a quién llamar y qué esperar. Marca cada documento cuando lo tengas; tu progreso se guarda en este dispositivo.")}</p>
        <div class="gcards">${SAC.map((x) => {
          const done = Object.values(ctx.store.get(`bpm.sac.${x.id}`, {})).filter(Boolean).length;
          return `<button class="gcard" data-sac="${x.id}"><span class="gname">${esc(x.title)}</span><span class="gdesc">${esc(x.summary.replace(/\s*(Parishes and dioceses vary|Las parroquias y (las )?diócesis)[^.]*\.\s*$/, ""))}</span>${x.documents?.length ? `<span class="gstat">${done ? `${done} ${X("of", "de")} ${x.documents.length} ${X("gathered", "reunidos")}` : `${x.documents.length} ${X("documents", "documentos")}`}</span>` : ""}</button>`;
        }).join("")}</div>
        <p class="gfoot">${X("Requirements follow universal Church law and common practice in US dioceses. Every parish and diocese has its own details, so your parish office has the final word.", "Los requisitos siguen la ley universal de la Iglesia y la práctica común en las diócesis de EE. UU. Cada parroquia y diócesis tiene sus propios detalles; el despacho parroquial tiene la última palabra.")}</p></div>`;
      return;
    }
    const key = `bpm.sac.${s.id}`;
    const got = ctx.store.get(key, {});
    const docs = s.documents || [];
    root.innerHTML = `<div class="game sac">
      <div class="ghead"><button class="back" data-sac="">‹ ${X("All sacraments", "Todos los sacramentos")}</button></div>
      <h1>${esc(s.title)}</h1>
      <p>${esc(s.summary)}</p>
      <div class="facts">
        ${s.timeline ? `<div><span class="eyebrow">${X("When to start", "Cuándo empezar")}</span><p>${esc(s.timeline)}</p></div>` : ""}
        ${s.contact ? `<div><span class="eyebrow">${X("Who to contact", "A quién contactar")}</span><p>${esc(s.contact)}</p></div>` : ""}
        ${s.classes ? `<div><span class="eyebrow">${X("Preparation", "Preparación")}</span><p>${esc(s.classes)}</p></div>` : ""}
      </div>
      ${docs.length ? `<section class="tsec"><h2>${X("Documents to gather", "Documentos que reunir")} <span class="qmeta" id="sacprog"></span></h2>
        <ul class="checklist">${docs.map((d, i) => `<li><label><input type="checkbox" id="doc-${s.id}-${i}" data-i="${i}" ${got[i] ? "checked" : ""}><span><b>${esc(d.name)}</b> <span class="lvl lvl-${esc(d.level)}">${esc(LEVEL[d.level] || "")}</span>${d.detail ? `<br>${esc(d.detail)}` : ""}${d.where ? `<br><span class="qmeta">${X("Where to get it", "Dónde conseguirlo")}: ${esc(d.where)}</span>` : ""}</span></label></li>`).join("")}</ul>
        ${!inClaude() ? `<button class="ghost small" id="sacprint">${X("Print this checklist", "Imprimir esta lista")}</button>` : ""}</section>` : ""}
      ${(s.people || []).map((p) => `<section class="tsec"><h2>${esc(p.role)}</h2><ul class="know">${(p.requirements || []).map((r) => `<li>${esc(r)}</li>`).join("")}</ul>${(p.documents || []).length ? `<p class="qmeta">${X("They will need", "Necesitarán")}: ${p.documents.map(esc).join("; ")}</p>` : ""}</section>`).join("")}
      ${(s.steps || []).length ? `<section class="tsec"><h2>${X("Step by step", "Paso a paso")}</h2><ol class="steplist">${s.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></section>` : ""}
      ${(s.dayOf || []).length ? `<section class="tsec"><h2>${X("On the day", "El día de la celebración")}</h2><ul class="know">${s.dayOf.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
      ${(s.faq || []).length ? `<section class="tsec"><h2>${X("Common questions", "Preguntas frecuentes")}</h2>${s.faq.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</section>` : ""}
      ${(s.sources || []).length ? `<p class="gfoot">${X("Sources", "Fuentes")}: ${s.sources.map(esc).join(" · ")}. ${X("Your parish and diocese may add requirements; check with the parish office.", "Tu parroquia y tu diócesis pueden añadir requisitos; consulta en el despacho parroquial.")}</p>` : ""}
    </div>`;
    const prog = () => { const n = Object.values(got).filter(Boolean).length; const el = $("#sacprog", root); if (el) el.textContent = `· ${n} ${X("of", "de")} ${docs.length} ${X("gathered", "reunidos")}`; };
    root.querySelectorAll(".checklist input").forEach((cb) => cb.addEventListener("change", () => { got[cb.dataset.i] = cb.checked; ctx.store.set(key, got); prog(); }));
    $("#sacprint", root)?.addEventListener("click", () => window.print());
    prog();
    window.scrollTo(0, 0);
  }

  /* =====================================================================
     FIND A MASS — Catholic churches near a ZIP code or your location.
     The list is OpenStreetMap data, prebuilt weekly into 1°×1° tiles (data/churches, see
     scripts/churches_data.py) and searched here; the live Overpass API is only a fallback.
     ===================================================================== */
  const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
  // keep these in sync with scripts/churches_data.py
  const DENOMS = "catholic|roman_catholic|byzantine_catholic|ukrainian_greek_catholic|greek_catholic|maronite|melkite|chaldean_catholic|syro-malabar|syro_malabar|syro-malankara|armenian_catholic|ruthenian|coptic_catholic|syriac_catholic|romanian_greek_catholic|slovak_greek_catholic|latin";
  const NAME_PAT = new RegExp("^(?:(?:the\\s+)?(?:church|parish|chapel|basilica|shrine|cathedral|iglesia|parroquia|capilla|catedral|santuario|ermita|mission|misi[oó]n)\\s+(?:of\\s+(?:the\\s+)?|de\\s+(?:la\\s+|los\\s+)?)?)?"
    + "(?:St\\.?\\s|Ste\\.?\\s|Saint\\s|Saints\\s|Sts\\.?\\s|San\\s|Santa\\s|Santo\\s|Sant[ií]sim|Santisim|Our\\s+Lady|Our\\s+Mother|Nuestra\\s+Se|Holy\\s|Sacred\\s+Heart|Immaculate|Blessed\\s+Sacrament|"
    + "Blessed\\s+(?:Virgin|Mother|Trinity)|Christ\\s+the\\s+King|Corpus\\s+Christi|Most\\s+(?:Holy|Blessed|Precious|Sacred|Pure)|Assumption|Resurrection|Transfiguration|"
    + "Annunciation|Visitation|Nativity|Presentation|Epiphany|Precious\\s+Blood|Divine\\s+(?:Mercy|Savior|Saviour|Child|Infant)|Infant\\s+(?:Jesus|of\\s+Prague)|Queen\\s+of|Mother\\s+of|"
    + "Mary\\s+(?:Immaculate|Queen|Mother|Help|Star|Our|Gate)|Cathedral\\s+of|Basilica|Shrine\\s+of|National\\s+Shrine|Notre\\s+Dame|Sagrad[oa]|Inmaculad[oa]|Madre\\s+de|Cristo\\s+Rey|"
    + "Sant[ií]simo|Guadalupe|Good\\s+Shepherd|Little\\s+Flower|Mater\\s|Regina\\s|Stella\\s+Maris|Ave\\s+Maria)", "i");
  const CATH_NAME = /\bcatholic\b|\bcat[oó]lic[ao]\b|\bR\.\s?C\.(?=\s|$)|\bRC\s+(?:church|chapel|parish)\b|\bRC$/i;
  const BAD_CATH = /old\s+catholic|old\s+roman|polish\s+national|national\s+catholic|independent\s+catholic|ecumenical\s+catholic|liberal\s+catholic|anglican\s+catholic|catholic\s+apostolic|american\s+catholic|reformed\s+catholic|evangelical\s+catholic|charismatic\s+episcopal/i;
  const NON_CATH = new RegExp("episcopal|lutheran|baptist|orthodox|coptic|methodist|presbyterian|anglican|congregational|reformed|pentecostal|apostolic|evangelical|"
    + "\\bA\\.\\s?M\\.\\s?E\\.|\\bAME\\b|\\bA\\.?M\\.?E\\.?\\s?Zion|adventist|church\\s+of\\s+god|church\\s+of\\s+christ|\\bbible\\b|unitarian|christian\\s+science|"
    + "nazarene|assembl(?:y|ies)\\s+of\\s+god|latter[\\s-]day|kingdom\\s+hall|jehovah|mennonite|moravian|\\bU\\.?C\\.?C\\.?\\b|united\\s+church|"
    + "\\btemple\\b|wesleyan|brethren|quaker|friends\\s+meeting|covenant|vineyard|salvation\\s+army|spiritualist|swedenborg|new\\s+jerusalem|"
    + "full\\s+gospel|foursquare|disciples\\s+of\\s+christ|church\\s+of\\s+jesus\\s+christ|seventh[\\s-]day|mormon|non[\\s-]?denominational|"
    + "calvary\\s+chapel|iglesia\\s+de\\s+dios|iglesia\\s+evang|iglesia\\s+bautista|metodista|adventista|"
    + "testigos\\s+de|asamblea|templo|\\bmisi[oó]n\\s+cristiana|ministr(?:y|ies)|tabernacle|fellowship|worship\\s+center", "i");
  const DENOM_RE = new RegExp(`^(${DENOMS})$`);
  // → 0 leave out, 1 likely Catholic by name only, 2 confirmed (denomination tag, or the name says Catholic)
  function classify(t) {
    const name = (t.name || "").trim(), d = (t.denomination || "").trim().toLowerCase().replace(/\s+/g, "_");
    if (!name || BAD_CATH.test(name)) return 0;
    const says = CATH_NAME.test(name);
    if (NON_CATH.test(name) && !says) return 0;
    if (d) return DENOM_RE.test(d) ? 2 : 0;
    return says ? 2 : NAME_PAT.test(name) ? 1 : 0;
  }
  let ZIPS = null, TILE_INDEX = null;
  const TILES = new Map();
  const miles = (a, b) => {
    const R = 3958.8, t = Math.PI / 180;
    const h = Math.sin((b[0] - a[0]) * t / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin((b[1] - a[1]) * t / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  // OpenStreetMap often drops the apostrophe ("Saint Johns Church"): put it back for display, only for a known saint's
  // name followed by Church/Parish/Cathedral…, so "Saint James", "St. Agnes", "St. Francis" and "Saints Peter and Paul" stay as they are
  const SAINT_NAMES = new Set(("Agatha Albert Ambrose Andrew Ann Anne Anthony Augustine Barbara Bartholomew Basil Bede Benedict Bernard Boniface Brendan Bridget Brigid "
    + "Casimir Catherine Catharine Cecilia Charles Christopher Clare Clement Columba Columbkille Cyril Dominic Edmund Edward Elizabeth Eugene Frances Gabriel Genevieve "
    + "Gerard Gertrude Gregory Hedwig Helen Henry Hubert Hugh Ignatius Isidore Jerome Joachim Joan John Joseph Jude Justin Kateri Katherine Kevin Kilian Lawrence Leo "
    + "Leonard Louis Lucy Luke Malachy Margaret Mark Martha Martin Mary Matthew Michael Monica Norbert Patrick Paul Peter Philip Philomena Pius Raphael Raymond Rita "
    + "Robert Rocco Rose Sebastian Simon Stephen Teresa Theresa Therese Thomas Timothy Ursula Veronica Victor Vincent William").split(" "));
  const prettyName = (n) => String(n || "").replace(/^((?:Saint|St\.?) )([A-Z][a-z]+)s(?= (?:Church|Parish|Cathedral|Chapel|Basilica|Shrine|Oratory|Catholic|Roman|R\.? ?C)\b)/,
    (m, st, nm) => (SAINT_NAMES.has(nm) ? `${st}${nm}'s` : m));
  // the Eastern Catholic Churches and the Latin Church, as OpenStreetMap tags them
  const RITES = { byzantine_catholic: ["Byzantine Catholic", "bizantino"], ukrainian_greek_catholic: ["Ukrainian Greek Catholic", "ucraniano grecocatólico"],
    greek_catholic: ["Greek Catholic", "grecocatólico"], maronite: ["Maronite", "maronita"], melkite: ["Melkite", "melquita"], chaldean_catholic: ["Chaldean Catholic", "caldeo"],
    "syro-malabar": ["Syro-Malabar", "siro-malabar"], syro_malabar: ["Syro-Malabar", "siro-malabar"], "syro-malankara": ["Syro-Malankara", "siro-malankar"],
    armenian_catholic: ["Armenian Catholic", "armenio católico"], ruthenian: ["Ruthenian", "rutenio"], coptic_catholic: ["Coptic Catholic", "copto católico"],
    syriac_catholic: ["Syriac Catholic", "siríaco católico"], romanian_greek_catholic: ["Romanian Greek Catholic", "rumano grecocatólico"],
    slovak_greek_catholic: ["Slovak Greek Catholic", "eslovaco grecocatólico"], latin: ["Latin", "latino"] };
  const riteLabel = (r) => { const k = String(r).toLowerCase().replace(/\s+/g, "_"), n = RITES[k]; return n ? X(`${n[0]} rite`, `Rito ${n[1]}`) : X(`${r.replace(/_/g, " ")} rite`, `Rito ${r.replace(/_/g, " ")}`); };
  const isMajor = (name, cathedral) => !!cathedral || /cathedral|basilica|shrine|oratory|friary|monastery|abbey|franciscan|dominican|capuchin|carmel|national shrine|chapel of|adoration/i.test(name || "");
  // the prebuilt list: load the index once, then only the tiles the search circle touches
  async function tileChurches(origin, radiusMi) {
    const ctx = C();
    if (!TILE_INDEX) {
      const idx = await ctx.getJSON("data/churches/index.json");
      if (idx?.v !== 1 || !idx.tiles) throw new Error("no church index");
      TILE_INDEX = idx;
    }
    const [lat, lon] = origin, dLat = radiusMi / 69, dLon = radiusMi / (69 * Math.max(0.1, Math.cos(lat * Math.PI / 180)));
    const keys = [];
    for (let y = Math.floor(lat - dLat); y <= Math.floor(lat + dLat); y++)
      for (let x = Math.floor(lon - dLon); x <= Math.floor(lon + dLon); x++) if (TILE_INDEX.tiles[`${y}_${x}`]) keys.push(`${y}_${x}`);
    const tiles = await Promise.all(keys.map((k) => {
      if (!TILES.has(k)) TILES.set(k, ctx.getJSON(`data/churches/t/${k}.json`).then((d) => { if (!Array.isArray(d?.c)) throw new Error("bad tile"); return d.c; })
        .catch((e) => { TILES.delete(k); throw e; }));
      return TILES.get(k);
    }));
    // [name, lat, lon, confirmed, address, city, website, phone, mass, confession, rite, cathedral]
    return tiles.flat().map(([name, la, lo, c, addr = "", city = "", web = "", phone = "", times = "", cf = "", rite = "", cat = 0]) =>
      ({ name, lat: la, lon: lo, d: miles(origin, [la, lo]), addr, city, web, phone, times, conf: cf, rite: rite || undefined, confirmed: !!c, major: isMajor(name, cat) }));
  }
  // fallback when the prebuilt list can't load: ask a public Overpass server directly (same rules as the weekly build)
  async function queryChurches(lat, lon, radiusMi) {
    // the phone app carries the whole list inside it, so it never sends a location anywhere
    if (window.Capacitor?.isNativePlatform?.()) throw new Error("no church index in the app");
    const around = `(around:${Math.round(radiusMi * 1609.34)},${lat},${lon})`;
    const names = "^(the |church of |parish of |iglesia |parroquia |mission |basilica |shrine |cathedral )?(st|saint|sts|san |sant|our |nuestra|holy|sacred|immaculate|blessed|christ the king|corpus|most |assumption|resurrection|transfiguration|annunciation|visitation|nativity|presentation|epiphany|precious|divine|infant|queen of|mother of|mary |cathedral|basilica|shrine|national shrine|notre|sagrad|inmaculad|madre|cristo|guadalupe|good shepherd|little flower|mater |regina|stella|ave maria)|catholic|cat[oó]lic|r[.] ?c[.]|rc church";
    const q = `[out:json][timeout:40];(nwr["amenity"="place_of_worship"]["religion"="christian"]["denomination"~"^(${DENOMS})$",i]${around};nwr["amenity"="place_of_worship"]["religion"="christian"][!"denomination"]["name"~"${names}",i]${around};);out center tags;`;
    // repeat searches (switching Mass/Confession, coming back to the page) reuse the answer for the rest of the visit
    const ck = `bpm.churches2.${(+lat).toFixed(2)},${(+lon).toFixed(2)},${radiusMi}`;
    try { const hit = JSON.parse(sessionStorage.getItem(ck) || "null"); if (hit) return hit; } catch { /* no session storage */ }
    let lastErr;
    for (const url of OVERPASS) {
      // a busy public server can hang: give each one 30 seconds, then move to the next
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 30000);
      try {
        const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: ac.signal });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        // some servers answer a busy page or an error with status 200: only real Overpass JSON counts
        const js = JSON.parse(await r.text());
        if (!Array.isArray(js?.elements) || /error/i.test(js.remark || "")) throw new Error("not an Overpass answer");
        const els = js.elements.filter((e) => classify(e.tags || {}));
        try { sessionStorage.setItem(ck, JSON.stringify(els)); } catch { /* too large or unavailable */ }
        return els;
      } catch (e) { lastErr = e; } finally { clearTimeout(timer); }
    }
    throw lastErr;
  }
  async function findChurches(origin, radiusMi) {
    try { return await tileChurches(origin, radiusMi); }
    catch { return (await queryChurches(origin[0], origin[1], radiusMi)).map((e) => churchRow(e, origin)); }
  }
  // "Su 07:00,08:00; Mo-Fr 12:10" → "Sunday 7:00 am, 8:00 am · Mon–Fri 12:10 pm"
  const DAYS_EN = { Mo: "Mon", Tu: "Tue", We: "Wed", Th: "Thu", Fr: "Fri", Sa: "Sat", Su: "Sun", PH: "Holidays" };
  const DAYS_ES = { Mo: "lun", Tu: "mar", We: "mié", Th: "jue", Fr: "vie", Sa: "sáb", Su: "dom", PH: "festivos" };
  function prettyTimes(raw) {
    const t12 = (hm) => { const [h, m] = hm.split(":").map(Number); if (isNaN(h)) return hm; return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
    try {
      return raw.split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
        const m = /^([A-Za-z,\- ]+?)\s+([\d:,\- ]+)$/.exec(part);
        if (!m) return part;
        const days = m[1].replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => (d === "Su" && m[1].trim() === "Su" ? X("Sunday", "Domingo") : d === "Sa" && m[1].trim() === "Sa" ? X("Saturday", "Sábado") : (ES() ? DAYS_ES : DAYS_EN)[d])).replace("-", "–");
        return `${days} ${m[2].split(",").map((x) => x.trim().split("-").map(t12).join("–")).join(", ")}`;
      }).join(" · ");
    } catch { return raw; }
  }
  function churchRow(el, origin) {
    const t = el.tags || {}, lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
    const addr = [[t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" "), t["addr:city"], t["addr:state"]].filter(Boolean).join(", ");
    return { name: t.name, lat, lon, d: miles(origin, [lat, lon]), addr, city: t["addr:city"] || "", web: t.website || t["contact:website"] || "", phone: t.phone || t["contact:phone"] || "",
      times: t.service_times || t["service_times:mass"] || t["opening_hours:mass"] || "", rite: t.denomination,
      conf: t["service_times:confession"] || t["opening_hours:confession"] || t.confession_times || t["service_times:reconciliation"] || "",
      confirmed: classify(t) === 2,
      // cathedrals, shrines, friaries and the like usually hear confessions on weekdays
      major: isMajor(t.name, t.building === "cathedral") };
  }
  // does an opening-hours style string ("Mo-Fr 12:00-12:30; Sa 15:00") include this weekday?
  const DCODES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
  function onDay(raw, idx) {
    if (!raw) return false;
    const code = DCODES[idx];
    return raw.split(";").some((part) => {
      const days = (/^\s*([A-Za-z,\- ]+?)\s+[\d]/.exec(part) || [])[1];
      if (!days) return false;
      return days.split(",").some((d) => {
        const [a, b] = d.trim().split("-");
        if (!b) return a === code;
        const i = DCODES.indexOf(a), j = DCODES.indexOf(b);
        if (i < 0 || j < 0) return false;
        return i <= j ? idx >= i && idx <= j : idx >= i || idx <= j;
      });
    });
  }
  async function renderFinder(root, mode = "mass") {
    const ctx = C();
    const last = ctx.store.get("bpm.finder", { zip: "", radius: 10 });
    const conf = mode === "confession";
    root.innerHTML = `<div class="hub finder">
      <div class="levels" role="group" aria-label="${X("What are you looking for?", "¿Qué buscas?")}"><a href="#mass" class="${conf ? "" : "on"}">${X("Mass", "Misa")}</a><a href="#confess" class="${conf ? "on" : ""}">${X("Confession", "Confesión")}</a><a href="#myparish">${X("My parish", "Mi parroquia")}</a></div>
      <div class="ghead"><h1>${conf ? X("Find Confession", "Buscar Confesión") : X("Find a Mass", "Buscar Misa")}</h1></div>
      <p class="lede">${conf
        ? X("Catholic churches near you where you can go to Confession. Churches with listed confession times come first, then the closest ones; cathedrals, shrines and friaries, which often hear confessions on weekdays too, move up a little and are marked.", "Iglesias católicas cerca de ti donde puedes confesarte. Primero aparecen las que tienen horario de confesiones publicado y luego las más cercanas; las catedrales, santuarios y conventos, que suelen confesar también entre semana, suben un poco y van marcados.")
        : X("Catholic churches near you, closest first, with Mass times where they're listed, a link to each parish and directions.", "Iglesias católicas cerca de ti, de la más cercana a la más lejana, con horarios de Misa cuando están disponibles, el enlace a cada parroquia y cómo llegar.")}</p>
      <form id="ffind" class="findform">
        <label for="fzip">${X("ZIP code", "Código postal")}</label>
        <input id="fzip" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" placeholder="${X("e.g. 10001", "ej. 10001")}" value="${esc(last.zip)}">
        <label for="frad">${X("Within", "A menos de")}</label>
        <select id="frad">${[5, 10, 25, 50].map((r) => `<option value="${r}" ${r === last.radius ? "selected" : ""}>${r} ${X("miles", "millas")}</option>`).join("")}</select>
        <button class="qnext" type="submit">${X("Search", "Buscar")}</button>
        <button class="ghost" type="button" id="floc">${X("Use my location", "Usar mi ubicación")}</button>
      </form>
      <p class="qmeta" id="fmsg"></p>
      <ul class="churches" id="flist"></ul>
      ${conf ? `<div class="tipbox"><b>${X("Good to know", "Para saber")}</b><ul class="know">
        <li>${X("Most parishes hear confessions on Saturday afternoon, often before the evening Mass.", "La mayoría de las parroquias confiesan el sábado por la tarde, a menudo antes de la Misa vespertina.")}</li>
        <li>${X("Cathedrals, shrines, and Franciscan or Dominican churches often offer Confession every weekday, many around midday.", "Las catedrales, santuarios e iglesias franciscanas o dominicas suelen confesar todos los días entre semana, muchas al mediodía.")}</li>
        <li>${X("Any priest will hear your confession by appointment. Call the parish office and ask.", "Cualquier sacerdote te confiesa con cita previa. Llama al despacho parroquial y pídela.")}</li>
        <li>${X("In Lent and Advent many parishes add extra times and penance services.", "En Cuaresma y Adviento muchas parroquias añaden horarios y celebraciones penitenciales.")}</li>
      </ul><a class="chip" href="#confession">${X("How to go to Confession", "Cómo confesarse")}</a></div>` : ""}
      <p class="gfoot fmissing">${X("Missing a church? This list comes from OpenStreetMap; anyone can add or fix a church at", "¿Falta una iglesia? La lista viene de OpenStreetMap; cualquiera puede agregar o corregir una iglesia en")} <a href="https://www.openstreetmap.org/" target="_blank" rel="noopener">openstreetmap.org</a>.</p>
      <p class="gfoot">${X("Church locations come from OpenStreetMap (data refreshed weekly), a map built by volunteers, so a parish can occasionally be missing or out of date. Mass times change with seasons and holy days: always confirm on the parish's website or by phone. You can also search", "Las ubicaciones vienen de OpenStreetMap (datos actualizados cada semana), un mapa hecho por voluntarios, así que a veces puede faltar una parroquia o estar desactualizada. Los horarios cambian según el tiempo litúrgico y los días de precepto: confírmalos siempre en el sitio web de la parroquia o por teléfono. También puedes buscar en")} <a href="https://masstimes.org/" target="_blank" rel="noopener">MassTimes.org</a>.</p>
    </div>`;
    const msg = $("#fmsg", root);
    async function run(origin, label) {
      const radius = +$("#frad", root).value;
      msg.textContent = X(`Searching for Catholic churches within ${radius} miles of ${label}…`, `Buscando iglesias católicas a menos de ${radius} millas de ${label}…`);
      $("#flist", root).innerHTML = "";
      let found;
      try { found = await findChurches(origin, radius); }
      catch {
        msg.innerHTML = inClaude()
          ? `${X("Church search needs the open internet, which this preview can't reach. Use it on the public site:", "La búsqueda necesita internet abierto, que esta vista previa no tiene. Úsala en el sitio público:")} <a href="${PUBLIC_SITE}#mass" target="_blank" rel="noopener">${PUBLIC_SITE}</a>`
          : `${X("The church search service didn't respond. Wait a moment and search again, try a smaller distance, or use", "El servicio de búsqueda no respondió. Espera un momento y vuelve a intentarlo, prueba una distancia menor o usa")} <a href="https://masstimes.org" target="_blank" rel="noopener">MassTimes.org</a>.`;
        return;
      }
      const seen = new Set();
      const today = new Date().getDay();
      const rank = (r) => (!conf ? 0 : r.conf ? (onDay(r.conf, today) ? 0 : 1) : 2);
      const rows = found.filter((r) => r.name && r.lat != null)
        .filter((r) => { const k = r.name + "|" + r.lat.toFixed(3) + r.lon.toFixed(3); if (seen.has(k)) return false; seen.add(k); return true; })
        .filter((r) => r.d <= radius);
      // in Confession mode, nearby churches with listed confession times come first. A cathedral, shrine or friary
      // (often weekday confessions) is ranked as if it were MAJOR_MI closer, so it can pass a slightly nearer parish but
      // never jumps over the parishes down the road; Latin and Eastern Catholic churches are listed alike
      const MAJOR_MI = 1.5;
      const key = (r) => (!conf || r.d > 10 ? 4 : rank(r));
      const near = (r) => (conf && r.major && !r.conf && r.d <= 10 ? Math.max(0, r.d - MAJOR_MI) : r.d);
      rows.sort((a, b) => key(a) - key(b) || near(a) - near(b) || a.d - b.d);
      const shown = rows.slice(0, 300), unsure = shown.filter((r) => !r.confirmed).length;
      msg.textContent = shown.length
        ? X(`${shown.length} church${shown.length === 1 ? "" : "es"} within ${radius} miles of ${label}${!unsure ? "" : unsure === shown.length ? " (not marked Catholic on the map)" : `, including ${unsure} not marked Catholic on the map`}.`,
          `${shown.length} iglesia${shown.length === 1 ? "" : "s"} a menos de ${radius} millas de ${label}${!unsure ? "" : unsure === shown.length ? ` (no figura${unsure === 1 ? "" : "n"} como católica${unsure === 1 ? "" : "s"} en el mapa)` : unsure === 1 ? ", incluida 1 que no figura como católica en el mapa" : `, incluidas ${unsure} que no figuran como católicas en el mapa`}.`)
        : X(`No Catholic churches found within ${radius} miles of ${label}. Try a larger distance.`, `No se encontraron iglesias católicas a menos de ${radius} millas de ${label}. Prueba una distancia mayor.`);
      $("#flist", root).innerHTML = shown.map((r) => {
        const q = encodeURIComponent(`${prettyName(r.name)} ${r.city} ${conf ? X("confession times", "horario de confesiones") : X("Mass times", "horario de misas")}`);
        const confToday = conf && onDay(r.conf, today);
        return `<li class="church"><div class="ctop"><b>${esc(prettyName(r.name))}</b><span class="dist">${r.d < 10 ? r.d.toFixed(1) : Math.round(r.d)} mi</span></div>
          ${confToday ? `<span class="badge-today">${X("Confession listed today", "Confesiones hoy")}</span>` : conf && !r.conf && r.major ? `<span class="badge-likely">${X("Often has weekday confession", "Suele confesar entre semana")}</span>` : ""}
          ${r.addr ? `<div class="qmeta">${esc(r.addr)}</div>` : ""}
          ${r.confirmed ? "" : `<div class="qmeta cnote">${X("Not marked Catholic on the map — check the parish website", "No figura como católica en el mapa — revisa el sitio de la parroquia")}</div>`}
          ${r.rite && !/^(catholic|roman_catholic)$/.test(r.rite) ? `<div class="qmeta">${esc(riteLabel(r.rite))}</div>` : ""}
          ${conf && r.conf ? `<div class="mtimes"><span class="eyebrow">${X("Confession times (as listed)", "Horario de confesiones (según el mapa)")}</span>${esc(prettyTimes(r.conf))}</div>` : ""}
          ${r.times ? `<div class="mtimes"><span class="eyebrow">${X("Mass times (as listed)", "Horario de Misas (según el mapa)")}</span>${esc(prettyTimes(r.times))}</div>` : ""}
          <div class="chips">
            ${r.web ? `<a class="chip" href="${esc(r.web)}" target="_blank" rel="noopener">${X("Parish website", "Sitio de la parroquia")}</a>` : ""}
            <a class="chip" href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener">${conf ? (r.conf ? X("Check confession times", "Confirmar horario de confesiones") : X("Find confession times", "Buscar horario de confesiones")) : r.times ? X("Check Mass times", "Confirmar horarios") : X("Find Mass times", "Buscar horarios")}</a>
            <a class="chip" href="https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lon}" target="_blank" rel="noopener">${X("Directions", "Cómo llegar")}</a>
            ${r.phone ? `<span class="qmeta">${esc(r.phone)}</span>` : ""}
          </div></li>`;
      }).join("");
    }
    $("#ffind", root).addEventListener("submit", async (e) => {
      e.preventDefault();
      const zip = $("#fzip", root).value.trim();
      if (!/^\d{5}$/.test(zip)) { msg.textContent = X("Enter a 5-digit US ZIP code.", "Escribe un código postal de EE. UU. de 5 dígitos."); return; }
      ctx.store.set("bpm.finder", { zip, radius: +$("#frad", root).value });
      msg.textContent = X("Looking up that ZIP code…", "Buscando ese código postal…");
      try { ZIPS ??= await ctx.getJSON("data/zips.json"); } catch { msg.textContent = X("The ZIP code list didn't load. Reload the page and try again.", "La lista de códigos postales no cargó. Recarga la página e inténtalo de nuevo."); return; }
      const z = ZIPS[zip];
      if (!z) { msg.textContent = X(`${zip} isn't a ZIP code we recognize. Check the number, or use your location instead.`, `No reconocemos el código postal ${zip}. Revisa el número o usa tu ubicación.`); return; }
      run(z, zip);
    });
    $("#floc", root).addEventListener("click", () => {
      if (!navigator.geolocation) { msg.textContent = X("This browser can't share its location. Enter a ZIP code instead.", "Este navegador no puede compartir tu ubicación. Escribe un código postal."); return; }
      msg.textContent = X("Asking your browser for your location…", "Pidiendo tu ubicación al navegador…");
      navigator.geolocation.getCurrentPosition(
        (p) => run([p.coords.latitude, p.coords.longitude], X("your location", "tu ubicación")),
        () => { msg.textContent = inClaude() ? X("Location isn't available in this preview. Enter a ZIP code instead.", "La ubicación no está disponible en esta vista previa. Escribe un código postal.") : X("Location permission was declined or unavailable. Enter a ZIP code instead.", "No se dio permiso de ubicación o no está disponible. Escribe un código postal."); },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    });
  }

  window.BPM_PARISH = { renderMusic, renderSacraments, renderFinder };
})();
