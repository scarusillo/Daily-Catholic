/* Sharing that brings friends in: the Daily Story card (today's painting, feast and Gospel line, 1080×1920 for
   Stories and 1080×1080 for the feed), game results drawn over the day's painting, and "Beat my score" challenge
   links. Everything is drawn on this device with <canvas> from same-origin files: no server, no third party,
   works offline. A challenge travels whole inside the link (#play/<game>?c=<result>&d=<YYYYMMDD>&n=<name>). */
(() => {
  "use strict";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SITE = () => window.BPM_CONFIG?.siteUrl || "https://thedailycatholicapp.com/";
  const HOST = () => SITE().replace(/^https?:\/\//, "").replace(/\/$/, "");
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const longDate = (dk, o = { month: "long", day: "numeric", year: "numeric" }) => new Date(dk + "T12:00").toLocaleDateString(window.I18N?.locale?.() || "en-US", o);
  const GAME_IDS = ["loaves", "links", "pilgrim", "threads", "tap"];

  /* ---------- colours: the app's own, light or dark as the person sees it, and the day's liturgical colour ---------- */
  function isDark() {
    const t = document.documentElement.dataset.theme;
    if (t === "dark" || t === "light") return t === "dark";
    try { return matchMedia("(prefers-color-scheme: dark)").matches; } catch { return false; }
  }
  const PAL = {
    light: { bg: "#f5efe3", bg2: "#ece3d0", surface: "#fffdf8", ink: "#1f1b16", muted: "#5d5546", faint: "#8a8170", line: "#d9cdb5", gold: "#8a6212", goldb: "#c99a2e", miss: "#e6dcc8", veil: "rgba(245,239,227,.80)" },
    dark: { bg: "#121318", bg2: "#1a1b22", surface: "#1b1c23", ink: "#ece7dc", muted: "#aaa293", faint: "#7d7769", line: "#4a4d58", gold: "#dcb865", goldb: "#e2c072", miss: "#33353f", veil: "rgba(18,19,24,.80)" },
  };
  // the band shows the colour itself; the result squares use an accent of it that reads on the card (white → gold)
  const BAND = { green: "#3c7a4a", violet: "#6b3fa0", white: "#ebe3c8", red: "#b3282d", rose: "#d97aa6", black: "#2b2b2b" };
  const ACCENT = {
    light: { green: "#2f6b3d", violet: "#5b3391", white: "#9a6f10", red: "#a3262a", rose: "#b04f7e", black: "#3a3a3a" },
    dark: { green: "#79b989", violet: "#ad8fe0", white: "#dcb865", red: "#e8807a", rose: "#e6a0c2", black: "#c4c4c4" },
  };
  const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ""); const n = m ? parseInt(m[1], 16) : 0x888888; return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `#${A.map((v, i) => Math.round(v * t + B[i] * (1 - t)).toString(16).padStart(2, "0")).join("")}`; };
  const lum = (h) => { const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  function palette(litKey) {
    const mode = isDark() ? "dark" : "light", P = { ...PAL[mode], mode };
    const k = ACCENT[mode][litKey] ? litKey : "white";
    P.lit = k; P.band = BAND[k]; P.acc = ACCENT[mode][k];
    P.tint = mix(P.acc, P.bg, mode === "dark" ? 0.26 : 0.2);
    // the four Lineage Links grades: one hue, four steps of brightness
    P.ramp = (mode === "dark" ? [0.38, 0.6, 0.8, 1] : [0.25, 0.5, 0.75, 1]).map((t) => mix(P.acc, mode === "dark" ? "#0c0d11" : "#ffffff", t));
    return P;
  }

  /* ---------- drawing helpers ---------- */
  const FONTS = [`700 80px "Alegreya SC"`, `500 40px "Alegreya SC"`, `700 80px "Alegreya"`, `400 40px "Alegreya"`, `italic 400 40px "Alegreya"`, `500 40px "Alegreya Sans"`, `700 40px "Alegreya Sans"`];
  async function fontsReady() {
    try { await document.fonts.ready; await Promise.all(FONTS.map((f) => document.fonts.load(f))); } catch { /* the fallback serif is used */ }
  }
  const imgs = new Map();
  // only files from this site are drawn: nothing is ever fetched from anywhere else, and the canvas stays shareable
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    let u; try { u = new URL(src, location.href); } catch { return Promise.resolve(null); }
    if (u.origin !== location.origin) return Promise.resolve(null);
    if (!imgs.has(u.href)) imgs.set(u.href, new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = u.href; }));
    return imgs.get(u.href);
  }
  // a painting cropped to fill a box, kept on the painting's point of interest ("50% 30%")
  function cover(g, im, x, y, w, h, pos) {
    const [px, py] = String(pos || "50% 30%").split(/\s+/).map((v) => Math.max(0, Math.min(100, parseFloat(v))));
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(im, x + (w - dw) * ((isNaN(px) ? 50 : px) / 100), y + (h - dh) * ((isNaN(py) ? 30 : py) / 100), dw, dh);
    g.restore();
  }
  const spacing = (g, px) => { try { g.letterSpacing = `${px}px`; } catch { /* older browsers */ } };
  function wrap(g, text, max) {
    const words = String(text).split(/\s+/).filter(Boolean), lines = [];
    let line = "";
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (!line || g.measureText(t).width <= max) line = t; else { lines.push(line); line = w; } }
    if (line) lines.push(line);
    return lines;
  }
  // the largest size (down to min) at which the text fits in maxLines; past that, the last line ends in "…"
  function fitWrap(g, text, font, size, min, max, maxLines) {
    for (let s = size; s >= min; s -= 2) {
      g.font = font(s);
      const l = wrap(g, text, max);
      if (l.length <= maxLines && l.every((x) => g.measureText(x).width <= max)) return { size: s, lines: l };
    }
    g.font = font(min);
    let l = wrap(g, text, max);
    if (l.length > maxLines) {
      l = l.slice(0, maxLines);
      let last = l[maxLines - 1];
      while (g.measureText(`${last}…`).width > max && last.includes(" ")) last = last.replace(/\s+\S+$/, "");
      l[maxLines - 1] = `${last.replace(/[,;:.]$/, "")}…`;
    }
    return { size: min, lines: l };
  }
  function crossMark(g, cx, cy, h, color, w = h * 0.12) {
    g.save(); g.strokeStyle = color; g.lineWidth = w; g.lineCap = "round";
    g.beginPath(); g.moveTo(cx, cy - h / 2); g.lineTo(cx, cy + h / 2); g.moveTo(cx - h * 0.3, cy - h * 0.18); g.lineTo(cx + h * 0.3, cy - h * 0.18); g.stroke(); g.restore();
  }
  // a short gold rule with a small diamond: the divider of the app's cards
  function ornament(g, cx, y, w, color) {
    g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx - w / 2, y); g.lineTo(cx - 16, y); g.moveTo(cx + 16, y); g.lineTo(cx + w / 2, y); g.stroke();
    g.beginPath(); g.moveTo(cx, y - 8); g.lineTo(cx + 8, y); g.lineTo(cx, y + 8); g.lineTo(cx - 8, y); g.closePath(); g.fill(); g.restore();
  }
  function brand(g, cx, y, P, size = 46) {
    g.save(); g.textAlign = "left"; g.textBaseline = "alphabetic"; g.font = `700 ${size}px "Alegreya SC", "Alegreya", Georgia, serif`; spacing(g, size * 0.06);
    const t = "The Daily Catholic", tw = g.measureText(t).width, gap = size * 0.78, x = cx - (tw + gap) / 2;
    crossMark(g, x + size * 0.18, y - size * 0.34, size * 0.92, P.gold, size * 0.13);
    g.fillStyle = P.gold; g.fillText(t, x + gap, y); spacing(g, 0); g.restore();
  }
  const blobOf = (cv) => new Promise((res) => cv.toBlob(res, "image/png"));
  const canvas = (W, H) => { const cv = document.createElement("canvas"); cv.width = W; cv.height = H; return cv; };

  /* ---------- today's Gospel in one line ---------- */
  // the first sentence of the passage that stands on its own (40–140 characters); else the first, shortened.
  // Quotation marks that would be left open are taken out, so the line never shows a stray “ or ”.
  function gospelLine(verses) {
    const text = (verses || []).map((v) => v.t).join(" ").replace(/\s+/g, " ").trim();
    if (!text) return "";
    const sents = text.match(/[^.!?]+[.!?]+["”’)]*/g)?.map((s) => s.trim()) || [text];
    let s = sents.find((x) => x.length >= 40 && x.length <= 140);
    if (!s) {
      s = sents[0];
      if (s.length > 140) { s = s.slice(0, 138); const cut = Math.max(s.lastIndexOf(","), s.lastIndexOf(";"), s.lastIndexOf(":")); s = (cut > 60 ? s.slice(0, cut) : s.replace(/\s+\S*$/, "")) + "…"; }
    }
    const open = (s.match(/“/g) || []).length, close = (s.match(/”/g) || []).length;
    if (open !== close) s = s.replace(/[“”]/g, "");
    if ((s.match(/"/g) || []).length % 2) s = s.replace(/"/g, "");
    if ((s.match(/‘/g) || []).length !== (s.match(/’(?!\p{L})/gu) || []).length) s = s.replace(/‘/g, "");
    return s.replace(/^[\s,;:]+/, "").trim();
  }

  /* ---------- the Daily Story card ----------
     d: { dk, dateLine, season, title, litKey, art: {src, pos, title, artist}, gospel: {text, ref} | null, saint } */
  async function storyCard(d, fmt = "story") {
    await fontsReady();
    const P = palette(d.litKey), sq = fmt === "square", W = 1080, H = sq ? 1080 : 1920, cv = canvas(W, H), g = cv.getContext("2d");
    const pad = sq ? 84 : 96, artH = sq ? 450 : 820, im = await loadImg(d.art?.src);
    g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
    // the painting, full width; without one, a quiet field in the day's colour with the cross
    if (im) cover(g, im, 0, 0, W, artH, d.art.pos);
    else {
      const gr = g.createLinearGradient(0, 0, 0, artH); gr.addColorStop(0, mix(P.band, P.bg, 0.55)); gr.addColorStop(1, mix(P.band, P.bg, 0.25));
      g.fillStyle = gr; g.fillRect(0, 0, W, artH); crossMark(g, W / 2, artH / 2, artH * 0.36, P.mode === "dark" ? "rgba(255,255,255,.35)" : "rgba(255,255,255,.7)", artH * 0.03);
    }
    // a soft shade at the foot of the painting, then the liturgical colour as a band with gold hairlines
    const sh = g.createLinearGradient(0, artH - 160, 0, artH); sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.22)");
    g.fillStyle = sh; g.fillRect(0, artH - 160, W, 160);
    const bandH = sq ? 14 : 18;
    g.fillStyle = P.band; g.fillRect(0, artH, W, bandH);
    g.fillStyle = P.goldb; g.fillRect(0, artH - 3, W, 3); g.fillRect(0, artH + bandH, W, 3);
    const top = artH + bandH + 3, footH = sq ? 150 : 390, bottom = H - footH;
    // the text, laid out first so it can sit in the middle of the space below the painting. If it does not fit,
    // the saint's line goes first, then the Gospel line gets shorter, then only its reference stays.
    const maxW = W - pad * 2, room = bottom - top - (sq ? 36 : 70);
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    const eyebrow = [d.dateLine, d.season].filter(Boolean).join("  ·  ").toLocaleUpperCase(window.I18N?.locale?.() || "en-US");
    spacing(g, sq ? 3.5 : 4.5);
    const eb = fitWrap(g, eyebrow, (s) => `700 ${s}px "Alegreya Sans", sans-serif`, sq ? 28 : 34, 20, maxW, 1); spacing(g, 0);
    function build(cfg) {
      const parts = [];
      parts.push({ h: eb.size * 1.2, draw: (y) => { g.font = `700 ${eb.size}px "Alegreya Sans", sans-serif`; spacing(g, sq ? 3.5 : 4.5); g.fillStyle = P.gold; g.fillText(eb.lines[0], W / 2, y + eb.size); spacing(g, 0); } });
      const tt = fitWrap(g, d.title || "", (s) => `700 ${s}px "Alegreya SC", "Alegreya", Georgia, serif`, cfg.title, sq ? 42 : 54, maxW, sq ? 2 : 3);
      parts.push({ gap: sq ? 12 : 22, h: tt.lines.length * tt.size * 1.08, draw: (y) => { g.font = `700 ${tt.size}px "Alegreya SC", "Alegreya", Georgia, serif`; g.fillStyle = P.ink; tt.lines.forEach((l, i) => g.fillText(l, W / 2, y + tt.size * 0.86 + i * tt.size * 1.08)); } });
      parts.push({ gap: sq ? 18 : 34, h: 16, draw: (y) => ornament(g, W / 2, y + 8, sq ? 220 : 300, P.goldb) });
      const text = cfg.gospel && d.gospel?.text;
      if (text) {
        const gl = fitWrap(g, `“${d.gospel.text}”`, (s) => `italic 400 ${s}px "Alegreya", Georgia, serif`, sq ? 38 : 52, sq ? 30 : 38, maxW - 20, cfg.gospel);
        parts.push({ gap: sq ? 18 : 34, h: gl.lines.length * gl.size * 1.26, draw: (y) => { g.font = `italic 400 ${gl.size}px "Alegreya", Georgia, serif`; g.fillStyle = P.ink; gl.lines.forEach((l, i) => g.fillText(l, W / 2, y + gl.size * 0.9 + i * gl.size * 1.26)); } });
      }
      if (d.gospel?.ref) {
        const rs = sq ? 27 : 34, t = text ? `— ${d.gospel.ref}` : `${X("Today's Gospel", "Evangelio de hoy")}: ${d.gospel.ref}`;
        parts.push({ gap: text ? (sq ? 8 : 14) : (sq ? 18 : 34), h: rs * 1.2, draw: (y) => { g.font = `${text ? 500 : 700} ${rs}px "Alegreya Sans", sans-serif`; g.fillStyle = text ? P.muted : P.ink; g.fillText(t, W / 2, y + rs); } });
      }
      if (cfg.saint && d.saint) {
        const sl = fitWrap(g, `${d.saintLabel || X("Saint of the day", "Santo del día")}: ${d.saint}`, (s) => `500 ${s}px "Alegreya Sans", sans-serif`, sq ? 27 : 34, 22, maxW, 1);
        parts.push({ gap: sq ? 12 : 28, h: sl.size * 1.2, draw: (y) => { g.font = `500 ${sl.size}px "Alegreya Sans", sans-serif`; g.fillStyle = P.gold; g.fillText(sl.lines[0], W / 2, y + sl.size); } });
      }
      return parts;
    }
    const height = (parts) => parts.reduce((a, p, i) => a + p.h + (i ? p.gap || 0 : 0), 0);
    const T0 = sq ? 64 : 88;
    const tries = sq ? [{ title: T0, gospel: 3, saint: 1 }, { title: T0, gospel: 3 }, { title: 56, gospel: 2 }, { title: 52, gospel: 0 }, { title: 44, gospel: 0 }]
      : [{ title: T0, gospel: 5, saint: 1 }, { title: 80, gospel: 4, saint: 1 }, { title: 72, gospel: 3, saint: 1 }, { title: 66, gospel: 3, saint: 1 }, { title: 80, gospel: 4 }, { title: 72, gospel: 3 }, { title: 64, gospel: 0 }];
    let parts = null;
    for (const cfg of tries) { parts = build(cfg); if (height(parts) <= room) break; }
    let y = top + Math.max(sq ? 18 : 30, (bottom - top - height(parts)) / 2);
    parts.forEach((p, i) => { if (i) y += p.gap || 0; p.draw(y); y += p.h; });
    // the brand and the address, then the painting's credit
    if (sq) {
      brand(g, W / 2, H - 92, P, 38);
      g.font = `500 28px "Alegreya Sans", sans-serif`; g.fillStyle = P.muted; g.fillText(HOST(), W / 2, H - 52);
    } else {
      // kept above the bottom quarter-inch where Stories lays its reply bar
      g.fillStyle = P.line; g.fillRect(W / 2 - 160, H - 372, 320, 2);
      brand(g, W / 2, H - 292, P, 52);
      g.font = `500 36px "Alegreya Sans", sans-serif`; g.fillStyle = P.muted; g.fillText(HOST(), W / 2, H - 238);
    }
    if (d.art && im) {
      const cr = fitWrap(g, `${X("Art", "Arte")}: ${d.art.artist}${d.art.title ? `, ${d.art.title}` : ""}`, (s) => `400 ${s}px "Alegreya Sans", sans-serif`, sq ? 20 : 24, 16, maxW, 1);
      g.font = `400 ${cr.size}px "Alegreya Sans", sans-serif`; g.fillStyle = P.faint; g.fillText(cr.lines[0], W / 2, H - (sq ? 20 : 150));
    }
    return blobOf(cv);
  }

  /* ---------- a game's result over the painting ----------
     c: { id, title, sub, big, note, mine (the result as the challenge codec reads it), art, litKey } */
  const TOK = {
    loaves: (r) => r.rows.map((row) => row.map((v) => ["miss", "near", "hit"][v])),
    links: (r) => r.rows.map((row) => row.map((v) => `g${v + 1}`)),
    pilgrim: (r) => [r.s.map((v) => (v ? "hit" : "miss"))],
    threads: (r) => { const t = [...r.log].map((x) => (x === "s" ? "star" : x === "h" ? "near" : "hit")), out = []; for (let i = 0; i < t.length; i += 8) out.push(t.slice(i, i + 8)); return out; },
    tap: (r) => [r.s.map((v) => ({ t: v >= 900 ? "hit" : v >= 500 ? "near" : v > 0 ? "low" : "miss", label: String(v) }))],
    picture: (r) => [r.r.map((v) => (v ? "hit" : "miss"))],
    // the day's grid: its shape (no letters), every square filled; with help, in the lighter mark
    crossword: (r) => Array.from({ length: 5 }, (_, y) => Array.from({ length: 5 }, (_, x) => ((r.s >> (y * 5 + x)) & 1 ? "void" : r.h ? "near" : "hit"))),
  };
  function drawCell(g, x, y, s, c, P) {
    const t = typeof c === "string" ? c : c.t, r = s * 0.17;
    if (t === "void") return; // a black square of the crossword: left empty
    const box = () => { g.beginPath(); g.roundRect(x, y, s, s, r); };
    let markColor = null;
    if (t === "hit") { box(); g.fillStyle = P.acc; g.fill(); markColor = lum(P.acc) > 0.35 ? "#1a1712" : "#ffffff"; }
    else if (t === "star") { box(); g.fillStyle = P.goldb; g.fill(); markColor = "#1a1712"; }
    else if (t === "near") { box(); g.fillStyle = P.tint; g.fill(); g.lineWidth = Math.max(4, s * 0.085); g.strokeStyle = P.acc; g.beginPath(); g.roundRect(x + g.lineWidth / 2, y + g.lineWidth / 2, s - g.lineWidth, s - g.lineWidth, r * 0.8); g.stroke(); }
    else if (t === "low") { box(); g.fillStyle = P.tint; g.fill(); }
    else if (/^g[1-4]$/.test(t)) {
      const i = +t[1] - 1; box(); g.fillStyle = P.ramp[i]; g.fill();
      // the grade also as dots, so the four groups never rest on colour alone
      const dc = lum(P.ramp[i]) > 0.3 ? "rgba(20,18,14,.7)" : "rgba(255,255,255,.85)";
      g.fillStyle = dc; const d = s * 0.075, gap = s * 0.2, x0 = x + s / 2 - (gap * i) / 2;
      for (let k = 0; k <= i; k++) { g.beginPath(); g.arc(x0 + k * gap, y + s / 2, d, 0, Math.PI * 2); g.fill(); }
    } else { box(); g.fillStyle = P.miss; g.fill(); g.lineWidth = 2; g.strokeStyle = P.line; g.stroke(); }
    if (markColor && !c.label) {
      if (t === "star") { // a four-pointed spark
        g.save(); g.fillStyle = markColor; g.translate(x + s / 2, y + s / 2); const a = s * 0.26, b = s * 0.07;
        g.beginPath(); g.moveTo(0, -a); g.lineTo(b, -b); g.lineTo(a, 0); g.lineTo(b, b); g.lineTo(0, a); g.lineTo(-b, b); g.lineTo(-a, 0); g.lineTo(-b, -b); g.closePath(); g.fill(); g.restore();
      } else crossMark(g, x + s / 2, y + s / 2 + s * 0.04, s * 0.42, markColor, s * 0.07);
    }
    if (c.label) {
      g.save(); g.font = `700 ${Math.round(s * 0.27)}px "Alegreya Sans", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = t === "hit" ? (lum(P.acc) > 0.35 ? "#1a1712" : "#ffffff") : P.ink; g.fillText(c.label, x + s / 2, y + s / 2 + 2); g.restore();
    }
  }
  async function gameCard(c, fmt = "story") {
    await fontsReady();
    const P = palette(c.litKey), sq = fmt === "square", W = 1080, H = sq ? 1080 : 1920, cv = canvas(W, H), g = cv.getContext("2d");
    const im = await loadImg(c.art?.src);
    g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
    // the painting, softly behind everything
    if (im) {
      const blur = "filter" in g; // where the canvas cannot blur, the painting sits under a second veil instead
      if (blur) g.filter = "blur(10px)";
      cover(g, im, -40, -40, W + 80, H + 80, c.art.pos);
      if (blur) g.filter = "none";
      const [r0, g0, b0] = hex(P.bg), a = P.mode === "dark" ? [0.86, 0.62, 0.62, 0.9] : [0.9, 0.6, 0.6, 0.92];
      const vl = g.createLinearGradient(0, 0, 0, H);
      [0, 0.32, 0.7, 1].forEach((t, i) => vl.addColorStop(t, `rgba(${r0},${g0},${b0},${Math.min(0.96, a[i] + (blur ? 0 : 0.15))})`));
      g.fillStyle = vl; g.fillRect(0, 0, W, H);
      // a little of the vellum's warmth back into the greys of a dark painting
      if (P.mode === "light") { g.globalCompositeOperation = "multiply"; g.fillStyle = "#fbf0da"; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over"; }
      const vg = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, P.mode === "dark" ? "rgba(0,0,0,.35)" : "rgba(80,60,20,.12)");
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }
    // the day's colour across the top, with a gold hairline
    const bandH = sq ? 14 : 18;
    g.fillStyle = P.band; g.fillRect(0, 0, W, bandH); g.fillStyle = P.goldb; g.fillRect(0, bandH, W, 3);
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    let y = sq ? 96 : 300;
    brand(g, W / 2, y, P, sq ? 36 : 44);
    y += sq ? 86 : 150;
    const tt = fitWrap(g, c.title, (s) => `700 ${s}px "Alegreya SC", "Alegreya", Georgia, serif`, sq ? 84 : 116, 56, W - 160, 1);
    g.font = `700 ${tt.size}px "Alegreya SC", "Alegreya", Georgia, serif`; g.fillStyle = P.ink; g.fillText(tt.lines[0], W / 2, y);
    y += sq ? 52 : 74;
    g.font = `500 ${sq ? 32 : 40}px "Alegreya Sans", sans-serif`; g.fillStyle = P.muted; g.fillText(c.sub || "", W / 2, y);
    // the result: squares on a panel, then the score
    const cells = (TOK[c.id] || (() => []))(c.mine), rows = cells.length, cols = Math.max(1, ...cells.map((r) => r.length));
    const panelTop = y + (sq ? 36 : 70), panelBottom = H - (sq ? 160 : 420), gap = sq ? 12 : 16;
    const bigH = c.big ? (sq ? 96 : 150) : 0, noteH = c.note ? (sq ? 44 : 60) : 0;
    const room = panelBottom - panelTop - (sq ? 60 : 110) - bigH - noteH;
    const sz = Math.floor(Math.min(rows <= 2 ? (sq ? 140 : 180) : (sq ? 96 : 128), (room - (rows - 1) * gap) / Math.max(rows, 1), (W - 280 - (cols - 1) * gap) / cols));
    const gh = rows * sz + (rows - 1) * gap, gw = cols * sz + (cols - 1) * gap;
    const contentH = gh + bigH + noteH, pH = Math.min(panelBottom - panelTop, contentH + (sq ? 70 : 120)), pTop = panelTop + (panelBottom - panelTop - pH) / 2;
    const pw = Math.min(W - 120, Math.max(gw + 160, sq ? 640 : 720));
    g.save(); g.fillStyle = P.mode === "dark" ? "rgba(27,28,35,.78)" : "rgba(255,253,248,.82)"; g.strokeStyle = P.mode === "dark" ? "rgba(220,184,101,.35)" : "rgba(138,98,18,.28)"; g.lineWidth = 2;
    g.beginPath(); g.roundRect((W - pw) / 2, pTop, pw, pH, 36); g.fill(); g.stroke(); g.restore();
    let cy = pTop + (pH - contentH) / 2;
    cells.forEach((row, r) => { const rw = row.length * sz + (row.length - 1) * gap; row.forEach((cl, i) => drawCell(g, (W - rw) / 2 + i * (sz + gap), cy + r * (sz + gap), sz, cl, P)); });
    cy += gh;
    if (c.big) {
      const bb = fitWrap(g, c.big, (s) => `700 ${s}px "Alegreya", Georgia, serif`, sq ? 72 : 104, 44, pw - 80, 1);
      g.font = `700 ${bb.size}px "Alegreya", Georgia, serif`; g.fillStyle = P.ink; g.fillText(bb.lines[0], W / 2, cy + bigH * 0.78);
      cy += bigH;
    }
    if (c.note) { g.font = `italic 400 ${sq ? 32 : 42}px "Alegreya", Georgia, serif`; g.fillStyle = P.gold; g.fillText(c.note, W / 2, cy + noteH * 0.7); }
    // the invitation and the address
    const fy = H - (sq ? 100 : 330);
    g.font = `italic 400 ${sq ? 34 : 46}px "Alegreya", Georgia, serif`; g.fillStyle = P.ink;
    g.fillText(X("A new puzzle every day. Play free at", "Un juego nuevo cada día. Juega gratis en"), W / 2, fy);
    g.font = `700 ${sq ? 38 : 50}px "Alegreya Sans", sans-serif`; g.fillStyle = P.gold; g.fillText(HOST(), W / 2, fy + (sq ? 50 : 70));
    if (c.art && im) {
      const cr = fitWrap(g, `${X("Art", "Arte")}: ${c.art.artist}${c.art.title ? `, ${c.art.title}` : ""}`, (s) => `400 ${s}px "Alegreya Sans", sans-serif`, sq ? 20 : 24, 16, W - 160, 1);
      g.font = `400 ${cr.size}px "Alegreya Sans", sans-serif`; g.fillStyle = P.faint; g.fillText(cr.lines[0], W / 2, H - (sq ? 18 : 150));
    }
    return blobOf(cv);
  }

  /* ---------- the day's painting and colour, for a game card (Today knows them already) ---------- */
  let CAL = null;
  async function dayLook(dk) {
    try {
      const [cal] = await Promise.all([CAL || window.BPM.getJSON("data/calendar.json"), window.BPM_ART?.ready?.()]);
      CAL = cal;
      const day = cal?.[dk], main = day?.[4]?.[0];
      return { litKey: main?.[1] || "green", art: window.BPM_ART?.forDay?.(dk, day) || null };
    } catch { return { litKey: "green", art: null }; }
  }

  /* ---------- the share preview: the picture, Story or Square, then the phone's share sheet or a download ---------- */
  let open = null;
  function closePreview() {
    if (!open) return;
    const { el, back, ac, urls } = open; open = null;
    ac.abort(); urls.forEach((u) => URL.revokeObjectURL(u)); el.remove();
    document.documentElement.classList.remove("shx-on");
    back?.focus?.({ preventScroll: true });
  }
  // make(fmt) → Promise<Blob>. o: { title, name (file name stem), label }
  function preview(make, o = {}) {
    closePreview();
    const back = document.activeElement, ac = new AbortController(), el = document.createElement("div");
    el.className = "shx"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", o.title || X("Share image", "Compartir imagen"));
    el.innerHTML = `<div class="shx-box" tabindex="-1">
      <button class="shx-x" data-x aria-label="${esc(X("Close", "Cerrar"))}">×</button>
      <span class="eyebrow">${esc(o.title || X("Share image", "Compartir imagen"))}</span>
      <div class="shx-seg" role="group" aria-label="${esc(X("Picture size", "Tamaño de la imagen"))}">
        <button data-fmt="story" aria-pressed="true" class="on">${esc(X("Story", "Historia"))}<small>9:16</small></button>
        <button data-fmt="square" aria-pressed="false">${esc(X("Square post", "Publicación"))}<small>1:1</small></button></div>
      <div class="shx-prev story" aria-busy="true"><span class="shx-wait">${esc(X("Drawing…", "Dibujando…"))}</span></div>
      <div class="shx-acts"><button class="qnext" data-send>${esc(X("Share", "Compartir"))}</button><button class="ghost" data-save>${esc(X("Save image", "Guardar imagen"))}</button></div>
      <p class="shx-msg qmeta" aria-live="polite"></p></div>`;
    document.body.append(el); document.documentElement.classList.add("shx-on");
    const st = { fmt: "story", blobs: {}, el, back, ac, urls: [] };
    open = st;
    const say = (t) => { const m = el.querySelector(".shx-msg"); if (m) m.textContent = t; };
    const get = (fmt) => (st.blobs[fmt] ??= make(fmt).catch(() => null));
    const fileName = () => `${o.name || "daily-catholic"}-${st.fmt}.png`;
    async function show() {
      const box = el.querySelector(".shx-prev"), fmt = st.fmt;
      box.className = `shx-prev ${fmt}`; box.setAttribute("aria-busy", "true");
      const blob = await get(fmt);
      if (open !== st || st.fmt !== fmt) return;
      box.removeAttribute("aria-busy");
      if (!blob) { box.innerHTML = `<span class="shx-wait">${esc(X("The picture could not be drawn.", "No se pudo dibujar la imagen."))}</span>`; return; }
      const u = URL.createObjectURL(blob); st.urls.push(u);
      box.innerHTML = `<img src="${u}" alt="${esc(o.label || X("The picture to share", "La imagen para compartir"))}">`;
    }
    function save(blob) {
      const a = document.createElement("a"), u = URL.createObjectURL(blob); st.urls.push(u);
      a.href = u; a.download = fileName(); document.body.append(a); a.click(); a.remove();
      say(window.Capacitor?.isNativePlatform?.() ? X("Choose Save Image or Save to Files to keep the picture.", "Elige Guardar imagen o Guardar en Archivos para conservar la imagen.") : X("The picture was saved to your downloads.", "La imagen se guardó en tus descargas."));
    }
    el.addEventListener("click", async (e) => {
      const on = (s) => e.target.closest(s);
      if (e.target === el || on("[data-x]")) return closePreview();
      const f = on("[data-fmt]");
      if (f) { st.fmt = f.dataset.fmt; el.querySelectorAll("[data-fmt]").forEach((b) => { const sel = b === f; b.classList.toggle("on", sel); b.setAttribute("aria-pressed", String(sel)); }); say(""); return show(); }
      const what = () => { const k = String(o.name || "").replace(/^daily-catholic-/, ""); return /^\d/.test(k) ? "today" : k || "image"; };
      if (on("[data-save]")) { const b = await get(st.fmt); if (b) { save(b); window.BPM_COUNT?.event(`share/picture/${what()}`); } return; }
      if (on("[data-send]")) {
        window.BPM_COUNT?.event(`share/picture/${what()}`);
        const b = await get(st.fmt); if (!b) return;
        const file = new File([b], fileName(), { type: "image/png" });
        try {
          if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
        } catch (err) { if (err?.name === "AbortError") return; }
        save(b);
      }
    }, { signal: ac.signal });
    // Escape closes this before any sheet underneath; Tab stays inside
    window.addEventListener("keydown", (e) => {
      if (open !== st) return;
      if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); closePreview(); }
      else if (e.key === "Tab") {
        e.stopImmediatePropagation();
        const f = [...el.querySelectorAll("button")]; const i = f.indexOf(document.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
      }
    }, { capture: true, signal: ac.signal });
    window.addEventListener("hashchange", closePreview, { signal: ac.signal });
    el.querySelector("[data-send]").focus({ preventScroll: true });
    show();
    get("square"); // ready by the time it is asked for
    return st;
  }

  /* ---------- "Beat my score": a whole result inside a link ----------
     Each game's result in a few base-36 characters, read back strictly: anything that does not decode to a
     result the game could really end on is ignored. Nothing in a code says what the answer was. */
  const b36 = (n, w = 2) => n.toString(36).padStart(w, "0");
  const pairs = (c) => (c.length % 2 ? null : c.match(/../g).map((p) => parseInt(p, 36)));
  const CODEC = {
    loaves: {
      // a guess row: five marks (0 not in the word, 1 elsewhere, 2 right place) as one base-3 number
      enc: (r) => r.rows.map((row) => b36(row.reduce((a, v) => a * 3 + v, 0))).join(""),
      dec(c) {
        if (!/^[0-9a-z]{2,12}$/.test(c)) return null;
        const ns = pairs(c); if (!ns || ns.some((n) => n > 242)) return null;
        const rows = ns.map((n) => { const row = []; for (let i = 0; i < 5; i++) { row.unshift(n % 3); n = Math.floor(n / 3); } return row; });
        const full = rows.map((row) => row.every((v) => v === 2));
        if (full.slice(0, -1).some(Boolean)) return null; // nobody plays on after the word is found
        if (!full.at(-1) && rows.length !== 6) return null;
        return { rows };
      },
      score: (r) => (r.rows.at(-1).every((v) => v === 2) ? 7 - r.rows.length : 0),
      line: (r, who) => (r.rows.at(-1).every((v) => v === 2) ? X(`${who} solved it in ${r.rows.length}`, `${who} lo resolvió en ${r.rows.length}`) : X(`${who} didn't find today's word`, `${who} no encontró la palabra de hoy`)),
      short: (r) => (r.rows.at(-1).every((v) => v === 2) ? `${r.rows.length}/6` : "X/6"),
      me: (r) => (r.rows.at(-1).every((v) => v === 2) ? X(`I solved it in ${r.rows.length}`, `Lo resolví en ${r.rows.length}`) : X("I didn't find today's word", "No encontré la palabra de hoy")),
    },
    links: {
      enc: (r) => r.rows.map((row) => b36(row.reduce((a, v) => a * 4 + v, 0))).join(""),
      dec(c) {
        if (!/^[0-9a-z]{2,16}$/.test(c)) return null;
        const ns = pairs(c); if (!ns || ns.some((n) => n > 255)) return null;
        const rows = ns.map((n) => [n >> 6, (n >> 4) & 3, (n >> 2) & 3, n & 3]);
        const solved = rows.filter((row) => row.every((v) => v === row[0])), miss = rows.length - solved.length;
        if (new Set(solved.map((row) => row[0])).size !== solved.length || miss > 4 || (solved.length < 4 && miss !== 4)) return null;
        return { rows };
      },
      stats: (r) => { const solved = r.rows.filter((row) => row.every((v) => v === row[0])).length; return { solved, miss: r.rows.length - solved, won: solved === 4 }; },
      score(r) { const s = this.stats(r); return s.won ? 10 - s.miss : s.solved; },
      line(r, who) { const s = this.stats(r); return s.won ? (s.miss ? X(`${who} solved it with ${s.miss} ${s.miss > 1 ? "mistakes" : "mistake"}`, `${who} lo resolvió con ${s.miss} ${s.miss > 1 ? "errores" : "error"}`) : X(`${who} solved it with no mistakes`, `${who} lo resolvió sin errores`)) : X(`${who} found ${s.solved} of 4 groups`, `${who} encontró ${s.solved} de 4 grupos`); },
      short(r) { const s = this.stats(r); return s.won ? (s.miss ? X(`${s.miss} ${s.miss > 1 ? "mistakes" : "mistake"}`, `${s.miss} ${s.miss > 1 ? "errores" : "error"}`) : X("Perfect", "Perfecto")) : X(`${s.solved} of 4`, `${s.solved} de 4`); },
      me(r) { const s = this.stats(r); return s.won ? (s.miss ? X(`I solved it with ${s.miss} ${s.miss > 1 ? "mistakes" : "mistake"}`, `Lo resolví con ${s.miss} ${s.miss > 1 ? "errores" : "error"}`) : X("I solved it with no mistakes", "Lo resolví sin errores")) : X(`I found ${s.solved} of 4 groups`, `Encontré ${s.solved} de 4 grupos`); },
    },
    pilgrim: {
      // candles, the most there could be, 0 lost / 1 found / 2 found early, then one mark per station
      enc: (r) => `${b36(r.c, 1)}${b36(r.m, 1)}${r.w}${r.s.join("")}`,
      dec(c) {
        const m = /^([0-9a-z])([0-9a-z])([012])([01]{2,4})$/.exec(c); if (!m) return null;
        const r = { c: parseInt(m[1], 36), m: parseInt(m[2], 36), w: +m[3], s: [...m[4]].map(Number) };
        return r.m === r.s.length + 2 && r.c <= r.m && (r.w || r.c <= r.s.length) ? r : null;
      },
      score: (r) => r.c,
      line: (r, who) => X(`${who} kept ${r.c} of ${r.m} candles lit`, `${who} mantuvo ${r.c} de ${r.m} velas encendidas`),
      short: (r) => X(`${r.c}/${r.m} candles`, `${r.c}/${r.m} velas`),
      me: (r) => X(`I kept ${r.c} of ${r.m} candles lit`, `Mantuve ${r.c} de ${r.m} velas encendidas`),
    },
    threads: {
      // the order things were found: w a word, s the golden thread, h a hint
      enc: (r) => r.log,
      dec: (c) => (/^[wsh]{2,30}$/.test(c) && (c.match(/s/g) || []).length === 1 ? { log: c } : null),
      hints: (r) => (r.log.match(/h/g) || []).length,
      score(r) { return 100 - this.hints(r); },
      line(r, who) { const h = this.hints(r); return h ? X(`${who} found every thread with ${h} ${h > 1 ? "hints" : "hint"}`, `${who} encontró todos los hilos con ${h} ${h > 1 ? "pistas" : "pista"}`) : X(`${who} found every thread with no hints`, `${who} encontró todos los hilos sin pistas`); },
      short(r) { const h = this.hints(r); return h ? X(`${h} ${h > 1 ? "hints" : "hint"}`, `${h} ${h > 1 ? "pistas" : "pista"}`) : X("No hints", "Sin pistas"); },
      me(r) { const h = this.hints(r); return h ? X(`I found every thread with ${h} ${h > 1 ? "hints" : "hint"}`, `Encontré todos los hilos con ${h} ${h > 1 ? "pistas" : "pista"}`) : X("I found every thread with no hints", "Encontré todos los hilos sin pistas"); },
    },
    tap: {
      enc: (r) => r.s.map((v) => b36(v)).join(""),
      dec(c) { if (!/^[0-9a-z]{6}$/.test(c)) return null; const s = pairs(c); return s.every((v) => v <= 1000) ? { s } : null; },
      score: (r) => r.s.reduce((a, b) => a + b, 0),
      line: (r, who) => { const t = r.s.reduce((a, b) => a + b, 0).toLocaleString(window.I18N?.locale?.()); const m = (3000).toLocaleString(window.I18N?.locale?.()); return X(`${who} scored ${t} of ${m}`, `${who} hizo ${t} de ${m} puntos`); },
      short: (r) => X(`${r.s.reduce((a, b) => a + b, 0).toLocaleString("en-US")} pts`, `${r.s.reduce((a, b) => a + b, 0).toLocaleString("es-US")} puntos`),
      me: (r) => { const t = r.s.reduce((a, b) => a + b, 0).toLocaleString(window.I18N?.locale?.()); const m = (3000).toLocaleString(window.I18N?.locale?.()); return X(`I scored ${t} of ${m}`, `Hice ${t} de ${m} puntos`); },
    },
    picture: {
      // one mark per painting: 1 named, 0 missed
      enc: (r) => r.r.join(""),
      dec: (c) => (/^[01]{5}$/.test(c) ? { r: [...c].map(Number) } : null),
      score: (r) => r.r.reduce((a, b) => a + b, 0),
      line: (r, who) => { const n = r.r.reduce((a, b) => a + b, 0); return X(`${who} named ${n} of 5 paintings`, `${who} acertó ${n} de 5 cuadros`); },
      short: (r) => `${r.r.reduce((a, b) => a + b, 0)}/5`,
      me: (r) => { const n = r.r.reduce((a, b) => a + b, 0); return X(`I named ${n} of 5 paintings`, `Acerté ${n} de 5 cuadros`); },
    },
    crossword: {
      // help (0 or 1), the grid's black squares as 25 bits, then the time in seconds
      enc: (r) => `${r.h ? 1 : 0}${b36(r.s, 5)}${b36(r.t, 1)}`,
      dec(c) {
        const m = /^([01])([0-9a-z]{5})([0-9a-z]{1,4})$/.exec(c); if (!m) return null;
        const s = parseInt(m[2], 36), t = parseInt(m[3], 36);
        if (s >= 2 ** 25 || t > 359999) return null;
        let blacks = 0;
        for (let i = 0; i < 25; i++) { const on = (s >> i) & 1; blacks += on; if (on !== ((s >> (24 - i)) & 1)) return null; } // the black squares are symmetric
        return blacks <= 16 ? { h: +m[1], s, t } : null;
      },
      clock: (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`,
      score: (r) => (r.h ? 0 : 1e6) + 360000 - r.t,
      line(r, who) { return r.h ? X(`${who} solved it in ${this.clock(r.t)}, with help`, `${who} lo resolvió en ${this.clock(r.t)}, con ayuda`) : X(`${who} solved it in ${this.clock(r.t)}`, `${who} lo resolvió en ${this.clock(r.t)}`); },
      short(r) { return `${this.clock(r.t)}${r.h ? X(" · help", " · ayuda") : ""}`; },
      me(r) { return r.h ? X(`I solved it in ${this.clock(r.t)}, with help`, `Lo resolví en ${this.clock(r.t)}, con ayuda`) : X(`I solved it in ${this.clock(r.t)}`, `Lo resolví en ${this.clock(r.t)}`); },
    },
  };
  const NAMES = () => ({ loaves: X("Five Loaves", "Cinco Panes"), links: X("Lineage Links", "Linajes"), pilgrim: X("Pilgrimage", "Peregrinación"), threads: X("Threads", "Hilos"), tap: X("Holy Land Tap", "Toca Tierra Santa"), picture: X("In the Picture", "En el cuadro"), crossword: X("Scripture Squares", "Crucigrama bíblico") });
  // a first name as typed or as it came in a link: letters, numbers, spaces and . ' - only, at most 20
  const cleanName = (s) => String(s ?? "").normalize("NFC").replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 20).trim();
  const who = (n) => cleanName(n) || X("Your friend", "Quien te retó");
  const ymd = (dk) => dk.replace(/-/g, "");
  function challengeUrl(id, mine, name, dk = dayKey()) {
    const code = CODEC[id]?.enc(mine), n = cleanName(name);
    return `${SITE()}#play/${id}?c=${code}&d=${ymd(dk)}${mine?.k ? "&l=k" : ""}${n ? `&n=${encodeURIComponent(n)}` : ""}`;
  }
  // reads a link's query; keeps a valid challenge for today, or notes that it was for another day
  let note = null;
  function takeChallenge(id, query) {
    note = null;
    if (!CODEC[id] || typeof query !== "string" || query.length > 300) return null;
    let p; try { p = new URLSearchParams(query); } catch { return null; }
    const c = (p.get("c") || "").toLowerCase(), d = p.get("d") || "";
    const m = /^(\d{4})(\d\d)(\d\d)$/.exec(d); if (!m) return null;
    const dk = `${m[1]}-${m[2]}-${m[3]}`, back = new Date(+m[1], +m[2] - 1, +m[3]);
    if (dayKey(back) !== dk) return null; // 20261340 is not a day
    const r = CODEC[id].dec(c); if (!r) return null;
    const ch = { g: id, dk, c, n: cleanName(p.get("n")), ...(p.get("l") === "k" ? { k: 1 } : {}) };
    if (dk !== dayKey()) { note = { ...ch, at: Date.now() }; return ch; }
    const all = Object.fromEntries(Object.entries(ls.get("bpm.challenge", {})).filter(([, v]) => v && v.dk === dayKey()));
    all[id] = ch; ls.set("bpm.challenge", all);
    return ch;
  }
  // today's challenge for a game, re-read and re-checked every time it is used
  function active(id) {
    const ch = ls.get("bpm.challenge", {})?.[id];
    if (!ch || ch.dk !== dayKey() || !CODEC[id]) return null;
    const r = CODEC[id].dec(String(ch.c || "")); if (!r) return null;
    return { ...ch, n: cleanName(ch.n), k: ch.k === 1 ? 1 : 0, r };
  }
  // the level this device plays at (games.js keeps the choice); a challenge is only compared within one level
  const kidsHere = () => ls.get("bpm.kids", false) === true;
  const tierWord = (k) => (k ? X("the Kids level", "el nivel Niños") : X("today's level", "el nivel del día"));
  // the banner over a game: what the friend did, never how; or why an old challenge was not used
  function banner(id, root, played) {
    root.querySelector(".chbanner")?.remove();
    const head = root.querySelector(".game .ghead"); if (!head) return;
    let html = "";
    if (note && note.g === id && Date.now() - note.at < 6e4) {
      const later = note.dk > dayKey();
      html = later ? X(`That challenge is for ${longDate(note.dk)}, which hasn't begun here yet. Here's today's puzzle.`, `Ese reto es del ${longDate(note.dk)}, que aquí aún no ha empezado. Aquí tienes el juego de hoy.`)
        : X(`That challenge was for ${longDate(note.dk)}. Here's today's puzzle.`, `Ese reto era del ${longDate(note.dk)}. Aquí tienes el juego de hoy.`);
      note = null;
      head.insertAdjacentHTML("afterend", `<div class="chbanner old" role="status"><span>${esc(html)}</span><button class="chx" aria-label="${esc(X("Dismiss", "Cerrar"))}">×</button></div>`);
    } else {
      const ch = active(id); if (!ch || played) return;
      // a friend on the other level played another board: say so, and offer theirs
      const other = !!ch.k !== kidsHere();
      html = `${CODEC[id].line(ch.r, who(ch.n))}${other ? ` ${X(`on ${tierWord(ch.k)}`, `en ${tierWord(ch.k)}`)}` : ""} — ${X("can you beat it?", "¿puedes superarlo?")}`;
      const sw = other ? `<button class="chtier" data-tier="${ch.k ? "kids" : "std"}">${esc(ch.k ? X("Play the Kids level", "Jugar el nivel Niños") : X("Play today's level", "Jugar el nivel del día"))}</button>` : "";
      head.insertAdjacentHTML("afterend", `<div class="chbanner" role="status"><span class="chico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.500a2.500 2.500 0 0 0 2.700 4.500M17 6h2.500a2.500 2.500 0 0 1-2.700 4.500"/></svg></span><span>${esc(html)}${sw}</span><button class="chx" aria-label="${esc(X("Dismiss", "Cerrar"))}">×</button></div>`);
    }
    root.querySelector(".chbanner .chx").onclick = (e) => e.currentTarget.closest(".chbanner").remove();
  }
  // a small grid of the result for the side-by-side (shapes and marks as on the picture, in the app's colours)
  function mini(id, r) {
    const rows = (TOK[id] || (() => []))(r);
    return `<div class="mgrid">${rows.map((row) => `<div class="mrow">${row.map((c) => { const t = typeof c === "string" ? c : c.t; return `<i class="${t}">${c.label ? esc(c.label) : ""}</i>`; }).join("")}</div>`).join("")}</div>`;
  }
  // You vs friend, for the result sheet and the card left on the page
  function vsHtml(id, mine) {
    const ch = active(id), C = CODEC[id];
    if (!ch || !mine) return "";
    // two different boards are not a contest
    if (!!ch.k !== !!mine.k) { const them = who(ch.n); return `<section class="vs" aria-label="${esc(X(`You vs ${them}`, `Tú contra ${them}`))}"><span class="eyebrow">${esc(X(`You vs ${them}`, `Tú contra ${them}`))}</span><p class="vsv">${esc(X(`${them} played ${tierWord(ch.k)} and you played ${tierWord(mine.k)}, so your boards were different. Try ${tierWord(ch.k)} to compare.`, `${them} jugó ${tierWord(ch.k)} y tú ${tierWord(mine.k)}, así que sus tableros fueron distintos. Prueba ${tierWord(ch.k)} para comparar.`))}</p></section>`; }
    let me; try { me = C.dec(C.enc(mine)); } catch { me = null; }
    if (!me) return "";
    const a = C.score(me), b = C.score(ch.r), them = who(ch.n);
    const verdict = a > b ? X("You win this one!", "¡Esta la ganas tú!") : a < b ? X(`${them} takes this one. A new puzzle tomorrow.`, `Esta es para ${them}. Mañana hay otro juego.`) : X("A tie: well matched.", "Empate: muy parejos.");
    return `<section class="vs" aria-label="${esc(X(`You vs ${them}`, `Tú contra ${them}`))}"><span class="eyebrow">${esc(X(`You vs ${them}`, `Tú contra ${them}`))}</span>
      <div class="vsgrid"><div class="vsc${a >= b ? " lead" : ""}"><b>${esc(X("You", "Tú"))}</b>${mini(id, me)}<span>${esc(C.short(me))}</span></div>
        <div class="vsc${b >= a ? " lead" : ""}"><b>${esc(them)}</b>${mini(id, ch.r)}<span>${esc(C.short(ch.r))}</span></div></div>
      <p class="vsv">${esc(verdict)}</p></section>`;
  }
  // the "Challenge a friend" panel: an optional first name, then the link through the share sheet
  function challengePanel(btn, id, mine) {
    const box = btn.parentNode.parentNode.querySelector(".chpanel") || btn.closest(".gsheet, .gdone")?.querySelector(".chpanel");
    if (!box) return;
    if (!box.hidden) { box.hidden = true; btn.setAttribute("aria-expanded", "false"); return; }
    box.hidden = false; btn.setAttribute("aria-expanded", "true");
    const fid = `chn-${id}-${Math.random().toString(36).slice(2, 7)}`;
    box.innerHTML = `<label for="${fid}">${esc(X("Your first name (optional)", "Tu nombre (opcional)"))}</label>
      <div class="chrow"><input id="${fid}" type="text" maxlength="20" autocomplete="given-name" enterkeyhint="send" value="${esc(cleanName(ls.get("bpm.myname", "")))}" placeholder="${esc(X("e.g. Maria", "p. ej. María"))}">
      <button class="qnext" data-chsend>${esc(X("Send challenge", "Enviar reto"))}</button></div>
      <p class="qmeta">${esc(X("Your friend gets today's puzzle and sees your result, never the answer. Your name stays on this phone and in the link.", "Tu amigo recibe el juego de hoy y ve tu resultado, nunca la respuesta. Tu nombre queda en este teléfono y en el enlace."))}</p>`;
    const input = box.querySelector("input"), send = box.querySelector("[data-chsend]");
    const go = () => {
      const n = cleanName(input.value); input.value = n; ls.set("bpm.myname", n);
      const url = challengeUrl(id, mine, n), C = CODEC[id];
      const text = `${X(`Can you beat me at ${NAMES()[id]} today?`, `¿Me ganas hoy en ${NAMES()[id]}?`)} ${C.me(mine)}.\n${url}`;
      return window.BPM_HABIT.share(text, send);
    };
    send.onclick = go;
    input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
    input.focus({ preventScroll: true });
  }
  window.BPM_SHARE = { storyCard, gameCard, preview, closePreview, dayLook, gospelLine, palette, CODEC, challengeUrl, takeChallenge, active, banner, vsHtml, challengePanel, cleanName, mini };
})();
