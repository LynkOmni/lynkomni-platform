/** The one small script a customer puts on their own website (LynkQuery, improvements 14, 24, 39, 42 and 69): a visitor counter without cookies,
 *  how fast a page felt, approved words put on the page (data-fix), the search box <lynk-search> and the free check <lynk-check>. It keeps nothing on the visitor's device and sends no address, name, exact referrer or typed contact:
 *  only the page, the page before it on the same website, the kind of place the visitor came from, the kind of device, its time zone (for the country) and its language, and the kind of what was tapped. A browser that asks not to be followed is not counted.
 *  It never slows or breaks the page it is on: it starts after the page, and any fault stays silent.
 *
 *  <script defer src=".../lynk.js" data-to="https://..." data-count></script>   <lynk-search></lynk-search> */
import { QUERY_EMBED } from "./queryembed.generated.js";
import { QxIndex } from "./querysearch.js";
import type { QxPage } from "./querysearch.js";
import { qeName, qePath, qeTidy } from "./queryname.js";

export type QeSource = "search" | "assistant" | "social" | "website" | "direct";
/** The kind of place a visitor came from. The address itself never leaves the browser. */
export function qeSource(from: string, here: string): QeSource | "inside" {
  let h: string; try { h = new URL(from).hostname.toLowerCase(); } catch { return "direct"; }
  const bare = (x: string): string => x.replace(/^www\./, ""); if (!h) return "direct"; if (bare(h) === bare(here.toLowerCase())) return "inside";
  const fits = (l: readonly string[]): boolean => l.some((x) => (x.includes(".") ? h === x || h.endsWith(`.${x}`) : h.split(".").slice(0, -1).includes(x))), H = QUERY_EMBED.counter.hosts;
  return fits(H.assistant) ? "assistant" : fits(H.social) ? "social" : fits(H.search) ? "search" : "website";
}
export const qePage = (p: string): string => qePath(p, QUERY_EMBED.counter.page_max);
export const qeDevice = (width: number, touch: boolean): "phone" | "tablet" | "computer" => (touch && width < 600 ? "phone" : touch && width < 1200 ? "tablet" : width < 600 ? "phone" : "computer");
/** What a visitor typed, only when it cannot be a person's contact. Null: nothing is counted. */
export function qeTyped(s: string): string | null { const w = s.normalize("NFKC").toLowerCase().replace(/[\p{Z}\s]+/gu, " ").trim(), W = QUERY_EMBED.words; return !/[\p{L}\p{N}]/u.test(w) || /@|\d{6,}/.test(w.replace(/[\s().+-]/g, "")) || [...w].length > W.max_letters || w.split(" ").length > W.max_words ? null : w; }

export type QeAct = "call" | "write" | "file" | "away";
/** What a tap on a link is: only its kind is sent, never the number, the address or the file. */
export function qeAct(href: string, here: string): QeAct | null {
  let u: URL; try { u = new URL(href); } catch { return null; } const bare = (x: string): string => x.toLowerCase().replace(/^www\./, "");
  if (u.protocol === "tel:") return "call"; if (u.protocol === "mailto:" || u.protocol === "sms:") return "write"; if (!/^https?:$/.test(u.protocol)) return null;
  return (QUERY_EMBED.counter.files as readonly string[]).includes(/\.([a-z0-9]+)$/i.exec(u.pathname)?.[1]?.toLowerCase() ?? "") ? "file" : bare(u.hostname) !== bare(here) ? "away" : null;
}

