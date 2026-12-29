#!/usr/bin/env node
/** The maintenance page as one file (owner, 29 December 2026; catalog/switches.v1.json): what the static host shows when LynkOmni's own servers are
 *  switched off or do not answer, so it needs none of them. It is the same drawing as in the apps (ts/src/maintview.ts), in every language, light
 *  and dark, with nothing loaded from elsewhere. It asks its own host for maintenance.json (services/switches.py public()) and, about once a
 *  minute, spread out, whether the work is over; then it opens the same address again, never twice in the same minute. Search engines are told by
 *  the answer 503 with the time to try again, never by a mark in the page that could take an address out of search.
 *      node web/maintenance.mjs            writes web/site/maintenance/index.html (after tsc of ts/)
 *      node web/maintenance.mjs --check    fails when it is out of date (tests/test_maintenance_page.py) */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), read = (...p) => readFileSync(join(ROOT, ...p), "utf8");
/** The logo of the place web-header, from the brand module. */
const logo = (theme) => execFileSync("python3", ["-c", "import brand,sys; a = brand.for_surface('web-header', sys.argv[1], 140); print(brand.svg_text(a.id, a.variant), end='')", theme], { cwd: ROOT, encoding: "utf8" });
const { maintenanceHtml } = await import("../ts/dist/src/maintview.js"), { SWITCHES } = await import("../ts/dist/src/switches.generated.js");
const scripts = JSON.parse(read("design", "fonts", "scripts.v1.json")).languages;
const words = {}; for (const f of readdirSync(join(ROOT, "web", "switches", "i18n")).sort()) { const p = JSON.parse(read("web", "switches", "i18n", f)); words[p.lang] = p.texts; }
const en = JSON.parse(read("web", "switches", "strings.en.json")); words.en ??= en;
const place = JSON.parse(read("brand", "surfaces.v1.json")).surfaces.find((x) => x.id === "web-header"), mark = JSON.parse(read("brand", "vendor", "brand.json")).assets[place.choose[0].asset], logo = (v) => read("brand", "vendor", mark.variants[v].svg);
const OF = "LynkOmni", used = new Set(["sw_ready", "sw_look", "sw_late", "sw_better", "sw_back"]);
const drawn = maintenanceHtml({ what: "everything", position: "off", why: "\u0001why", late: false, back_at: 0 }, false, true, { t: (k) => `\u0001${k}`, esc: (s) => s, icon: () => "", logo: "\u0001logo", time: () => "\u0001time", name: () => OF });
let body = drawn.replace(/<button[^>]*data-act="mt:tell"[^>]*>[^<]*<\/button>/, "").replace(/<button[^>]*data-act="mt:status"[^>]*>([^<]*)<\/button>/, '<a class="mt-see" href="https://status.lynkomni.com">$1</a>')
  .replace("\u0001logo", `<span class="lg">${logo("light")}</span><span class="dk">${logo("dark")}</span>`)
  .replace('<p class="mt-why" dir="auto">\u0001why</p>', '<p class="mt-why" id="why" dir="auto" hidden></p>').replace('<p class="mt-back"', '<p class="mt-back" id="back" hidden').replace("<strong>\u0001time</strong>", '<strong id="time"></strong>')
  .replace(/>\u0001(sw_\w+)</g, (_, k) => { used.add(k); return ` data-w="${k}">${en[k].replace("{name}", OF)}<`; });
