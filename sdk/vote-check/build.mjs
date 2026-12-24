// Packs the vote checking tool into one file anyone can read and run with Node.js and nothing else: node sdk/vote-check/build.mjs
// (--check says when it is out of date). The same compiled rules the voting pages run on, each file kept whole in its own function.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url)), FROM = join(HERE, "..", "..", "ts", "dist", "src"), SITE = join(HERE, "..", "..", "web", "site", "developers", "vote-check"), order = [];
const visit = (f) => { if (order.some((x) => x.f === f)) return; const src = readFileSync(join(FROM, f), "utf8"); for (const m of src.matchAll(/^import .* from "\.\/([\w.-]+)";$/gm)) visit(m[1]); order.push({ f, src }); };
visit("votecheck.js");
const parts = order.map(({ f, src }) => {
  const names = [...src.matchAll(/^export (?:const|let|function|class|async function) (\w+)/gm)].map((m) => m[1]);
  if (/^export (?:\{|\*|default)/m.test(src)) throw new Error(`${f}: an export this packer does not know`);
  const body = src.replace(/^\/\/# sourceMappingURL.*$/gm, "").replace(/^import \* as (\w+) from "\.\/([\w.-]+)";$/gm, 'const $1 = PART["$2"];').replace(/^import \{([^}]*)\} from "\.\/([\w.-]+)";$/gm, (_, n, m) => `const {${n.replace(/ as /g, ": ")}} = PART["${m}"];`).replace(/^export /gm, "");
  if (/^import /m.test(body)) throw new Error(`${f}: an import this packer does not know`);
  return `// ---- ${f}\nPART["${f}"] = (() => {\n${body.trim()}\nreturn { ${names.join(", ")} };\n})();\n`;
});
const out = `#!/usr/bin/env node\n${readFileSync(join(HERE, "head.txt"), "utf8")}const PART = {};\n${parts.join("\n")}\n${readFileSync(join(HERE, "main.mjs"), "utf8")}`, sha = `${createHash("sha256").update(out).digest("hex")}  check-vote.mjs\n`;
const files = { "check-vote.mjs": out, "sha256.txt": sha, "README.md": readFileSync(join(HERE, "README.md"), "utf8") };
if (process.argv.includes("--check")) { const old = Object.keys(files).filter((n) => !existsSync(join(SITE, n)) || readFileSync(join(SITE, n), "utf8") !== files[n]); if (old.length) { console.error(`out of date: ${old.join(", ")} (node sdk/vote-check/build.mjs)`); process.exit(1); } }
else { mkdirSync(SITE, { recursive: true }); for (const [n, x] of Object.entries(files)) writeFileSync(join(SITE, n), x); console.log(`check-vote.mjs: ${Math.ceil(out.length / 1024)} KB, ${sha.slice(0, 16)}`); }
