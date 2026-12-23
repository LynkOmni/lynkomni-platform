// The Lite web app as files to host (LITE UPDATE 96, build section 5): the website's built page (web/emulators/dist/full) taken apart
// so a person downloads only what they use: the page with English, one small file for each language, and the fonts, which the
// browser fetches only for the letters it shows. Beside them: the service worker, the install manifest and its icons.
//
//   node web/litesite.mjs [folder]     writes the folder (default web/site/app, never committed; the deploy step runs this)
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const WEB = dirname(fileURLToPath(import.meta.url)), ROOT = join(WEB, ".."), OUT = process.argv[2] ?? join(WEB, "site", "app");
const read = (...p) => readFileSync(join(ROOT, ...p), "utf8"), json = (...p) => JSON.parse(read(...p));
const LITE = json("catalog", "lite.v1.json"), SAFETY = json("web", "pagesafety.v1.json"), words = json("web", "emulators", "website", "strings.en.json");
const sha = (b) => createHash("sha256").update(b).digest("hex"), files = new Map();
const put = (stem, ext, body) => { const n = `${stem}.${sha(body).slice(0, 10)}.${ext}`; files.set(n, body); return n; };
const must = (s, a, b) => { if (!(a instanceof RegExp ? a.test(s) : s.includes(a))) throw new Error(`the page has no ${a}`); return s.replace(a, b); };

let html = read("web", "emulators", "dist", "full", "lynkomni-website.html");
const LT = /<template id="lynk-langs">([\s\S]*?)<\/template>/, packs = JSON.parse(must(html, LT, "$&").match(LT)[1]);
const langs = Object.fromEntries(Object.entries(packs).map(([k, b]) => [k, put(`lang/${k}`, "bin", Buffer.from(b, "base64"))]));
const faces = [...read("design", "fonts.css").matchAll(/@font-face\s*\{[^}]*\}/g)].map((m) => m[0].replace(/url\('\/fonts\/([\w-]+)\.woff2'\)/, (_, f) => { const n = put(`fonts/${f}`, "woff2", readFileSync(join(ROOT, "design", "fonts", `${f}.woff2`))); return `url('${n}')`; })).join("\n");
html = html.replace(/@font-face\s*\{[^}]*url\(data:font[^}]*\}\s*/g, "");
if (html.includes("data:font")) throw new Error("a font is still inside the page");
const icons = LITE.web_app.icons.map((f) => [f, put(`icons/${f.replace(/\.png$/, "")}`, "png", readFileSync(join(ROOT, "brand", "vendor", "web", f)))]), icon = (part) => icons.find(([f]) => f.includes(part))[1];
const page = /--bg-base:\s*(#[0-9a-fA-F]{6})/.exec(read("design", "generated", "tokens.css"))?.[1];
if (!page) throw new Error("no page colour in the tokens");
const manifest = put("app", "webmanifest", JSON.stringify({ id: "./", name: "LynkOmni Lite", short_name: "LynkOmni Lite", description: words["ws_plain_line"], lang: "en", dir: "auto", start_url: "./", scope: "./", display: "standalone", orientation: "any", background_color: page, theme_color: page,
  icons: [[192, "pwa-192", "any"], [512, "pwa-512", "any"], [512, "maskable", "maskable"]].map(([n, part, purpose]) => ({ src: icon(part), sizes: `${n}x${n}`, type: "image/png", purpose })) }));
html = must(html, "<style>", () => `<link rel="manifest" href="${manifest}">\n<link rel="apple-touch-icon" href="${icon("apple")}">\n<meta name="theme-color" content="${page}">\n<style>${faces}\n`);
html = must(html, "</head>", () => `<script>${read("web", "lite", "hosted.js")}</script>\n</head>`);
html = must(html, LT, () => `<template id="lynk-langs">{}</template><template id="lynk-lite">${JSON.stringify({ langs, sw: "sw.js" })}</template>`);
const hashes = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => `'sha256-${createHash("sha256").update(m[1], "utf8").digest("base64")}'`).join(" ");
const csp = Object.entries({ ...SAFETY.directives, ...SAFETY.lite_directives }).map(([k, v]) => `${k} ${v === "HASHES" ? hashes : v}`).join("; ");
html = must(html, /<meta http-equiv="Content-Security-Policy" content="[^"]*">/, () => `<meta http-equiv="Content-Security-Policy" content="${csp}">`);

const all = [...files.keys(), "index.html"].sort(), shell = ["index.html", manifest];
const version = sha([sha(html), ...all].join("\n")).slice(0, 12);
const sw = read("web", "lite", "sw.js").replace("__VERSION__", version).replace("__PREFIX__", LITE.web_app.cache).replace("__SHELL__", JSON.stringify(shell)).replace("__FILES__", JSON.stringify(all)).replace("__LANGS__", JSON.stringify(langs));
rmSync(OUT, { recursive: true, force: true });
const write = (n, b) => { mkdirSync(dirname(join(OUT, n)), { recursive: true }); writeFileSync(join(OUT, n), b); };
for (const [n, b] of files) write(n, b);
write("index.html", html); write("sw.js", sw);
// how long each file may be kept: a file whose name holds its fingerprint for good; the page, the worker are always asked about first
write("_headers", `/*\n  Cache-Control: public, max-age=31536000, immutable\n/\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n/sw.js\n  Cache-Control: no-cache\n`);
const kb = (b) => Math.ceil(b / 1024), first = kb(gzipSync(html).length), biggest = Math.max(...Object.values(langs).map((n) => kb(files.get(n).length)));
console.log(JSON.stringify({ version, first_open_kb: first, language_kb_max: biggest, files: all.length, folder: OUT }));
if (first > LITE.targets.first_open_kb_max || biggest > LITE.targets.language_kb_max) { console.error("over the Lite targets (catalog/lite.v1.json)"); process.exit(1); }