export interface QeWords { label: string; hint: string; button: string; none: string; found: string; by: string; wait: string; fault: string }
/** Starts on a real page. Everything is wrapped, so the customer's page is never harmed. */
export function qeStart(w: Window & typeof globalThis): void {
  const d = w.document, me = d.currentScript as HTMLScriptElement | null; if (!me) return; const to = (me.dataset["to"] ?? "").replace(/\/$/, ""); if (!/^https:\/\//.test(to)) return;
  const n = w.navigator as Navigator & { globalPrivacyControl?: boolean }, quiet = n.globalPrivacyControl === true || n.doNotTrack === "1" || n.webdriver === true;
  const send = (kind: string, b: Record<string, string | boolean | number>): void => { if (quiet) return; try { n.sendBeacon(`${to}/${kind}`, JSON.stringify(b)); } catch { /* the page matters more than a figure */ } };
  if ("count" in me.dataset) {
    const o: Record<string, string> = {}; try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone, l = /^[a-z]{2,3}/i.exec(n.language)?.[0]; if (z) o["zone"] = z; if (l) o["language"] = l.toLowerCase(); } catch { /* not told */ }
    const name = qeName(w.location.search, QUERY_EMBED.counter.name_max); let last = ""; const one = (): void => { const page = qePage(w.location.pathname); if (page === last) return; const s = last ? "inside" : qeSource(d.referrer, w.location.hostname), before = last || (s === "inside" ? qePage(new URL(d.referrer).pathname) : ""); last = page; send("count", { page, kind_of_source: s === "inside" ? "website" : s, first: s !== "inside", kind_of_device: qeDevice(w.innerWidth, n.maxTouchPoints > 0), ...(before && before !== page ? { before } : {}), ...(s !== "inside" ? { ...(name ? { name } : {}), ...o } : {}) }); };
    const start = (): void => { one(); w.addEventListener("popstate", one); w.addEventListener("pageshow", (e) => { if ((e as PageTransitionEvent).persisted) { last = ""; one(); } }); };
    if ((d as Document & { prerendering?: boolean }).prerendering) d.addEventListener("prerenderingchange", start, { once: true }); else start();
  }
  if ("count" in me.dataset) {
    const told = new Set<string>(), did = (kind: string | null, name = ""): void => { const page = qePage(w.location.pathname), k = `${kind} ${page} ${name}`; if (kind && !told.has(k)) { told.add(k); send("done", { page, kind, ...(name ? { name } : {}) }); } }, own = (e: Event, form: boolean): void => { const a = (e.composedPath()[0] as Element | undefined)?.closest?.("[data-lynk]") as HTMLElement | null, x = a && (a.tagName === "FORM") === form ? qeTidy(a.dataset["lynk"]!, QUERY_EMBED.counter.name_max) : null; if (x) did("own", x); };
    d.addEventListener("click", (e) => { own(e, false); const a = (e.composedPath()[0] as Element | undefined)?.closest?.("a[href]"); if (a) did(qeAct((a as HTMLAnchorElement).href, w.location.hostname)); }, true);
    d.addEventListener("submit", (e) => { own(e, true); const f = e.target as HTMLFormElement; if (f.getAttribute("role") !== "search" && !f.querySelector("input[type=search],input[type=password]")) did("form"); }, true);
  }
  if ("count" in me.dataset && w.PerformanceObserver && d.visibilityState !== "hidden") {
    const x: Record<string, number> = {}, page = qePage(w.location.pathname), from = (): number => (w.performance.getEntriesByType("navigation")[0] as (PerformanceEntry & { activationStart?: number }) | undefined)?.activationStart ?? 0; let sent = false, sum = 0, first = 0, before = 0;
    const see = (type: string, f: (e: PerformanceEntry & { value: number; hadRecentInput: boolean; interactionId: number }) => void): void => { try { new w.PerformanceObserver((l) => { for (const e of l.getEntries()) f(e as Parameters<typeof f>[0]); }).observe({ type, buffered: true, durationThreshold: 40 } as PerformanceObserverInit); } catch { /* this browser does not tell */ } };
    see("largest-contentful-paint", (e) => { x["shown"] = Math.max(0, Math.round(e.startTime - from())); x["jumped"] ??= 0; });
    see("layout-shift", (e) => { if (e.hadRecentInput) return; const t = e.startTime; if (t - before > 1_000 || t - first > 5_000) { sum = 0; first = t; } before = t; sum += e.value; x["jumped"] = Math.max(x["jumped"] ?? 0, Math.round(sum * 1_000)); });
    see("event", (e) => { if (e.interactionId) x["answered"] = Math.max(x["answered"] ?? 0, Math.round(e.duration)); });
    d.addEventListener("visibilitychange", () => { if (d.visibilityState === "hidden" && !sent && Object.keys(x).length) { sent = true; send("speed", { page, kind_of_device: qeDevice(w.innerWidth, n.maxTouchPoints > 0), ...x }); } });
  }
  if ("fix" in me.dataset) w.fetch(`${to}/fixes.json`, { credentials: "omit", referrerPolicy: "origin" }).then((r) => r.json()).then((l: Record<string, { title?: string; description?: string; data?: string; link?: string }>) => { const x = l[w.location.pathname]; if (!x) return; if (x.title) d.title = x.title; if (x.description) { let m = d.querySelector<HTMLMetaElement>('meta[name="description" i]'); if (!m) { m = d.createElement("meta"); m.name = "description"; d.head.append(m); } m.content = x.description; }
    if (x.data) { const c = d.createElement("script"); c.type = "application/ld+json"; c.textContent = x.data; d.head.append(c); }
    for (const [k, href] of JSON.parse(x.link ?? "[]") as [string, string][]) { const l = d.createTreeWalker(d.body, 4); let t: Text | null; while ((t = l.nextNode() as Text | null)) { const i = t.data.toLowerCase().indexOf(k.toLowerCase()); if (i >= 0 && !t.parentElement?.closest("a,button,label,script,style,textarea,h1,h2,h3,nav")) { const a = d.createElement("a"); a.href = href; t = t.splitText(i); t.splitText(k.length); t.replaceWith(a); a.append(t); break; } } } }).catch(() => undefined);
  if (!w.customElements || w.customElements.get("lynk-search")) return;
  const el = <K extends keyof HTMLElementTagNameMap>(t: K, text = ""): HTMLElementTagNameMap[K] => { const x = d.createElement(t); x.textContent = text; return x; };
  const CSS = `:host{display:block;font:inherit;color:inherit}form{display:flex;flex-wrap:wrap;gap:8px}label{flex-basis:100%;font-weight:600}input,button{box-sizing:border-box;min-height:48px;padding:8px 14px;border:1px solid currentColor;border-radius:var(--lynk-round,8px);background:transparent;color:inherit;font:inherit;font-size:max(16px,1em)}input{flex:1 1 180px;min-width:0}button{cursor:pointer;font-weight:600}:focus-visible{outline:3px solid currentColor;outline-offset:2px}ol{list-style:none;margin:12px 0 0;padding:0}li{padding:12px 0;border-top:1px solid color-mix(in srgb,currentColor 25%,transparent);overflow-wrap:anywhere}a{display:inline-block;color:inherit;font-weight:600;padding:12px 0}p{margin:8px 0 0}small{display:block;margin-top:8px}`;
  const list = `${to}/pages.json`; let index: Promise<QxIndex> | null = null;
  const load = (): Promise<QxIndex> => (index ??= w.fetch(list, { credentials: "omit", referrerPolicy: "origin" }).then((r) => { if (!r.ok) throw new Error("no list"); return r.json() as Promise<QxPage[]>; }).then((p) => new QxIndex(p)).catch((e: unknown) => { index = null; throw e; }));
  w.customElements.define("lynk-search", class extends w.HTMLElement {
    connectedCallback(): void {
      if (this.shadowRoot) return; const word = (k: keyof QeWords, or: string): string => this.getAttribute(k) ?? or, root = this.attachShadow({ mode: "open" });
      const css = el("style", CSS);
      const form = el("form"), label = el("label", word("label", "Search this website")), box = el("input"), go = el("button", word("button", "Search")), say = el("p"), out = el("ol"); box.type = "search"; box.id = "q"; box.placeholder = word("hint", ""); box.autocomplete = "off"; box.enterKeyHint = "search"; box.maxLength = 200; label.htmlFor = "q"; form.role = "search"; say.role = "status"; go.type = "submit"; form.append(label, box, go); root.append(css, form, say, out);
      if (!this.hasAttribute("plain")) root.append(el("small", word("by", "Powered by LynkOmni")));
      const soon = (): void => { load().catch(() => undefined); }; box.addEventListener("focus", soon, { once: true }); let turn = 0;
      form.addEventListener("submit", (e) => { e.preventDefault(); const typed = box.value, my = ++turn; out.replaceChildren(); if (!typed.trim()) { say.textContent = ""; box.focus(); return; } say.textContent = word("wait", "Searching…");
        load().then((x) => { if (my !== turn) return; const hits = x.find(typed), safe = qeTyped(typed); if (safe) send("found", { word: safe, found: hits.length > 0 }); say.textContent = (hits.length ? word("found", "Pages found: {n}") : word("none", "No page found for {word}")).replace("{n}", hits.length.toLocaleString(d.documentElement.lang || undefined)).replace("{word}", () => typed.trim());
          for (const h of hits) { const li = el("li"), a = el("a", h.title || h.address); a.href = h.address; li.append(a, el("p", h.piece)); out.append(li); }
        }).catch(() => { if (my === turn) say.textContent = word("fault", "Search is not working just now. Please try again."); }); });
    }
  });
  // The free check an agency offers: one address in, its health and the first things to fix out. The address goes with the answer.
  w.customElements.define("lynk-check", class extends w.HTMLElement {
    connectedCallback(): void {
      if (this.shadowRoot) return; const word = (k: string, or: string): string => this.getAttribute(k) ?? or, root = this.attachShadow({ mode: "open" });
      const form = el("form"), label = el("label", word("label", "Check your website")), box = el("input"), go = el("button", word("button", "Check it")), say = el("p"), out = el("ol"), talk = el("a", word("ask", "")), num = (x: number): string => x.toLocaleString(d.documentElement.lang || undefined);
      box.id = "q"; box.inputMode = "url"; box.autocapitalize = "none"; box.spellcheck = false; box.placeholder = word("hint", "your-website.example"); box.maxLength = 500; label.htmlFor = "q"; go.type = "submit"; say.role = "status"; form.append(label, box, go); root.append(el("style", CSS), form, say, out);
      const link = this.getAttribute("contact"); if (link && /^(https:|mailto:|tel:|\/)/.test(link) && talk.textContent) { talk.href = link; talk.hidden = true; talk.style.display = "none"; root.append(talk); } if (!this.hasAttribute("plain")) root.append(el("small", word("by", "Powered by LynkOmni")));
      let turn = 0; const soon = (ms: number): Promise<void> => new Promise((r) => { w.setTimeout(r, ms); });
      form.addEventListener("submit", (e) => { e.preventDefault(); const typed = box.value.trim(), my = ++turn; out.replaceChildren(); if (!typed) { say.textContent = ""; box.focus(); return; } say.textContent = word("wait", "Reading the page…");
        (async () => {
          let a = await w.fetch(`${to}/check`, { method: "POST", credentials: "omit", referrerPolicy: "origin", body: JSON.stringify({ address: typed, lang: d.documentElement.lang || "en" }) }).then((r) => r.json()) as { state: string; ticket?: string; health?: number | null; found?: number; first?: { says: string; fix: string }[] }; const k = a.ticket;
          for (let i = 0; a.state === "wait" && i < 45 && my === turn; i++) { await soon(2_000); a = await w.fetch(`${to}/check/${k}`, { credentials: "omit", referrerPolicy: "origin" }).then((r) => r.json()) as typeof a; }
          if (my !== turn) return; const said: Record<string, string> = { bad_address: word("bad", "That is not a public website's address."), later: word("later", "Too many checks just now. Please try again later."), closed: word("closed", "That website does not let robots read it.") };
          if (a.state !== "done") { say.textContent = said[a.state] ?? word("fault", "The page could not be read. Please try again."); return; }
          say.textContent = word("done", "Health: {a} of {c}. Things to fix: {b}.").replace("{a}", num(a.health ?? 0)).replace("{b}", num(a.found ?? 0)).replace("{c}", num(100)); for (const x of a.first ?? []) { const li = el("li"), b = el("b", x.says); li.append(b, el("p", x.fix)); out.append(li); } if (talk.href) talk.style.display = "";
        })().catch(() => { if (my === turn) say.textContent = word("fault", "The page could not be read. Please try again."); }); });
    }
  });
}
