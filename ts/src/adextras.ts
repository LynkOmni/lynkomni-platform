/** What a business can add to an ad at one platform beyond its photo, video and words (ADS piece 8): the TypeScript twin of core/ad_extras.py, checked
 *  against contract/vectors/ad-extras.v1.json. No page holds such a list itself. */
import { adHandle } from "./adchoices.js";
import { adFactLoose, adFactPriced } from "./adfacts.js";
import { AD_EXTRAS } from "./adextras.generated.js";

export type AdExtraKind = "list" | "products" | "event" | "links" | "offer" | "texts" | "pick" | "lines" | "post" | "facts" | "places";
export interface AdExtra { id: string; platform: string; kind: AdExtraKind; formats: readonly string[]; goals?: readonly string[]; least?: number; most?: number; each?: number; letters?: number; wide?: number; remind?: readonly string[]; ends_after?: boolean; with?: string; fields?: readonly (readonly [string, number])[]; no?: string; offer?: boolean; options?: readonly string[]; good?: number; days?: readonly number[]; lands?: readonly string[]; handle?: boolean; own_only?: boolean }
export interface AdEvent { name: string; /** in minutes */ at: number | null; remind: string }
export type AdExtraValue = readonly string[] | AdEvent | readonly (readonly [string, string])[] | string | AdTexts | AdPost | AdList;
/** One heading of the platform and what belongs to it. */
export interface AdList { head: string; lines: readonly string[] }
export type AdTexts = Readonly<Record<string, string>>;
/** The business's own post, or a creator's by the code that shows the creator's yes; last: the last day the creator allows. */
export interface AdPost { own?: boolean; code?: string; last?: number | null }
export interface AdOffer { name: string; off?: readonly [number, string]; first: number; last: number; goods?: readonly string[] }
export interface AdExtraAt { goods: Readonly<Record<string, boolean>>; offers: Readonly<Record<string, AdOffer>>; first: number; last: number; now: number; link: string; /** the business's own places and their countries */ places?: Readonly<Record<string, string>> }
const AXT = AD_EXTRAS as unknown as { name: number; extras: readonly AdExtra[] };
export const AD_EVENT_NAME = AXT.name;
export const adExtras = (): readonly AdExtra[] => AXT.extras;
export const adExtra = (id: string): AdExtra => AXT.extras.find((x) => x.id === id)!;
const AXT_WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/;
/** The website of a link, or "" when it is none that opens safely. */
export function adLinkHost(url: string): string { const m = /^https:\/\/([a-z0-9.-]+\.[a-z0-9-]{2,63})(?:\/[^\s]*)?$/i.exec(url.trim()); return m ? m[1]!.toLowerCase().replace(/^www\./, "") : ""; }
export const adLetters = (text: string, wide = 1): number => [...text].reduce((n, c) => n + (AXT_WIDE.test(c) ? wide : 1), 0);
export function adExtraFits(id: string, formats: readonly string[], goal = ""): string[] { const x = adExtra(id); return !goal || (x.goals ?? [goal]).includes(goal) ? formats.filter((f) => x.formats.includes(f)) : []; }
export const adExtrasOffered = (formats: readonly string[], goal = ""): string[] => AXT.extras.filter((x) => adExtraFits(x.id, formats, goal).length).map((x) => x.id);
export function adExtraWrong(id: string, v: AdExtraValue, c: AdExtraAt, have: readonly string[] = []): string[] {
  const x = adExtra(id), out: string[] = []; if (x.with && !have.includes(x.with)) out.push("with");
  if (x.kind === "products") { const l = v as readonly string[]; if (l.length < x.least!) out.push("few"); if (l.length > x.most! || new Set(l).size < l.length) out.push("many"); if (l.some((p) => !Object.hasOwn(c.goods, p) || !c.goods[p])) out.push("gone"); }
  else if (x.kind === "event") {
    const e = v as AdEvent, n = [...e.name.trim()].length, day = e.at === null || !Number.isInteger(e.at) ? null : Math.floor(e.at / 1440); if (n < 1 || n > AXT.name) out.push("name");
    if (day === null || e.at! <= c.now || day < c.first) out.push("when"); else if (x.ends_after && c.last < day) out.push("after"); if (!x.remind!.includes(e.remind)) out.push("remind");
  } else if (x.kind === "links") {
    const l = v as readonly (readonly [string, string])[], w = l.map(([a]) => a.trim().normalize("NFC")); if (l.length < x.least!) out.push("few"); if (l.length > x.most! || new Set(w.map((a) => a.toLowerCase())).size < w.length) out.push("many");
    if (w.some((a) => { const n = adLetters(a, x.wide); return n < 1 || n > x.letters! || /[!►★]|^[^\p{L}\p{N}_]/u.test(a); })) out.push("words"); if (l.some(([, b]) => !adLinkHost(b) || adLinkHost(b) !== adLinkHost(c.link))) out.push("site");
  } else if (x.kind === "texts") {
    const f = v as AdTexts, low = (k: string): string => (f[k] ?? "").trim().toLowerCase();
    for (const [k, most] of x.fields!) { const n = adLetters((f[k] ?? "").trim(), x.wide); if (n < 1 || n > most || (x.no && f[k]!.includes(x.no))) out.push(`text_${k}`); }
    if (x.fields!.length > 2 && low("one") && low("one") === low("two")) out.push("same"); if (x.offer && !axtRuns(c, f["offer"] ?? "")) out.push("offer");
  } else if (x.kind === "pick") { const l = v as readonly string[]; if (l.length < x.least! || l.length > x.most! || l.some((o) => !x.options!.includes(o))) out.push("pick"); }
  else if (x.kind === "list") {
    const l = v as AdList, w = (l.lines ?? []).map((a) => a.normalize("NFC").trim().split(/\s+/).join(" ")); if (!x.options!.includes(l.head)) out.push("pick"); if (w.length < x.least!) out.push("few"); if (w.length > x.most! || new Set(w.map((a) => a.toLowerCase())).size < w.length) out.push("many");
    if (w.some((a) => { const n = adLetters(a, x.wide); return n < 1 || n > x.letters! || /[!►★]/.test(a); })) out.push("lines");
  }
  else if (x.kind === "lines") { const w = (v as readonly string[]).map(adSearchWord); if (w.length < x.least!) out.push("few"); if (w.length > x.most! || new Set(w.map(([a, b]) => `${b} ${a}`)).size < w.length) out.push("many"); if (w.some(([a]) => { const n = adLetters(x.handle ? a.replace(/^@+/, "") : a, x.wide); return n < 1 || n > x.letters! || (x.handle && !adHandle(a)); })) out.push("lines"); }
  else if (x.kind === "facts") {
    const l = v as readonly string[]; if (l.length < x.least!) out.push("few"); if (l.length > x.most! || new Set(l.map((a) => a.trim().toLowerCase())).size < l.length) out.push("many"); if (l.some((a) => { const n = [...a.trim()].length; return n < 1 || n > x.letters!; })) out.push("facts");
    if (l.some(adFactLoose)) out.push("price"); if (l.some((a) => adFactPriced(a).some((p) => !Object.hasOwn(c.goods, p)))) out.push("gone");
  } else if (x.kind === "places") { const l = v as readonly string[]; if (l.length < x.least!) out.push("few"); if (l.length > x.most! || new Set(l).size < l.length) out.push("many"); if (l.some((p) => !Object.hasOwn(c.places ?? {}, p) || !x.lands!.includes(c.places![p]!))) out.push("place"); }
  else if (x.kind === "post") { const p = v as AdPost; if (!p.own && x.own_only) out.push("code"); else if (!p.own) { if (!/^#?[A-Za-z0-9+/_-]{16,200}={0,2}$/.test((p.code ?? "").trim())) out.push("code"); if (!Number.isInteger(p.last) || p.last! < c.last) out.push("ends"); } }
  else if (!axtRuns(c, v as string)) out.push("offer");
  return out;
}
const axtRuns = (c: AdExtraAt, id: string): boolean => { const o = Object.hasOwn(c.offers, id) ? c.offers[id]! : null; return Boolean(o) && o!.last >= c.first && o!.first <= c.last; };
/** One search word: "word" the phrase, [word] exactly it, otherwise any search that means it. */
export function adSearchWord(text: string): [string, "exact" | "phrase" | "near"] {
  const t = text.normalize("NFC").toLowerCase().trim().split(/\s+/).join(" "); return t.startsWith("[") && t.endsWith("]") ? [t.slice(1, -1).trim(), "exact"] : t.length > 1 && /^["\u201c]/.test(t) && /["\u201d]$/.test(t) ? [t.slice(1, -1).trim(), "phrase"] : [t, "near"];
}
/** What still stands today of the extras of an ad: products in stock, an offer that runs; those that lean on another after it. */
export function adExtrasStand(all: Readonly<Record<string, AdExtraValue>>, goods: Readonly<Record<string, boolean>>, offers: Readonly<Record<string, AdOffer>>, day: number): Record<string, AdExtraValue> {
  const out: Record<string, AdExtraValue> = {};
  for (const id of Object.keys(all).sort((a, b) => Number(Boolean(adExtra(a).with)) - Number(Boolean(adExtra(b).with)))) {
    const x = adExtra(id), v = all[id]!; if (x.with && !Object.hasOwn(out, x.with)) continue;
    if (x.kind === "products") { const l = (v as readonly string[]).filter((p) => Object.hasOwn(goods, p) && goods[p]); if (l.length >= x.least!) out[id] = l; }
    else if (x.kind === "offer") { const o = Object.hasOwn(offers, v as string) ? offers[v as string]! : null; if (o && o.first <= day && day <= o.last) out[id] = v; }
    else if (x.kind === "facts") { const l = (v as readonly string[]).filter((a) => adFactPriced(a).every((p) => Object.hasOwn(goods, p) && goods[p])); if (l.length >= x.least!) out[id] = l; }
    else if (x.offer) { const k = (v as AdTexts)["offer"] ?? "", o = Object.hasOwn(offers, k) ? offers[k]! : null; if (o && o.first <= day && day <= o.last) out[id] = v; }
    else if (x.kind === "post") { const p = v as AdPost; if (p.own || (p.last ?? 0) >= day) out[id] = v; }
    else if (x.kind !== "event" || ((v as AdEvent).at ?? 0) >= day * 1440) out[id] = v;
  }
  return out;
}
