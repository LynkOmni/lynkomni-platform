/** LynkQuery reads the web itself (owner, 25 December 2026; rules in catalog/query.v1.json, read through ts/src/query.generated.ts): web
 *  addresses in one form, the robots file, the page list, one page's words and parts, and the crawler. The crawler says who it is, obeys
 *  each website's robots file, waits between two visits to one website and longer when it is slow or busy, never reads a search engine's
 *  result pages, visits every page once, and carries on where it stopped. It opens no connection itself: the visit is handed in, so a
 *  test needs no internet and only the cloud (services/query.py) ever goes out. */
import { QUERY_REG } from "./query.generated.js";

const QY_ROBOT = QUERY_REG.robot;

// ---- web addresses
/** One form of an address: no part mark, no tracking extras, no default door number, the host in small letters. Null when it is no web address. */
export function qyAddress(raw: string, base?: string): string | null {
  const s = raw.trim();
  if (!s || s.length > QY_ROBOT.address_max) return null;
  let u: URL;
  try { u = base === undefined ? new URL(s) : new URL(s, base); } catch { return null; }
  if ((u.protocol !== "https:" && u.protocol !== "http:") || !u.hostname || u.username || u.password) return null;
  u.hash = "";
  for (const k of [...u.searchParams.keys()]) if (/^(utm_[a-z]+|gclid|fbclid|msclkid)$/i.test(k)) u.searchParams.delete(k);
  return u.toString();
}
export const qyHost = (a: string): string => { try { return new URL(a).hostname; } catch { return ""; } };
/** The website an address belongs to: www counts as the same one. */
export const qySite = (a: string): string => { const h = qyHost(a); return h.startsWith("www.") ? h.slice(4) : h; };
/** Any page on a search engine's own website, its maps included. */
export const qyEngineHost = (a: string): boolean => qyHost(a).split(".").slice(0, -1).some((p) => (QY_ROBOT.never_labels as readonly string[]).includes(p));
/** A search engine's own pages are never read (the terms of search engines forbid it, and LynkQuery follows them). */
export function qySearchEngine(a: string): boolean {
  let u: URL; try { u = new URL(a); } catch { return false; }
  const parts = u.hostname.split("."), named = parts.some((p, i) => i < parts.length - 1 && (QY_ROBOT.never_labels as readonly string[]).includes(p));
  return named && (u.pathname === "/" || (QY_ROBOT.never_paths as readonly string[]).some((p) => u.pathname === p || u.pathname.startsWith(p.endsWith("/") ? p : `${p}/`)));
}

