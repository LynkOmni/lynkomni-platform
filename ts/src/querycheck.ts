/** LynkQuery's website check (improvements 38 to 46): one page becomes plain figures (qyFacts), the whole website adds what only it can
 *  know (qyWhole: same titles, who links here, pages in other languages that do not link back), and the register's checks are asked
 *  against those figures (qyCheck). A check with no figure is not asked and says so; it never passes by silence. */
import { QUERY_REG } from "./query.generated.js";
import { qyAddress, qyAllowed, qyParts, qyRobots, qyRobotsStrange, qySite, qyStrangeOrders } from "./queryweb.js";
import type { QyParts, QyRobots, QyTag } from "./queryweb.js";

export type QyLevel = typeof QUERY_REG.levels[number];
export type QyFacts = Record<string, number>;
export interface QyRead {
  address: string; status: number; hops: number; loop?: boolean; temporary?: boolean; html: string; rendered?: string; headers: Record<string, string>; ms: number;
  /** What each file and link answered, where it was asked: 0 is no answer. */
  files?: Record<string, { status: number; bytes: number }>;
}
/** One product as the page's own data names it (catalog "goods"); "" where the page does not say it. The price is the text of the page, never a rounded number. */
export type QyGood = [name: string, about: string, price: string, money: string, stock: string, picture: string, brand: string, code: string, sku: string, condition: string];
export interface QyPage { goods?: QyGood[]; /** The parts of the page's frame, each once (catalog alike_build). */ shape?: string[]; address: string; facts: QyFacts; title: string; desc: string; h1: string; words: string[]; mark: string; main: string | null; own: string[]; hl: { lang: string; address: string }[]; hidden: boolean; status: number; hops: number; data: { type: string; missing: string[] }[]; lang: string; /** What the page asks to be shown when somebody shares it: title, text, address of the picture. */ share?: [title: string, text: string, picture: string]; /** Phone numbers and email addresses people can tap on this page, each once and in one form. */ /** Cookies set with the page: name, days (null: goes with the browser), protected, closed to scripts. */ cookies?: [string, number | null, number, number][]; reach?: string[]; /** What the page brings along or leads to: other websites, pictures, scripts and styles. The service looks at each once for the whole website. */ uses?: QyUses; /** Every other website this page links to; left out when there are more than 200. */ away?: string[] }
export interface QyUses { html: number; out: string[]; pic: string[]; share?: string[]; js: string[]; css: string[]; /** Links to pages: where to, their words, and where on the page they stand (empty: in its own text); those of the own text first. */ links?: [to: string, words: string, zone: string][] }
export interface QyFinding { id: string; group: string; level: QyLevel; page: string; count: number; type?: string; part?: string; /** The level the check has by itself, where the business chose another. */ usual?: QyLevel }

const QY_LANG = /^[a-z]{2,3}(-[a-z]{4})?(-([a-z]{2}|[0-9]{3}))?$/i;
const QY_ROLES = new Set("alert alertdialog application article banner button cell checkbox columnheader combobox complementary contentinfo definition dialog directory document feed figure form grid gridcell group heading img link list listbox listitem log main marquee math menu menubar menuitem menuitemcheckbox menuitemradio meter navigation none note option presentation progressbar radio radiogroup region row rowgroup rowheader scrollbar search searchbox separator slider spinbutton status switch tab table tablist tabpanel term textbox timer toolbar tooltip tree treegrid treeitem".split(" "));
const QY_VAGUE = new Set(["click here", "here", "read more", "more", "link", "this", "learn more", "details"]);
const QY_STOCK = new Set(["InStock", "OutOfStock", "PreOrder", "BackOrder", "Discontinued", "InStoreOnly", "OnlineOnly", "LimitedAvailability", "SoldOut", "PreSale", "MadeToOrder", "Reserved"]);
/** A part of an address in letters; as it stands when its signs are broken ("#100%"). */
const qyPlain = (s: string): string => { try { return decodeURIComponent(s); } catch { return s; } };
const qyYes = (b: boolean): number => (b ? 1 : 0);
const qyReal = (s: string, f: (x: string) => Intl.DisplayNames): boolean => { try { return f(s).of(s) !== undefined; } catch { return false; } };
const qyLang = (s: string): boolean => QY_LANG.test(s) && qyReal(s.split("-")[0]!, () => new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }));
const qyMoney = (s: string): boolean => /^[A-Z]{3}$/.test(s) && qyReal(s, () => new Intl.DisplayNames(["en"], { type: "currency", fallback: "none" }));
const qyDay = (s: string): boolean => { const m = /^(\d{4})-(\d{2})-(\d{2})(T[0-9:.+Z-]*)?$/.exec(s); if (!m) return false; const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)); return d.getUTCMonth() === +m[2]! - 1 && d.getUTCDate() === +m[3]!; };

/** A page's word pattern, for pages that are nearly the same: 64 yes-or-no marks from its runs of three words. */
export function qyMark(words: string[]): string {
  const v = new Array<number>(64).fill(0);
  for (let i = 0; i + 2 < words.length; i++) {
    const s = `${words[i]} ${words[i + 1]} ${words[i + 2]}`.toLowerCase(); let h = 0x811c9dc5, k = 0x9e3779b9;
    for (let j = 0; j < s.length; j++) { h = Math.imul(h ^ s.charCodeAt(j), 0x01000193); k = Math.imul(k ^ s.charCodeAt(j), 0x5bd1e995); k ^= k >>> 13; }
    h ^= h >>> 15; k ^= k >>> 15;
    for (let b = 0; b < 32; b++) { v[b]! += (h >>> b) & 1 ? 1 : -1; v[b + 32]! += (k >>> b) & 1 ? 1 : -1; }
  }
  return v.map((x) => (x > 0 ? "1" : "0")).join("");
}
export const qyApart = (a: string, b: string): number => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };

