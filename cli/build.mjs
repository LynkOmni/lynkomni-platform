// Packs the command line tool: the compiled rules it needs, and nothing else, into cli/dist. Run after `tsc -p ts`.
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
const from = new URL("../ts/dist/src/", import.meta.url), to = new URL("./dist/", import.meta.url), seen = new Set(), next = ["devcli.js", "docslive.js"];
rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
while (next.length) { const f = next.pop(); if (seen.has(f)) continue; seen.add(f); copyFileSync(new URL(f, from), new URL(f, to)); for (const m of readFileSync(new URL(f, from), "utf8").matchAll(/^(?:import|export)[^;"]*from "\.\/([\w.-]+)"/gm)) next.push(m[1]); }
copyFileSync(new URL("../web/devdocs/strings.en.json", import.meta.url), new URL("words.json", to));
process.stdout.write(`${[...seen].sort().join(" ")}\n`);
