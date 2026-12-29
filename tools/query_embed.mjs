#!/usr/bin/env node
// Joins LynkQuery's small website script (counter and search box) into web/query/lynk.js.
//     node tools/query_embed.mjs           writes it (compile first: cd ts && npx tsc -p tsconfig.ci.json)
//     node tools/query_embed.mjs --check   fails when it is stale or over its size
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), OUT = join(ROOT, "web", "query", "lynk.js");
const most = JSON.parse(readFileSync(join(ROOT, "catalog", "query.v1.json"), "utf8")).counter.script_max_bytes;
const part = (m) => readFileSync(join(ROOT, "ts", "dist", "src", `${m}.js`), "utf8").replace(/^import .*?;\s*$/gm, "").replace(/^export (?=const|function|class)/gm, "").replace(/^\/\*\*[\s\S]*?\*\/\n/gm, "").replace(/^\/\/.*\n/gm, "").replace(/\{ \/\*[^*]*\*\/ \}/g, "{}").replace(/^\s+/gm, "").replace(/^catch \{ \/\* [^*]* \*\/ \}/gm, "catch{}").replace(/^\/\/ .*\n/gm, "").replace(/([;{])\n/g, "$1");
const js = `/* LynkOmni website script: counter and search box. No cookies, nothing kept about a visitor. */\n(()=>{"use strict";try{\n${["queryembed.generated", "querysearch", "queryname", "queryembed"].map(part).join("")}qeStart(window);\n}catch{}})();\n`;
if (Buffer.byteLength(js) > most) { console.error(`web/query/lynk.js is ${Buffer.byteLength(js)} bytes, at most ${most}`); process.exit(1); }
if (process.argv.includes("--check")) { if (readFileSync(OUT, "utf8") !== js) { console.error("web/query/lynk.js is stale: run node tools/query_embed.mjs"); process.exit(1); } } else { writeFileSync(OUT, js); console.log(`wrote web/query/lynk.js (${Buffer.byteLength(js)} bytes)`); }