type Obj = Record<string, unknown>;
const QC_STOCK: Record<string, string> = { InStock: "in_stock", LimitedAvailability: "in_stock", OnlineOnly: "in_stock", InStoreOnly: "in_stock", MadeToOrder: "in_stock", OutOfStock: "out_of_stock", SoldOut: "out_of_stock", Discontinued: "out_of_stock", Reserved: "out_of_stock", PreOrder: "preorder", PreSale: "preorder", BackOrder: "backorder" };
/** Whether a number on a product is a real one (GTIN): its last digit is worked out from the others. */
export function qyGtin(x: string): string { const d = x.replace(/[\s-]/g, ""); if (!/^(\d{8}|\d{12,14})$/.test(d)) return ""; const l = [...d].map(Number).reverse(); return l.reduce((s, n, i) => s + (i % 2 ? n * 3 : n), 0) % 10 === 0 ? d : ""; }
/** The products a page sells, from its own data. A product whose address is another page belongs there, so a list of products names none twice. */
function qcGoods(things: Obj[], address: string): QyGood[] {
  const G = QUERY_REG.goods, is = (o: unknown, k: string): boolean => !!o && typeof o === "object" && [(o as Obj)["@type"]].flat().includes(k), first = (x: unknown): unknown => (Array.isArray(x) ? x[0] : x), text = (x: unknown, most: number): string => { const v = first(x), t = typeof v === "string" || typeof v === "number" ? String(v) : ""; return t.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, most); };
  const at = (x: unknown): string | null => { const v = first(x), u = typeof v === "string" ? v : v && typeof v === "object" ? text((v as Obj)["url"] ?? (v as Obj)["contentUrl"], 2000) : ""; return u ? qyAddress(u, address) : null; }, out: QyGood[] = [], bare = (a: string): string => a.replace(/[#?].*$/, "").replace(/\/$/, "");
  for (const o of things) {
    if (!is(o, "Product") || out.length >= G.of_page) continue; const own = at(o["url"]); if (own && bare(own) !== bare(address)) continue; if (!o["name"] && !o["offers"]) continue;
    const offers = [o["offers"]].flat().filter((x): x is Obj => !!x && typeof x === "object"), f = offers.find((x) => !is(x, "AggregateOffer")) ?? {}, spec = first(f["priceSpecification"]) as Obj | undefined, src = f["price"] !== undefined ? f : spec && typeof spec === "object" ? spec : {}, raw = text(src["price"], 20), price = /^\d{1,12}(\.\d{1,3})?$/.test(raw) && /[1-9]/.test(raw) ? raw : "", money = text(src["priceCurrency"] ?? f["priceCurrency"], 3).toUpperCase(), good = !!price && qyMoney(money);
    out.push([text(o["name"], G.name_most), text(o["description"], G.about_most), good ? price : "", good ? money : "", QC_STOCK[text(f["availability"], 80).split("/").pop()!] ?? "", at(o["image"]) ?? "", text(is(o["brand"], "Brand") || typeof first(o["brand"]) === "object" ? (first(o["brand"]) as Obj)?.["name"] : o["brand"], G.brand_most), ["gtin", "gtin13", "gtin14", "gtin12", "gtin8"].map((k) => qyGtin(text(o[k], 30))).find(Boolean) ?? "", text(o["sku"] ?? o["mpn"], G.id_most), ({ NewCondition: "new", UsedCondition: "used", RefurbishedCondition: "refurbished" } as Record<string, string>)[text(f["itemCondition"], 80).split("/").pop()!] ?? ""]);
  }
  return out;
}
/** Every described thing in the page data, inside others too. */
function qyThings(x: unknown, out: Obj[] = []): Obj[] {
  if (Array.isArray(x)) for (const y of x) qyThings(y, out);
  else if (x && typeof x === "object") { const o = x as Obj; if ("@type" in o || "@graph" in o) out.push(o); for (const [k, v] of Object.entries(o)) if (k !== "@type") qyThings(v, out); }
  return out;
}

export function qyFacts(r: QyRead, robots: QyRobots | null = null): QyPage {
  const u = new URL(r.address), p: QyParts = qyParts(r.html), f: QyFacts = {}, H: Record<string, string> = {}, secure = u.protocol === "https:";
  for (const [k, v] of Object.entries(r.headers)) H[k.toLowerCase()] = v;
  const all = (n: string): QyTag[] => p.tags.filter((t) => t.name === n), meta = (n: string): QyTag[] => all("meta").filter((t) => (t.attrs["name"] ?? t.attrs["property"] ?? "").toLowerCase() === n);
  const rel = (n: string): QyTag[] => all("link").filter((t) => (t.attrs["rel"] ?? "").toLowerCase().split(/\s+/).includes(n));
  const full = (h: string): string | null => qyAddress(h, r.address), file = (h: string | undefined): { status: number; bytes: number } | undefined => { const a = h ? full(h) : null; return a ? r.files?.[a] : undefined; };
  const broken = (h: string | undefined): boolean => { const x = file(h); return !!x && (x.status === 0 || x.status >= 400); }, known = (n: number): number | undefined => (r.files ? n : undefined);      // files nobody looked at are not asked about
  // the address
  const path = u.pathname, bits = path.split("/").filter(Boolean);
  Object.assign(f, { https: qyYes(secure), url_len: r.address.length, url_upper: qyYes(/[A-Z]/.test(path)), url_params: [...u.searchParams.keys()].length, url_underscore: qyYes(path.includes("_")), url_space: qyYes(/%20|\+| /.test(path)), url_double_slash: qyYes(path.includes("//")), url_depth: bits.length,
    url_session: qyYes([...u.searchParams.keys()].some((k) => /^(phpsessid|jsessionid|sid|sessionid|session_id)$/i.test(k)) || /;jsessionid=/i.test(path)), url_repeat: qyYes(bits.some((b, i) => i > 0 && b === bits[i - 1])) });
  // the answer
  const refresh = all("meta").filter((t) => (t.attrs["http-equiv"] ?? "").toLowerCase() === "refresh");
  Object.assign(f, { status: r.status, status_5xx: qyYes(r.status >= 500), hops: r.hops, loop: qyYes(!!r.loop), temp_redirect: qyYes(!!r.temporary && r.hops > 0), meta_refresh: refresh.length, redirect_to_http: qyYes(r.hops > 0 && !secure) });
  const page: QyPage = { address: r.address, facts: f, title: "", desc: "", h1: "", words: p.words, mark: "", main: null, own: [], hl: [], hidden: false, status: r.status, hops: r.hops, data: [], lang: "" };
  if (r.status === 0 || r.status >= 400) return page;
  // the title and description
  const titles = all("title").filter((t) => !t.svg), title = titles[0]?.text ?? "", desc = (meta("description")[0]?.attrs["content"] ?? "").trim();
  const most = (m: Map<string, number>): number => { let n = 0; for (const x of m.values()) if (x > n) n = x; return n; };
  const count = (w: string[]): Map<string, number> => { const m = new Map<string, number>(); for (const x of w) { const l = x.toLowerCase(); if (l.length > 3) m.set(l, (m.get(l) ?? 0) + 1); } return m; };
  const titleWords = title.match(/[\p{L}\p{N}]+/gu) ?? [];
  Object.assign(f, { title_n: titles.length, title_empty: qyYes(titles.length > 0 && !title), title_len: [...title].length, title_caps: qyYes(title.length > 8 && title === title.toUpperCase() && title !== title.toLowerCase()), title_repeat: most(count(titleWords)), title_in_body: titles.filter((t) => !t.head).length,
    title_is_desc: qyYes(!!title && title === desc), desc_n: meta("description").length, desc_len: [...desc].length });
  page.title = title; page.desc = desc;
  // headings and words
  const hs = p.tags.filter((t) => /^h[1-6]$/.test(t.name)), h1 = all("h1"); let skip = 0; for (let i = 1; i < hs.length; i++) if (+hs[i]!.name[1]! - +hs[i - 1]!.name[1]! > 1) skip++;
  page.h1 = h1[0]?.text ?? "";
  const W = p.words.length, top = most(count(p.words));
  Object.assign(f, { h1_n: h1.length, h1_len: [...page.h1].length, h_empty: hs.filter((t) => !t.text).length, h_skip: skip, no_sections: qyYes(W > 600 && hs.filter((t) => t.name !== "h1").length === 0), words: W, filler: qyYes(/lorem\s+ipsum|dolor\s+sit\s+amet/i.test(p.text)), text_pct: p.bytes ? Math.floor((new TextEncoder().encode(p.text).length * 100) / p.bytes) : 0,
    stuffing: qyYes(W >= 100 && top * 100 > W * 8), hidden_text: p.tags.filter((t) => /text-indent:\s*-\d{4,}|font-size:\s*0(px)?\s*(;|$)/i.test(t.attrs["style"] ?? "")).length, plugins: all("object").length + all("embed").length + all("applet").length,
    soft_404: qyYes(W < 200 && /\b(404|not found|page (does not|doesn't) exist)\b/i.test(`${title} ${page.h1}`)) });
  const core = p.core.flatMap((w) => (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(w) ? w.match(/.{1,2}/gu)! : [w])); page.mark = core.length >= 30 ? qyMark(core) : "";      // languages that write without spaces are held by two letters
  // main address
  const canon = rel("canonical"), ch = (canon[0]?.attrs["href"] ?? "").trim(), main = ch ? full(ch) : null; page.main = main;
  Object.assign(f, { canon_n: canon.length, canon_rel: qyYes(!!ch && !/^https?:\/\//i.test(ch)), canon_other_site: qyYes(!!main && qySite(main) !== qySite(r.address)), canon_fragment: qyYes(ch.includes("#")), canon_http: qyYes(!!main && secure && main.startsWith("http:")), canon_in_body: canon.filter((t) => !t.head).length,
    pager_first: qyYes(!!main && Number(u.searchParams.get("page") ?? 0) > 1 && !new URL(main).searchParams.has("page")) });
  // open to search
  const ownFind = /^\/(search|find|suche|buscar|recherche)\/?$/i.test(path) || ["s", "q", "query", "search"].some((k) => !!u.searchParams.get(k));
  const orders = [...meta("robots"), ...meta(QUERY_REG.robot.name.toLowerCase())].map((t) => (t.attrs["content"] ?? "").toLowerCase()).join(","), head = (H["x-robots-tag"] ?? "").toLowerCase(), says = (w: string): boolean => new RegExp(`\\b(${w}|none)\\b`).test(`${orders},${head}`);
  page.hidden = says("noindex"); page.shape = qyShape(p.tags); const blocked = robots ? !qyAllowed(robots, r.address) : false;
  const assets = [...all("script").map((t) => t.attrs["src"]), ...rel("stylesheet").map((t) => t.attrs["href"])].filter((x): x is string => !!x);
  Object.assign(f, { robots_unknown: qyStrangeOrders(`${orders}\n${head}`).length, robots_no_ai: qyYes(/\bnoai\b/.test(`${orders},${head}`)), gone_day: qyYes(/unavailable_after/.test(`${orders},${head}`)), own_search_open: qyYes(ownFind && !page.hidden && !blocked && (!main || main === qyAddress(r.address))), noindex: qyYes(page.hidden), nofollow: qyYes(says("nofollow")), nosnippet: qyYes(/nosnippet|max-snippet:\s*0\b/.test(`${orders},${head}`)), robots_conflict: qyYes((/\bnoindex\b/.test(orders) && /(^|[,\s])index\b/.test(head)) || (/\bnoindex\b/.test(head) && /(^|[,\s])index\b/.test(orders))) });
  if (robots) Object.assign(f, { robots_blocked: qyYes(blocked), noindex_blocked: qyYes(blocked && page.hidden), asset_blocked: assets.filter((a) => { const x = full(a); return !!x && qySite(x) === qySite(r.address) && !qyAllowed(robots, x); }).length });
  // basics
  const lang = (all("html")[0]?.attrs["lang"] ?? "").trim(), cs = all("meta").filter((t) => "charset" in t.attrs || (t.attrs["http-equiv"] ?? "").toLowerCase() === "content-type"), vp = meta("viewport"), vc = (vp[0]?.attrs["content"] ?? "").toLowerCase().replace(/\s/g, "");
  page.lang = lang.toLowerCase();
  Object.assign(f, { lang_n: qyYes(!!lang), lang_bad: qyYes(!!lang && !qyLang(lang)), charset_n: cs.length + qyYes(/charset=/i.test(H["content-type"] ?? "")), charset_late: qyYes(cs.length > 0 && cs[0]!.at > 1024), viewport_n: vp.length, viewport_fixed: qyYes(/width=\d/.test(vc)), viewport_noscale: qyYes(/user-scalable=(no|0)|maximum-scale=1(\.0*)?(,|$)/.test(vc)), doctype_n: qyYes(p.doctype), head_broken: qyYes(p.headBroken), favicon_n: rel("icon").length });
  // pictures
  const im = all("img"), src = (t: QyTag): string => (t.attrs["src"] ?? "").trim();
  Object.assign(f, { img_no_alt: im.filter((t) => !("alt" in t.attrs)).length, img_alt_long: im.filter((t) => (t.attrs["alt"] ?? "").length > 250).length, img_alt_file: im.filter((t) => /\.(jpe?g|png|gif|webp|avif)$/i.test(t.attrs["alt"] ?? "")).length, img_no_size: im.filter((t) => !(t.attrs["width"] && t.attrs["height"])).length, img_heavy: known(im.filter((t) => (file(src(t))?.bytes ?? 0) > 200_000).length),
    img_broken: known(im.filter((t) => broken(src(t))).length), img_http: im.filter((t) => src(t).startsWith("http:")).length, img_empty: im.filter((t) => !src(t) && !t.attrs["srcset"]).length, img_data_big: im.filter((t) => src(t).startsWith("data:") && src(t).length > 8_000).length, img_first_lazy: qyYes(im[0]?.attrs["loading"] === "lazy"), img_no_lazy: im.slice(1).filter((t) => t.attrs["loading"] !== "lazy").length, img_old: im.filter((t) => /\.(bmp|tiff?|gif)([?#]|$)/i.test(src(t))).length });
  // links
  const as = all("a").filter((t) => "href" in t.attrs), ids = new Set(p.tags.map((t) => t.attrs["id"] ?? t.attrs["name"]).filter(Boolean)), named = (t: QyTag): string => (t.text || t.attrs["aria-label"] || t.attrs["title"] || "").trim(), to = new Map<string, Set<string>>(), own = new Set<string>(); let outN = 0, ownBroken = 0, outBroken = 0, moved = 0, unsafe = 0, nf = 0;
  for (const t of as) {
    const h = t.attrs["href"]!.trim(); if (!h || h.startsWith("#") || /^(javascript|tel|mailto|sms|data):/i.test(h)) continue;
    const a = full(h); if (!a) continue; const mine = qySite(a) === qySite(r.address), x = file(h); outN++;
    if (mine) { own.add(a); if (/(^|\s)nofollow(\s|$)/i.test(t.attrs["rel"] ?? "")) nf++; if (secure && a.startsWith("http:")) unsafe++; }
    if (x) { if (x.status === 0 || x.status >= 400) { if (mine) ownBroken++; else outBroken++; } else if (x.status >= 300 && mine) moved++; }
    const w = named(t).toLowerCase(); if (w) { if (!to.has(w)) to.set(w, new Set()); to.get(w)!.add(a); }
  }
  /* a light copy (AMP) is read and checked like every other page */
  const light = rel("amphtml").map((x) => full(x.attrs["href"] ?? "")).filter((x): x is string => !!x && x !== qyAddress(r.address) && qySite(x) === qySite(r.address));
  page.own = [...new Set([...own, ...light])];
  Object.assign(f, { links_out: outN, links_own: own.size, link_broken: known(ownBroken), link_out_broken: known(outBroken), link_moved: known(moved), link_http: unsafe, link_nofollow_own: nf, link_empty: as.filter((t) => !named(t)).length, link_vague: as.filter((t) => QY_VAGUE.has(named(t).toLowerCase())).length, link_same_words: [...to].filter(([w, s]) => s.size > 1 && !QY_VAGUE.has(w)).length,
    link_marks: as.filter((t) => { const a = full(t.attrs["href"]!.trim()); return !!a && qySite(a) === qySite(r.address) && /[?&](utm_[a-z]+|gclid|fbclid)=/i.test(t.attrs["href"]!); }).length, link_script: as.filter((t) => /^javascript:/i.test(t.attrs["href"]!.trim())).length, link_local: as.filter((t) => /^https?:\/\/(localhost|127\.|10\.|192\.168\.)/i.test(t.attrs["href"]!)).length, link_part_missing: as.filter((t) => { const h = t.attrs["href"]!; return h.length > 1 && h.startsWith("#") && h !== "#top" && !ids.has(h.slice(1)) && !ids.has(qyPlain(h.slice(1))); }).length,
    link_space: as.filter((t) => /\S\s+\S/.test(t.attrs["href"]!) && !/^(tel|mailto|javascript):/i.test(t.attrs["href"]!)).length, link_tel_bad: as.filter((t) => /^tel:/i.test(t.attrs["href"]!) && !/^tel:\+?[0-9().\s-]{5,20}(;ext=\d+)?$/i.test(t.attrs["href"]!)).length, link_mail_bad: as.filter((t) => /^mailto:/i.test(t.attrs["href"]!) && !/^mailto:[^\s@?]+@[^\s@?]+\.[^\s@?]+(\?.*)?$/i.test(t.attrs["href"]!)).length,
    link_blank: as.filter((t) => /^_blank$/i.test(t.attrs["target"] ?? "") && !/noopener|noreferrer/i.test(t.attrs["rel"] ?? "")).length, phone_plain: qyYes(/\+\d[\d ()-]{8,16}\d/.test(p.text) && !as.some((t) => /^tel:/i.test(t.attrs["href"]!))) });
  // pages in other languages
  const hl = rel("alternate").filter((t) => t.attrs["hreflang"]), seenL = new Set<string>(); let dup = 0;
  for (const t of hl) { const l = t.attrs["hreflang"]!.toLowerCase(), a = full(t.attrs["href"] ?? ""); if (seenL.has(l)) dup++; seenL.add(l); if (a) page.hl.push({ lang: l, address: a }); }
  if (hl.length) Object.assign(f, { hl_bad: hl.filter((t) => t.attrs["hreflang"]!.toLowerCase() !== "x-default" && !qyLang(t.attrs["hreflang"]!)).length, hl_dup: dup, hl_rel: hl.filter((t) => !/^https?:\/\//i.test(t.attrs["href"] ?? "")).length, hl_no_default: qyYes(!seenL.has("x-default")), hl_no_self: qyYes(!page.hl.some((x) => x.address === qyAddress(r.address))),
    hl_lang_differs: qyYes(!!lang && page.hl.some((x) => x.address === qyAddress(r.address) && x.lang !== "x-default" && x.lang.split("-")[0] !== page.lang.split("-")[0])) });
  // sharing
  const og = (n: string): string => (meta(`og:${n}`)[0]?.attrs["content"] ?? "").trim();
  for (const n of ["title", "description", "image", "url", "type"]) f[["og_", n].join("")] = qyYes(!!og(n));
  page.share = [og("title").slice(0, 300), og("description").slice(0, 600), (full(og("image")) ?? "").slice(0, 1_000)];
  Object.assign(f, { og_twice: ["title", "description", "url"].filter((n) => meta(`og:${n}`).length > 1).length, og_image_rel: qyYes(!!og("image") && !/^https?:\/\//i.test(og("image"))), og_url_differs: qyYes(!!og("url") && !!main && full(og("url")) !== main), tw_card: meta("twitter:card").length });
  page.reach = [...new Set(as.map((t) => { const h = (t.attrs["href"] ?? "").trim(); let x = h.replace(/^(tel|mailto):/i, "").split(/[?;,]/)[0]!; try { x = decodeURIComponent(x); } catch { return ""; } if (/^tel:/i.test(h)) { const n = x.replace(/[^0-9+]/g, ""); return /^\+?\d{5,15}$/.test(n) ? n : ""; } x = x.trim().toLowerCase(); return /^mailto:/i.test(h) && /^[^\s@<>]{1,64}@[^\s@<>]+\.[^\s@<>.]+$/.test(x) && x.length <= 120 ? x : ""; }).filter(Boolean))].slice(0, 10);
  // speed
  const js = all("script").filter((t) => t.attrs["src"]), css = rel("stylesheet"), size = (h: string | undefined): number => file(h)?.bytes ?? 0, jsB = js.reduce((s, t) => s + size(t.attrs["src"]), 0), cssB = css.reduce((s, t) => s + size(t.attrs["href"]), 0), outside = js.filter((t) => { const a = full(t.attrs["src"]!); return !!a && qySite(a) !== qySite(r.address); });
  Object.assign(f, { ms_first: r.ms, bytes_html: p.bytes, css_n: css.length, js_n: js.length, bytes_js: known(jsB), bytes_css: known(cssB), bytes_total: known(p.bytes + jsB + cssB + im.reduce((s, t) => s + size(src(t)), 0)), js_blocking: js.filter((t) => t.head && !("async" in t.attrs) && !("defer" in t.attrs) && t.attrs["type"] !== "module").length, not_compressed: qyYes(p.bytes > 1_400 && !/gzip|br|zstd|deflate/i.test(H["content-encoding"] ?? "")), no_cache: qyYes(!H["cache-control"] && !H["expires"]), inline_css: p.css, inline_js: p.js, dom_n: p.tags.length, dom_deep: p.deep,
    font_n: rel("preload").filter((t) => t.attrs["as"] === "font").length, js_outside: outside.length, css_broken: known(css.filter((t) => broken(t.attrs["href"])).length), js_broken: known(js.filter((t) => broken(t.attrs["src"])).length) });
  const each = (l: (string | undefined)[], most: number): string[] => [...new Set(l.map((h) => (h && !/^(data|blob):/i.test(h) ? full(h) : null)).filter((x): x is string => !!x && /^https?:/.test(x)))].slice(0, most);
  const linked = new Map<string, [string, string, string]>(); for (const t of [...as].sort((a, b) => Number(!!a.zone) - Number(!!b.zone))) { const h = t.attrs["href"]!.trim(), a = /^(#|data:|blob:)/i.test(h) ? null : full(h); if (a && /^https?:/.test(a) && a.length <= 500 && !linked.has(a) && linked.size < 60) linked.set(a, [a, named(t).replace(/\s+/g, " ").trim().slice(0, 60), t.zone ?? ""]); }
  const away = [...new Set(as.map((t) => full(t.attrs["href"]!.trim())).filter((a): a is string => !!a && qySite(a) !== qySite(r.address)).map((a) => qySite(a)))].sort(); if (away.length <= 200) page.away = away;
  page.uses = { links: [...linked.values()], html: p.bytes, out: each(as.map((t) => t.attrs["href"]!.trim()).filter((h) => { const a = full(h); return !!a && qySite(a) !== qySite(r.address); }), 40), pic: each(im.map(src), 40), ...((x) => (x.length ? { share: x } : {}))(each([og("image")], 1)), js: each(js.map((t) => t.attrs["src"]), 20), css: each(css.map((t) => t.attrs["href"]), 10) };
  // safety
  const cookies = (H["set-cookie"] ?? "").split("\n").map((x) => x.trim()).filter((x) => /^[^=;\s]+=/.test(x)), sent = Date.parse(H["date"] ?? "");
  page.cookies = cookies.slice(0, QUERY_REG.cookies.most).flatMap((x): [string, number | null, number, number][] => { const has = (k: string): string | undefined => new RegExp(`;\\s*${k}\\s*=\\s*([^;]*)`, "i").exec(x)?.[1]?.trim(), age = has("max-age"), until = has("expires"), s = age !== undefined && /^-?\d+$/.test(age) ? Number(age) : until !== undefined && !Number.isNaN(sent) && !Number.isNaN(Date.parse(until)) ? (Date.parse(until) - sent) / 1000 : null; return s !== null && s <= 0 ? [] : [[x.slice(0, x.indexOf("=")).slice(0, QUERY_REG.cookies.name_letters), s === null ? null : Math.ceil(s / 86_400), Number(/;\s*secure\s*(;|$)/i.test(x)), Number(/;\s*httponly\s*(;|$)/i.test(x))]]; });
  const forms = all("form"), unsafeAct = (t: QyTag): boolean => { const a = full(t.attrs["action"] ?? ""); return !!a && a.startsWith("http:"); };
  Object.assign(f, { no_hsts: qyYes(secure && !H["strict-transport-security"]), no_csp: qyYes(!H["content-security-policy"]), no_nosniff: qyYes((H["x-content-type-options"] ?? "").toLowerCase() !== "nosniff"), no_frame_rule: qyYes(!H["x-frame-options"] && !/frame-ancestors/i.test(H["content-security-policy"] ?? "")), no_referrer: qyYes(!H["referrer-policy"] && !meta("referrer").length), no_permissions: qyYes(!H["permissions-policy"]),
    mixed: secure ? [...js.map((t) => t.attrs["src"]), ...css.map((t) => t.attrs["href"]), ...all("iframe").map((t) => t.attrs["src"])].filter((x) => x?.startsWith("http:")).length : 0, form_http: forms.filter(unsafeAct).length, password_http: qyYes(!secure && all("input").some((t) => t.attrs["type"] === "password")), server_version: qyYes(/\/\d/.test(`${H["server"] ?? ""} ${H["x-powered-by"] ?? ""}`)), cookie_unsafe: qyYes(cookies.some((x) => !/;\s*secure\s*(;|$)/i.test(x))), js_no_sri: outside.filter((t) => !t.attrs["integrity"]).length });
  // for everyone
  const fors = new Set(all("label").map((t) => t.attrs["for"]).filter(Boolean)), typed = p.tags.filter((t) => ["input", "select", "textarea"].includes(t.name) && !["hidden", "submit", "button", "reset", "image"].includes(t.attrs["type"] ?? "")), idN = new Map<string, number>();
  for (const t of p.tags) if (t.attrs["id"]) idN.set(t.attrs["id"], (idN.get(t.attrs["id"]) ?? 0) + 1);
  const vids = all("video");
  Object.assign(f, { input_no_label: typed.filter((t) => !(t.attrs["id"] && fors.has(t.attrs["id"])) && !t.attrs["aria-label"] && !t.attrs["aria-labelledby"] && !t.attrs["title"] && !t.labelled).length, button_empty: all("button").filter((t) => !named(t)).length, iframe_no_title: all("iframe").filter((t) => !t.attrs["title"]).length, table_no_head: all("table").filter((t) => !t.holds?.has("th") && t.attrs["role"] !== "presentation").length, dup_id: [...idN.values()].filter((n) => n > 1).length,
    tabindex_pos: p.tags.filter((t) => Number(t.attrs["tabindex"] ?? 0) > 0).length, video_no_track: vids.filter((t) => !t.holds?.has("track") && !("muted" in t.attrs)).length, autoplay: [...vids, ...all("audio")].filter((t) => "autoplay" in t.attrs && !("muted" in t.attrs)).length, main_n: all("main").length + p.tags.filter((t) => t.attrs["role"] === "main").length, nav_n: all("nav").length + p.tags.filter((t) => t.attrs["role"] === "navigation").length, moving_text: all("marquee").length + all("blink").length,
    role_bad: p.tags.filter((t) => t.attrs["role"] && !t.attrs["role"].split(/\s+/).some((x) => QY_ROLES.has(x))).length, hidden_focus: p.tags.filter((t) => t.attrs["aria-hidden"] === "true" && (["a", "button", "input", "select", "textarea"].includes(t.name)) && t.attrs["tabindex"] !== "-1" && !("disabled" in t.attrs)).length, input_no_autofill: typed.filter((t) => ["email", "tel"].includes(t.attrs["type"] ?? "") && !t.attrs["autocomplete"]).length });
  const STATE: Record<string, string> = { checkbox: "aria-checked", switch: "aria-checked", radio: "aria-checked", menuitemcheckbox: "aria-checked", menuitemradio: "aria-checked", combobox: "aria-expanded", slider: "aria-valuenow", scrollbar: "aria-valuenow", heading: "aria-level" }, there = new Set(p.tags.map((t) => t.attrs["id"]).filter(Boolean));
  f["role_half"] = p.tags.filter((t) => { const need = STATE[(t.attrs["role"] ?? "").trim().toLowerCase()]; return !!need && t.name !== "input" && !(need === "aria-level" && /^h[1-6]$/.test(t.name)) && !(need === "aria-expanded" && t.name === "select") && !(need in t.attrs); }).length;
  f["name_nowhere"] = p.tags.filter((t) => ["aria-labelledby", "aria-describedby", ...(t.name === "label" ? ["for"] : [])].some((a) => t.attrs[a]?.trim() && !t.attrs[a]!.trim().split(/\s+/).some((x) => there.has(x)))).length;
  if (/^(ar|he|fa|ur|ps|sd|ug|yi|ckb)\b/.test(page.lang)) f["no_direction"] = qyYes(![...all("html"), ...all("body")].some((t) => /^(rtl|auto)$/i.test(t.attrs["dir"] ?? "")));
  // page data
  const things: Obj[] = []; let ldBroken = 0; for (const d of p.data) { try { qyThings(JSON.parse(d), things); } catch { ldBroken++; } }
  const kinds = (o: Obj): string[] => (Array.isArray(o["@type"]) ? o["@type"] : [o["@type"]]).filter((x): x is string => typeof x === "string"), vals = (k: string): unknown[] => things.map((o) => o[k]).filter((x) => x !== undefined && x !== null);
  for (const o of things) for (const k of kinds(o)) { const need = (QUERY_REG.page_data as Record<string, Record<string, string>>)[k]; if (need) page.data.push({ type: k, missing: Object.keys(need).filter((x) => o[x] === undefined || o[x] === null || o[x] === "") }); }
  page.goods = qcGoods(things, r.address);
  const prices = vals("price").map(String), shown = p.text.replace(/[^\d.,]+/g, " ").split(" ").map((x) => x.replace(/[.,]+$/, "").replace(/,(?=\d{3}(\D|$))/g, "")), article = things.some((o) => kinds(o).some((k) => /Article$|^BlogPosting$/.test(k))) || all("article").length > 0;
  const whole = (a: string): string => a.replace(/\.0+$/, ""), seen = new Set(shown.map(whole));
  f["ld_coded"] = things.reduce((n, o) => n + Object.values(o).flat().filter((x) => typeof x === "string" && /&(amp|quot|apos|lt|gt|nbsp|#\d{1,6}|#x[\da-f]{1,6});/i.test(x)).length, 0);
  Object.assign(f, { ld_n: p.data.length + p.tags.filter((t) => "itemscope" in t.attrs).length, ld_broken: ldBroken, ld_no_type: p.data.length - ldBroken > 0 && !things.some((o) => kinds(o).length) ? 1 : 0, ld_price_bad: prices.filter((x) => !/^\d+(\.\d+)?$/.test(x)).length, ld_price_differs: qyYes(prices.some((x) => /^\d+(\.\d+)?$/.test(x)) && !prices.some((x) => seen.has(whole(x)))),
    ld_date_bad: ["datePublished", "dateModified", "uploadDate", "startDate", "endDate", "datePosted", "validThrough"].flatMap(vals).filter((x) => !qyDay(String(x))).length, ld_rating_bad: things.filter((o) => o["ratingValue"] !== undefined && !(Number(o["ratingValue"]) >= Number(o["worstRating"] ?? 1) && Number(o["ratingValue"]) <= Number(o["bestRating"] ?? 5))).length, ld_url_rel: [...vals("url"), ...vals("logo"), ...vals("thumbnailUrl")].filter((x) => typeof x === "string" && !/^https?:\/\//i.test(x)).length,
    ld_currency_bad: vals("priceCurrency").filter((x) => !qyMoney(String(x))).length, ld_avail_bad: vals("availability").filter((x) => !QY_STOCK.has(String(x).split("/").pop()!)).length, ld_twice: qyYes(things.filter((o) => kinds(o).includes("Product") && o["offers"]).length > 1 && !things.some((o) => kinds(o).includes("ItemList"))), video_no_data: qyYes(vids.length > 0 && !things.some((o) => kinds(o).includes("VideoObject"))) });
  if (article) Object.assign(f, { no_author: qyYes(!vals("author").length && !meta("author").length && !rel("author").length), no_date: qyYes(!vals("datePublished").length && !all("time").length), no_sources: qyYes(W > 800 && outN === own.size) });
  // what only scripts bring
  if (r.rendered !== undefined) {
    const q = qyParts(r.rendered), after = q.words.length, t2 = q.tags.find((t) => t.name === "title")?.text ?? "", can = (x: QyParts): string => x.tags.find((t) => t.name === "link" && (t.attrs["rel"] ?? "") === "canonical")?.attrs["href"] ?? "", no = (x: QyParts): boolean => x.tags.some((t) => t.name === "meta" && (t.attrs["name"] ?? "") === "robots" && /noindex/i.test(t.attrs["content"] ?? "")), links = (x: QyParts): Set<string> => new Set(x.tags.filter((t) => t.name === "a" && t.attrs["href"]).map((t) => t.attrs["href"]!)), before = links(p);
    Object.assign(f, { js_words_pct: after > W ? Math.floor(((after - W) * 100) / after) : 0, js_links_only: [...links(q)].filter((x) => !before.has(x)).length, js_title: qyYes(t2 !== title), js_canon: qyYes(can(q) !== can(p)), js_noindex: qyYes(no(q) && !no(p)), js_h1: qyYes(!h1.length && q.tags.some((t) => t.name === "h1")), js_data: qyYes(q.data.length > p.data.length) });
  }
  return page;
}

// ---- the whole website
/** Pages that belong together in other languages, also through a third page: every link one of them owes another and does not have. */
export function qyReturns(pages: QyPage[]): { from: string; to: string }[] {
  const by = new Map(pages.map((p) => [qyAddress(p.address)!, p])), up = new Map<string, string>(), out: { from: string; to: string }[] = [], sets = new Map<string, string[]>();
  const top = (a: string): string => { let x = a; while (up.get(x) !== undefined && up.get(x) !== x) x = up.get(x)!; let y = a; while (y !== x) { const z = up.get(y)!; up.set(y, x); y = z; } return x; };
  for (const [a, p] of by) for (const h of p.hl) if (h.address !== a && by.has(h.address)) { const x = top(a), y = top(h.address); up.set(x, x); up.set(y, x); }
  for (const a of by.keys()) if (up.has(a)) { const t = top(a), l = sets.get(t); if (l) l.push(a); else sets.set(t, [a]); }
  for (const l of sets.values()) for (const a of l) { const has = new Set(by.get(a)!.hl.map((h) => h.address)); for (const b of l) if (b !== a && !has.has(b)) out.push({ from: a, to: b }); }
  return out;
}
/** Own pages that say nearly the same, together. Not a page that already names another as its main one, a hidden one, or two that name each
 *  other as the same page for other readers. */
export function qyTwins(pages: Pick<QyPage, "address" | "status" | "hops" | "hidden" | "main" | "mark" | "hl">[]): string[][] {
  const l = pages.filter((p) => p.mark && p.status === 200 && !p.hops && !p.hidden && (!p.main || p.main === qyAddress(p.address))), said = new Map(l.map((p) => [p, new Set(p.hl.map((h) => h.address))]));
  const near = new Map<string, typeof l>(), parts = (p: { mark: string }): string[] => [0, 1, 2, 3].map((n) => `${n}${p.mark.slice(n * 16, n * 16 + 16)}`), told = (a: (typeof l)[number], b: (typeof l)[number]): boolean => said.get(a)!.has(qyAddress(b.address)!) || said.get(b)!.has(qyAddress(a.address)!);
  for (const p of l) for (const k of parts(p)) { if (!near.has(k)) near.set(k, []); near.get(k)!.push(p); }
  // each page is held beside the first one of its group, never beside the last: pages that differ a little more each time do not all become one
  const done = new Set<(typeof l)[number]>(), out: string[][] = [];
  for (const p of l) { if (done.has(p)) continue; done.add(p); const g = [p.address]; for (const k of parts(p)) for (const x of near.get(k)!) if (!done.has(x) && qyApart(p.mark, x.mark) <= 3 && !told(p, x)) { done.add(x); g.push(x.address); } if (g.length > 1) out.push(g); }
  return out;
}
export interface QySiteFacts { robots_status: number; robots_text: string; list_status: number; list: { address: string; changed: string | null }[] | null; two_hosts?: boolean; http_open?: boolean; unknown_status?: number; llms_status?: number; cert_days?: number; old_tls?: boolean; /** Pages our robot may not read, and how many addresses the longest page list holds. */ closed?: string[]; list_n?: number; now: number }
export function qyWhole(pages: QyPage[], s: QySiteFacts, front: string): QyFacts {
  const by = new Map(pages.map((p) => [qyAddress(p.address)!, p])), inN = new Map<string, number>(), group = (k: (p: QyPage) => string): Map<string, number> => { const m = new Map<string, number>(); for (const p of pages) if (p.status < 400 && !p.hidden && k(p)) m.set(k(p), (m.get(k(p)) ?? 0) + 1); return m; };
  const T = group((p) => p.title), D = group((p) => p.desc), H = group((p) => p.h1), X = group((p) => (p.words.length ? p.words.join(" ").toLowerCase() : "")), listed = s.list ? new Set(s.list.map((x) => qyAddress(x.address) ?? x.address)) : null, r = qyRobots(s.robots_text, "Googlebot");
  const inOpen = new Set<string>(); for (const p of pages) for (const l of p.own) if (l !== qyAddress(p.address)) { inN.set(l, (inN.get(l) ?? 0) + 1); if (!p.hidden) inOpen.add(l); }
  const depth = new Map<string, number>(), first = qyAddress(front)!; let row = [first]; depth.set(first, 0);
  while (row.length) { const more: string[] = []; for (const a of row) for (const l of by.get(a)?.own ?? []) if (!depth.has(l) && by.has(l)) { depth.set(l, depth.get(a)! + 1); more.push(l); } row = more; }
  // nearly the same: only pages that share one of four parts of their pattern are compared
  const near = new Map<string, QyPage[]>(); for (const p of pages) if (p.mark) for (let i = 0; i < 4; i++) { const k = `${i}${p.mark.slice(i * 16, i * 16 + 16)}`; if (!near.has(k)) near.set(k, []); near.get(k)!.push(p); }
  const almost = new Set<QyPage>(); for (const g of near.values()) if (g.length > 1 && g.length < 500) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (qyApart(g[i]!.mark, g[j]!.mark) <= 3 && g[i]!.words.join(" ") !== g[j]!.words.join(" ")) { almost.add(g[i]!); almost.add(g[j]!); }
  for (const p of pages) {
    const a = qyAddress(p.address)!, f = p.facts, good = p.status < 400 && p.status > 0;
    if (good && a !== first) { f["links_in"] = inN.get(a) ?? 0; f["in_hidden_only"] = qyYes(inN.has(a) && !inOpen.has(a) && !p.hidden); if (depth.has(a)) f["depth"] = depth.get(a)!; }
    if (listed) { const on = listed.has(a); Object.assign(f, { not_in_sitemap: qyYes(good && !p.hidden && !on && p.hops === 0 && (!p.main || p.main === a)), sitemap_noindex: qyYes(on && p.hidden), sitemap_blocked: qyYes(on && !qyAllowed(r, a)), sitemap_broken: qyYes(on && !good), sitemap_redirect: qyYes(on && p.hops > 0), sitemap_not_main: qyYes(on && !!p.main && p.main !== a) }); }
    if (!good) continue;
    Object.assign(f, { title_dup: qyYes((T.get(p.title) ?? 0) > 1), desc_dup: qyYes((D.get(p.desc) ?? 0) > 1), h1_dup: qyYes((H.get(p.h1) ?? 0) > 1), dup_exact: qyYes(!!p.words.length && (X.get(p.words.join(" ").toLowerCase()) ?? 0) > 1), dup_near: qyYes(almost.has(p)) });
    if (f["link_broken"] === undefined && p.own.length) { const led = p.own.map((x) => by.get(x)).filter((x): x is QyPage => !!x && x !== p); f["link_broken"] = led.filter((x) => x.status === 0 || x.status >= 400).length; f["link_moved"] = led.filter((x) => x.hops > 0 && x.status > 0 && x.status < 400).length; }
    const m = p.main ? by.get(p.main) : undefined;
    if (m && p.main !== a) Object.assign(f, { canon_broken: qyYes(m.status === 0 || m.status >= 400), canon_redirect: qyYes(m.hops > 0), canon_noindex: qyYes(m.hidden), canon_chain: qyYes(!!m.main && m.main !== p.main) });
    if (p.hl.length) { const them = p.hl.filter((x) => x.address !== a).map((x) => by.get(x.address)).filter((x): x is QyPage => !!x); Object.assign(f, { hl_broken: them.filter((x) => x.status === 0 || x.status >= 400).length, hl_moved: them.filter((x) => x.hops > 0).length, hl_noindex: them.filter((x) => x.hidden).length, hl_not_main: them.filter((x) => !!x.main && x.main !== qyAddress(x.address)).length }); }
  }
  for (const p of pages) if (p.hl.length) p.facts["hl_no_return"] = 0; for (const x of qyReturns(pages)) { const f = by.get(x.from)!.facts; f["hl_no_return"] = (f["hl_no_return"] ?? 0) + 1; }
  const at = (w: RegExp): boolean => pages.some((p) => p.status < 400 && w.test(`${new URL(p.address).pathname} ${p.title}`)), today = new Date(s.now * 1000).toISOString().slice(0, 10);
  const f: QyFacts = { site_no_robots: qyYes(s.robots_status >= 400 && s.robots_status < 500), site_robots_5xx: qyYes(s.robots_status >= 500), site_all_blocked: qyYes(s.robots_status < 300 && !qyAllowed(qyRobots(s.robots_text, "Googlebot"), front)), site_no_sitemap: qyYes(s.list_status >= 400), site_sitemap_bad: qyYes(s.list_status < 400 && s.list === null), site_robots_no_sitemap: qyYes(s.robots_status < 300 && !r.lists.length), site_robots_lines: s.robots_status < 300 ? qyRobotsStrange(s.robots_text).length : 0, site_robots_list_short: s.robots_status < 300 ? r.lists.filter((x) => !!x && !/^https?:\/\//i.test(x)).length : 0, site_robots_delay: qyRobots(s.robots_text, "Googlebot").delay_s,
    site_no_contact: qyYes(!at(/contact/i)), site_no_privacy: qyYes(!at(/privacy/i)), site_no_about: qyYes(!at(/about/i)) };
  if (s.list) Object.assign(f, { site_sitemap_big: s.list_n ?? s.list.length, site_sitemap_future: s.list.filter((x) => (x.changed ?? "").slice(0, 10) > today).length, site_sitemap_undated: qyYes(s.list.length > 0 && s.list.every((x) => !x.changed)) });
  if (s.two_hosts !== undefined) f["site_two_hosts"] = qyYes(s.two_hosts); if (s.http_open !== undefined) f["site_http_open"] = qyYes(s.http_open); if (s.unknown_status !== undefined) f["site_soft_404"] = qyYes(s.unknown_status === 200);
  if (s.llms_status !== undefined) f["site_no_llms"] = qyYes(s.llms_status !== 200); if (s.cert_days !== undefined) f["site_cert_days"] = s.cert_days; if (s.old_tls !== undefined) f["site_old_tls"] = qyYes(s.old_tls);
  if (s.robots_status < 300) for (const b of QUERY_REG.answers_robots) f[["ai_", b].join("")] = qyYes(!qyAllowed(qyRobots(s.robots_text, b), front));
  return f;
}

const QC_FRAME = new Set(["main", "article", "section", "aside", "header", "footer", "nav", "div", "form", "ul", "ol", "table", "figure", "dl"]);
/** How a page is built: the boxes of its frame with their class names, each once and without numbers, which often change from page to page. */
export function qyShape(tags: readonly QyTag[]): string[] {
  const A = QUERY_REG.alike_build, out = new Set<string>(); for (const t of tags) { if (!QC_FRAME.has(t.name)) continue; const c = (t.attrs["class"] ?? "").split(/\s+/).map((x) => x.replace(/[-_]*\d[\w-]*/g, "")).filter((x) => x.length > 1).sort()[0] ?? ""; out.add([t.name, c].join(c ? "." : "").slice(0, A.letters)); if (out.size >= A.parts_most) break; }
  return [...out].sort(); }
// ---- asking the checks
const qyHit = (op: string, v: number, want: number | readonly number[]): boolean => op === "eq" ? v === want : op === "gt" ? v > (want as number) : op === "lt" ? v < (want as number) : op === "in" ? (want as readonly number[]).includes(v) : v >= (want as readonly number[])[0]! && v <= (want as readonly number[])[1]!;
export function qyCheck(facts: QyFacts, page: string, data: QyPage["data"] = [], limits: Record<string, number> = {}): { findings: QyFinding[]; asked: number; not_asked: number } {
  const out: QyFinding[] = []; let asked = 0, not = 0;
  for (const c of QUERY_REG.checks) {
    const v = facts[c.fact]; if (v === undefined) { not++; continue; } asked++;
    const own = limits[c.id], want = own === undefined ? c.value : Object.hasOwn(QUERY_REG.scope.limits_kb, c.id) ? own * 1_000 : c.op === "between" ? [1, own - 1] : own;   // a business's own length: longer than this, or shorter than this
    if (qyHit(c.op, v, want as number | readonly number[])) out.push({ id: c.id, group: c.group, level: c.level, page, count: c.op === "gt" && c.value === 0 ? v : 1 });
  }
  for (const d of data) { const need = (QUERY_REG.page_data as Record<string, Record<string, QyLevel>>)[d.type]!; asked += Object.keys(need).length; for (const m of d.missing) out.push({ id: ["data_", d.type, "_", m].join(""), group: "page_data", level: need[m]!, page, count: 1, type: d.type, part: m }); }
  for (const b of QUERY_REG.answers_robots) { const v = facts[["ai_", b].join("")]; if (v === undefined) continue; asked++; if (v) out.push({ id: ["reader_", b].join(""), group: "assistants", level: b === "Googlebot" || b === "Bingbot" ? "high" : "low", page, count: 1, part: b }); }
  return { findings: out, asked, not_asked: not };
}
export const qyChecksTotal = (): number => QUERY_REG.checks.length + Object.values(QUERY_REG.page_data).reduce((s, v) => s + Object.keys(v).length, 0) + QUERY_REG.answers_robots.length;
/** What to fix first: the level, then how many visits the page brings, then how often it happens. */
export function qyFirst(fs: QyFinding[], visits: (page: string) => number): QyFinding[] {
  const w = { high: 9, medium: 3, low: 1 } as const, worth = (x: QyFinding): number => w[x.level] * (1 + visits(x.page));
  return [...fs].sort((a, b) => worth(b) - worth(a) || b.count - a.count || (a.id < b.id ? -1 : 1));
}
/** A website's health from 0 to 100: the share of asked checks that passed, high ones weighing most. */
export const qyWeighed = (l: readonly QyFinding[]): number => l.reduce((t, x) => t + ({ high: 5, medium: 2, low: 1 } as const)[x.level], 0);
export function qyHealth(pages: { findings: QyFinding[]; asked: number }[]): number | null {
  const asked = pages.reduce((s, p) => s + p.asked, 0); if (!asked) return null;
  const lost = pages.reduce((s, p) => s + qyWeighed(p.findings), 0);
  return Math.max(0, Math.floor(((asked - Math.min(asked, lost)) * 100) / asked));
}
