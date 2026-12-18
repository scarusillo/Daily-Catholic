// Every Scripture reference in the app's data must give Spanish text (Torres Amat) the way the app reads it.
// Uses the app's own parseRef / versesES (lifted from site/app.js). A reference fails when any piece of it
// (a verse range, a comma-separated segment) gives no Spanish verse with text.
// Also prints a few well-known verses to read by eye.
// Usage: node scripts/bible_es/check.mjs [--show]      (exit code 1 when anything fails)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const app = fs.readFileSync(path.join(ROOT, "site/app.js"), "utf8");
function lift(start) {
  const i = app.indexOf(start);
  if (i < 0) throw new Error(`site/app.js: ${start} not found`);
  let depth = 0, j = app.indexOf("{", i);
  for (; j < app.length; j++) { if (app[j] === "{") depth++; else if (app[j] === "}" && --depth === 0) break; }
  return app.slice(i, j + 1);
}
const BIBLE_ES = {}, HEADINGS_ES = {}, WEB = {};
for (const t of ["ot", "nt"]) for (const b of JSON.parse(fs.readFileSync(path.join(ROOT, `public/data/bible_es_${t}.json`), "utf8")).books) { BIBLE_ES[b.id] = b.chapters; if (b.headings) HEADINGS_ES[b.id] = b.headings; }
for (const b of JSON.parse(fs.readFileSync(path.join(ROOT, "public/data/bible.json"), "utf8")).books) WEB[b.id] = b.chapters;
const { parseRef, versesES } = new Function("BIBLE_ES", "HEADINGS_ES", `${lift("function parseRef(s)")}\n${lift("function versesES(r)")}\nreturn { parseRef, versesES };`)(BIBLE_ES, HEADINGS_ES);

// the grid is the English one: same books, chapters and verses
let gridBad = 0;
for (const [b, chs] of Object.entries(WEB)) {
  if (!BIBLE_ES[b] || BIBLE_ES[b].length !== chs.length) { console.log(`grid: ${b} chapters differ`); gridBad++; continue; }
  chs.forEach((ch, i) => { if (BIBLE_ES[b][i].length !== ch.length) { console.log(`grid: ${b} ${i + 1} verses differ`); gridBad++; } });
}

// every string in the data that reads as a reference (as the app's chips and links do), and the reading fields
const refs = new Map();
const RX = /^@?([1-3]?[a-z]{2,3}) \d+(?::\d+[abc]?(?:-(?:\d+:)?\d+[abc]?)?)?(?:, ?(?:\d+:)?\d+[abc]?(?:-(?:\d+:)?\d+[abc]?)?)*$/;
function walk(x, file) {
  if (Array.isArray(x)) x.forEach((v) => walk(v, file));
  else if (x && typeof x === "object") Object.values(x).forEach((v) => walk(v, file));
  else if (typeof x === "string" && RX.test(x)) {
    const s = x.replace(/^@/, ""), r = parseRef(s);
    if (r && WEB[r.b]) { if (!refs.has(s)) refs.set(s, new Set()); refs.get(s).add(file); }
  }
}
const DATA = path.join(ROOT, "public/data");
for (const f of fs.readdirSync(DATA).sort()) if (f.endsWith(".json") && !f.startsWith("bible")) walk(JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")), f);

function problem(ref) {
  const r = parseRef(ref), chs = BIBLE_ES[r.b];
  for (const s of r.segs || [r]) {
    if (s.c1 > chs.length) return `chapter ${s.c1} past the end`;
    const vs = versesES({ b: r.b, ...s }).filter((v) => v.v !== "");
    if (!vs.length) return `${s.c1}:${s.v1}-${s.c2}:${s.v2} gives no Spanish verse`;
    if (vs.some((v) => !String(v.t).trim())) return "a verse with no text";
  }
  return null;
}
const byFile = {};
const bad = [];
for (const [ref, files] of refs) {
  const why = problem(ref);
  for (const f of files) { byFile[f] ??= [0, 0]; byFile[f][0]++; if (why) byFile[f][1]++; }
  if (why) bad.push(`${ref.padEnd(26)} ${why}  [${[...files].join(", ")}]`);
}
bad.forEach((l) => console.log(l));
for (const [f, [n, b]] of Object.entries(byFile)) console.log(`${f.padEnd(22)} ${String(n).padStart(5)} references, ${b} fail`);
console.log(`${refs.size} distinct references: ${bad.length} fail; grid differences: ${gridBad}`);

if (process.argv.includes("--show")) {
  const SPOT = ["jhn 3:16", "luk 2:11", "luk 2:14", "psa 23:1-4", "psa 51:1", "psa 51:10", "isa 9:6", "isa 7:14", "mic 5:2", "mat 2:10",
    "mat 1:23", "num 6:24-26", "rev 12:1", "jon 2:1", "jon 1:17", "gen 1:1", "gen 3:15", "exo 3:14", "deu 6:4-5", "rut 1:16",
    "1sa 3:10", "2sa 7:16", "job 19:25", "psa 22:1", "psa 46:10", "psa 95:7", "psa 118:24", "psa 130:1", "pro 3:5", "ecc 3:1",
    "wis 3:1", "sir 2:1", "isa 40:3", "isa 53:5", "jer 29:11", "ezk 36:26", "dan 3:52", "hos 11:1", "jol 2:28", "mal 3:1", "mal 4:5",
    "mat 5:3", "mat 16:18", "mat 28:19", "mrk 1:15", "luk 1:28", "luk 1:38", "luk 1:46-47", "jhn 1:14", "jhn 6:35", "act 2:4",
    "rom 8:28", "1co 13:4", "gal 2:20", "php 4:13", "heb 11:1", "jas 2:17", "1jn 4:8", "rev 21:4"];
  for (const ref of SPOT) {
    const r = parseRef(ref);
    console.log(`\n${ref}\n  ${versesES(r).map((v) => `${v.v}${v.to && v.to !== v.v ? `–${v.to}` : ""} ${v.t}`).join(" ")}`);
  }
}
process.exit(bad.length || gridBad ? 1 : 0);
