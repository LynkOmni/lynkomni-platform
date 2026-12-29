/** More of LynkQuery that works on figures already on the device: words in a business's own reviews, the calendar of its words, what rivals
 *  write about, what a link is worth in plain words, a page of true facts, ads that teach the next forecast, and clicks paid for nothing. */
import { QUERY_REG } from "./query.generated.js";
import { qyError, qyNorm, qyRound, qySeason } from "./querywords.js";
import { qhPlain } from "./queryhard.js";
import type { QyHist } from "./queryhist.js";

export interface QyTheme { word: string; reviews: number; good: number; bad: number }
/** What several reviews say: words the business follows, its good and bad words, and phrases of two or three words. A review counts once for
 *  a theme. Null under the smallest group. What looks like a person's contact is never a theme. */
export function qyThemes(reviews: readonly string[], own: readonly string[], good: readonly string[], bad: readonly string[]): QyTheme[] | null {
  const l = reviews.map((r) => ` ${qhPlain(r).trim()} `).filter((r) => r.trim()), R = QUERY_REG.more; if (l.length < QUERY_REG.privacy.min_group) return null;
  const has = (r: string, w: string): boolean => { const p = qhPlain(w).trim(); return p !== "" && r.includes(/[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3005-\u30ff\u3400-\u9fff]/.test(p) ? p : ` ${p} `); }, by = new Map<string, Set<number>>(), add = (w: string, i: number): void => { (by.get(w) ?? by.set(w, new Set()).get(w)!).add(i); };
  l.forEach((r, i) => { for (const w of [...own, ...good, ...bad]) if (has(r, w)) add(qhPlain(w).trim(), i); const t = r.trim().split(" "); for (let n = 2; n <= 3; n++) for (let j = 0; j + n <= t.length; j++) { const p = t.slice(j, j + n); if (p.every((x) => [...x].length > 1 && !/\d{4}/.test(x))) add(p.join(" "), i); } });
  const named = new Set([...own, ...good, ...bad].map((w) => qhPlain(w).trim())), some = (s: Set<number>, words: readonly string[]): number => [...s].filter((i) => words.some((w) => has(l[i]!, w))).length;
  const rows = [...by].filter(([w, s]) => s.size >= (named.has(w) ? 1 : R.theme_least)), out = rows.filter(([w, s]) => named.has(w) || !rows.some(([x, y]) => x !== w && ` ${x} `.includes(` ${w} `) && y.size === s.size));
  return out.map(([word, s]) => ({ word, reviews: s.size, good: some(s, good), bad: some(s, bad) })).sort((a, b) => b.reviews - a.reviews || (a.word < b.word ? -1 : 1)).slice(0, R.themes_most);
}

export interface QyCalRow { word: string; peaks: number[]; prepare: number[]; wait: number }
/** Every word with a season, the one to prepare soonest first. One tool and one country by itself, never mixed. */
export function qyCalendar(l: readonly QyHist[], words: readonly string[], month: number): QyCalRow[] {
  const want = new Set(words.map(qyNorm)), by = new Map<string, Map<string, number>>(); for (const h of l) if (h.kind === "searches") for (const r of h.rows) if (want.has(r.word)) { const k = `${r.word}\n${h.tool}\n${r.country}`; (by.get(k) ?? by.set(k, new Map()).get(k)!).set(r.day.slice(0, 7), r.value); }
  const out = new Map<string, QyCalRow>(); for (const [k, m] of by) { const word = k.split("\n")[0]!; if (out.has(word)) continue; const s = qySeason([...m].map(([x, n]) => ({ month: x, n }))); if (s.state === "season") out.set(word, { word, peaks: s.peaks, prepare: s.prepare, wait: Math.min(...s.prepare.map((p) => (p - month + 12) % 12)) }); }
  return [...out.values()].sort((a, b) => a.wait - b.wait || (a.word < b.word ? -1 : 1));
}

