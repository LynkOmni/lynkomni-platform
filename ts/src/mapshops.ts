/** Shops and services on the map (MAP 21): only businesses that put themselves there, found by a name or by what they offer, also misspelt,
 *  the nearest first and open ones before closed ones. Opening hours are told by the clock of the place, and unknown hours say so. Stars show only from
 *  enough reviews of people who bought or visited, never one opinion as if it were many. Nobody can pay for a higher place.
 *  Rules: catalog/map.v1.json shops. Words: web/map (mp_bz_). */
import { MAP_REG } from "./map.generated.js";
import { mpDiffer } from "./maplive.js";
import type { MpHours } from "./maplive.js";
import { mpFold } from "./mapgeo.js";
import type { MrvRead } from "./mapreviews.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

/** offers: the business's own words for what it sells or does. stars_sum: all stars given, whole numbers. */
export interface MbShop { id: string; name: string; at: LocPlace; offers: readonly string[]; hours: readonly MpHours[] | null; reviews?: number; stars_sum?: number; ended?: boolean; /** How many gave 1, 2, 3, 4 and 5 stars. */ dist?: readonly number[]; phone?: string; site?: string; /** Pictures the business showed, checked by LynkOmni. */ photos?: readonly string[]; items?: readonly { name: string; minor: number; currency: string }[]; books?: boolean; has?: readonly (typeof MAP_REG.card.has)[number][]; /** This person bought or visited here; the business is this person's own. */ bought?: boolean; mine?: boolean; /** Closed from one day to another, both included, in the place's own days. */ off?: { from: string; to: string }; /** What people wrote, for reading on the card. */ told?: readonly MrvRead[] }
/** until or opens: a moment; both are null when the hours are not known or it never changes in the coming week. */
export interface MbOpen { open: boolean | null; until: number | null; opens: number | null }
export interface MbFound { shop: MbShop; m: number; now: MbOpen; stars: number | null }
const MB = MAP_REG.shops, WEEK = 10_080;

export function mbOpen(h: readonly MpHours[] | null, t: number, offset_min: number): MbOpen {
  if (!h) return { open: null, until: null, opens: null };
  const local = Math.floor(t / 60) + offset_min, at = (new Date(local * 60_000).getUTCDay() * 1440 + (((local % 1440) + 1440) % 1440)), spans = h.flatMap((x) => [-1, 0, 1].map((w): [number, number] => [x.day * 1440 + x.open + w * WEEK, x.day * 1440 + x.close + w * WEEK])).sort((a, b) => a[0] - b[0]);
  let end: number | null = null; for (const [a, b] of spans) if (a <= (end ?? at) && b > (end ?? at) && (end !== null || a <= at)) end = b;      // a break of no length at midnight is no break
  const moment = (m: number): number => (Math.floor(t / 60) + (m - at)) * 60;
  if (end !== null) return { open: true, until: end - at >= WEEK ? null : moment(end), opens: null };
  const next = spans.find(([a]) => a > at); return { open: false, until: null, opens: next && next[0] - at < WEEK ? moment(next[0]) : null };
}
/** Open now or not, with the days the business said it is closed. */
export function mbNow(s: Pick<MbShop, "hours" | "off">, t: number, offset_min: number): MbOpen {
  const F = s.off, day = new Date((t + offset_min * 60) * 1000).toISOString().slice(0, 10); if (!F || day < F.from || day > F.to) return mbOpen(s.hours, t, offset_min);
  const back = Date.parse(`${F.to}T00:00:00Z`) / 1000 + 86_400 - offset_min * 60, r = mbOpen(s.hours, back, offset_min); return { open: false, until: null, opens: r.open ? back : r.opens };
}
/** The nearest parking around a place a person drives to: businesses that say they have it. Nothing is said about free room. */
export function mbPark(at: LocPlace, shops: readonly Pick<MbShop, "id" | "name" | "at" | "has" | "ended">[]): { id: string; name: string; m: number }[] {
  return shops.filter((s) => !s.ended && s.has?.includes("parking")).map((s) => ({ id: s.id, name: s.name, m: Math.round(locDistanceM(s.at, at)) })).filter((x) => x.m <= MAP_REG.card.park_within_m).sort((a, b) => a.m - b.m).slice(0, 3);
}
/** Whether it is open when the person arrives: shut then, shut soon after (how many seconds are left), or nothing to say. */
export function mbThere(s: Pick<MbShop, "hours" | "off">, arrive: number, offset_min: number): { opens: number | null } | { left_s: number } | null {
  const n = mbNow(s, arrive, offset_min); return n.open === false ? { opens: n.opens } : n.open && n.until !== null && n.until - arrive < MAP_REG.card.soon_shut_s ? { left_s: n.until - arrive } : null;
}
/** Tenths of a star, or null from too few reviews. */
export const mbStars = (x: Pick<MbShop, "reviews" | "stars_sum">): number | null => ((x.reviews ?? 0) >= MB.stars_from ? Math.round(((x.stars_sum ?? 0) * 10) / x.reviews!) : null);
const mbLike = (q: string, words: readonly string[]): boolean => q.split(" ").filter(Boolean).every((a) => words.some((w) => w.startsWith(a) || (a.length > 3 && mpDiffer(a, w.slice(0, Math.max(a.length, w.length)), a.length > 7 ? 2 : 1) <= (a.length > 7 ? 2 : 1))));
export function mbFind(shops: readonly MbShop[], near: LocPlace, o: { text?: string; open?: boolean; /** The least tenths of a star. */ stars?: number; at: number; offset: (p: LocPlace) => number }): MbFound[] {
  const q = mpFold(o.text ?? ""), out: MbFound[] = [];
  for (const s of shops) {
    if (s.ended) continue; const m = Math.round(locDistanceM(s.at, near)); if (m > MB.within_m) continue;
    if (q && !mbLike(q, [s.name, ...s.offers].flatMap((x) => mpFold(x).split(" ")))) continue;
    const now = mbNow(s, o.at, o.offset(s.at)); if ((o.open && now.open !== true) || (o.stars && (mbStars(s) ?? 0) < o.stars)) continue; out.push({ shop: s, m, now, stars: mbStars(s) });
  }
  const rank = (x: MbFound): number => (x.now.open ? 0 : x.now.open === null ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b) || a.m - b.m || (a.shop.id < b.shop.id ? -1 : 1)).slice(0, MB.most);
}

/** "Where can I get bread near Karen?": the businesses whose name or one of whose offers is in the question, found the same way and in the same order. */
export function mbAsked(question: string, shops: readonly MbShop[], near: LocPlace, o: { at: number; offset: (p: LocPlace) => number }): MbFound[] {
  const q = mpFold(question), said = q.split(" ").filter((w) => w.length > 2);
  const has = (x: string): boolean => { const f = mpFold(x); return f.length > 1 && (/[a-z0-9]/.test(f) ? f.split(" ").every((w) => said.some((a) => a === w || (w.length > 3 && a.length > 3 && (mbLike(w, [a]) || mbLike(a, [w]))))) : q.includes(f)); };
  return mbFind(shops.filter((s) => has(s.name) || s.offers.some(has)), near, o);
}
