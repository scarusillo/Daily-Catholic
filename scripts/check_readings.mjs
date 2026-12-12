// List every reading reference in public/data/readings.json that does not resolve to text the way the app reads it.
// Uses the app's own parseRef / inRef / verses (lifted from site/app.js), so what passes here renders on Today.
// A reference fails when it does not parse, names an unknown book, or any piece of it (a chapter, a verse range, a
// comma-separated segment) yields no verse text, or runs past the end of its chapter.
// Usage: node scripts/check_readings.mjs        (exit code 1 when anything fails)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = fs.readFileSync(path.join(ROOT, "site/app.js"), "utf8");

// a function body out of app.js, by balanced braces from its first line
function lift(start) {
  const i = app.indexOf(start);
  if (i < 0) throw new Error(`site/app.js: ${start} not found`);
  let depth = 0, j = app.indexOf("{", i);
  for (; j < app.length; j++) { if (app[j] === "{") depth++; else if (app[j] === "}" && --depth === 0) break; }
  return app.slice(i, j + 1);
}
const inRefSrc = app.slice(app.indexOf("const inRef"), app.indexOf("\n", app.indexOf("const inRef")));
const bible = JSON.parse(fs.readFileSync(path.join(ROOT, "public/data/bible.json"), "utf8"));
const BIBLE = {}, HEADINGS = {};
for (const b of bible.books) { BIBLE[b.id] = b.chapters; if (b.headings) HEADINGS[b.id] = b.headings; }
const { parseRef, verses, inRef } = new Function("BIBLE", "HEADINGS",
  `${lift("function parseRef(s)")}\n${inRefSrc}\n${lift("function verses(r)")}\nreturn { parseRef, verses, inRef };`)(BIBLE, HEADINGS);

// the app reads a Lectionary half-verse as the whole verse
for (const [half, whole] of [["isa 7:10-14a", "isa 7:10-14"], ["luk 1:5b-17", "luk 1:5-17"], ["eph 1:3-6, 11-12a", "eph 1:3-6, 11-12"]]) {
  if (JSON.stringify(parseRef(half)) !== JSON.stringify(parseRef(whole))) { console.log(`parseRef("${half}") should read as "${whole}"`); process.exit(1); }
}

function problem(ref) {
  const r = parseRef(ref);
  if (!r) return "does not parse";
  const chs = BIBLE[r.b];
  if (!chs) return `unknown book "${r.b}"`;
  for (const s of r.segs || [r]) {
    if (s.c1 > chs.length || s.c2 > chs.length) return `chapter ${Math.max(s.c1, s.c2)} past the end of ${r.b} (${chs.length})`;
    if (s.v1 > chs[s.c1 - 1].length) return `${r.b} ${s.c1} has ${chs[s.c1 - 1].length} verses, starts at ${s.v1}`;
    if (s.v2 !== 999 && s.v2 > chs[s.c2 - 1].length) return `${r.b} ${s.c2} has ${chs[s.c2 - 1].length} verses, ends at ${s.v2}`;
    const vs = verses({ b: r.b, ...s }).filter((v) => v.v !== "");
    if (!vs.length) return `${s.c1}:${s.v1}-${s.c2}:${s.v2} gives no verses`;
    const empty = vs.find((v) => !v.t || !String(v.t).trim());
    if (empty) return `${r.b} ${empty.c}:${empty.v} has no text`;
    if (!vs.every((v) => inRef(r, v.c, v.v))) return "inRef disagrees with the verses read";
  }
  return null;
}

const readings = JSON.parse(fs.readFileSync(path.join(ROOT, "public/data/readings.json"), "utf8"));
const FIELDS = ["first", "psalm", "second", "gospel"];
const seen = new Map();
let total = 0;
for (const [key, day] of Object.entries(readings)) {
  const refs = [...FIELDS.filter((f) => day[f]).map((f) => [f, day[f]]), ...(day.extra || []).map((x, i) => [`extra${i}`, x.ref])];
  for (const [f, ref] of refs) {
    total++;
    if (!seen.has(ref)) seen.set(ref, { why: problem(ref), where: [] });
    seen.get(ref).where.push(`${key}.${f}`);
  }
}
const bad = [...seen].filter(([, x]) => x.why);
for (const [ref, x] of bad) console.log(`${ref.padEnd(28)} ${x.why}  [${x.where.length}× e.g. ${x.where.slice(0, 3).join(", ")}]`);
console.log(`${total} references (${seen.size} distinct): ${bad.length} fail`);
process.exit(bad.length ? 1 : 0);
