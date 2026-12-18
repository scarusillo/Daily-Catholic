// The Christmas kit's picture: the app's own Nativity scene (site/nativity.js), drawn exactly as the family Christmas
// card draws it, saved as an SVG for the printed and social pieces. Called by build_kit.py: node scene.js <out.svg>
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const src = fs.readFileSync(path.join(__dirname, "../../site/nativity.js"), "utf8");
const window = {};
vm.runInNewContext(src, { window, document: { addEventListener() {} }, localStorage: null, console });
// the card's Christmas night: the Holy Family, the star, the angel, the shepherds and their sheep, the ox and donkey
const els = ["holyfamily", "star", "manger", "angel", "shepherds", "sheep", "oxdonkey", "stars", "lantern"];
const have = Object.fromEntries(els.map((e) => [e, { id: e, dk: "" }]));
const svg = window.BPM_NATIVITY.sceneSvg(have, { magi: 1, plain: true, w: 1440, h: 880, label: "The Nativity scene" })
  .replace(/ class="nsvg"/, "");
fs.writeFileSync(process.argv[2], svg + "\n");
