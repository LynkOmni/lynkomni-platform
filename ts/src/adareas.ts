/** The one button (LynkAds; owner 25 December 2026; build section 12): On LynkOmni, Outside LynkOmni or Everywhere. The TypeScript twin of
 *  core/ad_areas.py on the registers of places and platforms, checked against contract/vectors/ad-areas.v1.json. Money is whole US cents. */
import { adFormatMisses, adFormatRow, adFormatRows, adFormatStatus } from "./adformats.js";
import type { AdBrief } from "./adformats.js";
import { AD_FORMATS } from "./adformats.generated.js";
import { AdReach, adSplit } from "./adreach.js";
import { ADS } from "./ads.generated.js";
import { adFloor } from "./adsales.js";
import type { AdHow } from "./adsales.js";
import { AD_SALES } from "./adsales.generated.js";

export type AdSide = "in" | "out" | "all";
export interface AdArea { id: string; side: "in" | "out"; group: string; name: string; platform: string; stream: string }
export interface AdAreaRow { id: string; side: "in" | "out"; group: string; why: string; on: boolean }
export interface AdAreaCtx { plan: string; live: readonly string[]; mine: readonly string[]; refused: readonly string[]; on: boolean; locked: readonly string[]; /** platforms whose price was agreed, and those whose price must be agreed first */ booked?: readonly string[]; ask?: readonly string[]; /** the countries of the ad: some places are open in a few only */ lands?: readonly string[]; /** platforms that cannot keep to who the business chose (ts/src/adchoices.ts) */ cannot?: readonly string[] }
export interface AdSent { formats: string[]; places: string[]; without: string[] }
export interface AdSays { seen: [number, number] | null; clicks: [number, number] | null }
type AdPart = { id: string; name: string; group?: string; formats?: readonly string[]; lands?: readonly string[] };
const aaPart = (a: AdArea): AdPart | undefined => (AD_FORMATS.platforms as unknown as readonly AdOutside[]).find((x) => x.id === a.platform)?.parts?.find((q) => q.id === (a.id.split(":")[1] ?? ""));
type AdOutside = { id: string; name: string; group: string; parts?: readonly AdPart[] };

