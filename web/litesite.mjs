// The website and the Lite web app as files to host (LITE UPDATE 96 and LynkReach 97, build section 5): the website's built page
// (web/emulators/dist/full) taken apart so a person downloads only what they use: one app file, one style file, one small file for
// each language, and the fonts, which the browser fetches only for the letters it shows. Beside them: the service worker, the
// install manifest, its icons and the page every published page is made from (tools/publish_site.py fills it, once for each
// address and language).
//
//   node web/litesite.mjs [folder]     writes the folder (default web/site/app, never committed; the deploy step runs this)
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const WEB = dirname(fileURLToPath(import.meta.url)), ROOT = join(WEB, ".."), OUT = process.argv[2] ?? join(WEB, "site", "app"), DIR = "_lynk";
const read = (...p) => readFileSync(join(ROOT, ...p), "utf8"), json = (...p) => JSON.parse(read(...p));
const LITE = json("catalog", "lite.v1.json"), SAFETY = json("web", "pagesafety.v1.json"), words = json("web", "emulators", "website", "strings.en.json");
const sha = (b) => createHash("sha256").update(b).digest("hex"), files = new Map();
const put = (stem, ext, body) => { const n = `${DIR}/${stem}.${sha(body).slice(0, 10)}.${ext}`; files.set(n, body); return n; };
const take = (s, a, b = "") => { const m = a.exec(s); if (!m) throw new Error(`the page has no ${a}`); return [s.slice(0, m.index) + b + s.slice(m.index + m[0].length), m]; };

