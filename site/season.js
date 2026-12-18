/* The Church's year, made visible: what a day is in the liturgical calendar (season, Advent week, feast and its rank,
   US holy days of obligation), the Advent wreath (or the Christmas candle) on Today, the holy-day banner, and the
   seasonal devotions raised to the top of Pray in their windows. Dates are computed, never typed in, so it works
   every year; the calendar (data/calendar.json) decides feasts, ranks and transfers.
   Loaded before today.js, pray.js and games.js. Interface: window.BPM_SEASON (see the end of this file). */
(() => {
  "use strict";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const L = (o) => (o == null ? "" : typeof o === "string" ? o : window.I18N?.L ? window.I18N.L(o) : o.en || "");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const z = (n) => String(n).padStart(2, "0");
  const dayKey = (d) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  const dnum = (dk) => Date.UTC(+dk.slice(0, 4), +dk.slice(5, 7) - 1, +dk.slice(8, 10)) / 864e5;
  const fromNum = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const addDays = (dk, n) => fromNum(dnum(dk) + n);
  const wday = (dk) => (((dnum(dk) + 4) % 7) + 7) % 7; // 0 = Sunday (1 January 1970 was a Thursday)

  /* ---------- data ---------- */
  let CAL = null, DATA = null, readyP = null, RANKS = null;
  // the same request as BPM.getJSON (app.js): Today, Pray and the games ask for the calendar too, and share this one
  const J = (window.BPM_JSON ??= {});
  const get = (u) => (J[u] ??= fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); })
    .catch((e) => { delete J[u]; throw e; })).catch(() => null);
  function ready() {
    return (readyP ??= Promise.all([get("data/calendar.json"), get("data/seasonal.json"), window.BPM_WINTER?.ready()]).then(([c, d]) => { // winter.js: January
      CAL = c || {}; DATA = d || {};
      accent();
      return api;
    }));
  }

  /* ---------- what kind of celebration: the Lord, Our Lady, a saint, or another (All Saints, a dedication) ---------- */
  const MARY = new Set(["mother_of_god", "saturday_memorial_bvm", "bvm_lourdes", "bvm_fatima", "mother_of_church", "immaculate_heart", "bvm_mount_carmel", "mary_major", "assumption_vigil", "assumption", "bvm_queenship", "bvm_birth", "bvm_name", "bvm_sorrows", "bvm_rosary", "bvm_presentation", "bvm_immaculate", "bvm_loreto", "bvm_guadalupe", "visitation"]);
  const LORD = new Set(["name_jesus", "epiphany_vigil", "epiphany", "baptism_of_lord", "presentation_of_lord", "annunciation", "palm_sunday", "lent_holy_monday", "lent_holy_tuesday", "lent_holy_wednesday", "holy_thursday", "holy_thursday_evening", "good_friday", "holy_saturday", "easter_sunday_vigil", "easter_sunday", "ascension_vigil", "ascension", "holy_trinity", "corpus_christi", "sacred_heart", "transfiguration", "cross", "christ_king", "nativity_vigil", "nativity", "holy_family"]);
  const HIGH = ["solemnity", "feast", "Primary liturgical days", "Easter triduum"];
  const GREAT = new Set(["nativity", "nativity_vigil", "epiphany", "ascension", "pentecost", "easter_sunday", "easter_sunday_vigil"]);
  const OTHER = new Set(["all_saints", "all_souls", "lateran_basilica", "peter_paul_basilicas", "pentecost", "pentecost_vigil", "ash_wednesday", "independence_day", "thanksgiving", "unborn_children"]);
  function kindOf(id, title = "", rank = "") {
    if (!id) return null;
    if (MARY.has(id) || /^bvm_/.test(id)) return "mary";
    if (LORD.has(id)) return "lord";
    if (OTHER.has(id)) return "other";
    if (rank === "ferial" || /^(advent|christmas|lent|easter|ordinary|pre_epiphany)_/.test(id)) return null;
    return "saint"; // every other celebration with its own id in the calendar is a saint's (or saints') day
  }
  // the rank of a celebration by id, from the calendar (the first time it is asked)
  function rankOf(id) {
    if (!RANKS && CAL) { RANKS = {}; for (const row of Object.values(CAL)) for (const c of row[4] || []) if (c[3] && !RANKS[c[3]]) RANKS[c[3]] = c[2]; }
    return RANKS?.[id] || null;
  }
  // a feast in the sense of Today: a solemnity or feast that is not a saint's day (the Lord, Our Lady, All Saints...)
  const isFeast = (c) => !!(c && c.id && c.kind && c.kind !== "saint" && HIGH.includes(c.rank));

  /* ---------- US holy days of obligation ----------
     Jan 1, Aug 15 and Nov 1 do not bind when they fall on a Saturday or a Monday (USCCB, 1991). Dec 8 and Dec 25 always
     bind; when Dec 8 is a Sunday the solemnity moves to Monday Dec 9 without the obligation. The Ascension binds only
     where it is kept on Thursday (the calendar here keeps it on Sunday, as most US provinces do). */
  const OBL = {
    mother_of_god: ["Mary, the Holy Mother of God", "Santa María, Madre de Dios"], assumption: ["The Assumption of Mary", "La Asunción de María"],
    all_saints: ["All Saints", "Todos los Santos"], bvm_immaculate: ["The Immaculate Conception", "La Inmaculada Concepción"],
    nativity: ["Christmas", "la Navidad"], ascension: ["The Ascension of the Lord", "La Ascensión del Señor"],
  };
  const FIXED = { "01-01": "mother_of_god", "08-15": "assumption", "11-01": "all_saints", "12-08": "bvm_immaculate", "12-25": "nativity" };
  function idsOn(dk) {
    const row = CAL?.[dk];
    if (row) return (row[4] || []).map((c) => c[3]).filter(Boolean);
    // no calendar yet: the fixed dates, with the Dec 8 transfer worked out
    const md = dk.slice(5), w = wday(dk);
    if (md === "12-08" && w === 0) return [];
    if (md === "12-09" && w === 1) return ["bvm_immaculate"];
    return FIXED[md] ? [FIXED[md]] : [];
  }
  function obligationOn(dk) {
    const w = wday(dk);
    for (const id of idsOn(dk)) {
      if (!OBL[id]) continue;
      const o = { id, name: OBL[id], binds: true, sunday: w === 0, why: null };
      if (id === "ascension" && w !== 4) continue;
      if (id === "bvm_immaculate" && dk.slice(5) !== "12-08") return { ...o, binds: false, why: "moved" };
      if (["mother_of_god", "assumption", "all_saints"].includes(id) && (w === 6 || w === 1)) return { ...o, binds: false, why: w === 6 ? "saturday" : "monday" };
      return o;
    }
    return null;
  }

  /* ---------- seasons by date (used when the calendar has not loaded, and for Advent's weeks) ---------- */
  function adventStart(y) { let s = dnum(`${y}-11-27`); s += (7 - wday(fromNum(s))) % 7; return fromNum(s); }
  function christmasEnd(y) { // the Baptism of the Lord that closes the Christmas that began in December of year y
    if (CAL) for (let d = `${y + 1}-01-07`, i = 0; i < 9; i++, d = addDays(d, 1)) if ((CAL[d]?.[4] || []).some((c) => c[3] === "baptism_of_lord")) return d;
    const j2 = `${y + 1}-01-02`, ep = addDays(j2, (7 - wday(j2)) % 7); // US Epiphany: the Sunday from Jan 2 to 8
    return +ep.slice(8) >= 7 ? addDays(ep, 1) : addDays(ep, 7);
  }

  /* ---------- today, in full ---------- */
  function info(when = new Date()) {
    const d = typeof when === "string" ? new Date(when.length === 10 ? when + "T12:00" : when) : when;
    const dk = dayKey(d), hour = d.getHours(), w = wday(dk), y = +dk.slice(0, 4), md = dk.slice(5);
    const row = CAL?.[dk] || null;
    const cels = (row?.[4] || []).map(([title, colour, rank, id]) => ({ id: id || null, title, colour, rank, kind: kindOf(id, title, rank) }));
    const main = cels[0] || null;
    // Advent: from the Sunday between Nov 27 and Dec 3 to Dec 24
    const a1 = adventStart(y), inAdvent = dk >= a1 && md <= "12-24" && md >= "11-27";
    const aweek = inAdvent ? Math.floor((dnum(dk) - dnum(a1)) / 7) + 1 : 0;
    const cy = md >= "12-24" ? y : y - 1; // the Christmas this date may belong to
    const xmasEnd = christmasEnd(cy);
    const inChristmas = dk >= `${cy}-12-25` && dk <= xmasEnd;
    const season = row?.[0] || (inAdvent ? "advent" : inChristmas ? "christmas" : null);
    const week = row ? row[1] : inAdvent ? aweek : null;
    const gaudete = season === "advent" && w === 0 && aweek === 3, laetare = season === "lent" && w === 0 && week === 4;
    const feast = isFeast(main) ? main : null;
    const ob = obligationOn(dk), tk = addDays(dk, 1), tob = obligationOn(tk);
    const christmasEve = md === "12-24" && hour >= 16;
    const look = christmasEve || inChristmas ? "christmas" : inAdvent ? "advent" : season === "lent" ? "lent" : null;
    const i = { date: dk, weekday: w, hour, season, week, sundayCycle: row?.[2] || null,
      color: gaudete || laetare ? "rose" : main?.colour || (season === "advent" || season === "lent" ? "violet" : season === "christmas" ? "white" : null),
      celebration: main, celebrations: cels, feast, rank: main?.rank || null, kind: main?.kind || null,
      marian: cels.some((c) => c.kind === "mary" && HIGH.includes(c.rank)), lord: !!(feast && feast.kind === "lord"),
      obligation: ob, // { id, name:[en,es], binds, sunday, why: null | "saturday" | "monday" | "moved" }
      eve: tob && tob.binds && (!tob.sunday || tob.id === "nativity") ? tob : null, // tomorrow binds: Vigil Masses this evening
      advent: inAdvent ? { week: aweek, start: a1, candles: Math.min(4, aweek), gaudete: aweek === 3 } : null,
      christmas: inChristmas || christmasEve, christmasEnd: inChristmas || md >= "12-24" ? xmasEnd : null, look,
      oAntiphon: md >= "12-17" && md <= "12-23" ? +md.slice(3) - 17 : null };
    i.devotions = devotionsOn(i);
    return i;
  }

  /* ---------- the seasonal devotions and their windows ---------- */
  function devotionsOn(i) {
    const md = i.date.slice(5), out = [];
    if (i.oAntiphon != null) out.push("oant");
    if (md >= "12-03" && md <= "12-12") out.push("guadalupe");
    if (md >= "12-16" && md <= "12-24") out.push("posadas");
    if (md >= "12-24" ? md <= "12-31" : i.christmas) out.push("creche");
    // from 4 p.m. on Christmas Eve the Advent wreath gives way to Christmas; the Jesse Tree keeps its last ornament, the Child
    if (i.advent) out.push(...(i.look === "christmas" ? ["jesse"] : ["wreath", "jesse"]));
    if (md >= "11-30" && md <= "12-24") out.push("andrew");
    if (md >= "01-18" && md <= "01-25") out.push("unity"); // the Week of Prayer for Christian Unity (winter.js)
    if (md === "12-12") out.unshift(out.splice(out.indexOf("guadalupe"), 1)[0]);
    return out;
  }
  const KINDS = { oant: ["O Antiphon", "Antífona «Oh»"], andrew: ["St. Andrew novena", "Novena de San Andrés"], guadalupe: ["Guadalupe", "Guadalupe"],
    posadas: ["Las Posadas", "Las Posadas"], unity: ["Prayer for unity", "Oración por la unidad"], wreath: ["Advent wreath", "Corona de Adviento"], creche: ["Christmas blessing", "Bendición de Navidad"], jesse: ["Jesse Tree", "Árbol de Jesé"] };
  const has = (k) => Object.hasOwn(KINDS, k);
  const kindName = (k) => (has(k) ? X(...KINDS[k]) : "");
  const md2 = (i) => new Date(i.date + "T12:00").toLocaleDateString(window.I18N?.locale?.() || "en-US", { month: "long", day: "numeric" });
  const novenaDay = (i, from) => dnum(i.date) - dnum(`${i.date.slice(0, 4)}-${from}`) + 1;

  // the steps of each devotion, in the guided-prayer format of pray.js
  const P = (k) => ({ step: k });
  const HELP = { vr: [{ v: { en: "Our help is in the name of the Lord.", es: "Nuestro auxilio es el nombre del Señor." }, r: { en: "Who made heaven and earth.", es: "Que hizo el cielo y la tierra." } }] };
  const WORD = { vr: [{ v: { en: "The Word became flesh,", es: "Y el Verbo se hizo carne," }, r: { en: "and dwelt among us.", es: "y habitó entre nosotros." } }], ref: "jhn 1:14" };
  const OUT = { out: ["Outside · the pilgrims", "Afuera · los peregrinos"], in: ["Inside · the innkeepers", "Adentro · los posaderos"], all: ["Everyone", "Todos"] };
  function devotion(name, when = new Date()) {
    const i = info(when), D = DATA?.[name] || {}, base = { kind: name, nav: "pray", back: true, title: L(D.title), intro: L(D.intro), notes: D.source ? [L(D.source)] : [] };
    if (name === "oant") {
      const k = i.oAntiphon ?? 0, it = D.items[k];
      return { ...base, notes: [], set: `d${k}`, steps: () => [
        { eyebrow: { en: `${md2(i)} · Antiphon ${k + 1} of 7`, es: `${md2(i)} · Antífona ${k + 1} de 7` }, title: it.latinTitle, intention: it.name, ref: it.ref, text: { en: [it.en], es: [it.es] }, after: it.latin, bead: "large" },
        { eyebrow: { en: "The antiphon frames Mary's song", es: "La antífona acompaña el canto de María" }, step: "magnificat", bead: "small" },
        { eyebrow: { en: "The antiphon again", es: "De nuevo la antífona" }, title: it.latinTitle, text: { en: [it.en], es: [it.es] }, bead: "small" },
        { title: { en: "The seven O Antiphons", es: "Las siete antífonas «Oh»" }, text: { en: D.items.map((x, j) => `Dec. ${17 + j} · ${x.latinTitle} · ${x.name.en}`), es: D.items.map((x, j) => `${17 + j} dic. · ${x.latinTitle} · ${x.name.es}`) }, after: D.ero },
      ] };
    }
    if (name === "andrew") {
      const day = Math.max(1, novenaDay(i, "11-30"));
      return { ...base, set: "d", notes: [X(`Day ${day} of 25 · fifteen times a day`, `Día ${day} de 25 · quince veces al día`)], steps: () => [
        { title: { en: "Your intention", es: "Tu intención" }, body: D.intention, bead: "large" },
        ...Array.from({ length: 15 }, (_, j) => ({ title: D.title, text: D.prayer, bead: "small", i: j + 1, n: 15 })),
      ] };
    }
    if (name === "guadalupe") {
      const n = novenaDay(i, "12-03"), feast = n >= 10, day = Math.min(9, Math.max(1, n)), dd = feast ? D.feast : D.days[day - 1];
      const head = feast ? { en: "December 12 · The feast", es: "12 de diciembre · La fiesta" } : { en: `Day ${day} of 9`, es: `Día ${day} de 9` };
      return { ...base, title: L(feast ? D.feastTitle : D.title), set: feast ? "feast" : `d${day}`, steps: () => [
        P("sign-of-the-cross"),
        { eyebrow: head, title: dd.title, ref: dd.ref, body: dd.body, bead: "large" },
        { title: { en: "Prayer to Our Lady of Guadalupe", es: "Oración a la Virgen de Guadalupe" }, text: D.prayer, bead: "large" },
        { ...P("our-father"), bead: "small" }, { ...P("hail-mary"), bead: "small" }, { ...P("glory-be"), bead: "small" },
        { vr: [{ v: { en: "Our Lady of Guadalupe,", es: "Virgen de Guadalupe," }, r: { en: "pray for us.", es: "ruega por nosotros." } }, { v: { en: "Saint Juan Diego,", es: "San Juan Diego," }, r: { en: "pray for us.", es: "ruega por nosotros." } }] },
        P("sign-of-the-cross"),
      ] };
    }
    if (name === "posadas") {
      const night = Math.min(9, Math.max(1, novenaDay(i, "12-16"))), NW = D.nights?.[night - 1];
      let no = 0;
      return { ...base, set: `n${night}`, notes: [L(D.versions)], steps: () => (no = 0, [
        // tonight's word on the road to Bethlehem: the chosen line in English; in Spanish the passage in Torres Amat's translation
        ...(NW ? [{ eyebrow: { en: `Night ${night} of 9 · Tonight's word`, es: `Noche ${night} de 9 · La Palabra de esta noche` }, title: NW.title, ref: NW.ref,
          html: `${window.I18N?.lang === "es" ? `<p class="say" data-ref="${esc(NW.ref)}" data-plain lang="es"></p>` : `<p class="say">“${esc(NW.line.en)}”</p>`}<p class="medit">${esc(L(NW.reflect))}</p>`, bead: "large" }] : []),
        { eyebrow: NW ? { en: "The Gospel story", es: "El relato del Evangelio" } : { en: `Night ${night} of 9`, es: `Noche ${night} de 9` }, title: { en: "No room at the inn", es: "No había lugar en la posada" }, ref: D.ref,
          body: { en: "Joseph went up from Nazareth to Bethlehem with Mary, who was expecting a child. While they were there she gave birth to her firstborn son and laid him in a manger, because there was no room for them in the inn.", es: "José subió de Nazaret a Belén con María, que estaba esperando un hijo. Mientras estaban allí, ella dio a luz a su hijo primogénito y lo acostó en un pesebre, porque no había lugar para ellos en la posada." }, bead: "large" },
        ...D.verses.map((v) => ({ eyebrow: { en: `${OUT[v.who][0]}${v.who === "out" ? ` · ${++no}` : ""}`, es: `${OUT[v.who][1]}${v.who === "out" ? ` · ${no}` : ""}` }, text: { en: v.es, es: v.es }, after: { en: v.en, es: "" }, bead: "small" })),
        { title: { en: "¡Entren, santos peregrinos!", es: "¡Entren, santos peregrinos!" }, body: D.after, pray: "hail-mary", bead: "large" },
      ]) };
    }
    if (name === "creche") {
      const sets = Object.entries(D.sets).map(([id, s]) => ({ id, label: L(s.label) }));
      return { ...base, sets, setsLabel: X("Choose the blessing", "Elegir la bendición"), set: "creche", steps: (set) => {
        const s = D.sets[set] || D.sets.creche;
        return [P("sign-of-the-cross"), HELP,
          { title: { en: "A word from Scripture", es: "Una palabra de la Escritura" }, ref: s.ref, note: { en: "Someone reads it aloud.", es: "Alguien la lee en voz alta." }, bead: "large" },
          { title: { en: "The blessing", es: "La bendición" }, lead: s.lead, text: s.prayer, bead: "large" },
          { ...P("our-father"), bead: "small" }, { ...P(set === "tree" ? "glory-be" : "hail-mary"), bead: "small" }, WORD, P("sign-of-the-cross")];
      } };
    }
    if (name === "jesse") return window.BPM_JESSE?.devotion(i, D, base) || null;
    if (name === "unity") return window.BPM_WINTER?.devotion(i, base) || null;
    if (name === "wreath") {
      const wk = Math.min(4, Math.max(1, i.advent?.week || 1)), W = D.weeks[wk - 1];
      return { ...base, intro: `${L(D.explain)} ${L(D.family)}`, set: `w${wk}`, steps: () => [
        P("sign-of-the-cross"), HELP,
        { eyebrow: { en: `Advent · Week ${wk}`, es: `Adviento · Semana ${wk}` }, title: { en: "A word from Scripture", es: "Una palabra de la Escritura" }, ref: W.ref, note: { en: "Someone reads it aloud.", es: "Alguien la lee en voz alta." }, bead: "large" },
        { title: { en: "Light the candles", es: "Enciendan las velas" }, body: W.light, bead: "large" },
        { title: { en: "This week's prayer", es: "La oración de esta semana" }, text: { en: [W.prayer.en], es: [W.prayer.es] }, bead: "large" },
        { ...P("our-father"), bead: "small" },
        { vr: [{ v: { en: "Come, Lord Jesus!", es: "¡Ven, Señor Jesús!" }, r: { en: "Come, Lord Jesus!", es: "¡Ven, Señor Jesús!" } }], ref: "rev 22:20" },
        P("sign-of-the-cross"),
      ] };
    }
    return null;
  }

  /* ---------- drawn: the wreath (Advent), the wreath with the Christ candle (Christmas) ----------
     Built for any season: LOOK[season] draws the badge and says what tapping it explains. Lent can add its own. */
  const CANDLE = { violet: "#6b3fa0", rose: "#d97aa6", white: "#f4efe2" };
  let uid = 0; // each drawing has its own gradient ids: one in a hidden view must not blank the others
  function wreathSvg(lit, christ, size = 64, title = "") {
    const u = `sw${++uid}`;
    // the ring in perspective; candles going round: 1 front left, 2 back left, 3 back right (rose), 4 front right
    const pos = [[24.5, 53.5], [12.5, 44], [51.5, 44], [39.5, 53.5]], col = ["violet", "violet", "rose", "violet"];
    const leaf = (a, r, k) => { const x = 32 + 21 * Math.cos(a), y = 47 + 8 * Math.sin(a); return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="4.6" ry="2.1" transform="rotate(${((a * 180) / Math.PI + 90 + r).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${k ? "#4f8a52" : "#2f6a3a"}"/>`; };
    const leaves = Array.from({ length: 26 }, (_, j) => leaf((j / 26) * 2 * Math.PI, j % 2 ? 35 : -35, j % 3 === 0)).join("");
    const berries = [0.3, 1.25, 2.2, 3.4, 4.3, 5.4].map((a) => `<circle cx="${(32 + 21 * Math.cos(a)).toFixed(1)}" cy="${(47 + 8 * Math.sin(a) + 0.5).toFixed(1)}" r="1.3" fill="#b3282d"/>`).join("");
    const candle = (x, y, h, c, on, k) => `<g class="cdl"><rect x="${x - 2.9}" y="${y - h}" width="5.8" height="${h}" rx="1.4" fill="${CANDLE[c]}"/><rect x="${x - 1.6}" y="${y - h + 1.5}" width="1.3" height="${h - 3}" rx=".6" fill="#fff" opacity=".28"/>
      <path d="M${x} ${y - h}v-2" stroke="#3a2a18" stroke-width=".8"/>${on ? `<circle cx="${x}" cy="${y - h - 4.5}" r="5" fill="url(#${u}g)" class="glow"/><path class="fl" style="animation-delay:${-k * 0.37}s" d="M${x} ${y - h - 9.5}c1.9 2.6 2.7 4.3 2.7 5.6a2.7 2.7 0 0 1-5.4 0c0-1.3.8-3 2.7-5.6z" fill="url(#${u}f)"/>` : ""}</g>`;
    const back = [1, 2].map((k) => candle(...pos[k], 19, col[k], lit > k, k)).join(""), front = [0, 3].map((k) => candle(...pos[k], 19, col[k], lit > k, k)).join("");
    // the back half of the ring, the back candles, the centre candle, then the front half over their feet
    const half = (front) => `<g clip-path="url(#${u}${front ? "t" : "b"})"><ellipse cx="32" cy="47" rx="21" ry="8" fill="none" stroke="#2c5a33" stroke-width="5"/>${leaves}${berries}</g>`;
    return `<svg class="wreath" viewBox="5 7 54 54" width="${size}" height="${size}" role="img" aria-label="${esc(title)}"><defs>
      <radialGradient id="${u}g"><stop offset="0" stop-color="#ffd36b" stop-opacity=".75"/><stop offset="1" stop-color="#ffd36b" stop-opacity="0"/></radialGradient>
      <linearGradient id="${u}f" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f08a24"/><stop offset=".55" stop-color="#ffc83d"/><stop offset="1" stop-color="#fff3b0"/></linearGradient>
      <clipPath id="${u}b"><rect x="0" y="0" width="64" height="47"/></clipPath><clipPath id="${u}t"><rect x="0" y="47" width="64" height="17"/></clipPath></defs>
      ${half(false)}${back}${christ ? candle(32, 49, 23, "white", true, 5) : ""}${half(true)}${front}</svg>`;
  }
  const LOOK = {
    advent: (i) => ({ svg: (s) => wreathSvg(i.advent.candles, false, s, X(`Advent wreath, week ${i.advent.week}`, `Corona de Adviento, semana ${i.advent.week}`)),
      label: X(`Advent wreath, week ${i.advent.week}. Tap for this week's blessing`, `Corona de Adviento, semana ${i.advent.week}. Toca para la bendición de esta semana`) }),
    christmas: () => ({ svg: (s) => wreathSvg(4, true, s, X("Christmas wreath with the Christ candle", "Corona de Navidad con la vela de Cristo")),
      label: X("Christmas wreath. Tap for a Christmas blessing", "Corona de Navidad. Toca para una bendición de Navidad") }),
    // lent: (i) => ({ ... }) — a Lenten mark can be added here and Today will show it
  };
  function badge(i = info()) {
    const look = i.look && LOOK[i.look] && (i.look !== "advent" || i.advent) ? LOOK[i.look](i) : null;
    if (!look || !DATA?.wreath) return "";
    return `<button class="sbadge" data-seasonsheet aria-label="${esc(look.label)}">${look.svg(56)}</button>`;
  }
  function openSheet() {
    const i = info(), C = window.BPM, D = DATA?.wreath;
    if (!C?.sheet || !D) return;
    const speak = (t) => ("speechSynthesis" in window ? `<button class="ghost" data-speak-text="${esc(t)}">${esc(window.I18N?.T("listen") || "Listen")}</button>` : "");
    if (i.look === "christmas") {
      C.sheet(`<div class="sheet seasonsheet"><div class="sbig">${wreathSvg(4, true, 120)}</div>
        <span class="eyebrow">${esc(X("Christmas", "Navidad"))}</span><h2>${esc(X("The Christ candle", "La vela de Cristo"))}</h2>
        <p>${esc(L(D.christmas))}</p>
        <div class="gbtns">${window.BPM_JESSE?.christmasButton() || ""}<button class="qnext" data-seasondev="creche">${esc(X("Bless your Nativity scene or tree", "Bendice tu nacimiento o tu árbol"))}</button></div></div>`);
      return;
    }
    if (!i.advent) return;
    const wk = i.advent.week, W = D.weeks[Math.min(4, wk) - 1];
    C.sheet(`<div class="sheet seasonsheet"><div class="sbig">${wreathSvg(i.advent.candles, false, 120)}</div>
      <span class="eyebrow">${esc(X(`Advent · Week ${wk}`, `Adviento · Semana ${wk}`))}${i.advent.gaudete ? ` · Gaudete` : ""}</span><h2>${esc(L(D.title))}</h2>
      <p>${esc(L(D.explain))}</p>
      <h3>${esc(X("This week's blessing, for families", "La bendición de esta semana, para las familias"))}</h3>
      <p class="qmeta">${esc(L(D.family))}</p><p class="qmeta">${esc(L(W.light))}</p>
      <blockquote class="rprayer">${esc(L(W.prayer))}</blockquote><p class="gfoot">${esc(L(D.source))}</p>
      <div class="gbtns">${speak(L(W.prayer))}<button class="qnext" data-seasondev="wreath">${esc(X("Pray it step by step", "Rezar paso a paso"))}</button></div></div>`);
  }
  // open a seasonal devotion from anywhere: go to Pray, then press its tile in "This season" (once the list is drawn)
  function openDevotion(kind) {
    document.getElementById("pclose")?.click();
    const press = () => document.querySelector(`#view-pray .seasonsec [data-dev="${kind}"]`);
    if (location.hash !== "#pray") location.hash = "pray";
    let n = 0;
    const tick = () => { const b = press(); if (b) b.click(); else if (n++ < 40) setTimeout(tick, 75); };
    tick();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-seasonsheet]")) return openSheet();
    const d = e.target.closest("[data-seasondev]");
    if (d) openDevotion(d.dataset.seasondev);
  });

  /* ---------- the holy-day banner on Today (and its line in the first step of Start today) ---------- */
  const CHURCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v4M10 4.5h4"/><path d="M5 21V12l7-5 7 5v9"/><path d="M10 21v-4a2 2 0 0 1 4 0v4"/><path d="M3 21h18"/></svg>';
  const WHY = { saturday: ["Saturday", "sábado"], monday: ["Monday", "lunes"] };
  function notice(i = info()) {
    const o = i.obligation, name = (x) => X(...x.name);
    if (o?.binds && (!o.sunday || o.id === "nativity")) return { strong: true, head: X("Today is a Holy Day of Obligation", "Hoy es día de precepto"), sub: name(o) };
    if (o && !o.binds) {
      if (o.why === "moved") return { head: X("The Immaculate Conception is kept today", "Hoy se celebra la Inmaculada Concepción"), sub: X("December 8 fell on a Sunday, so the solemnity moved to today. This year it is not a holy day of obligation in the US.", "El 8 de diciembre cayó en domingo, así que la solemnidad pasó a hoy. Este año no es día de precepto en los Estados Unidos.") };
      return { head: name(o), sub: X(`Because it falls on a ${WHY[o.why][0]} this year, it is not a holy day of obligation in the US. Mass is still a beautiful way to keep the day.`, `Como este año cae en ${WHY[o.why][1]}, no es día de precepto en los Estados Unidos. Ir a Misa sigue siendo una hermosa manera de vivir el día.`) };
    }
    // Christmas and Mary, Mother of God: from the morning, so families can plan the evening's Mass (other vigils from 3 p.m.)
    if (i.eve && (i.hour >= 15 || i.eve.id === "nativity" || i.eve.id === "mother_of_god")) {
      return i.eve.id === "nativity"
        ? { head: X("Christmas Vigil Masses begin this evening", "Las Misas de Nochebuena comienzan esta tarde"), sub: X("Christmas is a holy day of obligation.", "La Navidad es día de precepto.") }
        : { head: X("Vigil Masses for tomorrow's holy day begin this evening", "Las Misas de vigilia de la fiesta de mañana comienzan esta tarde"), sub: X(`${name(i.eve)} is a holy day of obligation.`, `${name(i.eve)[0].toUpperCase()}${name(i.eve).slice(1)} es día de precepto.`) };
    }
    return null;
  }
  function banner(i = info()) {
    const n = notice(i);
    if (!n) return "";
    return `<section class="hdo${n.strong ? " on" : ""}" role="note"><span class="hdoic">${CHURCH}</span><span class="hdot"><b>${esc(n.head)}</b><span>${esc(n.sub)}</span></span>
      <a class="hdolink" href="#mass">${esc(X("Find a Mass near you", "Busca una Misa cerca de ti"))} ›</a></section>`;
  }
  const ritualNote = (i = info()) => { const n = notice(i); return n?.strong ? `<p class="hdoline">${CHURCH}<span>${esc(n.head)}. <a href="#mass">${esc(X("Find a Mass near you", "Busca una Misa cerca de ti"))}</a></span></p>` : ""; };

  /* ---------- the "Saint of the day" label, and whether a celebration is a saint to collect ---------- */
  // kind: the saints.json kind when the caller has it ("saint" | "mary" | "lord" | "other"), else worked out here
  function label(id, kind) {
    const rank = rankOf(id);
    kind ??= kindOf(id, "", rank);
    if (!id || !kind || kind === "saint") return null;
    if (rank === "solemnity" || GREAT.has(id)) return X("Today's solemnity", "La solemnidad de hoy");
    if (rank === "feast") return X("Today's feast", "La fiesta de hoy");
    if (HIGH.includes(rank)) return X("Today's celebration", "La celebración de hoy");
    return /memorial/.test(rank || "") ? X("Today's memorial", "La memoria de hoy") : null;
  }
  const isFeastId = (id, kind) => { const rank = rankOf(id); return isFeast({ id, rank, kind: kind ?? kindOf(id, "", rank) }); };
  // the person of the day on a feast: Our Lady on hers; the person the feast is about on the Lord's (from saints.json)
  function personFor(i, saint, P) {
    if (!i?.feast || !P) return null;
    if (i.feast.kind === "mary" && P["mary-mother-of-jesus"]) return "mary-mother-of-jesus";
    const first = (saint?.people || []).find((id) => P[id]);
    return i.feast.kind === "lord" ? first || null : null;
  }

  /* ---------- "This season" at the top of Pray ---------- */
  const ART_OF = { oant: "tissot_magnificat", andrew: "correggio_night" };
  function praySection(prayed = []) {
    const i = info();
    if (!DATA || !i.devotions.length) return "";
    const AR = window.BPM_ART;
    const tile = (k) => {
      if (k === "jesse") return window.BPM_JESSE?.tile(i, DATA.jesse) || ""; // jesse.js: the tree is its picture
      if (k === "unity") return window.BPM_WINTER?.tile(i, prayed.includes(k)) || ""; // winter.js
      const D = DATA[k] || {}, done = prayed.includes(k);
      let why = "", name = L(D.title), desc = L(D.desc), mins = 5;
      if (k === "oant") { const it = D.items[i.oAntiphon]; why = `${md2(i)} · ${it.latinTitle}`; desc = `${L(it.name)}. ${L(D.desc)}`; mins = 3; }
      if (k === "guadalupe") { const n = novenaDay(i, "12-03"); if (n >= 10) { why = X("Today is her feast", "Hoy es su fiesta"); name = L(D.feastTitle); desc = L(D.feastDesc); } else why = X(`Novena · Day ${n} of 9`, `Novena · Día ${n} de 9`); }
      if (k === "posadas") { const n = novenaDay(i, "12-16"), nw = D.nights?.[n - 1]; why = X(`Night ${n} of 9`, `Noche ${n} de 9`) + (nw ? ` · ${L(nw.title)}` : ""); mins = 10; }
      if (k === "andrew") { why = X(`Day ${novenaDay(i, "11-30")} of 25`, `Día ${novenaDay(i, "11-30")} de 25`); }
      if (k === "wreath") { why = X(`Advent · Week ${i.advent.week}`, `Adviento · Semana ${i.advent.week}`); name = X("Advent wreath blessing", "Bendición de la corona de Adviento"); desc = X("This week's candles and prayer, for families at home.", "Las velas y la oración de esta semana, para las familias en casa."); mins = 3; }
      if (k === "creche") { why = X("Christmas", "Navidad"); }
      const pic = AR?.item?.(D.art || ART_OF[k]);
      const art = k === "wreath" ? `<div class="art swart" aria-hidden="true">${wreathSvg(i.advent.candles, false, 96)}</div>` : pic ? AR.figure(pic, { nocap: true }) : "";
      return `<button class="gcard pcard feat${done ? " done" : ""}" data-dev="${k}">${art}<span class="pin"><span class="eyebrow">${esc(why)}</span><span class="gname">${esc(name)}</span><span class="gdesc">${esc(desc)}</span>
        <span class="gstat">${done ? `✓ ${esc(X("Prayed today", "Rezado hoy"))}` : esc(X(`about ${mins} min`, `unos ${mins} min`))}</span></span></button>`;
    };
    return `<section class="tsec seasonsec"><h2>${esc(X("This season", "En este tiempo"))}</h2><div class="gcards two">${i.devotions.map(tile).join("")}</div></section>`;
  }

  /* ---------- the day's colour as a thin accent under the header ---------- */
  function accent() {
    try { const c = info().color; if (c) document.documentElement.dataset.lit = c; else delete document.documentElement.dataset.lit; } catch { /* not drawn */ }
  }

  const api = {
    ready, info, today: (d) => info(d || new Date()), obligationOn, devotion, has, kindName, badge, banner, notice, ritualNote, label, isFeastId, personFor,
    praySection, openSheet, wreathSvg, kindOf, data: (k) => DATA?.[k] || null, get loaded() { return !!CAL; },
  };
  window.BPM_SEASON = api;
  ready();
})();
