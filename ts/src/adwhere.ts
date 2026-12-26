/** Where an ad shows (ADS piece 2; core/ad_where.py): one list of places for every platform, a pasted list, places found by any of their names, an
 *  area as distances that never leave it, and whether the audience is too narrow or too wide. */
import { AD_FORMATS } from "./adformats.generated.js";
import { locDistanceMm, locInZone, locLonDiff, locOffLineMm } from "./location.js";
import type { LocPlace } from "./location.js";

export type AdPlaceKind = "country" | "region" | "city" | "postcode" | "pin";
export interface AdPlace { kind: AdPlaceKind; cc: string; name: string; id: string; at: LocPlace | null; km: number | null; out: boolean }
export interface AdPlaceName { id: string; kind: AdPlaceKind; cc: string; names: readonly string[]; at: LocPlace | null }
export type AdPasteBad = [number, string, "which" | "country" | "meant" | "unknown" | "km" | "twice", string[]];
export type AdSizeSays = "narrow" | "good" | "wide" | "";
const AWH = AD_FORMATS.where as unknown as { km: [number, number]; near: number; most: number; rings: number[]; grid: number; narrow: number; often: number; wide: number };
export const AD_PLACE_KM: readonly [number, number] = AWH.km;
export const AD_PLACE_NEAR = AWH.near;

