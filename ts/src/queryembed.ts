/** The one small script a customer puts on their own website (LynkQuery, improvements 14 and 24): a visitor counter without cookies and
 *  the search box <lynk-search>. It keeps nothing on the visitor's device and sends no address, name, exact referrer or typed contact:
 *  only the page, the page before it on the same website, the kind of place the visitor came from and the kind of device. A browser that asks not to be followed is not counted.
 *  It never slows or breaks the page it is on: it starts after the page, and any fault stays silent.
 *
 *  <script defer src=".../lynk.js" data-to="https://..." data-count></script>   <lynk-search></lynk-search> */
import { QUERY_EMBED } from "./queryembed.generated.js";
import { QxIndex } from "./querysearch.js";
import type { QxPage } from "./querysearch.js";

export type QeSource = "search" | "assistant" | "social" | "website" | "direct";
/** The kind of place a visitor came from. The address itself never leaves the browser. */
export function qeSource(from: string, here: string): QeSource | "inside" {
  let h: string; try { h = new URL(from).hostname.toLowerCase(); } catch { return "direct"; }
  const bare = (x: string): string => x.replace(/^www\./, ""); if (!h) return "direct"; if (bare(h) === bare(here.toLowerCase())) return "inside";
  const fits = (l: readonly string[]): boolean => l.some((x) => (x.includes(".") ? h === x || h.endsWith(`.${x}`) : h.split(".").slice(0, -1).includes(x))), H = QUERY_EMBED.counter.hosts;
  return fits(H.assistant) ? "assistant" : fits(H.social) ? "social" : fits(H.search) ? "search" : "website";
}
/** The page's path without anything after ? or #, and with parts that could name a person or hold a key taken out. */
export function qePage(path: string): string {
  let p = path.split(/[?#]/)[0]!; try { p = decodeURIComponent(p); } catch { /* kept as it is */ }
  return `/${p.split("/").filter(Boolean).map((s) => (/@|\d{6,}/.test(s.replace(/[\s().+-]/g, "")) || (s.length >= 20 && /\d/.test(s) && !/[-_ ]/.test(s)) || /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(s) ? "*" : s)).join("/")}`.slice(0, QUERY_EMBED.counter.page_max);
}
export const qeDevice = (width: number, touch: boolean): "phone" | "tablet" | "computer" => (touch && width < 600 ? "phone" : touch && width < 1200 ? "tablet" : width < 600 ? "phone" : "computer");
/** What a visitor typed, only when it cannot be a person's contact. Null: nothing is counted. */
export function qeTyped(s: string): string | null { const w = s.normalize("NFKC").toLowerCase().replace(/[\p{Z}\s]+/gu, " ").trim(), W = QUERY_EMBED.words; return !/[\p{L}\p{N}]/u.test(w) || /@|\d{6,}/.test(w.replace(/[\s().+-]/g, "")) || [...w].length > W.max_letters || w.split(" ").length > W.max_words ? null : w; }

export interface QeWords { label: string; hint: string; button: string; none: string; found: string; by: string; wait: string; fault: string }
/** Starts on a real page. Everything is wrapped, so the customer's page is never harmed. */
export function qeStart(w: Window & typeof globalThis): void {
  const d = w.document, me = d.currentScript as HTMLScriptElement | null; if (!me) return; const to = (me.dataset["to"] ?? "").replace(/\/$/, ""); if (!/^https:\/\//.test(to)) return;
  const n = w.navigator as Navigator & { globalPrivacyControl?: boolean }, quiet = n.globalPrivacyControl === true || n.doNotTrack === "1" || n.webdriver === true;
  const send = (kind: string, b: Record<string, string | boolean>): void => { if (quiet) return; try { n.sendBeacon(`${to}/${kind}`, JSON.stringify(b)); } catch { /* the page matters more than a figure */ } };
  if ("count" in me.dataset) {
    let last = ""; const one = (): void => { const page = qePage(w.location.pathname); if (page === last) return; const s = last ? "inside" : qeSource(d.referrer, w.location.hostname), before = last || (s === "inside" ? qePage(new URL(d.referrer).pathname) : ""); last = page; send("count", { page, kind_of_source: s === "inside" ? "website" : s, first: s !== "inside", kind_of_device: qeDevice(w.innerWidth, n.maxTouchPoints > 0), ...(before && before !== page ? { before } : {}) }); };
    const start = (): void => { one(); w.addEventListener("popstate", one); w.addEventListener("pageshow", (e) => { if ((e as PageTransitionEvent).persisted) { last = ""; one(); } }); };
    if ((d as Document & { prerendering?: boolean }).prerendering) d.addEventListener("prerenderingchange", start, { once: true }); else start();
  }
  if (!w.customElements || w.customElements.get("lynk-search")) return;
  const list = `${to}/pages.json`; let index: Promise<QxIndex> | null = null;
  const load = (): Promise<QxIndex> => (index ??= w.fetch(list, { credentials: "omit", referrerPolicy: "origin" }).then((r) => { if (!r.ok) throw new Error("no list"); return r.json() as Promise<QxPage[]>; }).then((p) => new QxIndex(p)).catch((e: unknown) => { index = null; throw e; }));
  w.customElements.define("lynk-search", class extends w.HTMLElement {
    connectedCallback(): void {
      if (this.shadowRoot) return; const word = (k: keyof QeWords, or: string): string => this.getAttribute(k) ?? or, root = this.attachShadow({ mode: "open" }), el = <K extends keyof HTMLElementTagNameMap>(t: K, text = ""): HTMLElementTagNameMap[K] => { const x = d.createElement(t); x.textContent = text; return x; };
      const css = el("style", `:host{display:block;font:inherit;color:inherit}form{display:flex;flex-wrap:wrap;gap:8px}label{flex-basis:100%;font-weight:600}input,button{box-sizing:border-box;min-height:48px;padding:8px 14px;border:1px solid currentColor;border-radius:var(--lynk-round,8px);background:transparent;color:inherit;font:inherit;font-size:max(16px,1em)}input{flex:1 1 180px;min-width:0}button{cursor:pointer;font-weight:600}:focus-visible{outline:3px solid currentColor;outline-offset:2px}ol{list-style:none;margin:12px 0 0;padding:0}li{padding:12px 0;border-top:1px solid color-mix(in srgb,currentColor 25%,transparent);overflow-wrap:anywhere}a{display:inline-block;color:inherit;font-weight:600;padding:4px 0}p{margin:8px 0 0}small{display:block;margin-top:8px}`);
      const form = el("form"), label = el("label", word("label", "Search this website")), box = el("input"), go = el("button", word("button", "Search")), say = el("p"), out = el("ol"); box.type = "search"; box.id = "q"; box.placeholder = word("hint", ""); box.autocomplete = "off"; box.enterKeyHint = "search"; box.maxLength = 200; label.htmlFor = "q"; form.role = "search"; say.role = "status"; go.type = "submit"; form.append(label, box, go); root.append(css, form, say, out);
      if (!this.hasAttribute("plain")) root.append(el("small", word("by", "Powered by LynkOmni")));
      const soon = (): void => { load().catch(() => undefined); }; box.addEventListener("focus", soon, { once: true }); let turn = 0;
      form.addEventListener("submit", (e) => { e.preventDefault(); const typed = box.value, my = ++turn; out.replaceChildren(); if (!typed.trim()) { say.textContent = ""; box.focus(); return; } say.textContent = word("wait", "Searching…");
        load().then((x) => { if (my !== turn) return; const hits = x.find(typed), safe = qeTyped(typed); if (safe) send("found", { word: safe, found: hits.length > 0 }); say.textContent = (hits.length ? word("found", "Pages found: {n}") : word("none", "No page found for {word}")).replace("{n}", hits.length.toLocaleString(d.documentElement.lang || undefined)).replace("{word}", () => typed.trim());
          for (const h of hits) { const li = el("li"), a = el("a", h.title || h.address); a.href = h.address; li.append(a, el("p", h.piece)); out.append(li); }
        }).catch(() => { if (my === turn) say.textContent = word("fault", "Search is not working just now. Please try again."); }); });
    }
  });
}