export interface QyIdea { word: string; month: string; why: "season" | "rising" | "missing"; /** For a season: the best months. */ peaks: number[] }
/** Words worth a page next, only from the business's own followed words: a season to prepare for within the next months, a word that rises now, then words searched most for which the own website is not found. Nothing already planned. */
export function qyNextPages(cal: readonly QyCalRow[], rising: readonly string[], words: readonly { word: string; now: number; searches: number }[], planned: readonly string[], today: string, most: number): QyIdea[] {
  const had = new Set(planned.map(qyNorm)), out: QyIdea[] = [], at = (n: number): string => { const d = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 7); }, add = (word: string, n: number, why: QyIdea["why"], peaks: number[] = []): void => { if (out.length < most && !had.has(word)) { had.add(word); out.push({ word, month: at(n), why, peaks }); } };
  for (const w of rising) add(w, 0, "rising"); for (const c of cal) if (c.wait <= 2) add(c.word, c.wait, "season", c.peaks);
  for (const w of [...words].filter((x) => !x.now && x.searches > 0).sort((a, b) => b.searches - a.searches || (a.word < b.word ? -1 : 1))) add(w.word, 0, "missing"); return out;
}

export type QyCover = "well" | "thin" | "none" | "no_data";
/** How each website covers each word, only from pages that were read: in a title or heading of a full page, only in passing, or not at all. */
export function qyTopicMap(words: readonly string[], sites: readonly { name: string; pages: readonly { title: string; heads: readonly string[]; words: number }[] }[]): { word: string; cover: { name: string; how: QyCover }[] }[] {
  const S = sites.map((s) => ({ name: s.name, pages: s.pages.map((p) => ({ n: p.words, t: [p.title, ...p.heads].map((x) => ` ${qhPlain(x).trim()} `) })) }));
  return words.map((word) => { const w = qhPlain(word).trim().split(" "); return { word, cover: S.map((s) => { if (!s.pages.length) return { name: s.name, how: "no_data" as const }; const hit = s.pages.filter((p) => p.t.some((x) => w.every((y) => x.includes(` ${y} `)))); return { name: s.name, how: hit.some((p) => p.n >= QUERY_REG.more.full_page_words) ? "well" as const : hit.length ? "thin" as const : "none" as const }; }) }; });
}
/** On the free list of popular websites a smaller step is better. Null when it is about the same or not on the list. */
export const qyBandMove = (b: { band: number | null; before: number | null } | null): "new" | "up" | "down" | null => (!b || b.band === b.before ? null : b.band === null ? "down" : b.before === null ? "new" : b.band < b.before ? "up" : "down");

/** What a linking website is worth, from what is really known. Harm is never said here: that needs several signs and a person. */
export const qyLinkWords = (x: { popular: boolean; topic: boolean; counts: boolean }): "helps" | "little" | "nothing" => (!x.counts ? "nothing" : x.popular || x.topic ? "helps" : "little");

/** A page with the business's own true facts, ready to put on its website. Every text is made safe for a page. */
export function qyFactsPage(name: string, address: string, lang: string, facts: readonly { name: string; value: string }[]): string {
  const e = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), data = JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name, url: address }).replace(/</g, "\\u003c");
  return `<!doctype html>\n<html lang="${e(lang)}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${e(name)}</title>\n<${"script"} type="application/ld+json">${data}</${"script"}>\n</head>\n<body>\n<main>\n<h1>${e(name)}</h1>\n<dl>\n${facts.map((f) => `<dt>${e(f.name)}</dt>\n<dd>${e(f.value)}</dd>`).join("\n")}\n</dl>\n</main>\n</body>\n</html>\n`;
}

