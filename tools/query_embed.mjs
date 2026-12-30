#!/usr/bin/env node
// Joins LynkQuery's small website scripts into web/query/lynk.js (counter and search box) and web/query/lynk-fix.js (approved changes).
//     node tools/query_embed.mjs           writes it (compile first: cd ts && npx tsc -p tsconfig.ci.json)
//     node tools/query_embed.mjs --check   fails when it is stale or over its size
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), C = JSON.parse(readFileSync(join(ROOT, "catalog", "query.v1.json"), "utf8")).counter;
const part = (m) => readFileSync(join(ROOT, "ts", "dist", "src", `${m}.js`), "utf8").replace(/^import .*?;\s*$/gm, "").replace(/^export (?=const|function|class)/gm, "").replace(/^\/\*\*[\s\S]*?\*\/\n/gm, "").replace(/^\/\/.*\n/gm, "").replace(/\{ \/\*[^*]*\*\/ \}/g, "{}").replace(/^\s+/gm, "").replace(/^catch \{ \/\* [^*]* \*\/ \}/gm, "catch{}").replace(/^\/\/ .*\n/gm, "").replace(/([;{])\n/g, "$1");
const made = (say, parts, start) => `/* LynkOmni website script: ${say}. No cookies, nothing kept about a visitor. */\n(()=>{"use strict";try{\n${parts.map(part).join("")}${start}(window);\n}catch{}})();\n`;
for (const [name, js, most] of [["lynk.js", made("counter and search box", ["queryembed.generated", "querysearch", "queryname", "queryembed"], "qeStart"), C.script_max_bytes], ["lynk-fix.js", made("approved changes", ["queryfix"], "qfStart"), C.fix_script_max_bytes]]) {
  const out = join(ROOT, "web", "query", name), n = Buffer.byteLength(js);
  if (n > most) { console.error(`web/query/${name} is ${n} bytes, at most ${most}`); process.exit(1); }
  if (process.argv.includes("--check")) { if (readFileSync(out, "utf8") !== js) { console.error(`web/query/${name} is stale: run node tools/query_embed.mjs`); process.exit(1); } } else { writeFileSync(out, js); console.log(`wrote web/query/${name} (${n} bytes)`); }
}