if (body.includes("\u0001") || body.includes("data-act")) throw new Error("the drawing of ts/src/maintview.ts has a part this page does not know");
const pack = Object.fromEntries(Object.entries(words).map(([l, w]) => [l, [...used].map((k) => w[k])]));
const css = read("design", "generated", "tokens.css"), rule = (sel) => { const at = css.indexOf(sel); let i = css.indexOf("{", at), n = 0, j = i; for (;; j += 1) { if (css[j] === "{") n += 1; if (css[j] === "}" && --n === 0) break; } return css.slice(i + 1, j); };
const mine = `${read("web", "shell", "maint.css")}`, vars = new Set([...mine.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]).concat("--bg-base", "--focus-ring"));
const pick = (src) => { const out = new Map(); for (const m of src.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) if (vars.has(m[1])) out.set(m[1], m[2].trim()); return out; };
const light = pick(rule(":root {")), dark = pick(rule(".dark {")), line = (m) => [...m].map(([k, v]) => `${k}: ${v};`).join(" ");
for (const m of [light]) for (const v of vars) if (!m.has(v)) throw new Error(`${v} is not in the design tokens`);
const code = `(()=>{const K=${JSON.stringify([...used])},W=${JSON.stringify(pack)},R=${JSON.stringify(Object.keys(pack).filter((l) => scripts[l]?.dir === "rtl" || scripts[l]?.direction === "rtl" || JSON.parse(read("web", "switches", "i18n", `${l}.json`)).dir === "rtl"))};
let l="en";for(const x of navigator.languages||[navigator.language||"en"]){const c=[x,x.split("-").slice(0,2).join("-"),/^zh-(tw|hk|mo|hant)/i.test(x)?"zh-Hant":/^zh/i.test(x)?"zh-Hans":x.split("-")[0]==="no"?"nb":x.split("-")[0]].find(y=>W[y]);if(c){l=c;break}}
const w=k=>(W[l][K.indexOf(k)]||W.en[K.indexOf(k)]).replace("{name}","${OF}"),$=i=>document.getElementById(i),h=document.documentElement;h.lang=l;h.dir=R.includes(l)?"rtl":"ltr";
for(const e of document.querySelectorAll("[data-w]"))e.textContent=w(e.dataset.w);document.title=w("sw_better");
const show=p=>{const b=$("back");$("why").hidden=!p.why;$("why").textContent=p.why||"";document.querySelector(".mt-lead").textContent=w(p.position==="look"?"sw_look":"sw_off");b.hidden=false;
if(p.late||p.back_at===null){b.textContent=w("sw_late");return}
const d=new Date(p.back_at*6e4),o={hour:"numeric",minute:"2-digit",...(d.toDateString()===new Date().toDateString()?{}:{weekday:"short"})};$("time")&&($("time").textContent=new Intl.DateTimeFormat(l,o).format(d))};
let was=false;const again=()=>/^\\/maintenance(\\/|$)/.test(location.pathname)?location.replace("/"):location.reload();const look=async()=>{try{const r=await fetch("/maintenance.json",{cache:"no-store"});if(r.ok){const s=await r.json(),p=s.everything||s.website;if(p){was=true;show(p)}else{document.querySelector("h1").textContent=w("sw_ready");for(const e of document.querySelectorAll(".mt-lead,.mt-back,.mt-why,.mt-works"))e.hidden=true;if(was)return again();was=true}}}catch{}setTimeout(look,${SWITCHES.page.look_again_s * 1000}+Math.random()*${SWITCHES.page.spread_s * 1000})};look()})();`;
const safety = JSON.parse(read("web", "pagesafety.v1.json")).directives, hash = `'sha256-${createHash("sha256").update(code, "utf8").digest("base64")}'`;
const csp = Object.entries({ ...safety, "connect-src": "'self'" }).map(([k, v]) => `${k} ${v === "HASHES" ? hash : v}`).join("; ");
const html = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>${en.sw_better.replace("{name}", OF)}</title>
<style>:root { ${line(light)} } @media (prefers-color-scheme: dark) { :root { ${line(dark)} } .lg { display: none; } } @media not (prefers-color-scheme: dark) { .dk { display: none; } }
body { margin: 0; min-block-size: 100dvh; display: grid; place-items: center; background: var(--bg-base); font: 16px/1.5 var(--font-body); } [hidden] { display: none !important; }
${mine}.mt-acts a { display: inline-flex; align-items: center; min-block-size: 48px; padding: 8px 20px; box-sizing: border-box; border: 1px solid var(--border-strong); border-radius: var(--radius-control); background: var(--bg-surface); color: var(--text-primary); font-weight: 600; text-decoration: none; } .mt-acts a:focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 2px; }</style>
</head>
<body><main>${body}</main><noscript><meta http-equiv="refresh" content="90"></noscript><script>${code}</script></body>
</html>
`;
const out = join(ROOT, "web", "site", "maintenance", "index.html");
if (process.argv.includes("--check")) { let old = ""; try { old = readFileSync(out, "utf8"); } catch { /* not written yet */ } if (old !== html) { console.error("web/site/maintenance/index.html is out of date: run node web/maintenance.mjs"); process.exit(1); } console.log("the maintenance page is current"); }
else { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html); console.log(`wrote web/site/maintenance/index.html (${Math.round(html.length / 1024)} KB)`); }