// ---- the robots file (RFC 9309)
export interface QyRobots { rules: { allow: boolean; path: string }[]; delay_s: number; lists: string[] }
function qyMatches(rule: string, path: string): boolean {
  const end = rule.endsWith("$"), bits = (end ? rule.slice(0, -1) : rule).split("*");
  if (!path.startsWith(bits[0]!)) return false;
  let at = bits[0]!.length;
  for (let i = 1; i < bits.length; i++) {
    const b = bits[i]!, last = i === bits.length - 1;
    if (end && last) return path.length - b.length >= at && path.endsWith(b);
    const f = path.indexOf(b, at);
    if (f < 0) return false;
    at = f + b.length;
  }
  return !end || at === path.length;
}
/** The rules for one robot: its own group when it is named, else everyone's. */
export function qyRobots(text: string, robot: string = QY_ROBOT.name): QyRobots {
  const groups = new Map<string, QyRobots["rules"]>(), delays = new Map<string, number>(), lists: string[] = [];
  let names: string[] = [], reading = false;
  for (const raw of text.slice(0, QY_ROBOT.robots_max_bytes).split(/\r\n|\r|\n/)) {
    const line = raw.split("#")[0]!.trim(), c = line.indexOf(":");
    if (c < 1) continue;
    const key = line.slice(0, c).trim().toLowerCase(), val = line.slice(c + 1).trim();
    if (key === "sitemap") { lists.push(val); continue; }
    if (key === "user-agent") { if (reading) { names = []; reading = false; } const n = val.toLowerCase(); names.push(n); if (!groups.has(n)) groups.set(n, []); continue; }
    if (!names.length) continue;
    if (key === "allow" || key === "disallow") { reading = true; if (val) for (const n of names) groups.get(n)!.push({ allow: key === "allow", path: val }); }
    else if (key === "crawl-delay") { reading = true; const d = Number(val); if (Number.isFinite(d) && d >= 0) for (const n of names) delays.set(n, Math.ceil(d)); }
  }
  const me = robot.toLowerCase(), who = [...groups.keys()].filter((n) => n !== "*" && me.startsWith(n)).sort((a, b) => b.length - a.length)[0] ?? "*";
  return { rules: groups.get(who) ?? [], delay_s: delays.get(who) ?? 0, lists };
}
const QY_ROBOTS_KEYS = new Set("user-agent allow disallow sitemap crawl-delay host clean-param request-rate visit-time content-signal content-usage license".split(" "));
/** Lines of a robots file that no robot understands: a name nobody knows, no colon, a rule before the first robot is named, or a path that begins with neither / nor *. Notes are left out. */
export function qyRobotsStrange(text: string): string[] {
  let named = false; return text.slice(0, QY_ROBOT.robots_max_bytes).replace(/^\ufeff/, "").split(/\r\n|\r|\n/).map((x) => x.split("#")[0]!.trim()).filter((line) => {
    if (!line) return false; const c = line.indexOf(":"), key = line.slice(0, Math.max(0, c)).trim().toLowerCase(), val = line.slice(c + 1).trim(); if (c < 1 || !QY_ROBOTS_KEYS.has(key)) return true;
    if (key === "user-agent") { named = true; return !val; } return (key === "allow" || key === "disallow") && (!named || (!!val && !/^[/*]/.test(val)));
  });
}
/** The orders for search robots that exist; whatever else stands there is not obeyed by anybody. */
const QY_HEAD_WORDS = new Set("all index follow noindex nofollow none noarchive nocache nosnippet noimageindex nositelinkssearchbox notranslate noodp noydir indexifembedded noai noimageai noimageclick nopagereadaloud max-snippet max-image-preview max-video-preview unavailable_after".split(" "));
export function qyStrangeOrders(said: string): string[] {
  return said.toLowerCase().replace(/unavailable_after\s*:.*?(?=,\s*[a-z][a-z-]*\s*(?:[,:\n]|$)|\n|$)/g, "").replace(/\s*:\s*/g, ":").split(/[,\s]+/).filter(Boolean).filter((x) => {
    const [a, b] = x.split(":") as [string, string?]; return !(b === undefined ? QY_HEAD_WORDS.has(a) : /^max-/.test(a) ? QY_HEAD_WORDS.has(a) : QY_HEAD_WORDS.has(b) || /^max-/.test(b));      // "googlebot: noindex" speaks to one robot
  });
}
/** The longest rule that fits decides; when two are equal, open wins. Null: no rule speaks about this address, so it is open. */
export function qyRuleFor(r: QyRobots, address: string): { allow: boolean; path: string } | null {
  const u = new URL(address), path = u.pathname + u.search; let best: { allow: boolean; path: string } | null = null;
  for (const x of r.rules) if (qyMatches(x.path, path) && (!best || x.path.length > best.path.length || (x.path.length === best.path.length && x.allow))) best = x;
  return best;
}
export function qyAllowed(r: QyRobots, address: string): boolean {
  let u: URL; try { u = new URL(address); } catch { return false; }
  return u.pathname + u.search === "/robots.txt" || (qyRuleFor(r, address)?.allow ?? true);
}

// ---- the page list
const qyText = (s: string): string => s.replace(/&(amp|lt|gt|quot|apos|nbsp|#x?[0-9a-f]{1,6});/gi, (m, e: string) => {
  const n = e.toLowerCase(), named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
  if (named[n]) return named[n]!;
  const code = n.startsWith("#x") ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
});
export interface QyPageList { pages: { address: string; changed: string | null }[]; lists: string[]; ok: boolean }
export function qyPageList(xml: string): QyPageList {
  const out: QyPageList = { pages: [], lists: [], ok: xml.includes("<urlset") || xml.includes("<sitemapindex") }, index = xml.includes("<sitemapindex");
  const inside = (s: string, tag: string): string | null => { const a = s.indexOf(`<${tag}>`); if (a < 0) return null; const b = s.indexOf(`</${tag}>`, a); return b < 0 ? null : qyText(s.slice(a + tag.length + 2, b)).trim(); };
  const open = index ? "<sitemap>" : "<url>", close = index ? "</sitemap>" : "</url>";
  for (let i = xml.indexOf(open); i >= 0; i = xml.indexOf(open, i + 1)) {
    const e = xml.indexOf(close, i); if (e < 0) { out.ok = false; break; }
    const part = xml.slice(i, e), loc = inside(part, "loc"); if (!loc) continue;
    if (index) out.lists.push(loc); else out.pages.push({ address: loc, changed: inside(part, "lastmod") });
  }
  return out;
}

// ---- one page's parts
export interface QyTag { /** Where on the page it stands: in its own text when empty. */ zone?: "menu" | "foot" | "side"; name: string; attrs: Record<string, string>; text: string; at: number; head: boolean; deep: number; label?: string; /** Stands inside a drawing, or inside a label. */ svg?: boolean; labelled?: boolean; /** What a table or a video holds: a heading cell, a text track. */ holds?: Set<string> }
export interface QyParts { /** How often a sentence ends in the page's own text. */ ends: number; tags: QyTag[]; words: string[]; /** The words of the page itself: without its menus, its head, its foot and what stands beside. */ core: string[]; text: string; css: number; js: number; data: string[]; deep: number; doctype: boolean; headBroken: boolean; bytes: number }
const QY_VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const QY_HEAD = new Set(["title", "meta", "link", "script", "style", "base", "noscript", "template"]);
const QY_KEEP = new Set(["title", "h1", "h2", "h3", "h4", "h5", "h6", "a", "button", "label", "th", "video", "form", "select", "textarea", "option", "table", "iframe", "marquee", "blink"]);
const QW_ROLES = new Set(["navigation", "contentinfo", "banner", "complementary", "search"]);
/** What stands around a page and is the same on every page of a website. The head of an article or of the main part belongs to the page. */
const qwAround = (t: QyTag, inside: boolean): boolean => t.name === "nav" || t.name === "aside" || t.name === "footer" || (t.name === "header" && !inside) || QW_ROLES.has((t.attrs["role"] ?? "").toLowerCase());
const qwZone = (t: QyTag): "menu" | "foot" | "side" => { const r = (t.attrs["role"] ?? "").toLowerCase(); return t.name === "footer" || r === "contentinfo" ? "foot" : t.name === "aside" || r === "complementary" ? "side" : "menu"; };
const qwSplit = (s: string): string[] => s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
const qySpace = (c: number): boolean => c === 32 || (c >= 9 && c <= 13);
/** Reads a page once, letter by letter: every part with its attributes, and the words a visitor sees. */
export function qyParts(html: string): QyParts {
  const out: QyParts = { tags: [], words: [], core: [], text: "", css: 0, js: 0, ends: 0, data: [], deep: 0, doctype: false, headBroken: false, bytes: new TextEncoder().encode(html).length };
  const open = new Map<string, number>(), stack: QyTag[] = [], kept: { tag: QyTag; words: string[] }[] = [], seen: string[] = [], core: string[] = [], n = html.length;
  let i = 0, head = false, headDone = false, hidden = 0, around = 0; const outer = new Set<QyTag>();
  const say = (s: string): void => { const t = qyText(s).replace(/\s+/g, " "); if (!t.trim()) return; for (const k of kept) k.words.push(t); if (!hidden && !head && !kept.some((k) => k.tag.name === "title")) { seen.push(t); if (!around) core.push(t); } };
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt < 0) { say(html.slice(i)); break; }
    if (lt > i) { const t = html.slice(i, lt); if (head && !kept.length && t.trim()) out.headBroken = true; say(t); }
    if (html.startsWith("<\!--", lt)) { const e = html.indexOf("-->", lt + 4); i = e < 0 ? n : e + 3; continue; }
    if (html[lt + 1] === "!" || html[lt + 1] === "?") { const e = html.indexOf(">", lt); if (/^<!doctype/i.test(html.slice(lt, lt + 9))) out.doctype = true; i = e < 0 ? n : e + 1; continue; }
    let p = lt + 1; const closing = html[p] === "/"; if (closing) p++;
    const s = p; while (p < n && /[a-zA-Z0-9-]/.test(html[p]!)) p++;
    const name = html.slice(s, p).toLowerCase();
    if (!name) { say("<"); i = lt + 1; continue; }
    const attrs: Record<string, string> = {};
    while (p < n && html[p] !== ">") {
      while (p < n && (qySpace(html.charCodeAt(p)) || html[p] === "/")) p++;
      if (p >= n || html[p] === ">") break;
      const a = p; while (p < n && !qySpace(html.charCodeAt(p)) && html[p] !== "=" && html[p] !== ">" && html[p] !== "/") p++;
      if (p === a) { p++; continue; }
      const key = html.slice(a, p).toLowerCase(); let val = "";
      while (p < n && qySpace(html.charCodeAt(p))) p++;
      if (html[p] === "=") {
        p++; while (p < n && qySpace(html.charCodeAt(p))) p++;
        const q = html[p];
        if (q === "\"" || q === "'") { const e = html.indexOf(q, p + 1), end = e < 0 ? n : e; val = html.slice(p + 1, end); p = end + 1; }
        else { const b = p; while (p < n && !qySpace(html.charCodeAt(p)) && html[p] !== ">") p++; val = html.slice(b, p); }
      }
      if (!(key in attrs)) attrs[key] = qyText(val);
    }
    i = Math.min(p + 1, n);
    if (closing) {
      if (name === "head") { head = false; headDone = true; }
      // only a tag that is open is looked for, so a page of closing tags that close nothing costs nothing
      if (!open.get(name)) continue; let at = stack.length - 1; while (stack[at]!.name !== name) at--;
      for (const x of stack.splice(at)) { open.set(x.name, open.get(x.name)! - 1); if ("hidden" in x.attrs) hidden--; if (outer.delete(x)) around--; const k = kept.findIndex((y) => y.tag === x); if (k >= 0) { x.text = kept[k]!.words.join(" ").replace(/\s+/g, " ").trim(); kept.splice(k, 1); } }
      continue;
    }
    if (name === "head") head = true;
    if (name === "body") { head = false; headDone = true; }
    if (head && !QY_HEAD.has(name) && name !== "head") { out.headBroken = true; head = false; headDone = true; }
    const tag: QyTag = { ...(around && outer.size ? { zone: qwZone([...outer][0]!) } : {}), name, attrs, text: "", at: lt, head: head || (!headDone && QY_HEAD.has(name)), deep: stack.length };
    if (open.get("svg")) tag.svg = true; if (open.get("label")) tag.labelled = true;
    if (name === "th" || name === "track") for (let k = stack.length - 1; k >= 0; k--) { const b = stack[k]!; if (b.holds?.has(name)) break; if (b.name === "table" || b.name === "video") (b.holds ??= new Set()).add(name); }
    out.tags.push(tag); if (stack.length > out.deep) out.deep = stack.length;
    if (name === "script" || name === "style") {
      const low = `</${name}`; let e = i; for (;;) { e = html.indexOf("</", e); if (e < 0 || html.slice(e, e + low.length).toLowerCase() === low) break; e += 2; }
      const body = html.slice(i, e < 0 ? n : e), end = e < 0 ? n : html.indexOf(">", e) + 1;
      if (name === "style") out.css += body.length; else if ((attrs["type"] ?? "").toLowerCase() === "application/ld+json") out.data.push(body); else out.js += body.length;
      i = end <= 0 ? n : end; continue;
    }
    if (name === "br" || name === "p" || name === "li" || name === "td" || name === "div") say(" ");
    if (!QY_VOID.has(name) && !html.startsWith("/>", p - 1)) { stack.push(tag); open.set(name, (open.get(name) ?? 0) + 1); if ("hidden" in attrs) hidden++; if (qwAround(tag, !!open.get("main") || !!open.get("article"))) { outer.add(tag); around++; } if (QY_KEEP.has(name) && kept.length < 50) kept.push({ tag, words: [] }); }
    if (name === "img" && attrs["alt"]) for (const k of kept) k.words.push(attrs["alt"]);
  }
  for (const k of kept) k.tag.text = k.words.join(" ").replace(/\s+/g, " ").trim();
  out.text = seen.join(" ").replace(/\s+/g, " ").trim();
  out.words = qwSplit(out.text); out.core = qwSplit(core.join(" ")); out.ends = (core.join(" ").match(/[.!?](?=\s|$)|[।。！？؟۔።]/g) ?? []).length;
  return out;
}

// ---- pages already seen: two whole numbers for each address, so five million pages fit in a small memory
export class QySeen {
  private a: Uint32Array; private b: Uint32Array; size = 0;
  constructor(room = 1 << 12) { this.a = new Uint32Array(room); this.b = new Uint32Array(room); }
  private static marks(s: string): [number, number] {
    let h = 0x811c9dc5, k = 0x9e3779b9;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = Math.imul(h ^ c, 0x01000193); k = Math.imul(k ^ c, 0x5bd1e995); k ^= k >>> 15; }
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; k = Math.imul(k, 0xc2b2ae35); k ^= k >>> 16;
    return [h >>> 0, (k >>> 0) || 1];
  }
  private put(h: number, k: number): boolean {
    const m = this.a.length - 1; let i = h & m;
    while (this.b[i] !== 0) { if (this.a[i] === h && this.b[i] === k) return false; i = (i + 1) & m; }
    this.a[i] = h; this.b[i] = k; this.size++; return true;
  }
  /** True the first time only. */
  add(s: string): boolean {
    if (this.size * 2 > this.a.length) { const a = this.a, b = this.b; this.a = new Uint32Array(a.length * 2); this.b = new Uint32Array(a.length * 2); this.size = 0; for (let i = 0; i < a.length; i++) if (b[i] !== 0) this.put(a[i]!, b[i]!); }
    const [h, k] = QySeen.marks(s); return this.put(h, k);
  }
  save(): { a: Uint32Array; b: Uint32Array; size: number } { return { a: this.a.slice(), b: this.b.slice(), size: this.size }; }
  static from(x: { a: Uint32Array; b: Uint32Array; size: number }): QySeen { const s = new QySeen(2); s.a = x.a.slice(); s.b = x.b.slice(); s.size = x.size; return s; }
}

// ---- the crawler
export interface QyVisit { status: number; ms: number; links: string[]; retry_after_s?: number }
export interface QyCrawlSave { site: string; wait: string[]; seen: ReturnType<QySeen["save"]>; done: number; pace: number; tries: [string, number][]; robots: QyRobots | null; limit: number }
export class QyCrawl {
  private wait: string[] = []; private seen = new QySeen(); private tries = new Map<string, number>();
  done = 0; pace: number = QY_ROBOT.pace_ms; robots: QyRobots | null = null; closed = 0; failed: string[] = [];
  constructor(readonly start: string, public limit: number) { const a = qyAddress(start); if (a) { this.wait.push(a); this.seen.add(a); } }
  /** The robots file's answer: found, none (everything open), or failed (nothing is read until it answers again). */
  rules(status: number, text: string): "open" | "closed" {
    if (status >= 500 || status === 0 || status === 429) { this.robots = null; return "closed"; }
    this.robots = status >= 200 && status < 300 ? qyRobots(text) : { rules: [], delay_s: 0, lists: [] };
    this.pace = Math.min(QY_ROBOT.pace_max_ms, Math.max(QY_ROBOT.pace_ms, this.robots.delay_s * 1000)); return "open";
  }
  /** The next address to visit, or null: finished, the plan's pages are used up, or the robots file has not answered. */
  next(): string | null {
    if (!this.robots) return null;
    while (this.wait.length && this.done < this.limit) { const a = this.wait.pop()!; if (qySearchEngine(a) || !qyAllowed(this.robots, a)) { this.closed++; continue; } return a; }
    return null;
  }
  /** What a visit brought. Returns how long to wait before the next one. */
  got(address: string, v: QyVisit): number {
    const busy = v.status === 429 || v.status === 503;
    if (busy || v.status === 0) {
      const t = (this.tries.get(address) ?? 0) + 1; this.tries.set(address, t);
      this.pace = Math.min(QY_ROBOT.pace_max_ms, Math.max(this.pace * QY_ROBOT.back_off, (v.retry_after_s ?? 0) * 1000));
      if (t < QY_ROBOT.tries) { this.wait.unshift(address); return this.pace; }
      this.failed.push(address);
    } else if (v.ms > QY_ROBOT.slow_ms) this.pace = Math.min(QY_ROBOT.pace_max_ms, this.pace * QY_ROBOT.back_off);
    else { const base = Math.max(QY_ROBOT.pace_ms, (this.robots?.delay_s ?? 0) * 1000); if (this.pace > base) this.pace = Math.max(base, Math.floor(this.pace / QY_ROBOT.back_off)); }
    this.tries.delete(address); this.done++;
    const mine = qySite(this.start);
    for (const l of v.links) { const a = qyAddress(l, address); if (a && qySite(a) === mine && this.seen.add(a)) this.wait.push(a); }
    return this.pace;
  }
  get left(): number { return this.wait.length; }
  get known(): number { return this.seen.size; }
  save(): QyCrawlSave { return { site: this.start, wait: [...this.wait], seen: this.seen.save(), done: this.done, pace: this.pace, tries: [...this.tries], robots: this.robots, limit: this.limit }; }
  static from(s: QyCrawlSave): QyCrawl { const c = new QyCrawl(s.site, s.limit); c.wait = [...s.wait]; c.seen = QySeen.from(s.seen); c.done = s.done; c.pace = s.pace; c.tries = new Map(s.tries); c.robots = s.robots; return c; }
}
/** How long the sentences of a page are, times ten, and whether it holds a film. The length is null where a text has fewer than five sentences or is written without spaces: there it would say nothing. */
export function qyEase(p: QyParts): { per: number | null; video: boolean } {
  const text = p.core.join(""), close = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(text.slice(0, 2_000));
  return { per: p.ends < 5 || close ? null : Math.round((p.core.length * 10) / p.ends), video: p.tags.some((t) => t.name === "video" || (t.name === "iframe" && /(^|[./])(player|embed)([./]|$)/i.test(t.attrs["src"] ?? ""))) };
}
const QY_BUILT: readonly [name: string, sign: RegExp][] = [["WordPress", /\/wp-(content|includes)\//], ["WooCommerce", /\/plugins\/woocommerce\//], ["Shopify", /cdn\.shopify\.com|\/cdn\/shop\//], ["Wix", /static\.(wixstatic|parastorage)\.com/], ["Squarespace", /static1?\.squarespace\.com/], ["Webflow", /website-files\.com|assets\.webflow\.com/], ["Joomla", /\/media\/(jui|system)\/js\//], ["Drupal", /\/sites\/default\/files\/|drupal\.js/], ["PrestaShop", /\/modules\/ps_/], ["Magento", /\/static\/version\d+\/frontend\//], ["Next.js", /\/_next\/static\//], ["Google Analytics", /googletagmanager\.com\/gtag|google-analytics\.com/], ["Meta Pixel", /connect\.facebook\.net/]];
/** What a page is built with, only as far as its own code says so: the name it gives itself, and addresses only one maker uses. */
export function qyBuilt(p: QyParts): string[] {
  const own = p.tags.find((t) => t.name === "meta" && t.attrs["name"]?.toLowerCase() === "generator")?.attrs["content"]?.replace(/[\d.;(].*$/, "").trim().slice(0, 40), from = p.tags.flatMap((t) => [t.attrs["src"], t.attrs["href"], t.attrs["content"]]).filter(Boolean).join("\n");
  return [...new Set([...(own ? [own] : []), ...QY_BUILT.filter(([, x]) => x.test(from)).map(([n]) => n)])].slice(0, 8);
}