export const AD_AREAS = AD_FORMATS.areas as unknown as { groups: { in: string[]; out: string[] }; streams: Record<string, string>; sold: string[]; only: Record<string, string>; apart: string[]; itself: string[]; much: Record<string, number>; start_pct: number; dear_pct: number; each: number; sets: number; lent: { minutes: number } };
const AA_S = AD_SALES.streams as unknown as Record<string, { how: AdHow[]; places: string[] }>;
const aaCut = (a: number, b: number): number => Number(BigInt(a) / BigInt(b)), aaCmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Every area there is now, only from the registers. */
export function adAreas(places: readonly string[] = ADS.places, platforms: readonly AdOutside[] = AD_FORMATS.platforms as unknown as readonly AdOutside[]): AdArea[] {
  const out: AdArea[] = [];
  for (const id of places) {
    const st = Object.keys(AA_S).filter((s) => AA_S[s]!.places.includes(id)), s = st.find((x) => AD_AREAS.sold.includes(x)) ?? st[0];
    if (s && !(ADS.never as readonly string[]).includes(id)) out.push({ id, side: "in", group: AD_AREAS.streams[s]!, name: "", platform: "lynkomni", stream: s });
  }
  for (const x of platforms) if (x.id !== "lynkomni") for (const q of x.parts ?? [{ id: "", name: x.name } as AdPart]) out.push({ id: q.id ? `${x.id}:${q.id}` : x.id, side: "out", group: q.group ?? x.group, name: q.name, platform: x.id, stream: "" });
  return out;
}
/** The formats that can show in this area of an outside platform. */
const aaFed = new Map<string, string[]>();
export function adFeeds(a: AdArea): string[] {
  const was = aaFed.get(a.id); if (was) return was;
  const part = a.id.split(":")[1] ?? "", none = AD_AREAS.apart.includes(part) ? "-" : "", me = aaPart(a);
  const out = adFormatRows().filter((x) => x.platform === a.platform && (me?.formats ? me.formats.includes(x.id) : !me || ["", part].includes(AD_AREAS.only[x.id] ?? none))).map((x) => x.id); aaFed.set(a.id, out); return out;
}
const aaNeed = (family: string, part: string): string => part === "products" ? "products" : !part.startsWith("file") ? "words" : ["video", "short", "sound"].includes(family) ? "video" : family === "cards" ? "cards" : "photo";
/** Why an area cannot be used now, "" when it can; what has to be done first comes first. */
export function adAreaWhy(a: AdArea, brief: AdBrief, c: AdAreaCtx): string {
  if (c.locked.includes(a.id) || c.locked.includes(`group:${a.group}`)) return "locked";
  if (a.side === "in") {
    if (!AD_AREAS.sold.includes(a.stream)) return "own"; if (!c.on) return "country"; if (c.cannot?.includes(a.platform)) return "choice";
    return (brief.words["text"] ?? []).some((x) => { const n = [...x.trim()].length; return n > 0 && n <= AD_SALES.words.max; }) ? "" : "words";
  }
  const lands = aaPart(a)?.lands; if (lands && c.lands?.length && !lands.some((k) => c.lands!.includes(k))) return "country";
  const st = adFeeds(a).map((f) => [f, adFormatStatus(f, c.plan, c.live, c.mine, c.refused, c.booked, c.ask)] as const), ok = st.filter(([f, s]) => s === "open" && (brief.post || !adFormatRow(f).post));
  if (!ok.length) return ["coming", "join", "plan", "law", "booking"].find((k) => st.some(([, s]) => s === k)) ?? "own";
  if (c.cannot?.includes(a.platform)) return "choice";
  const left = ok.map(([f]) => [f, adFormatMisses(f, brief)] as const); if (left.some(([, m]) => !m.length)) return "";
  const few = Math.min(...left.map(([, m]) => m.length)), need = new Set(left.filter(([, m]) => m.length === few).flatMap(([f, m]) => m.map(([p]) => aaNeed(adFormatRow(f).family, p))));
  return ["words", "photo", "cards", "video", "products"].find((k) => need.has(k))!;
}
export const adTicked = (a: { id: string; group: string }, off: readonly string[]): boolean => !off.includes(a.id) && !off.includes(`group:${a.group}`);
/** The list as the business sees it. */
export const adAreaRows = (areas: readonly AdArea[], brief: AdBrief, c: AdAreaCtx, off: readonly string[]): AdAreaRow[] => areas.map((a) => { const why = adAreaWhy(a, brief, c); return { id: a.id, side: a.side, group: a.group, why, on: !why && adTicked(a, off) }; });
export const adAreasOn = (rows: readonly AdAreaRow[], side: AdSide): string[] => rows.filter((r) => r.on && (side === "all" || side === r.side)).map((r) => r.id);
/** What is unticked after a tap on one area or on "group:...". */
export function adAreaTurn(areas: readonly AdArea[], off: readonly string[], what: string, on: boolean): string[] {
  if (what.startsWith("group:")) { const ids = areas.filter((a) => `group:${a.group}` === what).map((a) => a.id), out = off.filter((x) => x !== what && !ids.includes(x)); return (on ? out : [...out, what]).sort(aaCmp); }
  const a = areas.find((x) => x.id === what)!, g = `group:${a.group}`, now = on && off.includes(g) ? [...off.filter((x) => x !== g), ...areas.filter((b) => b.group === a.group && b.id !== what).map((b) => b.id)] : off;
  return [...new Set([...now.filter((x) => x !== what), ...(on ? [] : [what])])].sort(aaCmp);
}
/** What a platform is really asked for; nothing ticked, not in it. */
export function adSent(areas: readonly AdArea[], ids: readonly string[], formats: readonly string[]): Record<string, AdSent> {
  const out: Record<string, AdSent> = {};
  for (const p of new Set(areas.filter((a) => ids.includes(a.id)).map((a) => a.platform))) {
    const mine = areas.filter((a) => a.platform === p), use = mine.filter((a) => ids.includes(a.id)), without = mine.filter((a) => !ids.includes(a.id)).map((a) => a.id);
    if (p === "lynkomni") { out[p] = { formats: [], places: use.map((a) => a.id), without }; continue; }
    const fed = new Set(use.flatMap(adFeeds)), fs = formats.filter((f) => fed.has(f) && !(without.length && AD_AREAS.itself.includes(f))); if (fs.length) out[p] = { formats: fs, places: [], without };
  }
  return out;
}
/** One limit, two payers: LynkOmni's part never passes what was paid ahead. */
export function adPayers(total: number, weights: Record<string, number>, paid: number): [Record<string, number>, number] {
  const out = adSplit(total, weights); let over = Math.max(0, (out["lynkomni"] ?? 0) - Math.max(0, paid));
  if (over) { out["lynkomni"]! -= over; const rest = Object.fromEntries(Object.entries(weights).filter(([k, n]) => k !== "lynkomni" && n)); for (const [k, n] of Object.entries(adSplit(over, rest))) out[k]! += n; if (Object.keys(rest).length) over = 0; }
  return [out, over];
}
type AdKnownCost = Record<string, readonly number[]>;
/** The order without favour: the cheapest known result, then how well the goal fits, then the name. */
export function adBestFirst(platforms: readonly string[], known: AdKnownCost, fit: Record<string, number>): string[] {
  const has = (k: string): boolean => Boolean(known[k]?.[1]);
  return [...platforms].sort((a, b) => { if (has(a) !== has(b)) return has(a) ? -1 : 1; if (has(a)) { const d = known[a]![0]! * known[b]![1]! - known[b]![0]! * known[a]![1]!; if (d) return d; } return (fit[a] ?? 99) - (fit[b] ?? 99) || aaCmp(a, b); });
}
/** A small budget begins in few places; the others wait for results. */
export function adBegin(total: number, order: readonly string[]): [string[], string[]] { const n = Math.max(1, Math.floor(total / AD_AREAS.each)); return [order.slice(0, n), order.slice(n)]; }
/** The best ready format for each ticked area outside, and how well the goal fits each platform; LynkOmni is judged the same way. */
export function adBest(areas: readonly AdArea[], ids: readonly string[], ready: readonly string[], own: readonly string[], goal: string): [string[], Record<string, number>] {
  const fam = (AD_FORMATS.goals as unknown as Record<string, string[]>)[goal]!, out: string[] = [], fit: Record<string, number> = {}, first = (AD_AREAS as unknown as { opens: Readonly<Record<string, readonly string[]>> }).opens[goal] ?? [], rank = (f: string): number => { if (adFormatRow(f).goals || ((adFormatRow(f) as { opens?: readonly string[] }).opens ?? []).some((o) => first.includes(o))) return -1; const n = fam.indexOf(adFormatRow(f).family); return n < 0 ? fam.length : n; };
  for (const a of areas) {
    if (!ids.includes(a.id)) continue;
    const fed = a.side === "in" ? own : adFeeds(a), mine = ready.filter((f) => fed.includes(f) && (a.side === "in" || (adFormatRow(f).goals ?? [goal]).includes(goal))), alone = a.side === "in" ? [] : mine.filter((f) => !AD_AREAS.itself.includes(f)), fs = alone.length ? alone : mine; if (!fs.length) continue;
    const f = fs.reduce((b, x) => (rank(x) < rank(b) ? x : b)); fit[a.platform] = Math.min(fit[a.platform] ?? 99, rank(f)); if (a.side === "out" && !out.includes(f)) out.push(f);
  }
  return [out, fit];
}
/** [what each platform gets, those that wait, what must be paid ahead first]; whoever would get too little to begin with waits instead. */
export function adShareOut(total: number, order: readonly string[], much: Record<string, string>, paid: number, least: number, ownLeast: number): [Record<string, number>, string[], number] {
  let [now, later] = adBegin(total, order);
  while (now.length) {
    const [cents, over] = adPayers(total, Object.fromEntries(now.map((k) => [k, AD_AREAS.much[much[k] ?? "normal"]!])), paid), gone = now.filter((k) => cents[k]! < (k === "lynkomni" ? ownLeast : least)).pop();
    if (gone === undefined) return [cents, later, over];
    now = now.filter((k) => k !== gone); if (later.length && gone === "lynkomni" && paid < ownLeast) { now.push(later[0]!); later = later.slice(1); } later = [...later, gone];
  }
  return [{}, later, order.includes("lynkomni") ? Math.max(0, total - paid) : 0];
}
/** No platform above the most its owner allows; what that lets go moves to the others, and stays unspent when every one is at its top. */
export function adCapped(cents: Record<string, number>, tops: Record<string, number>): Record<string, number> {
  const r = new AdReach(Object.values(cents).reduce((s, n) => s + n, 0), cents); for (const k of Object.keys(tops).sort(aaCmp)) r.most(k, tops[k]!);
  return Object.fromEntries(Object.entries(r.p).map(([k, x]) => [k, x.want]));
}
const aaCased = (c: string | undefined): boolean => Boolean(c) && c!.toLowerCase() !== c!.toUpperCase();
/** Is this name in the text as a word of its own? In scripts with capitals it begins a word, and a short one ends it too. */
function aaNamed(name: string, low: string): boolean {
  const n = name.toLowerCase(); if (!n) return false;
  for (let i = low.indexOf(n); i >= 0; i = low.indexOf(n, i + 1)) if (!(aaCased(n[0]) && aaCased(low[i - 1])) && !(n.length < 4 && aaCased(n[n.length - 1]) && aaCased(low[i + n.length]))) return true;
  return false;
}
/** The ticks a person asks for in words, by the names on the screen: [choice, what is unticked or null for "only these", the names found]. */
export function adByWords(text: string, names: Record<string, string>, sides: Record<string, string>): [string, string[] | null, string[]] | null {
  const low = ` ${text.toLowerCase().split(/\s+/).filter(Boolean).join(" ")} `, has = (n: string): boolean => aaNamed(n, low);
  const found = Object.keys(names).filter((k) => has(names[k]!)).sort(aaCmp), side = Object.keys(sides).sort((a, b) => [...sides[b]!].length - [...sides[a]!].length || aaCmp(a, b)).find((k) => has(sides[k]!)) ?? "";
  return !side && !found.length ? null : [side || "all", side ? found : null, found];
}
export function adNewcomer(left: number, least: number): number { const n = aaCut(left * AD_AREAS.start_pct, 100); return n >= least ? n : 0; }
export function adChanged(was: readonly { id: string }[], now: readonly { id: string; group: string }[], off: readonly string[]): { came: string[]; asks: string[]; left: string[] } {
  const old = new Set(was.map((a) => a.id)), ids = new Set(now.map((a) => a.id)), fresh = now.filter((a) => !old.has(a.id));
  return { came: fresh.filter((a) => adTicked(a, off)).map((a) => a.id), asks: fresh.filter((a) => !adTicked(a, off)).map((a) => a.id), left: was.filter((a) => !ids.has(a.id)).map((a) => a.id) };
}
/** What cents bring on LynkOmni at today's prices, low and high. */
export function adOwnEstimate(cents: number, streams: readonly string[], indexes: readonly number[], room: Record<string, number> | null = null): AdSays {
  const seen: [number, number] = [0, 0], clicks: [number, number] = [0, 0], some = new Set<string>();
  for (const [st, n] of Object.entries(adSplit(cents, Object.fromEntries([...new Set(streams)].sort(aaCmp).map((s) => [s, 1]))))) {
    const how = AA_S[st]!.how[0]!; if (how !== "cpm" && how !== "cpc") continue; some.add(how);
    const price = adFloor(st, how, indexes), box = how === "cpm" ? seen : clicks, times = how === "cpm" ? 1000 : 1, most = how === "cpm" ? room?.[st] : undefined;
    [aaCut(n * times * 100, price * AD_AREAS.dear_pct), aaCut(n * times, price)].forEach((x, k) => { box[k]! += most === undefined ? x : Math.min(x, most); });
  }
  return { seen: some.has("cpm") ? seen : null, clicks: some.has("cpc") ? clicks : null };
}
/** Several estimates as one: times seen may be added, people never are. */
export function adTogetherSays(parts: readonly (AdSays | null)[]): AdSays {
  const one = (k: "seen" | "clicks"): [number, number] | null => { const x = parts.flatMap((p) => (p?.[k] ? [p[k]!] : [])); return x.length ? [x.reduce((s, v) => s + v[0], 0), x.reduce((s, v) => s + v[1], 0)] : null; };
  return { seen: one("seen"), clicks: one("clicks") };
}
/** The one plain recommendation: [choice, reason]. */
export function adAdvice(known: AdKnownCost, mine: readonly string[]): [AdSide, string] {
  if (!mine.length) return ["in", "begin"];
  const a = known["lynkomni"], b = Object.keys(known).filter((k) => k !== "lynkomni" && known[k]![1]).map((k) => known[k]!); if (!a?.[1] || !b.length) return ["all", "learn"];
  const s = b.reduce((x, v) => x + v[0]!, 0), n = b.reduce((x, v) => x + v[1]!, 0);
  return a[0]! * n * 2 <= s * a[1] ? ["in", "cheaper"] : s * a[1] * 2 <= a[0]! * n ? ["out", "cheaper"] : ["all", "both"];
}
