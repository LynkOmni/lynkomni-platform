/** What people meet after an ad (LynkAds, EVERY OPTION piece 1): the TypeScript twin of core/ad_lead.py, checked against contract/vectors/ad-lead.v1.json.
 *  No page itself holds such a list. */
import { adLinkHost } from "./adextras.js";
import { AD_LEAD } from "./adlead.generated.js";

export interface AdLeadForm { greet?: string; asks?: readonly string[]; /** the business's own questions: [question, its answers; none: people write] */ own?: readonly (readonly [string, readonly string[]])[]; privacy?: string; end?: string }
export interface AdLeadAsk { page?: string; tags?: readonly (readonly [string, string])[]; button?: string; call?: string; form?: AdLeadForm; chat?: { hello?: string; ready?: readonly string[] }; /** what counts as a result on the business's own website */ counts?: string; closed?: readonly string[]; live?: boolean; /** the business's own name and logo beside the ad */ mine?: boolean; by?: { good: string; pays: string } }
interface AdlReg { mine: { name: number; on: readonly string[] }; counts: { what: readonly string[]; goals: readonly string[]; on: readonly string[] }; page: { letters: number }; tags: { most: number; name: number; value: number; own: readonly string[] }; buttons: { words: readonly string[]; first: Readonly<Record<string, string>>; on: readonly string[] }; form: { asks: readonly string[]; own: number; question: number; answers: readonly [number, number]; answer: number; greet: number; end: number }; chat: { hello: number; ready: number; question: number; on: readonly string[] }; closed: { what: readonly string[]; on: readonly string[] }; place: { on: readonly string[] }; by: { name: number; on: readonly string[]; lands: readonly string[] } }
export const ADLEAD_R = AD_LEAD as unknown as AdlReg;
const adlLong = (s?: string): number => [...(s ?? "").normalize("NFC").trim()].length;
const adlSame = (rows: readonly string[]): boolean => new Set(rows.map((x) => x.normalize("NFC").trim().toLowerCase())).size < rows.length;
/** A mark that looks like somebody's email address or number never goes into a link. */
export const adLeadPrivate = (v: string): boolean => v.includes("@") || /(?:[0-9][ .()/-]?){9,}/.test(v);