export type QyDataKind = "business" | "product" | "event";
/** What a person typed for a piece of page data. Times are 24 hours (08:30), days 2026-12-31, a price is a plain number. */
export interface QyDataIn { kind: QyDataKind; name: string; about: string; picture: string; street: string; town: string; country: string; days: "all" | "week" | "six"; opens: string; closes: string; price: string; money: string; stock: "in" | "out"; begins: string; place: string }
const QM_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], QM_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** The page data (schema.org) for a business, a product or an event, only from what was typed; what is left empty is left out and never guessed. bad: the box that cannot be used. */
export function qyPageData(x: QyDataIn, address: string, phone: string | null): { ok: true; code: string } | { ok: false; bad: "name" | "time" | "price" | "money" | "begins" | "picture" | "place" } {
  const v = (s: string): string => s.normalize("NFC").replace(/\s+/gu, " ").trim(), bad = (b: "name" | "time" | "price" | "money" | "begins" | "picture" | "place") => ({ ok: false as const, bad: b }), name = v(x.name), typed = v(x.picture), pic = typed && !typed.includes("://") ? `https://${typed}` : typed, tidy = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, y]) => y !== "" && y !== null && y !== undefined)) as T;
  if (!name) return bad("name"); if (pic) { let ok = false; try { const u = new URL(pic); ok = u.protocol === "https:" && u.hostname.includes("."); } catch { /* no address */ } if (!ok) return bad("picture"); }
  const street = v(x.street), town = v(x.town), where = street || town ? tidy({ "@type": "PostalAddress", streetAddress: street, addressLocality: town, addressCountry: x.country }) : null, first = { "@context": "https://schema.org" }; let data: object;
  if (x.kind === "business") {
    const a = v(x.opens), b = v(x.closes); if ((a || b) && (!QM_TIME.test(a) || !QM_TIME.test(b) || a === b)) return bad("time");
    data = { ...first, "@type": "LocalBusiness", ...tidy({ name, description: v(x.about), url: address, telephone: phone, image: pic, address: where, openingHoursSpecification: a ? { "@type": "OpeningHoursSpecification", dayOfWeek: QM_DAYS.slice(0, x.days === "all" ? 7 : x.days === "six" ? 6 : 5), opens: a, closes: b } : null }) };
  } else if (x.kind === "product") {
    const p = v(x.price).replace(/^(\d+),(\d{1,2})$/, "$1.$2"), m = v(x.money).toUpperCase(); if (!/^\d{1,12}(\.\d{1,3})?$/.test(p) || !/[1-9]/.test(p)) return bad("price"); if (!/^[A-Z]{3}$/.test(m)) return bad("money");
    data = { ...first, "@type": "Product", ...tidy({ name, description: v(x.about), image: pic }), offers: { "@type": "Offer", price: p, priceCurrency: m, availability: `https://schema.org/${x.stock === "in" ? "InStock" : "OutOfStock"}` } };
  } else {
    const at = v(x.begins).replace(" ", "T"), d = at.slice(0, 10), day = new Date(`${d}T00:00:00Z`); if (!/^\d{4}-\d\d-\d\d(T|$)/.test(at) || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== d || (at.length > 10 && !QM_TIME.test(at.slice(11)))) return bad("begins");
    const place = v(x.place); if (!place) return bad("place"); data = { ...first, "@type": "Event", ...tidy({ name, description: v(x.about), image: pic }), startDate: at, location: tidy({ "@type": "Place", name: place, address: where }) };
  }
  return { ok: true, code: `<${"script"} type="application/ld+json">\n${JSON.stringify(data, null, 1).replace(/</g, "\\u003c")}\n</${"script"}>` };
}

export interface QyAdResult { clicks: number; cost: number; orders: number; /** What LynkQuery had expected; null when nobody noted it. */ expected: number | null; day: string }
/** What finished ads really did. Null until enough clicks are known. Money is whole minor units. */
export function qyLearn(l: readonly QyAdResult[], budget: number | null): { price: number; buyers_bp: number; next: { clicks: number; orders: number } | null; error_bp: number | null } | null {
  const clicks = l.reduce((n, x) => n + x.clicks, 0), cost = l.reduce((n, x) => n + x.cost, 0), orders = l.reduce((n, x) => n + x.orders, 0); if (clicks < QUERY_REG.more.learn_clicks) return null;
  const e = qyError(l.filter((x) => x.expected !== null).map((x) => ({ said: x.expected!, real: x.clicks }))), got = budget === null || !cost ? null : Math.floor((budget * clicks) / cost);
  return { price: qyRound(cost, clicks), buyers_bp: qyRound(orders * 10_000, clicks), next: got === null ? null : { clicks: got, orders: Math.floor((got * orders) / clicks) }, error_bp: e && e.n >= QUERY_REG.more.learn_least ? e.middle_bp : null };
}
/** Words where the own page already stands first and a click would still be paid for. Places are in tenths. */
export const qyFree = <T extends { now: number; price: number }>(l: readonly T[]): T[] => l.filter((x) => x.now > 0 && x.now <= QUERY_REG.more.first_x10 && x.price > 0).sort((a, b) => b.price - a.price);
