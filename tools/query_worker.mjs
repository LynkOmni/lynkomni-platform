#!/usr/bin/env node
// Packs LynkQuery's website check into services/workers/query_check.mjs, which the cloud runs as a program of its own: one job in, one
// answer out, with no keys, no files and no network of its own.
//     node tools/query_worker.mjs           writes it (compile first: cd ts && npx tsc -p tsconfig.ci.json)
//     node tools/query_worker.mjs --check   fails when it is stale
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { packed } from "../sdk/pack.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "services", "workers", "query_check.mjs");
const js = `// Written by tools/query_worker.mjs from ts/src/queryrun.ts. Never edited by hand.\nimport { readFileSync, writeSync } from "node:fs";\n${packed("queryrun.js")}\nconst out = Buffer.from(JSON.stringify(PART["queryrun.js"].qyJob(JSON.parse(readFileSync(0, "utf8"))))); for (let i = 0; i < out.length;) { try { i += writeSync(1, out, i); } catch (e) { if (e.code !== "EAGAIN") throw e; } }\n`;
if (process.argv.includes("--check")) { if (!existsSync(OUT) || readFileSync(OUT, "utf8") !== js) { console.error("services/workers/query_check.mjs is stale: run node tools/query_worker.mjs"); process.exit(1); } }
else { mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, js); console.log(`wrote services/workers/query_check.mjs (${Math.ceil(js.length / 1024)} KB)`); }
