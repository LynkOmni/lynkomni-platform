// Writes lynk-tracker.<language>.js for the website, one file for each language with only the words a customer may see, their fingerprints and
// the guide: node sdk/tracker/build.mjs (--check says when they are out of date).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, "..", ".."), SITE = join(ROOT, "web", "site", "developers", "tracker"), read = (...p) => readFileSync(join(...p), "utf8");
const T = JSON.parse(read(ROOT, "catalog", "tracking.v1.json")), A = JSON.parse(read(ROOT, "catalog", "apis.v1.json")).apis, tracked = new Set(A.flatMap((a) => a.tracks ?? [])), kinds = T.kinds.filter((k) => tracked.has(k.id));
const EN = JSON.parse(read(ROOT, "web", "tracking", "strings.en.json")), keys = [...new Set(["trk_eta", "trk_late", "trk_progress", ...kinds.flatMap((k) => [`trk_k_${k.id}`, ...k.steps.filter((s) => s.customer).map((s) => `trk_${s.id}`)])])].sort();
for (const k of keys) if (!(k in EN)) throw new Error(`no word for ${k}`);
const F = JSON.parse(read(ROOT, "design", "fonts", "scripts.v1.json")), rtl = (l) => (F.scripts[F.languages[l].script].dir ?? F.scripts[F.languages[l].script].direction) === "rtl", src = read(HERE, "lynk-tracker.src.js"), files = {}, sri = {}, sums = [];
for (const l of ["en", ...readdirSync(join(ROOT, "web", "tracking", "i18n")).map((f) => f.slice(0, -5)).filter((x) => x !== "en")].sort()) {
  const w = l === "en" ? EN : JSON.parse(read(ROOT, "web", "tracking", "i18n", `${l}.json`)).texts, js = src.replace("/*@LANG@*/", l).replace("/*@DIR@*/", rtl(l) ? "rtl" : "ltr").replace("/*@WORDS@*/{}", () => JSON.stringify(Object.fromEntries(keys.map((k) => [k, w[k]]))));
  const n = `lynk-tracker.${l}.js`; files[n] = js; sri[l] = `sha384-${createHash("sha384").update(js).digest("base64")}`; sums.push(`${createHash("sha256").update(js).digest("hex")}  ${n}`);
}
files["integrity.json"] = JSON.stringify(sri, null, 1) + "\n"; files["sha256.txt"] = sums.join("\n") + "\n";
files["README.md"] = read(HERE, "README.md").replace("@SCRIPT@", `   <script src="https://lynkomni.com/developers/tracker/lynk-tracker.en.js" integrity="${sri.en}" crossorigin="anonymous" defer></script>`).replace("@LANGS@", Object.keys(sri).map((l) => `\`${l}\``).join(", "));
if (process.argv.includes("--check")) { const old = Object.keys(files).filter((n) => !existsSync(join(SITE, n)) || read(SITE, n) !== files[n]); if (old.length) { console.error(`out of date: ${old.slice(0, 4).join(", ")} (node sdk/tracker/build.mjs)`); process.exit(1); } }
else { mkdirSync(SITE, { recursive: true }); for (const [n, x] of Object.entries(files)) writeFileSync(join(SITE, n), x); console.log(`${Object.keys(sri).length} languages, ${keys.length} words, ${files["lynk-tracker.en.js"].length} characters`); }
