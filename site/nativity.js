/* Christmas, day by day: a Nativity scene on Today that grows from Christmas Eve to the Baptism of the Lord. One
   figure or element arrives each day (data/nativity.json: a Scripture reference, a few lines and a question for
   kids); days that were missed are simply there, and any figure can be tapped to read its day. The Wise Men appear
   far away and come a little closer each day until Epiphany. The dates come from the calendar through season.js
   (US Epiphany on its Sunday, the Baptism of the Lord), so it works every year.
   Also: a "Merry Christmas" card from the family, drawn with the share machinery of share.js. The family name
   typed for it is kept on this device only ("nativity.family", outside the "bpm." keys the account backs up).
   Loaded after season.js and share.js, before today.js. Interface: window.BPM_NATIVITY. */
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
  const wday = (dk) => (((dnum(dk) + 4) % 7) + 7) % 7;
  // this device only: never under "bpm.", so the optional account never copies it
  const local = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const FAMILY = "nativity.family", SEEN = "nativity.seen";

  let DATA = null, readyP = null;
  function ready() {
    return (readyP ??= Promise.all([fetch("data/nativity.json").then((r) => (r.ok ? r.json() : null)).catch(() => null), window.BPM_SEASON?.ready?.().catch(() => null)])
      .then(([d]) => { DATA = d; return api; }));
  }

  /* ---------- the season's days ---------- */
  const S = () => window.BPM_SEASON;
  const hasId = (dk, id) => !!S()?.info(dk)?.celebrations?.some((c) => c.id === id);
  // US: the Epiphany is kept on the Sunday from January 2 to 8 (the calendar decides when it has loaded)
  function epiphanyOf(cy) {
    for (let d = `${cy + 1}-01-02`, i = 0; i < 7; i++, d = addDays(d, 1)) if (hasId(d, "epiphany")) return d;
    const j2 = `${cy + 1}-01-02`;
    return addDays(j2, (7 - wday(j2)) % 7);
  }
  // the Baptism of the Lord, the last day of Christmas (season.js reads it from the calendar)
  function baptismOf(cy) {
    const e = S()?.info(`${cy}-12-25`)?.christmasEnd;
    if (e) return e;
    const ep = epiphanyOf(cy);
    return +ep.slice(8) >= 7 ? addDays(ep, 1) : addDays(ep, 7);
  }
  // the whole season around a date, or null outside Christmas Eve … the Baptism of the Lord
  function seasonOf(when = new Date()) {
    if (!DATA) return null;
    const dk = typeof when === "string" ? when : dayKey(when), y = +dk.slice(0, 4), md = dk.slice(5);
    if (md < "12-24" && md > "01-20") return null;
    const cy = md >= "12-24" ? y : y - 1, start = `${cy}-12-24`, end = baptismOf(cy), ep = epiphanyOf(cy);
    if (dk < start || dk > end) return null;
    const days = [];
    let pre = 0, post = 0;
    for (let d = start; d <= end; d = addDays(d, 1)) {
      let id = DATA.fixed[d.slice(5)];
      if (d === end) id = DATA.last;
      else if (d === ep) id = DATA.epiphany;
      else if (!id) id = d < ep ? DATA.before[pre++] : DATA.after[post++];
      if (id && DATA.arrivals[id]) days.push({ dk: d, id });
    }
    const magiFrom = days.find((x) => x.id === "magi")?.dk || addDays(start, 5);
    return { dk, cy, start, end, ep, days, magiFrom, idx: days.findIndex((x) => x.dk === dk) };
  }
  // how far the Wise Men have come: 0 when they set out, 1 at Epiphany
  const magiAt = (s, dk) => (dk < s.magiFrom ? -1 : dk >= s.ep ? 1 : (dnum(dk) - dnum(s.magiFrom)) / Math.max(1, dnum(s.ep) - dnum(s.magiFrom)));
  // what is in the scene on a date: element → the day it arrived
  function sceneOn(s, dk) {
    const have = {};
    for (const d of s.days) { if (d.dk > dk) break; for (const el of DATA.arrivals[d.id].el) if (!(el in have) || d.id === "epiphany") have[el] = d; }
    return have;
  }

  /* ---------- the scene: drawn here, in the app's lapis and gold ---------- */
  let uid = 0;
  const f1 = (n) => +n.toFixed(1);
  const SKIN = "#f0cfa6", SKIN2 = "#d9a978";
  function halo(x, y, r, u) { return `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${u}hl)"/><circle cx="${x}" cy="${y}" r="${r * 0.72}" fill="none" stroke="#f3d27a" stroke-width=".7" opacity=".75"/>`; }
  function starShape(cx, cy, R, r, n = 4, rot = 0) {
    let d = "";
    for (let i = 0; i < n * 2; i++) { const a = rot + (Math.PI * i) / n - Math.PI / 2, k = i % 2 ? r : R; d += `${i ? "L" : "M"}${f1(cx + k * Math.cos(a))} ${f1(cy + k * Math.sin(a))}`; }
    return d + "Z";
  }
  // the three kings and a camel, feet on y = 0, facing right (towards the stable)
  function magiFigs(u) {
    const king = (x, robe, trim, skin, h, beard) => {
      const hy = -(h - 4.5);
      return `<g transform="translate(${x} 0)">
      <path d="M-6.5 0C-7 -9 -6 -${h - 12} -3.6 -${h - 9}H3.6C6 -${h - 12} 7 -9 6.5 0Z" fill="${robe}"/>
      <path d="M-6.5 0C-7 -6 -6.6 -11 -6 -14L6 -14C6.6 -11 7 -6 6.5 0Z" fill="${trim}" opacity=".3"/>
      <path d="M0 -${h - 9}V-2" stroke="${trim}" stroke-width=".9" opacity=".7"/>
      <circle cx="0" cy="${hy}" r="3.9" fill="${skin}"/>${beard ? `<path d="M-3.4 ${hy + 0.6}C-3 ${hy + 5.6} 3 ${hy + 5.6} 3.4 ${hy + 0.6}C2 ${hy + 2} -2 ${hy + 2} -3.4 ${hy + 0.6}Z" fill="${beard}"/>` : ""}
      <path d="M-3.9 ${hy - 2.4}L-4.6 ${hy - 8}L-2.2 ${hy - 5.4}L0 ${hy - 9}L2.2 ${hy - 5.4}L4.6 ${hy - 8}L3.9 ${hy - 2.4}Z" fill="#e7bf4f" stroke="#b8902c" stroke-width=".4"/>
      <rect x="4.4" y="-${h - 15}" width="4.6" height="3.8" rx=".6" fill="#e7bf4f" stroke="#a37b22" stroke-width=".4"/><circle cx="4.6" cy="-${h - 16.9}" r="1.6" fill="${skin}"/></g>`;
    };
    const camel = `<g fill="#b58c58"><path d="M-40 -15C-41 -24 -34 -30 -27 -27C-23 -33 -16 -33 -13 -26C-10 -27 -8 -31 -7 -36L-5 -42C-4 -45 -1 -45 0 -43L1 -39C1 -37 -1 -37 -2 -37L-4 -31C-5 -24 -8 -18 -12 -15Z"/>
      <rect x="-38" y="-16" width="2" height="16" rx=".8"/><rect x="-32" y="-16" width="2" height="16" rx=".8"/><rect x="-19" y="-16" width="2" height="16" rx=".8"/><rect x="-14" y="-16" width="2" height="16" rx=".8"/></g>
      <path d="M-31 -29C-28 -31 -22 -31 -20 -28L-21 -24H-30Z" fill="#a3262a"/><path d="M-31 -24H-20" stroke="#e7bf4f" stroke-width=".8"/>`;
    return `<g transform="translate(-22 0)">${camel}</g>${king(-13, "#2f6a4a", "#e7bf4f", "#c98f5f", 40, "#5a4030")}${king(-1, "#5b3391", "#e7bf4f", SKIN, 43, "#e9e2d6")}${king(11, "#a3262a", "#e7bf4f", "#8a5a3a", 41, "")}`;
  }
  // the order things are drawn in (back to front); "el" layers appear once their day has come
  const LAYERS = [
    { draw: (u) => `<rect width="360" height="220" fill="url(#${u}sky)"/><ellipse cx="200" cy="150" rx="210" ry="70" fill="url(#${u}hz)"/>
      ${[[22, 22], [64, 12], [118, 30], [150, 14], [238, 18], [340, 46], [330, 14], [90, 52]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 0.7 : 0.9}" fill="#fff" opacity="${i % 2 ? 0.55 : 0.8}"/>`).join("")}` },
    { el: "stars", draw: () => [[12, 40], [36, 8], [48, 34], [80, 22], [100, 8], [134, 44], [168, 26], [176, 6], [212, 10], [226, 34], [262, 8], [270, 52], [318, 62], [348, 30], [356, 8], [8, 64], [58, 58], [292, 70], [196, 30], [140, 4]]
      .map(([x, y], i) => i % 4 === 0 ? `<path d="${starShape(x, y, 2.2, 0.55)}" fill="#fff4cf"/>` : `<circle cx="${x}" cy="${y}" r="${i % 3 ? 0.8 : 1.1}" fill="#fff8e0" opacity="${i % 2 ? 0.7 : 0.95}"/>`).join("") },
    { el: "beam", draw: (u) => `<path d="M292 36L300 36L222 88L196 88Z" fill="url(#${u}bm)"/>` },
    { el: "star", draw: (u) => `<circle cx="296" cy="30" r="30" fill="url(#${u}sg)"/><path d="${starShape(296, 30, 13, 2.2, 4)}" fill="#fff4cc"/><path d="${starShape(296, 30, 6.5, 1.6, 4, Math.PI / 4)}" fill="#fff4cc" opacity=".85"/><circle cx="296" cy="30" r="2.6" fill="#fff"/>` },
    { el: "dove", draw: (u) => `<path d="M200 16L152 96H248Z" fill="url(#${u}dv)"/><g transform="translate(200 14) scale(.85)"><circle r="16" fill="url(#${u}sg)" opacity=".7"/>
      <path d="M-1 -1C-6 -9 -14 -11 -19 -8C-13 -7 -8 -3 -5 2Z M1 -1C6 -9 14 -11 19 -8C13 -7 8 -3 5 2Z" fill="#fff"/><ellipse cx="0" cy="2" rx="3.4" ry="6" fill="#fff"/><circle cx="0" cy="-3.4" r="2.2" fill="#fff"/><path d="M-2 8L0 12L2 8Z" fill="#f4efe6"/></g>` },
    { draw: () => `<path d="M0 116C34 98 66 100 98 110C128 119 150 112 186 104C222 96 262 98 296 106C320 112 342 106 360 100V220H0Z" fill="#283a74"/>` },
    { el: "town", draw: () => `<g fill="#34477f">${[[298, 96, 12, 10], [311, 92, 9, 14], [321, 98, 14, 8], [336, 94, 10, 12], [347, 99, 12, 8]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h + 6}" rx=".8"/>`).join("")}
      <path d="M311 92A4.5 4.5 0 0 1 320 92Z"/></g><g fill="#f5cf72">${[[301, 100], [314, 97], [314, 102], [325, 101], [339, 98], [350, 102]].map(([x, y]) => `<rect x="${x}" y="${y}" width="1.8" height="2.2" rx=".3"/>`).join("")}</g>` },
    { el: "river", draw: () => `<path d="M214 117C236 113 248 119 270 117C292 115 300 121 322 119C338 118 348 116 360 116" fill="none" stroke="#8fb4dc" stroke-width="2.2" stroke-linecap="round" opacity=".75"/><path d="M232 116H244M286 117H296" stroke="#e4f0ff" stroke-width=".8" stroke-linecap="round" opacity=".8"/>` },
    { draw: () => `<path d="M0 140C40 124 84 126 120 134C160 143 200 136 240 130C280 124 326 128 360 136V220H0Z" fill="#202f60"/>` },
    { el: "palms", draw: () => {
      const palm = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#16224a"><path d="M-1 0C0 -10 1 -20 3 -28L4.6 -28C3 -20 2 -10 1.6 0Z"/>
        <path d="M4 -28C-2 -32 -9 -31 -13 -26C-8 -28 -3 -28 4 -27Z M4 -28C8 -34 15 -34 19 -30C14 -31 9 -30 4 -27Z M4 -28C0 -36 -6 -38 -10 -36C-5 -35 -1 -32 4 -27Z M4 -28C9 -37 14 -39 17 -38C12 -36 8 -32 4 -27Z M4 -28C2 -22 -2 -19 -6 -18C-2 -21 1 -24 4 -27Z"/></g>`;
      return palm(30, 122, 0.85) + palm(52, 128, 1.05) + palm(342, 132, 0.8);
    } },
    { draw: (u) => `<path d="M0 182C60 170 120 172 200 176C280 172 320 170 360 180V220H0Z" fill="url(#${u}gr)"/>` },
    { el: "path", draw: () => `<path d="M20 116C34 128 30 142 44 156C58 170 82 184 118 192L146 196L146 201L114 199C74 191 46 176 34 160C22 144 26 128 16 117Z" fill="#d9c294" opacity=".2"/>` },
    { el: "home", draw: () => `<path d="M42 160C30 166 16 168 0 168V174C18 174 32 172 46 165Z" fill="#d9c294" opacity=".16"/>` },
    { el: "olive", draw: () => `<g transform="translate(348 192)"><path d="M-1.4 0C-1 -10 -3 -16 -1 -24H1.6C0 -16 2.4 -10 1.6 0Z" fill="#4a3628"/>
      <ellipse cx="0" cy="-28" rx="11" ry="8" fill="#5e7a5a"/><ellipse cx="-6" cy="-24" rx="7" ry="5" fill="#6d8a66"/><ellipse cx="6" cy="-31" rx="6" ry="4.5" fill="#738f6b"/>
      ${[[-4, -28], [3, -25], [7, -30], [-7, -23]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="#2f3b2a"/>`).join("")}</g>` },
    // the stable: warm inside, a thatched roof, a hay floor
    { draw: (u) => `<rect x="140" y="98" width="120" height="96" fill="url(#${u}in)"/>
      <path d="M152 100V194M168 100V194M184 100V194M216 100V194M232 100V194M248 100V194" stroke="#5c3a1e" stroke-width=".6" opacity=".22"/>
      <rect x="134" y="96" width="7" height="99" rx="1" fill="#5c3b20"/><rect x="259" y="96" width="7" height="99" rx="1" fill="#5c3b20"/>
      <rect x="136" y="100" width="128" height="5" fill="#6d4526"/>
      <path d="M116 108L200 64L284 108L276 114L200 76L124 114Z" fill="#a07a43"/>
      <path d="M116 108L200 64L284 108" fill="none" stroke="#c49b58" stroke-width="2" stroke-linejoin="round"/>
      <path d="M134 99L141 94M150 91L156 86M166 83L172 78M182 75L188 70M212 70L218 75M228 78L234 83M244 86L250 91M260 94L266 99" stroke="#6e5129" stroke-width="1" stroke-linecap="round"/>
      <path d="M124 114L200 76L276 114" fill="none" stroke="#5a3f20" stroke-width="1.2" opacity=".6"/>
      <ellipse cx="200" cy="194" rx="74" ry="6" fill="#c79c55"/><path d="M140 193l4 -3M152 195l3 -4M170 196l2 -4M232 196l2 -4M248 195l3 -4M258 193l3 -3" stroke="#e2bd72" stroke-width=".8"/>` },
    { el: "oxdonkey", draw: () => `<g transform="translate(160 152)"><path d="M-18 16C-19 4 -13 -6 -4 -10L-3 0C-1 6 0 12 0 16Z" fill="#5f3e2a"/>
        <path d="M-4 -10C2 -13 9 -10 12 -3L14.4 4C15 7 12.8 9.4 10 9.4H6C2 8.4 -1 4 -3 0Z" fill="#7a5236"/>
        <ellipse cx="11.4" cy="5.2" rx="4.2" ry="3.5" fill="#b08868"/><circle cx="10" cy="5.6" r=".6" fill="#4a3324"/><circle cx="13" cy="5.6" r=".6" fill="#4a3324"/>
        <circle cx="5" cy="-3" r="1" fill="#1f1612"/><ellipse cx="-3.4" cy="-8" rx="4.4" ry="1.8" transform="rotate(-24 -3.4 -8)" fill="#8a5f40"/>
        <path d="M-0.6 -10.6C-3 -14.6 -1.6 -18 1.4 -18.4M4.4 -11.4C5.4 -15.6 8.6 -16.8 10.4 -15" stroke="#efe5d2" stroke-width="1.8" fill="none" stroke-linecap="round"/></g>
      <g transform="translate(246 148)"><path d="M6 -6C12 -4 17 6 17 20H2C4 13 6 7 6 4Z" fill="#7f776c"/>
        <path d="M7 -6C1 -9 -5 -6 -8 0L-12.4 8C-13.4 11 -11.4 13.4 -8.4 13.4H-4.4C-0.4 12.4 4 8 6.4 4Z" fill="#9a9287"/>
        <path d="M3 -7.4L-0.4 -21L3.4 -20.4L6.6 -7.4Z M7.6 -6.6L9 -20.6L12.4 -18.4L10.6 -5Z" fill="#857d72"/><path d="M2.4 -10L0.8 -18M9.4 -9L10.4 -17.6" stroke="#4f4840" stroke-width=".9" stroke-linecap="round"/>
        <ellipse cx="-9" cy="10.2" rx="4.4" ry="3.4" fill="#d6cdbf"/><circle cx="-10.4" cy="10.6" r=".6" fill="#4a3f36"/>
        <circle cx="-0.6" cy="0" r="1" fill="#1f1612"/><path d="M8 -5C11 -3 13 0 14.6 4" stroke="#4f4840" stroke-width="1.6" stroke-linecap="round" fill="none"/></g>` },
    { el: "lantern", draw: (u) => `<circle cx="128" cy="124" r="14" fill="url(#${u}sg)"/><path d="M128 112V118" stroke="#3a2a18" stroke-width=".7"/>
      <path d="M124.6 119H131.4L130.6 129H125.4Z" fill="#f6cf6c" stroke="#7a5a20" stroke-width=".6"/><path d="M124 118.4H132M125 129.4H131" stroke="#7a5a20" stroke-width="1"/><path d="M126 118.4L128 116L130 118.4" fill="#7a5a20"/>` },
    { el: "manger", draw: (u) => `<ellipse cx="200" cy="170" rx="46" ry="30" fill="url(#${u}cg)"/>
      <path d="M184 194L192 178M216 194L208 178M184 178L192 194M208 194L216 178" stroke="#5c3b20" stroke-width="2" stroke-linecap="round"/>
      <path d="M182 170H218L213 182H187Z" fill="#7d5330"/><path d="M182 170H218" stroke="#5c3b20" stroke-width="1.4"/>
      <path d="M181 171C186 164 192 168 196 165C200 168 206 163 211 166C214 165 217 167 219 171Z" fill="#e7c26b"/>
      ${halo(192.5, 162.5, 6.2, u)}<path d="M191 164C192 160 207 159 209 163C210 166 194 168 191 164Z" fill="#fbf6ea"/><path d="M196 162.5C200 161.6 204 161.6 207 163" stroke="#e8dcc4" stroke-width=".6" fill="none"/>
      <circle cx="192.5" cy="162.5" r="3.3" fill="${SKIN}"/>` },
    { el: "gold", draw: () => `<g transform="translate(189 201)"><rect x="-5" y="-6" width="10" height="6" rx="1" fill="#e2b94d"/><path d="M-5.4 -6C-5 -9.5 5 -9.5 5.4 -6Z" fill="#f0cf6a"/><path d="M-5 -3H5" stroke="#a37b22" stroke-width=".6"/><circle cx="0" cy="-9" r=".9" fill="#a3262a"/></g>` },
    { el: "incense", draw: () => `<g transform="translate(200 202)"><path d="M-3.6 0C-5 -3 -4 -6 -2.4 -7H2.4C4 -6 5 -3 3.6 0Z" fill="#b98a4a"/><rect x="-3" y="-8.4" width="6" height="1.6" rx=".6" fill="#8a6430"/>
      <path d="M0 -9C-2 -12 2 -14 0 -17C-2 -20 1 -22 0 -24" fill="none" stroke="#f2ead8" stroke-width=".9" opacity=".7" stroke-linecap="round"/></g>` },
    { el: "myrrh", draw: () => `<g transform="translate(211 201)"><path d="M-2.4 0C-3.4 -3 -3 -6 -1.2 -7.2V-9.4H1.2V-7.2C3 -6 3.4 -3 2.4 0Z" fill="#8f3b46"/><rect x="-1.8" y="-11" width="3.6" height="1.8" rx=".5" fill="#e2b94d"/></g>` },
    { el: "holyfamily", draw: (u) => `<g transform="translate(172 193)">${halo(5, -39, 8.4, u)}
        <path d="M-13 0C-15 -12 -11 -26 -3 -33C3 -37 9 -35 11 -29C13 -21 13 -10 15 0Z" fill="#2c4c9c"/>
        <path d="M2 -30C8 -26 11 -14 12 0H15C13 -10 13 -21 11 -29Z" fill="#203c82"/>
        <path d="M-13 0C-12 -6 -9 -12 -5 -15C-2 -8 2 -3 6 0Z" fill="#3a5cad" opacity=".55"/>
        <ellipse cx="11.6" cy="-22" rx="2.6" ry="3.4" fill="${SKIN}" transform="rotate(-20 11.6 -22)"/>
        <path d="M-1.6 -34C-2 -42 3 -46 7.6 -45C11.6 -44 13 -40 12.2 -36L10 -31C8 -33 4 -34 -1.6 -31Z" fill="#f3efe4"/>
        <circle cx="7.4" cy="-38.6" r="3.9" fill="${SKIN}"/>
        <path d="M-3 -32C-4 -40 1 -47 7 -47C12 -47 14.4 -43 14 -39C12 -43 9 -44 6 -44C2 -44 -1 -40 -0.6 -33Z" fill="#2c4c9c"/></g>
      <g transform="translate(230 194)">${halo(0, -56.5, 8.4, u)}
        <path d="M-10 0C-11 -18 -9 -38 -5 -49H5.4C9 -38 11 -18 10.6 0Z" fill="#8a5a35"/>
        <path d="M-1 -49H5.4C9 -38 11 -18 10.6 0H3C4 -16 3 -34 -1 -49Z" fill="#5f3d24"/>
        <path d="M-10 0C-10.4 -6 -9.8 -12 -9 -16L-4 -14C-5 -9 -5 -4 -4 0Z" fill="#a06d45" opacity=".6"/>
        <ellipse cx="-8" cy="-34" rx="2.4" ry="3" fill="${SKIN2}"/>
        <circle cx="0" cy="-56" r="4.6" fill="${SKIN2}"/>
        <path d="M-4.2 -55C-4.4 -50 -1 -48 1 -48C3 -48 4.8 -51 4.6 -55C3 -52.6 -2.6 -52.6 -4.2 -55Z" fill="#4d3424"/>
        <path d="M-4.8 -56.4C-5.2 -61.6 4.8 -62.4 4.8 -56.6C3 -59 -3 -59 -4.8 -56.4Z" fill="#4d3424"/>
        <path d="M-10.4 -66C-12 -64 -12 -61 -10.6 -59.6M-10.6 -60L-12.4 2" stroke="#3b2a1a" stroke-width="1.7" fill="none" stroke-linecap="round"/></g>` },
    { el: "lamb", draw: () => `<g transform="translate(150 200)"><path d="M-7 0C-9 -3 -7 -7 -3 -7C-1 -9 3 -9 4 -6C7 -6 8 -2 6 0Z" fill="#f2ece0"/><ellipse cx="6.4" cy="-5.6" rx="2.6" ry="2" fill="#4a3f3a"/><path d="M5 -7.4L4 -8.6" stroke="#4a3f3a" stroke-width="1" stroke-linecap="round"/></g>` },
    { el: "angel", draw: (u) => `<g transform="translate(200 54)">${halo(0, -18, 7, u)}
      <path d="M-2 -12C-10 -20 -20 -18 -24 -12C-18 -12 -12 -8 -4 -4Z" fill="#f1d27c"/><path d="M2 -12C10 -20 20 -18 24 -12C18 -12 12 -8 4 -4Z" fill="#f1d27c"/>
      <path d="M-4 -6C-11 -11 -17 -10 -20 -8M4 -6C11 -11 17 -10 20 -8" stroke="#d9b14f" stroke-width=".7" fill="none"/>
      <path d="M-4.4 -12C-6 -6 -8 2 -9 6H9C8 2 6 -6 4.4 -12Z" fill="#f8f4ea"/><path d="M-9 6H9" stroke="#e7bf4f" stroke-width="1.2"/>
      <circle cx="0" cy="-16.4" r="3.8" fill="${SKIN}"/><path d="M-3.8 -16.6C-4 -21 4 -21 3.8 -16.6C2.6 -19 -2.6 -19 -3.8 -16.6Z" fill="#c98f3e"/>
      <path d="M3.4 -10L10 -15.4L11.6 -14L5 -8.4Z" fill="#e7bf4f"/><path d="M10 -15.4L13 -18.6L13.8 -14.6Z" fill="#e7bf4f"/></g>` },
    { el: "shepherds", draw: () => `<g transform="translate(294 194)"><path d="M-8 0C-10 -6 -8 -16 -2 -21C3 -24 7 -20 8 -14L9 0Z" fill="#6f7d58"/>
        <path d="M-7 -1C-6 -8 -3 -14 1 -16" stroke="#58644a" stroke-width="1" fill="none"/><ellipse cx="-6.6" cy="-13" rx="2" ry="2.6" fill="${SKIN2}"/>
        <circle cx="-2.4" cy="-24.6" r="3.6" fill="${SKIN2}"/><path d="M-6.2 -24.4C-6.6 -30 2 -31 1.6 -25L2 -21C0 -23.6 -3.4 -24.4 -6.2 -22Z" fill="#d9c49b"/><path d="M-4.6 -28H0.8" stroke="#a6875a" stroke-width=".9"/></g>
      <g transform="translate(318 194)"><path d="M-8 0C-9 -16 -7 -32 -4 -40H4C7 -32 9 -16 8 0Z" fill="#8b6a48"/><path d="M-8 0C-8 -8 -7.4 -14 -6.6 -18L6.6 -18C7.4 -14 8 -8 8 0Z" fill="#7a5a3a"/>
        <path d="M-6 -24H6" stroke="#5e4630" stroke-width="1.4"/><ellipse cx="-7.6" cy="-26" rx="2" ry="2.6" fill="${SKIN2}"/>
        <circle cx="0" cy="-44" r="4.2" fill="${SKIN2}"/><path d="M-5 -44C-5.4 -51 5.4 -51 5 -44L5.4 -37C3 -41 -3 -41 -5.4 -37Z" fill="#d9c49b"/><path d="M-4.8 -47.4H4.8" stroke="#a6875a" stroke-width="1"/>
        <path d="M-9 2L-9.6 -52C-9.6 -58 -14.6 -58 -14.6 -53.6" stroke="#5b4329" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>` },
    { el: "sheep", draw: () => {
      const sheep = (x, y, s, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})"><path d="M-6 0V-3.6M5 0V-3.6M-2.6 0V-3.4M2 0V-3.4" stroke="#3b3431" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M-9 -5C-11 -8 -9 -12 -5.6 -12C-4 -15 1 -15 2.4 -12.6C6 -13.6 9 -10.6 8 -7.4C9 -4 6 -2.6 3 -3.4C0 -1.6 -4 -1.8 -6 -3.4C-8 -2.6 -9.6 -3.4 -9 -5Z" fill="#f1ebdf"/>
        <ellipse cx="9.6" cy="-9.6" rx="2.8" ry="2.2" fill="#3b3431"/><path d="M8.6 -11.4L7 -12.6" stroke="#3b3431" stroke-width="1.2" stroke-linecap="round"/></g>`;
      return sheep(300, 210, 1.05, true) + sheep(328, 213, 1.15, true) + sheep(275, 214, 0.9, false);
    } },
    { el: "flowers", draw: () => [[14, 206, "#f3d36b"], [30, 212, "#f4c7d6"], [72, 214, "#fff"], [104, 210, "#f3d36b"], [262, 207, "#f4c7d6"], [350, 214, "#fff"], [120, 216, "#f4c7d6"], [50, 216, "#f3d36b"]]
      .map(([x, y, c]) => `<g transform="translate(${x} ${y})"><path d="M0 0V4" stroke="#4f7a4a" stroke-width=".8"/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="${f1(1.7 * Math.cos((a * Math.PI) / 180))}" cy="${f1(1.7 * Math.sin((a * Math.PI) / 180))}" r="1.25" fill="${c}"/>`).join("")}<circle r=".8" fill="#e0a43a"/></g>`).join("") },
    { el: "magi", draw: (u, o) => {
      // along the road, from the far hill to the stable door
      const P = [[24, 117, 0.24], [34, 136, 0.38], [44, 154, 0.52], [62, 172, 0.7], [84, 186, 0.86], [106, 199, 1]];
      const t = Math.max(0, Math.min(1, o.magi ?? 1)) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(t)), k = t - i;
      const [x, y, s] = P[i].map((v, j) => v + (P[i + 1][j] - v) * k);
      return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s.toFixed(3)})">${magiFigs(u)}</g>`;
    } },
  ];
  const DEFS = (u) => `<defs>
    <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1533"/><stop offset=".5" stop-color="#1c2d66"/><stop offset="1" stop-color="#3a4a8a"/></linearGradient>
    <radialGradient id="${u}hz"><stop offset="0" stop-color="#f2c46d" stop-opacity=".32"/><stop offset="1" stop-color="#f2c46d" stop-opacity="0"/></radialGradient>
    <radialGradient id="${u}sg"><stop offset="0" stop-color="#fff2c0" stop-opacity=".85"/><stop offset=".35" stop-color="#ffd877" stop-opacity=".35"/><stop offset="1" stop-color="#ffd877" stop-opacity="0"/></radialGradient>
    <radialGradient id="${u}cg"><stop offset="0" stop-color="#fff0b8" stop-opacity=".8"/><stop offset=".5" stop-color="#ffd877" stop-opacity=".3"/><stop offset="1" stop-color="#ffd877" stop-opacity="0"/></radialGradient>
    <radialGradient id="${u}hl"><stop offset="0" stop-color="#fff3c4" stop-opacity=".9"/><stop offset=".6" stop-color="#f3d27a" stop-opacity=".45"/><stop offset="1" stop-color="#f3d27a" stop-opacity="0"/></radialGradient>
    <radialGradient id="${u}in" cx=".5" cy=".75" r=".75"><stop offset="0" stop-color="#e6b264"/><stop offset=".6" stop-color="#a86d37"/><stop offset="1" stop-color="#5e3a1f"/></radialGradient>
    <radialGradient id="${u}gr" cx=".55" cy=".2" r=".7"><stop offset="0" stop-color="#6b5236"/><stop offset=".55" stop-color="#3c3a40"/><stop offset="1" stop-color="#262636"/></radialGradient>
    <linearGradient id="${u}bm" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c0" stop-opacity=".55"/><stop offset="1" stop-color="#fff2c0" stop-opacity="0"/></linearGradient>
    <linearGradient id="${u}dv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8e0" stop-opacity=".5"/><stop offset="1" stop-color="#fff8e0" stop-opacity="0"/></linearGradient></defs>`;
  // have: element → the day it arrived. o: { magi, focus (an arrival id), fresh (an arrival id), label, w, h, plain }
  function sceneSvg(have, o = {}) {
    const u = `nv${++uid}`;
    const body = LAYERS.map((ly) => {
      if (!ly.el) return ly.draw(u, o);
      const d = have[ly.el];
      if (!d) return "";
      if (o.plain) return ly.draw(u, o);
      const cls = ["nel", d.id === o.fresh ? "fresh" : "", d.id === o.focus ? "focus" : ""].filter(Boolean).join(" ");
      return `<g class="${cls}" data-arr="${esc(d.id)}" data-dk="${esc(d.dk)}">${ly.draw(u, o)}</g>`;
    }).join("");
    const size = o.w ? ` width="${o.w}" height="${o.h}"` : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220"${size} class="nsvg"${o.focus ? ` data-focus` : ""} role="img" aria-label="${esc(o.label || X("The Nativity scene", "El nacimiento"))}">${DEFS(u)}${body}</svg>`;
  }

  /* ---------- words ---------- */
  const md = (dk, o = { month: "long", day: "numeric" }) => new Date(dk + "T12:00").toLocaleDateString(window.I18N?.locale?.() || "en-US", o);
  function dayName(s, dk) {
    const i = s.days.findIndex((x) => x.dk === dk);
    if (dk.endsWith("12-24")) return X("Christmas Eve", "Nochebuena");
    if (dk.endsWith("12-25")) return X("Christmas Day", "Día de Navidad");
    if (dk === s.end) return X("The last day of Christmas", "El último día de la Navidad");
    return X(`Christmas · Day ${i}`, `Navidad · Día ${i}`);
  }
  // the day's feast, when it is one of the season's own (and not already the day's title)
  function feastOn(dk, A) {
    const ids = S()?.info(dk)?.celebrations?.map((c) => c.id) || [];
    const id = ids.find((x) => DATA.feasts[x]), f = id ? L(DATA.feasts[id]) : "";
    return f && f !== L(A?.title) ? f : "";
  }
  const firstSentence = (t) => (/^(.{40,}?[.!?])(\s|$)/.exec(t)?.[1] || t); // the first sentence (two when it is short)
  const count = (e) => { try { window.BPM_COUNT?.event(e); } catch { /* counting never gets in the way */ } };
  // "Share the app": the plain address with its tag (docs/LINKS.md: xmascard, xmascard-es), by the phone's share sheet
  // or copied
  const appUrl = () => `${(window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/").replace(/\/?$/, "/")}?from=xmascard${window.I18N?.lang === "es" ? "-es" : ""}`;
  const shareAppHtml = () => `<p class="nshareapp"><button type="button" data-natapp>${esc(X("Share the app", "Compartir la app"))}</button><span class="qmeta" aria-live="polite"></span></p>`;
  async function shareApp(btn) {
    const url = appUrl(), say = (t) => { const m = btn.parentElement?.querySelector("span"); if (m) m.textContent = t; };
    count("nativity/shareapp");
    const text = X("A few quiet minutes with God every day: today’s Gospel, the saint, a short game, a prayer. Free, no ads, no account.",
      "Unos minutos de calma con Dios cada día: el Evangelio de hoy, el santo, un juego corto y una oración. Gratis, sin anuncios y sin registrarte.");
    if (navigator.share) {
      try { await navigator.share({ title: "The Daily Catholic", text, url }); return; } catch (e) { if (e?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); say(X("Link copied", "Enlace copiado")); } catch { say(url); }
  }

  /* ---------- on Today ---------- */
  function cardHtml(s) {
    const today = s.days[s.idx], A = DATA.arrivals[today.id], have = sceneOn(s, s.dk), feast = feastOn(s.dk, A);
    const seen = local.get(SEEN, "") === s.dk;
    const dots = s.days.map((d, i) => {
      if (d.dk > s.dk) return `<li class="nfut" aria-hidden="true"><span></span></li>`;
      const a = DATA.arrivals[d.id];
      return `<li><button class="nday${d.dk === s.dk ? " on" : ""}" data-natopen="${esc(d.dk)}" aria-label="${esc(`${md(d.dk)}: ${L(a.title)}`)}"${d.dk === s.dk ? ` aria-current="date"` : ""}>${+d.dk.slice(8)}</button></li>`;
    }).join("");
    return `<section class="tcard nativ" id="nativity" aria-labelledby="nat-h">
      <span class="eyebrow">${esc(dayName(s, s.dk))}</span>
      <h2 id="nat-h">${esc(L(A.title))}</h2>
      ${feast ? `<p class="nfeast">${esc(feast)}</p>` : ""}
      <div class="nscene${seen ? "" : " isnew"}">${sceneSvg(have, { magi: magiAt(s, s.dk), fresh: seen ? null : today.id, label: X(`The Nativity scene on ${md(s.dk)}. Tap a figure to read its day.`, `El nacimiento el ${md(s.dk)}. Toca una figura para leer su día.`) })}</div>
      <p class="nlead">${esc(firstSentence(L(A.text)))}</p>
      <div class="gbtns"><button class="qnext" data-natopen="${esc(s.dk)}">${esc(s.dk.endsWith("12-24") && new Date().getHours() >= 16 ? X("Read tonight's story", "Leer la historia de esta noche") : X("Read today's story", "Leer la historia de hoy"))}</button>
        <button class="ghost" data-natcard>${esc(X("Make a card", "Hacer una tarjeta"))}</button></div>
      <div class="nwrap"><span class="qmeta">${esc(X("The days so far · tap one to read it", "Los días hasta hoy · toca uno para leerlo"))}</span><ol class="ndays">${dots}</ol></div>
    </section>`;
  }
  function slot() { return `<div class="natslot" hidden></div>`; }
  async function mount(root) {
    const el = root?.querySelector(".natslot");
    if (!el) return;
    const md = dayKey(new Date()).slice(5);
    if (md < "12-24" && md > "01-20") { el.hidden = true; el.innerHTML = ""; return; } // out of season: nothing to fetch
    await ready();
    if (!el.isConnected) return;
    const s = seasonOf(new Date());
    if (!s || s.idx < 0) { el.hidden = true; el.innerHTML = ""; return; }
    el.innerHTML = cardHtml(s); el.hidden = false;
  }

  /* ---------- one day, in a sheet ---------- */
  async function openDay(dk) {
    await ready();
    const C = window.BPM, s = seasonOf(new Date());
    if (!C?.sheet || !s) return;
    const i = s.days.findIndex((x) => x.dk === dk);
    if (i < 0 || dk > s.dk) return;
    const d = s.days[i], A = DATA.arrivals[d.id], feast = feastOn(dk, A), es = window.I18N?.lang === "es";
    const prev = s.days[i - 1], next = s.days[i + 1] && s.days[i + 1].dk <= s.dk ? s.days[i + 1] : null;
    const creche = S()?.info(dk)?.devotions?.includes("creche") && dk === s.dk;
    C.sheet(`<div class="sheet natsheet">
      <div class="nscene big">${sceneSvg(sceneOn(s, dk), { magi: magiAt(s, dk), focus: d.id, label: X(`The Nativity scene on ${md(dk)}`, `El nacimiento el ${md(dk)}`) })}</div>
      <span class="eyebrow">${esc(dayName(s, dk))} · ${esc(md(dk))}</span><h2>${esc(L(A.title))}</h2>
      ${feast ? `<p class="nfeast">${esc(feast)}</p>` : ""}
      <h3 class="nref">${esc(C.refLabel?.(A.ref) || A.ref)}</h3>
      ${es ? "" : `<blockquote class="nverse" data-natref="${esc(A.ref)}">…</blockquote>`}
      <p class="ntext">${esc(L(A.text))}</p>
      <div class="nask"><span class="eyebrow">${esc(X("For the kids", "Para los niños"))}</span><p>${esc(L(A.ask))}</p></div>
      ${creche ? `<div class="gbtns"><button class="ghost" data-seasondev="creche">${esc(X("Bless your Nativity scene or tree", "Bendice tu nacimiento o tu árbol"))}</button></div>` : ""}
      <div class="gbtns nnav">${prev ? `<button class="ghost" data-natopen="${esc(prev.dk)}">‹ ${esc(md(prev.dk, { month: "short", day: "numeric" }))}</button>` : ""}
        <button class="ghost" data-natcard>${esc(X("Make a Christmas card", "Hacer una tarjeta de Navidad"))}</button>
        ${next ? `<button class="ghost" data-natopen="${esc(next.dk)}">${esc(md(next.dk, { month: "short", day: "numeric" }))} ›</button>` : ""}</div>
      <p class="gfoot">${esc(L(DATA.about))} ${esc(L(DATA.source))}</p>${shareAppHtml()}</div>`);
    count("nativity/day/opened");
    if (dk === s.dk && local.get(SEEN, "") !== dk) {
      local.set(SEEN, dk);
      document.querySelector("#nativity .nscene.isnew")?.classList.remove("isnew");
    }
    if (!es && C.loadBible) {
      C.loadBible().then(() => {
        const q = document.querySelector(`.natsheet [data-natref="${A.ref}"]`), r = C.parseRef(A.ref);
        if (q && r) q.textContent = C.verses(r).filter((v) => v.v).map((v) => v.t).join(" ");
      }).catch(() => { document.querySelector(".natsheet [data-natref]")?.remove(); });
    }
  }

  /* ---------- the Christmas card ---------- */
  // which greetings a date can send: Christmas from Christmas Eve, the New Year from January 1, Epiphany from its day
  function cardKinds(s) {
    const k = ["christmas"];
    if (s.dk.slice(5) < "12-24") { k.push("newyear"); if (s.dk >= s.ep) k.push("epiphany"); }
    return k;
  }
  const cardDefault = (s) => { const k = cardKinds(s); return k.includes("epiphany") ? "epiphany" : k.includes("newyear") && s.dk < s.ep ? "newyear" : "christmas"; };
  const cleanFamily = (v) => String(v ?? "").normalize("NFC").replace(/[^\p{L}\p{M}\p{N} .,'’&-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40).trim();
  function fromLine(name) {
    const n = cleanFamily(name);
    if (!n) return "";
    if (/^(the|la|los|las) |famil(y|ia)/i.test(n)) return X(`With love, ${n.replace(/^The /, "the ")}`, `Con cariño, ${n.replace(/^(La|Los|Las) /, (m) => m.toLowerCase())}`);
    return X(`With love, the ${n} family`, `Con cariño, la familia ${n}`);
  }
  // the scene the card shows: Christmas night, with the star and the angels; the Wise Men on the Epiphany card
  function cardScene(kind) {
    const els = ["holyfamily", "star", "manger", "angel", "shepherds", "sheep", "oxdonkey", "stars", "lantern"];
    if (kind === "epiphany") els.push("magi", "beam", "gold", "incense", "myrrh");
    if (kind === "newyear") els.push("town");
    const have = {};
    els.forEach((e) => (have[e] = { id: e, dk: "" }));
    return sceneSvg(have, { magi: 1, plain: true, w: 1440, h: 880 });
  }
  function sceneImage(kind) {
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im); im.onerror = () => res(null);
      im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(cardScene(kind));
    });
  }
  async function verseText(ref) {
    const C = window.BPM;
    if (window.I18N?.lang === "es" || !C?.loadBible) return "";
    try { await C.loadBible(); const r = C.parseRef(ref); return r ? C.verses(r).filter((v) => v.v).map((v) => v.t).join(" ").replace(/^‘|’$/g, "") : ""; } catch { return ""; }
  }
  async function drawCard(kind, name, fmt) {
    const SH = window.BPM_SHARE, K = DATA.cards[kind], es = window.I18N?.lang === "es";
    try { await document.fonts.ready; await Promise.all([`700 80px "Alegreya SC"`, `italic 400 40px "Alegreya"`, `500 40px "Alegreya Sans"`, `700 40px "Alegreya Sans"`].map((f) => document.fonts.load(f))); } catch { /* fallback serif */ }
    const P = SH.palette("white"), sq = fmt === "square", W = 1080, H = sq ? 1080 : 1920;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"), im = await sceneImage(kind), text = es ? L(K.greet) : await verseText(K.ref);
    const ref = window.BPM?.refLabel?.(K.ref) || K.ref;
    g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
    // the scene, full width (square: a little of the sky above the star is left out)
    // (Story: the whole scene, with more night sky above it)
    const artH = sq ? 600 : 880;
    g.fillStyle = "#0d1533"; g.fillRect(0, 0, W, artH);
    if (!sq) [[90, 60, 2.4], [260, 150, 1.8], [420, 40, 2], [610, 120, 2.6], [760, 50, 1.8], [940, 140, 2.2], [1010, 30, 1.6], [170, 200, 1.6], [520, 190, 1.8], [860, 210, 1.6]]
      .forEach(([x, y, r], i) => { g.globalAlpha = i % 2 ? 0.55 : 0.85; g.fillStyle = "#fff8e0"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; });
    if (im) {
      const k = sq ? Math.max(W / 360, artH / 220) : W / 360, dw = 360 * k, dh = 220 * k;
      g.save(); g.beginPath(); g.rect(0, 0, W, artH); g.clip(); g.imageSmoothingQuality = "high";
      g.drawImage(im, (W - dw) / 2, artH - dh, dw, dh); g.restore();
    } else { g.fillStyle = "#1c2d66"; g.fillRect(0, 0, W, artH); }
    g.fillStyle = P.goldb; g.fillRect(0, artH, W, 6);
    // greeting, the family, the verse
    const cx = W / 2, maxW = W - (sq ? 150 : 180);
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    const wrap = (t, font, size, min, lines) => { for (let s = size; s >= min; s -= 2) { g.font = font(s); const l = wrapLines(g, t, maxW); if (l.length <= lines) return { s, l }; } g.font = font(min); return { s: min, l: wrapLines(g, t, maxW).slice(0, lines) }; };
    const head = wrap(L(K.head), (s) => `700 ${s}px "Alegreya SC", "Alegreya", Georgia, serif`, sq ? 84 : 128, 56, 2);
    const from = fromLine(name);
    const fl = from ? wrap(from, (s) => `italic 400 ${s}px "Alegreya", Georgia, serif`, sq ? 44 : 56, 30, 2) : null;
    const vl = text ? wrap(es ? text : `“${text}”`, (s) => `${es ? "" : "italic "}400 ${s}px "Alegreya", Georgia, serif`, sq ? 34 : 46, 26, sq ? 3 : 4) : null;
    const parts = [
      { h: head.l.length * head.s * 1.05, draw: (y) => { g.font = `700 ${head.s}px "Alegreya SC", "Alegreya", Georgia, serif`; g.fillStyle = P.ink; head.l.forEach((l, i) => g.fillText(l, cx, y + head.s * 0.86 + i * head.s * 1.05)); } },
      fl && { gap: sq ? 10 : 18, h: fl.l.length * fl.s * 1.2, draw: (y) => { g.font = `italic 400 ${fl.s}px "Alegreya", Georgia, serif`; g.fillStyle = P.gold; fl.l.forEach((l, i) => g.fillText(l, cx, y + fl.s * 0.9 + i * fl.s * 1.2)); } },
      { gap: sq ? 22 : 40, h: 16, draw: (y) => ornamentLine(g, cx, y + 8, sq ? 220 : 300, P.goldb) },
      vl && { gap: sq ? 20 : 38, h: vl.l.length * vl.s * 1.28, draw: (y) => { g.font = `${es ? "" : "italic "}400 ${vl.s}px "Alegreya", Georgia, serif`; g.fillStyle = P.ink; vl.l.forEach((l, i) => g.fillText(l, cx, y + vl.s * 0.9 + i * vl.s * 1.28)); } },
      { gap: vl ? (sq ? 8 : 16) : (sq ? 20 : 38), h: sq ? 34 : 42, draw: (y) => { const rs = sq ? 28 : 36; g.font = `500 ${rs}px "Alegreya Sans", sans-serif`; g.fillStyle = P.muted; g.fillText(vl && !es ? `— ${ref}` : es ? `cf. ${ref}` : ref, cx, y + rs); } },
    ].filter(Boolean);
    const total = parts.reduce((a, p, i) => a + p.h + (i ? p.gap || 0 : 0), 0);
    const footH = sq ? 120 : 330, top = artH + 6, room = H - footH - top;
    let y = top + Math.max(sq ? 26 : 50, (room - total) / 2);
    parts.forEach((p, i) => { if (i) y += p.gap || 0; p.draw(y); y += p.h; });
    // the brand, kept above the bottom of a Story where the reply bar sits
    const host = (window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/").replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
    g.font = `700 ${sq ? 36 : 48}px "Alegreya SC", "Alegreya", Georgia, serif`; g.fillStyle = P.gold; g.fillText("The Daily Catholic", cx, H - (sq ? 66 : 270));
    g.font = `500 ${sq ? 26 : 34}px "Alegreya Sans", sans-serif`; g.fillStyle = P.muted; g.fillText(host, cx, H - (sq ? 30 : 222));
    return new Promise((res) => { try { cv.toBlob(res, "image/png"); } catch { res(null); } });
  }
  function wrapLines(g, text, max) {
    const words = String(text).split(/\s+/).filter(Boolean), out = [];
    let line = "";
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (!line || g.measureText(t).width <= max) line = t; else { out.push(line); line = w; } }
    if (line) out.push(line);
    return out;
  }
  function ornamentLine(g, cx, y, w, color) {
    g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx - w / 2, y); g.lineTo(cx - 16, y); g.moveTo(cx + 16, y); g.lineTo(cx + w / 2, y); g.stroke();
    g.beginPath(); g.moveTo(cx, y - 8); g.lineTo(cx + 8, y); g.lineTo(cx, y + 8); g.lineTo(cx - 8, y); g.closePath(); g.fill(); g.restore();
  }
  const KIND = { christmas: ["Christmas", "Navidad"], newyear: ["New Year", "Año Nuevo"], epiphany: ["Epiphany", "Reyes"] };
  async function openCard() {
    await ready();
    const C = window.BPM, s = seasonOf(new Date());
    if (!C?.sheet || !s || !window.BPM_SHARE) return;
    const kinds = cardKinds(s);
    let kind = cardDefault(s);
    const fid = `natfam-${++uid}`;
    C.sheet(`<div class="sheet natcard">
      <span class="eyebrow">${esc(X("A card from your family", "Una tarjeta de tu familia"))}</span>
      <h2>${esc(X("Merry Christmas from our family", "¡Feliz Navidad de parte de nuestra familia!"))}</h2>
      <p class="qmeta">${esc(X("A picture with the Nativity scene and a verse, to send to family and friends.", "Una imagen con el nacimiento y un saludo, para enviar a familiares y amigos."))}</p>
      ${kinds.length > 1 ? `<div class="shx-seg nkind" role="group" aria-label="${esc(X("Greeting", "Saludo"))}">${kinds.map((k) => `<button data-natkind="${k}" aria-pressed="${k === kind}" class="${k === kind ? "on" : ""}">${esc(X(...KIND[k]))}</button>`).join("")}</div>` : ""}
      <div class="chpanel"><label for="${fid}">${esc(X("Your family name (optional)", "El apellido de tu familia (opcional)"))}</label>
        <div class="chrow"><input id="${fid}" type="text" maxlength="40" autocomplete="family-name" enterkeyhint="done" value="${esc(cleanFamily(local.get(FAMILY, "")))}" placeholder="${esc(X("e.g. Garcia", "p. ej. García"))}">
        <button class="qnext" data-natmake>${esc(X("Make the card", "Hacer la tarjeta"))}</button></div>
        <p class="qmeta nfrom" aria-live="polite"></p>
        <p class="qmeta">${esc(X("Kept on this device only. It is never sent anywhere.", "Se guarda solo en este dispositivo. Nunca se envía a ningún lado."))}</p></div></div>`);
    count("nativity/card/opened");
    const box = document.querySelector(".natcard"), input = box.querySelector("input"), fromEl = box.querySelector(".nfrom");
    const showFrom = () => { const f = fromLine(input.value); fromEl.textContent = f ? X(`The card will say: “${f}”`, `La tarjeta dirá: «${f}»`) : ""; };
    showFrom();
    input.addEventListener("input", showFrom);
    box.querySelectorAll("[data-natkind]").forEach((b) => b.addEventListener("click", () => {
      kind = b.dataset.natkind;
      box.querySelectorAll("[data-natkind]").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
    }));
    const make = () => {
      const n = cleanFamily(input.value); input.value = n; local.set(FAMILY, n); showFrom();
      count(`nativity/card/${kind}`);
      const K = DATA.cards[kind];
      const pv = window.BPM_SHARE.preview((fmt) => drawCard(kind, n, fmt), { title: X("Your Christmas card", "Tu tarjeta de Navidad"), name: `daily-catholic-${kind}`, label: `${L(K.head)}${fromLine(n) ? `. ${fromLine(n)}` : ""}` });
      pv?.el?.querySelector(".shx-box")?.insertAdjacentHTML("beforeend", shareAppHtml());
    };
    box.querySelector("[data-natmake]").addEventListener("click", make);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); make(); } });
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("[data-natopen], [data-natcard], [data-natapp], .nscene .nel");
    if (!t) return;
    if (t.matches("[data-natapp]")) return void shareApp(t);
    if (t.matches("[data-natcard]")) return void openCard();
    if (t.matches("[data-natopen]")) return void openDay(t.dataset.natopen);
    if (t.closest(".natsheet")) { if (t.dataset.dk) openDay(t.dataset.dk); return; }
    openDay(t.dataset.dk);
  });

  const api = { ready, seasonOf, sceneOn, sceneSvg, slot, mount, openDay, openCard, drawCard, cardKinds, fromLine, magiAt };
  window.BPM_NATIVITY = api;
})();
