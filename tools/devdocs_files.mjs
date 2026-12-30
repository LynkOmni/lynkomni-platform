// LynkDoc's files for AI tools and other programs (build section 11): each page as text, all of them in one file, and the APIs as one
// OpenAPI description, made by the same code as the screens. Run after building ts: node tools/devdocs_files.mjs (--check only compares).
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), { docAll, docOpenApi, docPath, docSkill, docText } = await import(join(ROOT, "ts", "dist", "src", "docslive.js"));
const EN = JSON.parse(readFileSync(join(ROOT, "web", "devdocs", "strings.en.json"), "utf8")), t = (k, v = {}) => { if (!(k in EN)) throw new Error(`no word ${k}`); return EN[k].replace(/\{(\w+)\}/g, (_, x) => String(v[x] ?? `{${x}}`)); };
const pages = docAll(t), out = Object.fromEntries(pages.map((p) => [`${docPath(p.id).slice(1)}.md`, docText(p, t)]));
out["developers/docs/llms-full.txt"] = pages.map((p) => docText(p, t)).join("\n---\n\n"); out["developers/docs/skill.md"] = docSkill(t); out["developers/openapi.json"] = JSON.stringify(docOpenApi(t), null, 1) + "\n";
const SITE = join(ROOT, "web", "site"), have = (d) => { try { return readdirSync(join(SITE, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? have(join(d, e.name)) : [join(d, e.name)])); } catch { return []; } };
// Written by their own tools: LynkSDK's kits (tools/sdk_kits.py), the vote checking tool and the own-window file (sdk/*/build.mjs)
const OWN = ["sdks", "editor", "vote-check", "window", "tracker", "rates", "signin-button", "tracking-pass", "orders", "helper-proof", "check-button"].map((x) => join("developers", x) + "/"), theirs = (f) => OWN.some((x) => f.startsWith(x));
const read = (f) => { try { return readFileSync(join(SITE, f), "utf8"); } catch { return null; } }, stale = [...Object.keys(out).filter((f) => read(f) !== out[f]), ...have("developers").filter((f) => !(f in out) && !theirs(f))];
if (process.argv.includes("--check")) { if (stale.length) console.log(`out of date: ${stale.slice(0, 5).join(", ")} (run node tools/devdocs_files.mjs)`); process.exit(stale.length ? 1 : 0); }
for (const f of have("developers")) if (!theirs(f)) rmSync(join(SITE, f)); for (const [f, s] of Object.entries(out)) { mkdirSync(dirname(join(SITE, f)), { recursive: true }); writeFileSync(join(SITE, f), s); } console.log(`wrote ${Object.keys(out).length} files`);
