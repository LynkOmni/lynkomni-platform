/* LynkOmni website script: counter and search box. No cookies, nothing kept about a visitor. */
(()=>{"use strict";try{
const QUERY_EMBED = { "counter": { "hosts": { "search": ["google", "bing", "duckduckgo", "yahoo", "yandex", "baidu", "ecosia", "naver", "qwant", "startpage"], "assistant": ["chatgpt.com", "chat.openai.com", "perplexity.ai", "claude.ai", "gemini.google.com", "copilot.microsoft.com", "meta.ai"], "social": ["facebook.com", "instagram.com", "t.co", "x.com", "linkedin.com", "tiktok.com", "pinterest", "youtube.com", "reddit.com", "threads.net"] }, "page_max": 200, "files": ["pdf", "doc", "docx", "xls", "xlsx", "csv", "ppt", "pptx", "zip", "epub", "ics", "mp3", "apk"], "name_max": 60 }, "box": { "pages": 2000, "text_max": 4000, "results": 10, "typo_letters": 5, "title_worth": 8, "head_worth": 4, "text_worth": 1, "near_pct": 40 }, "words": { "max_letters": 80, "max_words": 10 } };const QX = QUERY_EMBED.box;const QX_JOINED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;const qxPlain = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u0652\u0591-\u05c7]/g, "").normalize("NFC").toLowerCase();function qxWords(s) {const out = [];for (const w of qxPlain(s).match(/[\p{L}\p{N}\p{M}]+/gu) ?? []) {if (!QX_JOINED.test(w)) {out.push(w);continue;}
const c = [...w];if (c.length === 1)
out.push(w);for (let i = 0; i + 1 < c.length; i++)
out.push(c[i] + c[i + 1]);}
return out;}
function qxNear(a, b) {if (Math.abs(a.length - b.length) > 1)
return false;let i = 0;while (i < a.length && i < b.length && a[i] === b[i])
i++;const x = a.slice(i), y = b.slice(i);return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));}
class QxIndex {by = new Map();pages;constructor(pages) {this.pages = pages.filter((p) => /^https?:\/\//i.test(p.address)).slice(0, QX.pages).map((p) => ({ ...p, text: p.text.slice(0, QX.text_max) }));this.pages.forEach((p, i) => { for (const [s, worth] of [[p.title, QX.title_worth], [p.heads, QX.head_worth], [p.text, QX.text_worth]]) {const seen = new Map();for (const w of qxWords(s))
seen.set(w, (seen.get(w) ?? 0) + 1);for (const [w, n] of seen) {const m = this.by.get(w) ?? this.by.set(w, new Map()).get(w);m.set(i, (m.get(i) ?? 0) + worth * Math.min(3, n));}
} });}
find(typed) {const words = [...new Set(qxWords(typed.slice(0, 200)))].slice(0, QUERY_EMBED.words.max_words * 4);if (!words.length)
return [];const score = new Map(), has = new Map();for (const w of words) {const best = new Map(), take = (k, pct) => { for (const [i, n] of this.by.get(k) ?? [])
best.set(i, Math.max(best.get(i) ?? 0, Math.round((n * pct * (100 + Math.round((100 * this.pages.length) / (this.by.get(k).size + 1)))) / 100))); };take(w, 100);if (w.length >= 3)
for (const k of this.by.keys())
if (k !== w && k.startsWith(w))
take(k, 70);if (!best.size && w.length >= QX.typo_letters)
for (const k of this.by.keys())
if (k.length >= QX.typo_letters - 1 && qxNear(w, k))
take(k, QX.near_pct);for (const [i, n] of best) {score.set(i, (score.get(i) ?? 0) + n);has.set(i, (has.get(i) ?? 0) + 1);}
}
const most = Math.max(0, ...has.values());return [...score].filter(([i]) => has.get(i) === most).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, QX.results).map(([i]) => { const p = this.pages[i]; return { address: p.address, title: p.title, piece: qxPiece(p.text, words) }; });}
}
function qxPiece(text, words, size = 140) {const plain = qxPlain(text), at = words.map((w) => plain.indexOf(w)).filter((i) => i >= 0), i = at.length ? Math.max(0, Math.min(...at) - 30) : 0;let a = i;if (a > 0) {const s = text.indexOf(" ", a);if (s >= 0 && s < a + 20)
a = s + 1;}
let b = Math.min(text.length, a + size);if (b < text.length) {const s = text.lastIndexOf(" ", b);if (s > a + size / 2)
b = s;}
return `${a > 0 ? "… " : ""}${text.slice(a, b).trim()}${b < text.length ? " …" : ""}`;}
function qeName(search, most) {let s = "";try {const q = new URLSearchParams(search);s = q.get("utm_campaign") || q.get("utm_source") || "";}
catch {}
return qeTidy(s, most);}
function qeTidy(s, most) {const w = s.normalize("NFKC").toLowerCase().replace(/[_\p{Z}\s]+/gu, " ").trim(), bare = w.replace(/(19|20)\d\d([-. ]?\d\d){0,2}/g, "").replace(/[\s().+-]/g, "");return !/[\p{L}\p{N}]/u.test(w) || /[@\p{Cc}]|\d{6,}/u.test(bare) || [...w].length > most || w.split(/[ -]/).some((x) => x.length >= 20 && /\d/.test(x)) ? null : w;}
function qePath(path, max) {let p = path.split(/[?#]/)[0];try {p = decodeURIComponent(p);}
catch {}
return `/${p.split("/").filter(Boolean).map((s) => (/@|\d{6,}/.test(s.replace(/[\s().+-]/g, "")) || (s.length >= 20 && /\d/.test(s) && !/[-_ ]/.test(s)) || /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(s) ? "*" : s)).join("/")}`.slice(0, max);}
function qeSource(from, here) {let h;try {h = new URL(from).hostname.toLowerCase();}
catch {return "direct";}
const bare = (x) => x.replace(/^www\./, "");if (!h)
return "direct";if (bare(h) === bare(here.toLowerCase()))
return "inside";const fits = (l) => l.some((x) => (x.includes(".") ? h === x || h.endsWith(`.${x}`) : h.split(".").slice(0, -1).includes(x))), H = QUERY_EMBED.counter.hosts;return fits(H.assistant) ? "assistant" : fits(H.social) ? "social" : fits(H.search) ? "search" : "website";}
const qePage = (p) => qePath(p, QUERY_EMBED.counter.page_max);const qeDevice = (width, touch) => (touch && width < 600 ? "phone" : touch && width < 1200 ? "tablet" : width < 600 ? "phone" : "computer");function qeTyped(s) { const w = s.normalize("NFKC").toLowerCase().replace(/[\p{Z}\s]+/gu, " ").trim(), W = QUERY_EMBED.words; return !/[\p{L}\p{N}]/u.test(w) || /@|\d{6,}/.test(w.replace(/[\s().+-]/g, "")) || [...w].length > W.max_letters || w.split(" ").length > W.max_words ? null : w; }
function qeAct(href, here) {let u;try {u = new URL(href);}
catch {return null;}
const bare = (x) => x.toLowerCase().replace(/^www\./, "");if (u.protocol === "tel:")
return "call";if (u.protocol === "mailto:" || u.protocol === "sms:")
return "write";if (!/^https?:$/.test(u.protocol))
return null;return QUERY_EMBED.counter.files.includes(/\.([a-z0-9]+)$/i.exec(u.pathname)?.[1]?.toLowerCase() ?? "") ? "file" : bare(u.hostname) !== bare(here) ? "away" : null;}
function qeStart(w) {const d = w.document, me = d.currentScript;if (!me)
return;const to = (me.dataset["to"] ?? "").replace(/\/$/, "");if (!/^https:\/\//.test(to))
return;const n = w.navigator, quiet = n.globalPrivacyControl === true || n.doNotTrack === "1" || n.webdriver === true;const send = (kind, b) => { if (quiet)
return; try {n.sendBeacon(`${to}/${kind}`, JSON.stringify(b));}
catch {} };if ("count" in me.dataset) {const o = {};try {const z = Intl.DateTimeFormat().resolvedOptions().timeZone, l = /^[a-z]{2,3}/i.exec(n.language)?.[0];if (z)
o["zone"] = z;if (l)
o["language"] = l.toLowerCase();}
catch {}
const name = qeName(w.location.search, QUERY_EMBED.counter.name_max);let last = "";const one = () => { const page = qePage(w.location.pathname); if (page === last)
return; const s = last ? "inside" : qeSource(d.referrer, w.location.hostname), before = last || (s === "inside" ? qePage(new URL(d.referrer).pathname) : ""); last = page; send("count", { page, kind_of_source: s === "inside" ? "website" : s, first: s !== "inside", kind_of_device: qeDevice(w.innerWidth, n.maxTouchPoints > 0), ...(before && before !== page ? { before } : {}), ...(s !== "inside" ? { ...(name ? { name } : {}), ...o } : {}) }); };const start = () => { one(); w.addEventListener("popstate", one); w.addEventListener("pageshow", (e) => { if (e.persisted) {last = "";one();} }); };if (d.prerendering)
d.addEventListener("prerenderingchange", start, { once: true });else
start();}
if ("count" in me.dataset) {const told = new Set(), did = (kind, name = "") => { const page = qePage(w.location.pathname), k = `${kind} ${page} ${name}`; if (kind && !told.has(k)) {told.add(k);send("done", { page, kind, ...(name ? { name } : {}) });} }, own = (e, form) => { const a = e.composedPath()[0]?.closest?.("[data-lynk]"), x = a && (a.tagName === "FORM") === form ? qeTidy(a.dataset["lynk"], QUERY_EMBED.counter.name_max) : null; if (x)
did("own", x); };d.addEventListener("click", (e) => { own(e, false); const a = e.composedPath()[0]?.closest?.("a[href]"); if (a)
did(qeAct(a.href, w.location.hostname)); }, true);d.addEventListener("submit", (e) => { own(e, true); const f = e.target; if (f.getAttribute("role") !== "search" && !f.querySelector("input[type=search],input[type=password]"))
did("form"); }, true);}
if ("count" in me.dataset && w.PerformanceObserver && d.visibilityState !== "hidden") {const x = {}, page = qePage(w.location.pathname), from = () => w.performance.getEntriesByType("navigation")[0]?.activationStart ?? 0;let sent = false, sum = 0, first = 0, before = 0;const see = (type, f) => { try {new w.PerformanceObserver((l) => { for (const e of l.getEntries())
f(e); }).observe({ type, buffered: true, durationThreshold: 40 });}
catch {} };see("largest-contentful-paint", (e) => { x["shown"] = Math.max(0, Math.round(e.startTime - from())); x["jumped"] ??= 0; });see("layout-shift", (e) => { if (e.hadRecentInput)
return; const t = e.startTime; if (t - before > 1_000 || t - first > 5_000) {sum = 0;first = t;} before = t; sum += e.value; x["jumped"] = Math.max(x["jumped"] ?? 0, Math.round(sum * 1_000)); });see("event", (e) => { if (e.interactionId)
x["answered"] = Math.max(x["answered"] ?? 0, Math.round(e.duration)); });d.addEventListener("visibilitychange", () => { if (d.visibilityState === "hidden" && !sent && Object.keys(x).length) {sent = true;send("speed", { page, kind_of_device: qeDevice(w.innerWidth, n.maxTouchPoints > 0), ...x });} });}
if ("fix" in me.dataset)
w.fetch(`${to}/fixes.json`, { credentials: "omit", referrerPolicy: "origin" }).then((r) => r.json()).then((l) => {const x = l[w.location.pathname];if (!x)
return;if (x.title)
d.title = x.title;if (x.description) {let m = d.querySelector('meta[name="description" i]');if (!m) {m = d.createElement("meta");m.name = "description";d.head.append(m);}
m.content = x.description;}
if (x.data) {const c = d.createElement("script");c.type = "application/ld+json";c.textContent = x.data;d.head.append(c);}
for (const [k, href] of JSON.parse(x.link ?? "[]")) {const l = d.createTreeWalker(d.body, 4);let t;while ((t = l.nextNode())) {const i = t.data.toLowerCase().indexOf(k.toLowerCase());if (i >= 0 && !t.parentElement?.closest("a,button,label,script,style,textarea,h1,h2,h3,nav")) {const a = d.createElement("a");a.href = href;t = t.splitText(i);t.splitText(k.length);t.replaceWith(a);a.append(t);break;}
}
}
}).catch(() => undefined);if (!w.customElements || w.customElements.get("lynk-search"))
return;const el = (t, text = "") => { const x = d.createElement(t); x.textContent = text; return x; };const CSS = `:host{display:block;font:inherit;color:inherit}form{display:flex;flex-wrap:wrap;gap:8px}label{flex-basis:100%;font-weight:600}input,button{box-sizing:border-box;min-height:48px;padding:8px 14px;border:1px solid currentColor;border-radius:var(--lynk-round,8px);background:transparent;color:inherit;font:inherit;font-size:max(16px,1em)}input{flex:1 1 180px;min-width:0}button{cursor:pointer;font-weight:600}:focus-visible{outline:3px solid currentColor;outline-offset:2px}ol{list-style:none;margin:12px 0 0;padding:0}li{padding:12px 0;border-top:1px solid color-mix(in srgb,currentColor 25%,transparent);overflow-wrap:anywhere}a{display:inline-block;color:inherit;font-weight:600;padding:12px 0}p{margin:8px 0 0}small{display:block;margin-top:8px}`;const list = `${to}/pages.json`;let index = null;const load = () => (index ??= w.fetch(list, { credentials: "omit", referrerPolicy: "origin" }).then((r) => { if (!r.ok)
throw new Error("no list"); return r.json(); }).then((p) => new QxIndex(p)).catch((e) => { index = null; throw e; }));w.customElements.define("lynk-search", class extends w.HTMLElement {connectedCallback() {if (this.shadowRoot)
return;const word = (k, or) => this.getAttribute(k) ?? or, root = this.attachShadow({ mode: "open" });const css = el("style", CSS);const form = el("form"), label = el("label", word("label", "Search this website")), box = el("input"), go = el("button", word("button", "Search")), say = el("p"), out = el("ol");box.type = "search";box.id = "q";box.placeholder = word("hint", "");box.autocomplete = "off";box.enterKeyHint = "search";box.maxLength = 200;label.htmlFor = "q";form.role = "search";say.role = "status";go.type = "submit";form.append(label, box, go);root.append(css, form, say, out);if (!this.hasAttribute("plain"))
root.append(el("small", word("by", "Powered by LynkOmni")));const soon = () => { load().catch(() => undefined); };box.addEventListener("focus", soon, { once: true });let turn = 0;form.addEventListener("submit", (e) => {e.preventDefault();const typed = box.value, my = ++turn;out.replaceChildren();if (!typed.trim()) {say.textContent = "";box.focus();return;}
say.textContent = word("wait", "Searching…");load().then((x) => {if (my !== turn)
return;const hits = x.find(typed), safe = qeTyped(typed);if (safe)
send("found", { word: safe, found: hits.length > 0 });say.textContent = (hits.length ? word("found", "Pages found: {n}") : word("none", "No page found for {word}")).replace("{n}", hits.length.toLocaleString(d.documentElement.lang || undefined)).replace("{word}", () => typed.trim());for (const h of hits) {const li = el("li"), a = el("a", h.title || h.address);a.href = h.address;li.append(a, el("p", h.piece));out.append(li);}
}).catch(() => { if (my === turn)
say.textContent = word("fault", "Search is not working just now. Please try again."); });});}
});w.customElements.define("lynk-check", class extends w.HTMLElement {connectedCallback() {if (this.shadowRoot)
return;const word = (k, or) => this.getAttribute(k) ?? or, root = this.attachShadow({ mode: "open" });const form = el("form"), label = el("label", word("label", "Check your website")), box = el("input"), go = el("button", word("button", "Check it")), say = el("p"), out = el("ol"), talk = el("a", word("ask", "")), num = (x) => x.toLocaleString(d.documentElement.lang || undefined);box.id = "q";box.inputMode = "url";box.autocapitalize = "none";box.spellcheck = false;box.placeholder = word("hint", "your-website.example");box.maxLength = 500;label.htmlFor = "q";go.type = "submit";say.role = "status";form.append(label, box, go);root.append(el("style", CSS), form, say, out);const link = this.getAttribute("contact");if (link && /^(https:|mailto:|tel:|\/)/.test(link) && talk.textContent) {talk.href = link;talk.hidden = true;talk.style.display = "none";root.append(talk);}
if (!this.hasAttribute("plain"))
root.append(el("small", word("by", "Powered by LynkOmni")));let turn = 0;const soon = (ms) => new Promise((r) => { w.setTimeout(r, ms); });form.addEventListener("submit", (e) => {e.preventDefault();const typed = box.value.trim(), my = ++turn;out.replaceChildren();if (!typed) {say.textContent = "";box.focus();return;}
say.textContent = word("wait", "Reading the page…");(async () => {let a = await w.fetch(`${to}/check`, { method: "POST", credentials: "omit", referrerPolicy: "origin", body: JSON.stringify({ address: typed, lang: d.documentElement.lang || "en" }) }).then((r) => r.json());const k = a.ticket;for (let i = 0; a.state === "wait" && i < 45 && my === turn; i++) {await soon(2_000);a = await w.fetch(`${to}/check/${k}`, { credentials: "omit", referrerPolicy: "origin" }).then((r) => r.json());}
if (my !== turn)
return;const said = { bad_address: word("bad", "That is not a public website's address."), later: word("later", "Too many checks just now. Please try again later."), closed: word("closed", "That website does not let robots read it.") };if (a.state !== "done") {say.textContent = said[a.state] ?? word("fault", "The page could not be read. Please try again.");return;}
say.textContent = word("done", "Health: {a} of {c}. Things to fix: {b}.").replace("{a}", num(a.health ?? 0)).replace("{b}", num(a.found ?? 0)).replace("{c}", num(100));for (const x of a.first ?? []) {const li = el("li"), b = el("b", x.says);li.append(b, el("p", x.fix));out.append(li);}
if (talk.href)
talk.style.display = "";})().catch(() => { if (my === turn)
say.textContent = word("fault", "The page could not be read. Please try again."); });});}
});}
qeStart(window);
}catch{}})();
