// Packs a checking tool into one file anyone can read and run with Node.js and nothing else: the same compiled rules LynkOmni's own pages run
// on, each file kept whole in its own function. Used by sdk/vote-check/build.mjs and sdk/track-pass/build.mjs.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), FROM = join(ROOT, "ts", "dist", "src");

export function packed(first) {
  const order = [], visit = (f) => { if (order.some((x) => x.f === f)) return; const src = readFileSync(join(FROM, f), "utf8"); for (const m of src.matchAll(/^import .* from "\.\/([\w.-]+)";$/gm)) visit(m[1]); order.push({ f, src }); };
  visit(first);
  return `const PART = {};\n${order.map(({ f, src }) => {
    const names = [...src.matchAll(/^export (?:const|let|function|class|async function) (\w+)/gm)].map((m) => m[1]);
    if (/^export (?:\{|\*|default)/m.test(src)) throw new Error(`${f}: an export this packer does not know`);
    const body = src.replace(/^\/\/# sourceMappingURL.*$/gm, "").replace(/^import \* as (\w+) from "\.\/([\w.-]+)";$/gm, 'const $1 = PART["$2"];').replace(/^import \{([^}]*)\} from "\.\/([\w.-]+)";$/gm, (_, n, m) => `const {${n.replace(/ as /g, ": ")}} = PART["${m}"];`).replace(/^export /gm, "");
    if (/^import /m.test(body)) throw new Error(`${f}: an import this packer does not know`);
    return `// ---- ${f}\nPART["${f}"] = (() => {\n${body.trim()}\nreturn { ${names.join(", ")} };\n})();\n`;
  }).join("\n")}`;
}

/** Writes the tool, its guide and its fingerprint into web/site/developers/<folder>; with --check it only says what is out of date. */
export function publish(here, folder, tool, first) {
  const read = (n) => readFileSync(join(here, n), "utf8"), site = join(ROOT, "web", "site", "developers", folder), out = `#!/usr/bin/env node\n${read("head.txt")}${packed(first)}\n${read("main.mjs")}`, sha = `${createHash("sha256").update(out).digest("hex")}  ${tool}\n`, files = { [tool]: out, "sha256.txt": sha, "README.md": read("README.md") };
  if (process.argv.includes("--check")) { const old = Object.keys(files).filter((n) => !existsSync(join(site, n)) || readFileSync(join(site, n), "utf8") !== files[n]); if (old.length) { console.error(`out of date: ${old.join(", ")}`); process.exit(1); } }
  else { mkdirSync(site, { recursive: true }); for (const [n, x] of Object.entries(files)) writeFileSync(join(site, n), x); console.log(`${tool}: ${Math.ceil(out.length / 1024)} KB, ${sha.slice(0, 16)}`); }
}