export const adFold = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function awhDiffer(x: string, y: string, most: number): number {
  const a = [...x], b = [...y]; if (Math.abs(a.length - b.length) > most) return most + 1; let row = Array.from({ length: b.length + 1 }, (_, i) => i), before: number[] = [];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) { let v = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2]! + 1); next.push(v); }
    if (Math.min(...next) > most) return most + 1; before = row; row = next;
  }
  return row[b.length]!;
}
const awhCmp = (a: string, b: string): number => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!; if (d) return d; } return x.length - y.length; };
export function adFindPlace(index: readonly AdPlaceName[], text: string, countries: readonly string[] = [], most = 8): [string, "same" | "begins" | "like"][] {
  const q = adFold(text), n = [...q].length, slack = n < 5 ? 0 : n < 9 ? 1 : 2, out: [number, number, string, string][] = []; if (!q) return [];
  for (const p of index) {
    if (countries.length && !countries.includes(p.cc)) continue; const names = p.names.map(adFold), d = Math.min(slack + 1, ...names.filter(Boolean).map((x) => awhDiffer(q, x, slack)));
    const rank = names.includes(q) ? 0 : names.some((x) => x.startsWith(q)) ? 1 : d <= slack ? 2 : 3; if (rank < 3) out.push([rank, rank === 2 ? d : 0, names[0]!, p.id]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || awhCmp(a[2], b[2]) || awhCmp(a[3], b[3])).slice(0, most).map(([r, , , i]) => [i, (["same", "begins", "like"] as const)[r]!]);
}
export const adDigits = (s: string): string => [...s].map((c) => { if (!/\p{Nd}/u.test(c)) return c; let n = 0, p = c.codePointAt(0)!; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(p - 1))) { p--; n++; } return String(n); }).join("");
/** One line of the box: whether it is left out, its name and its distance in km. */
export function adPlaceLine(raw: string): { out: boolean; name: string; km: number | null } {
  let s = adDigits(raw).trim(), km: number | null = null; const out = Boolean(s) && "-\u2212\u2013".includes(s[0]!); if (out) s = s.slice(1).trim();
  const m = /(?:[,;]\s*(\d{1,4})\s*(km|mi)?|\s(\d{1,4})\s*(km|mi))$/i.exec(s); if (m) { km = Number(m[1] ?? m[3]); if ((m[2] ?? m[4] ?? "").toLowerCase() === "mi") km = Math.floor((km * 1609 + 500) / 1000); s = s.slice(0, m.index).trim(); }
  return { out, name: s, km };
}
export function adPasted(text: string, index: readonly AdPlaceName[], countries: readonly string[], lands: readonly string[]): [AdPlace[], AdPasteBad[]] {
  const good: AdPlace[] = [], bad: AdPasteBad[] = [], seen = new Set<string>(), by = new Map(index.map((p) => [p.id, p]));
  text.split(/\r\n|\r|\n/).forEach((raw, i) => {
    const { out, name: s, km } = adPlaceLine(raw), n = i + 1, said = raw.trim(); if (!said) return;
    const same = adFindPlace(index, s, countries).filter((x) => x[1] === "same").map((x) => x[0]); let p: Omit<AdPlace, "km" | "out">;
    if (same.length === 1) { const x = by.get(same[0]!)!; p = { kind: x.kind, cc: x.cc, name: x.names[0]!, id: x.id, at: x.at }; }
    else if (same.length) { bad.push([n, said, "which", same]); return; }
    else if (lands.includes(s.toUpperCase())) p = { kind: "country", cc: s.toUpperCase(), name: s.toUpperCase(), id: s.toUpperCase(), at: null };
    else if (/^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(s) && /\d/.test(s)) {
      const c = /^([A-Za-z]{2})[ -](?=.*\d)/.exec(s)?.[1]?.toUpperCase(), cc = c && lands.includes(c) ? c : countries.length === 1 ? countries[0]! : ""; if (!cc) { bad.push([n, said, "country", []]); return; }
      const code = (c === cc ? s.slice(3) : s).toUpperCase(); p = { kind: "postcode", cc, name: code, id: `${cc}:${code}`, at: null };
    } else { const l = adFindPlace(index, s, countries, 3).map((x) => x[0]); bad.push([n, said, l.length ? "meant" : "unknown", l]); return; }
    if (km !== null && (!p.at || km < AWH.km[0] || km > AWH.km[1])) { bad.push([n, said, "km", []]); return; } if (km !== null) p.kind = "pin";
    if (seen.has(`${p.kind} ${p.id}`)) { bad.push([n, said, "twice", []]); return; } seen.add(`${p.kind} ${p.id}`); good.push({ ...p, km: km ?? (p.kind === "pin" ? AWH.near : null), out });
  });
  return [good, bad];
}
/** The one point a group shows around, or "" (core/ad_plan.py one_place): two ads are far apart only when both have one. */
export function adOnePlace(who: { near?: unknown; regions?: unknown[]; cities?: unknown[]; postcodes?: unknown[] }): string {
  const n = (Array.isArray(who.near) ? who.near : who.near ? [who.near] : []) as { place?: string }[]; return n.length === 1 && !who.regions?.length && !who.cities?.length && !who.postcodes?.length ? n[0]!.place ?? "" : "";
}
/** A place joins the list; in one country the whole country and a part of it never stand together. */
export function adPutPlace(places: readonly AdPlace[], one: AdPlace): AdPlace[] {
  let keep = places.filter((p) => p.kind !== one.kind || p.id !== one.id); if (!one.out) keep = keep.filter((p) => p.out || p.cc !== one.cc || (p.kind === "country") === (one.kind === "country")); return [...keep, one];
}
export interface AdWhereRow { cc: string; name: string; place?: string; km?: number | null; at?: LocPlace | null; kind?: AdPlaceKind }
export interface AdWhereWho { countries: string[]; regions?: AdWhereRow[]; cities?: AdWhereRow[]; postcodes?: AdWhereRow[]; near?: AdWhereRow[]; places_out?: AdWhereRow[] }
export function adWhereWho(places: readonly AdPlace[]): AdWhereWho {
  const on = places.filter((p) => !p.out), row = (p: AdPlace): AdWhereRow => ({ cc: p.cc, name: p.name, ...(p.kind === "pin" ? { place: p.name, km: p.km, at: p.at } : {}) }), of = (k: AdPlaceKind): AdWhereRow[] => on.filter((p) => p.kind === k).map(row), out: AdWhereWho = { countries: [...new Set(on.map((p) => p.cc))] };
  for (const [k, f] of [["region", "regions"], ["city", "cities"], ["postcode", "postcodes"], ["pin", "near"]] as const) { const x = of(k); if (x.length) out[f] = x; }
  const no = places.filter((p) => p.out).map((p) => ({ kind: p.kind, ...row(p) })); if (no.length) out.places_out = no; return out;
}
/** The same audience in these countries only: places of other countries leave it (one country after another). */
export function adWhereOnly<T extends object>(who: T, countries: readonly string[]): T & { countries: string[] } {
  const out: Record<string, unknown> = { ...who, countries: [...countries] }; for (const f of ["regions", "cities", "postcodes", "near", "places_out"]) { if (Array.isArray(out[f])) out[f] = (out[f] as AdWhereRow[]).filter((r) => countries.includes(r.cc)); const v = out[f]; if (!v || (Array.isArray(v) && !v.length)) delete out[f]; } return out as T & { countries: string[] };
}
export function adWhereWrong(places: readonly AdPlace[]): ("none" | "many" | "out" | "km")[] {
  const on = new Set(places.filter((p) => !p.out).map((p) => p.cc)), bad: ("none" | "many" | "out" | "km")[] = [];
  if (!on.size) bad.push("none"); if (places.length > AWH.most) bad.push("many"); if (places.some((p) => p.out && !on.has(p.cc))) bad.push("out");
  if (places.some((p) => p.kind === "pin" && !(Number.isInteger(p.km) && p.km! >= AWH.km[0] && p.km! <= AWH.km[1]))) bad.push("km"); return bad;
}
/** An area as distances around points that never leave it, and the share of the area they reach (per cent). */
export function adInside(points: readonly LocPlace[], most = 60): [[number, number, number][], number] {
  const z = { shape: "polygon" as const, points: points.map((p): LocPlace => [p[0], p[1]]) }, line = [...z.points, z.points[0]!], o = points[0]![1], w = points.map((p) => locLonDiff(o, p[1])), got: [number, number, number][] = [];
  const s = Math.min(...points.map((p) => p[0])), n = Math.max(...points.map((p) => p[0])), a = Math.min(...w), b = Math.max(...w), k = AWH.grid, wrap = (x: number): number => (x > 180_000_000 ? x - 360_000_000 : x < -180_000_000 ? x + 360_000_000 : x), spots: [LocPlace, number][] = [];
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const c: LocPlace = [s + Math.floor(((n - s) * (2 * i + 1)) / (2 * k)), wrap(o + a + Math.floor(((b - a) * (2 * j + 1)) / (2 * k)))]; if (locInZone(c, z)) spots.push([c, locOffLineMm(c, line)]); }
  for (const r of AWH.rings) for (const [c, edge] of spots) { if (got.length >= most) break; if (edge >= r * 1_000_000 && got.every((g) => locDistanceMm(c, [g[0], g[1]]) >= Math.max(r, g[2]) * 1_000_000)) got.push([c[0], c[1], r]); }
  const hit = spots.filter(([c]) => got.some((g) => locDistanceMm(c, [g[0], g[1]]) <= g[2] * 1_000_000)).length; return [got, spots.length ? Math.floor((hit * 100) / spots.length) : 0];
}
export function adSizeSays(people: readonly [number, number] | null, seen: readonly [number, number] | null = null): AdSizeSays {
  if (!people) return ""; if (people[1] < AWH.narrow || (seen && seen[0] > people[1] * AWH.often)) return "narrow"; return seen && seen[1] * AWH.wide < people[0] ? "wide" : "good";
}
/** What each platform says: how many people, and how often this money may show the ad to them; null where it says nothing. */
export type AdSized = Readonly<Record<string, { people: readonly [number, number] | null; seen?: readonly [number, number] | null; /** what the platform says one result costs, in cents */ each?: readonly [number, number] | null; /** what the platform says these people are like, in per cent, the most first */ like?: Readonly<Record<string, readonly (readonly [string, number])[]>> }>>;
/** Asks for the size of an audience after every choice; only the answer to the last choice ever counts, whatever arrives when (ADS-43). */
export class AdSizer {
  private n = 0; private key = ""; now: AdSized | null = null; /** the answer before the last choice, to show what it changed (improvement 215) */ was: AdSized | null = null;
  constructor(private ask: (key: string, done: (x: AdSized) => void) => void, private changed: () => void) {}
  want(key: string): void { if (key === this.key) return; this.key = key; if (this.now) this.was = this.now; this.now = null; const n = ++this.n; this.ask(key, (x) => { if (n !== this.n) return; this.now = x; this.changed(); }); }
}