export function adLeadNeeds(opens: readonly string[], platforms: readonly string[], lands: readonly string[]): string[] {
  return [...["call", "form"].filter((k) => opens.includes(k)), ...(platforms.some((p) => ADLEAD_R.by.on.includes(p)) && lands.some((c) => ADLEAD_R.by.lands.includes(c)) ? ["by"] : [])];
}
export function adLeadWrong(v: AdLeadAsk, need: readonly string[] = []): [string, string][] {
  const out: [string, string][] = [], tags = v.tags ?? [], names = tags.map(([a]) => a.trim()), T = ADLEAD_R.tags, F = ADLEAD_R.form;
  if (v.page && (!adLinkHost(v.page) || [...v.page.trim()].length > ADLEAD_R.page.letters)) out.push(["page", "page"]);
  if (tags.length > T.most || adlSame(names)) out.push(["tags", "many"]);
  if (names.some((a) => !/^[A-Za-z][A-Za-z0-9_-]*$/.test(a) || a.length > T.name || T.own.includes(a.toLowerCase())) || tags.some(([, b]) => { const n = adlLong(b); return n < 1 || n > T.value; })) out.push(["tags", "shape"]);
  if (tags.some(([, b]) => adLeadPrivate(b))) out.push(["tags", "private"]);
  if (v.button && !ADLEAD_R.buttons.words.includes(v.button)) out.push(["button", "word"]);
  if ((need.includes("call") || v.call) && !/^\+[1-9][0-9]{6,14}$/.test(v.call ?? "")) out.push(["call", "number"]);
  if (need.includes("form") || (v.form && Object.keys(v.form).length)) {
    const f = v.form ?? {}, own = f.own ?? [], asks = f.asks ?? [];
    if (adlLong(f.greet) > F.greet) out.push(["greet", "long"]);
    if ((!asks.length && !own.length) || asks.some((k) => !F.asks.includes(k))) out.push(["asks", "none"]);
    if (own.length > F.own || adlSame(own.map(([q]) => q))) out.push(["own", "many"]);
    if (own.some(([q]) => { const n = adlLong(q); return n < 1 || n > F.question; })) out.push(["own", "long"]);
    if (own.some(([, a]) => a.length && (a.length < F.answers[0] || a.length > F.answers[1] || adlSame(a) || a.some((x) => { const n = adlLong(x); return n < 1 || n > F.answer; })))) out.push(["own", "answers"]);
    if (!adLinkHost(f.privacy ?? "")) out.push(["privacy", "page"]);
    if (adlLong(f.end) > F.end) out.push(["end", "long"]);
  }
  const c = v.chat ?? {}, r = c.ready ?? []; if (adlLong(c.hello) > ADLEAD_R.chat.hello) out.push(["hello", "long"]);
  if (r.length > ADLEAD_R.chat.ready || adlSame(r) || r.some((q) => { const n = adlLong(q); return n < 1 || n > ADLEAD_R.chat.question; })) out.push(["ready", "many"]);
  if (v.counts && !ADLEAD_R.counts.what.includes(v.counts)) out.push(["counts", "word"]);
  if ((v.closed ?? []).some((k) => !ADLEAD_R.closed.what.includes(k))) out.push(["closed", "word"]);
  if (need.includes("by") || (v.by && Object.keys(v.by).length)) for (const k of ["good", "pays"] as const) { const n = adlLong(v.by?.[k]); if (n < 1 || n > ADLEAD_R.by.name) out.push(["by", k]); }
  return out;
}
const adlQuote = (s: string): string => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
/** The address an ad opens: the page, LynkOmni's own code that counts its orders, then the business's marks. */
export function adLeadLink(page: string, tags: readonly (readonly [string, string])[], code = ""): string {
  if (!page) return ""; const p = page.trim(), i = p.indexOf("#"), head = i < 0 ? p : p.slice(0, i), after = i < 0 ? "" : p.slice(i + 1);
  const more = [...(code ? [["ad", code] as const] : []), ...tags.map(([a, b]) => [a.trim(), b.normalize("NFC").trim()] as const)].map(([a, b]) => `${adlQuote(a)}=${adlQuote(b)}`).join("&");
  return `${head}${more ? `${/[?&]$/.test(head) ? "" : head.includes("?") ? "&" : "?"}${more}` : ""}${after ? `#${after}` : ""}`;
}
/** What goes with one kind of ad at one platform. */
export function adLeadSent(v: AdLeadAsk, platform: string, opens: readonly string[], lands: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}, full = (o: object): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([, x]) => (Array.isArray(x) ? x.length : Boolean(x))));
  if (v.button && ADLEAD_R.buttons.on.includes(platform) && !opens.includes("call") && !opens.includes("form")) out["button"] = v.button;
  if (opens.includes("call")) out["call"] = v.call; if (opens.includes("form")) out["form"] = full(v.form ?? {});
  if (opens.includes("chat") && ADLEAD_R.chat.on.includes(platform)) { const c = full(v.chat ?? {}); if (Object.keys(c).length) out["chat"] = c; }
  if (v.closed?.length && ADLEAD_R.closed.on.includes(platform)) out["closed"] = ADLEAD_R.closed.what.filter((k) => v.closed!.includes(k));
  if (v.counts && ADLEAD_R.counts.on.includes(platform)) out["counts"] = v.counts; if (v.live && ADLEAD_R.place.on.includes(platform)) out["live"] = true; if (v.mine && ADLEAD_R.mine.on.includes(platform)) out["mine"] = true;
  if (v.by && ADLEAD_R.by.on.includes(platform) && lands.some((c) => ADLEAD_R.by.lands.includes(c))) out["by"] = { good: v.by.good.trim(), pays: v.by.pays.trim() };
  return out;
}
/** The platforms that keep their own way; the ad runs there without the choice. */
export function adLeadMisses(v: AdLeadAsk, platforms: readonly string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}; for (const [k, on, has] of [["button", ADLEAD_R.buttons.on, v.button], ["counts", ADLEAD_R.counts.on, v.counts], ["closed", ADLEAD_R.closed.on, v.closed?.length], ["live", ADLEAD_R.place.on, v.live], ["mine", ADLEAD_R.mine.on, v.mine]] as const) { const no = platforms.filter((p) => !on.includes(p)); if (has && no.length) out[k] = no; } return out;
}