let html = read("web", "emulators", "dist", "full", "lynkomni-website.html"), m;
[html, m] = take(html, /<template id="lynk-langs">([\s\S]*?)<\/template>/);
const langs = Object.fromEntries(Object.entries(JSON.parse(m[1])).map(([k, b]) => [k, put(`lang/${k}`, "bin", Buffer.from(b, "base64"))]));
const page = /--bg-base:\s*(#[0-9a-fA-F]{6})/.exec(read("design", "generated", "tokens.css"))?.[1];
if (!page) throw new Error("no page colour in the tokens");
const icons = LITE.web_app.icons.map((f) => [f, put(`icons/${f.replace(/\.png$/, "")}`, "png", readFileSync(join(ROOT, "brand", "vendor", "web", f)))]), icon = (part) => "/" + icons.find(([f]) => f.includes(part))[1];
const manifest = put("app", "webmanifest", JSON.stringify({ id: "/", name: "LynkOmni Lite", short_name: "LynkOmni Lite", description: words["ws_plain_line"], lang: "en", dir: "auto", start_url: "/", scope: "/", display: "standalone", orientation: "any", background_color: page, theme_color: page,
  icons: [[192, "pwa-192", "any"], [512, "pwa-512", "any"], [512, "maskable", "maskable"]].map(([n, part, purpose]) => ({ src: icon(part), sizes: `${n}x${n}`, type: "image/png", purpose })) }));

// styles: the fonts as files; the narrow layout and the wait for the app also for a page whose app has not started (no script needed to read it)
let css = "";
for (;;) { const s = /<style[^>]*>([\s\S]*?)<\/style>\s*/.exec(html); if (!s) break; if (!s[1].includes("data-shown")) css += s[1] + "\n"; html = html.replace(s[0], () => ""); }
const faces = [...read("design", "fonts.css").matchAll(/@font-face\s*\{[^}]*\}/g)].map((x) => x[0].replace(/url\('\/fonts\/([\w-]+)\.woff2'\)/, (_, f) => `url('/${put(`fonts/${f}`, "woff2", readFileSync(join(ROOT, "design", "fonts", `${f}.woff2`)))}')`)).join("\n");
css = css.replace(/@font-face\s*\{[^}]*url\(data:font[^}]*\}\s*/g, "");
if (css.includes("data:font")) throw new Error("a font is still inside the page");
const early = "#screen:not([data-columns])", narrow = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?:^|\})\s*((?:[^{}@]*\[data-columns="1"\][^{}]*))\{([^{}]*)\}/gm)].map((x) => `${x[1].trim().replaceAll('[data-columns="1"]', early)} { ${x[2].trim()} }`);
if (narrow.length < 20) throw new Error("the narrow layout was not found");
// people read the comments in web/shell; the phone does not download them
const style = put("site", "css", `${faces}\n${css}\n/* before the app starts, or without scripts */\n@media (max-width: 759px) {\n${narrow.join("\n")}\n}\n@media (prefers-color-scheme: dark) and (scripting: enabled) { html { background: #09090B; } ${early} { visibility: hidden; } }\n`.replace("#09090B", /\.dark \{[^}]*--bg-base:\s*(#[0-9A-Fa-f]{6})/.exec(read("design", "generated", "tokens.css"))[1]).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n{2,}/g, "\n"));
const plain = put("plain", "css", `.ws-globe, .ws-menubtn, #screen [data-act], .ws-page button { display: none !important; } #screen .ws-nav { display: flex !important; flex-wrap: wrap; }\n`);

// the app: every script of the page in one file, with the parts of the review page it still expects kept out of sight
let aside, head;
[html, head] = take(html, /<header class="pagehead">[\s\S]*?<\/header>\s*/);
[html, aside] = take(html, /<aside class="panel"[\s\S]*?<\/aside>\s*/);
let code = "", late = "";
for (;;) { const s = /<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>\s*/i.exec(html); if (!s) break; if (s[1].includes("globalThis.__lynkLateRun = ")) late = s[1]; else code += `${s[1]}\n`; html = html.slice(0, s.index) + html.slice(s.index + s[0].length); }
if (!late) throw new Error("the page has no later part");
const more = put("more", "js", late);                       // LynkDoc's pages: downloaded when a person opens one of them, never before (ts/src/later.ts wantLate)
const store = `${read("web", "lite", "hosted.js")}{ const el = (tag, id, inner) => { const e = document.createElement(tag); e.id = id; e.innerHTML = inner; e.hidden = true; document.body.append(e); };
globalThis.__lynkLateGet = () => { if (document.querySelector("script[data-more]")) return; const s = document.createElement("script"); s.src = "/${more}"; s.dataset.more = ""; s.onerror = () => s.remove(); document.head.append(s); };
el("div", "lynk-review", ${JSON.stringify(aside[0])}); el("template", "lynk-langs", "{}"); el("template", "lynk-lite", ${JSON.stringify(JSON.stringify({ langs: Object.fromEntries(Object.entries(langs).map(([k, n]) => [k, `/${n}`])), sw: "/sw.js" }))}); }\n`;
const app = put("app", "js", store + code.replace(/^"use strict";\n/, ""));
const csp = Object.entries({ ...SAFETY.directives, ...SAFETY.lite_directives }).map(([k, v]) => `${k} ${v}`).join("; ");
[html] = take(html, /<meta http-equiv="Content-Security-Policy" content="[^"]*">\s*/, `<meta http-equiv="Content-Security-Policy" content="${csp}">\n`);
[html] = take(html, /<title>[\s\S]*?<\/title>\s*<meta name="description"[^>]*>\s*/, "<!--HEAD-->\n");
[html] = take(html, /<html lang="en" data-view="site">/, '<html lang="en" data-view="site" data-hosted="path" data-shown="1">');
[html] = take(html, /<\/head>/);
html = html.replace(/<body/, () => `<link rel="manifest" href="/${manifest}">\n<link rel="apple-touch-icon" href="${icon("apple")}">\n<meta name="theme-color" content="${page}">\n<link rel="stylesheet" href="/${style}">\n<noscript><link rel="stylesheet" href="/${plain}"></noscript>\n<script src="/${app}" defer></script>\n</head>\n<body`);
if (!html.includes('id="screen"></div>')) throw new Error("the page has no place for its content");
const shell = `${DIR}/shell.html`; files.set(shell, html.replace("<!--HEAD-->", "<title>LynkOmni</title>"));

const kept = [...files.keys()].filter((n) => n !== plain).sort(), first = [shell, app, style, manifest];
const version = sha(kept.join("\n") + sha(files.get(shell))).slice(0, 12);
const sw = read("web", "lite", "sw.js").replace("__VERSION__", version).replace("__PREFIX__", LITE.web_app.cache).replace("__SHELL__", JSON.stringify(first)).replace("__FILES__", JSON.stringify(kept)).replace("__LANGS__", JSON.stringify(langs));
rmSync(OUT, { recursive: true, force: true });
const write = (n, b) => { mkdirSync(dirname(join(OUT, n)), { recursive: true }); writeFileSync(join(OUT, n), b); };
for (const [n, b] of files) write(n, b);
write("sw.js", sw); write("index.html", files.get(shell));                                     // publish_site.py writes the real home page over it
const kb = (b) => Math.ceil(gzipSync(b).length / 1024), open = first.reduce((n, f) => n + kb(files.get(f)), 0), biggest = Math.max(...Object.values(langs).map((n) => Math.ceil(files.get(n).length / 1024)));
console.log(JSON.stringify({ version, first_open_kb: open, language_kb_max: biggest, files: kept.length, folder: OUT }));
if (open > LITE.targets.first_open_kb_max || biggest > LITE.targets.language_kb_max) { console.error("over the Lite targets (catalog/lite.v1.json)"); process.exit(1); }
