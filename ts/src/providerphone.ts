/** Pay a provider on a basic phone (blueprint 85; core/channels.py provider_start, provider_page and provider_step are the reference,
 *  contract/vectors/channels.v1.json proves the two agree): number menus to buy airtime or a power token or to pay a bill. The payment
 *  partner's own request comes to the phone, so no PIN is typed here; the code is read again under My purchases. Words: web/essential. */
import { CH_MAIN_MENU, CH_MORE, CH_PER_PAGE } from "./channels.js";
import type { ChLine } from "./channels.js";

export const PV_LATEST = 5;
type PvScreen = "home" | "service" | "provider" | "offer" | "amount" | "detail" | "sign" | "check" | "asked" | "mine" | "one" | "bye";
export interface PvState { screen: PvScreen; off: number; service: string | null; provider: string | null; offer: string | null; amount: number | null; detail: string; sign: number; one: number | null }
export type PvQuote = { refused: string } | { provider: string; holder?: string | null; fee: string; total: string; signs: readonly string[] };
export interface PvMine { name: string; says: string; code?: string | null }
export interface PvCtx {
  say: (word: string) => string; services: () => [string, string][]; providers: (service: string) => [string, string][]; offers: (service: string, provider: string) => [string, string][];
  kind: (service: string) => string; detail: (service: string) => string; own: string; limits: (service: string, provider: string) => { least: string; most: string };
  minor: (text: string) => number | null; quote: (s: PvState) => PvQuote; asked: (s: PvState) => string; mine: () => PvMine[];
}
export const pvStart = (): PvState => ({ screen: "home", off: 0, service: null, provider: null, offer: null, amount: null, detail: "", sign: 0, one: null });
const pvList = (rows: string[], off: number): [string[], boolean] => [rows.slice(off, off + CH_PER_PAGE), off + CH_PER_PAGE < rows.length];
function pvRows(s: PvState, c: PvCtx): [string, string[]] {
  if (s.screen === "service") return ["es_first", c.services().map((x) => x[1])];
  if (s.screen === "provider") return ["es_provider", c.providers(s.service!).map((x) => x[1])];
  return ["es_choose", [...c.offers(s.service!, s.provider!).map((x) => x[1]), ...(c.kind(s.service!) === "open_or_offer" ? [c.say("es_other_amount")] : [])]];
}
export function pvPage(s: PvState, c: PvCtx): ChLine[] {
  const back: ChLine = ["ch_back", { n: 0 }], end: ChLine[] = [back, ["ch_main_menu", { n: CH_MAIN_MENU }]], line = (n: number, name: string): ChLine => ["ch_s_choice", { n, name }], val = (w: string, level: string): ChLine => ["ch_stock_line", { name: c.say(w), level }];
  switch (s.screen) {
    case "home": return [line(1, c.say("es_first")), line(2, c.say("es_mine")), ["ch_end", { n: 0 }]];
    case "service": case "provider": case "offer": {
      const [title, rows] = pvRows(s, c); if (!rows.length) return [["coming_soon", {}], ...end];
      const [shown, more] = pvList(rows, s.off);
      return [[title, {}], ...shown.map((x, i) => line(i + 1, x)), ...(more ? [["ch_more", { n: CH_MORE }] as ChLine] : []), ...end];
    }
    case "amount": return [["es_amount", {}], ["es_limits", { ...c.limits(s.service!, s.provider!) }], back];
    case "detail": { const d = c.detail(s.service!); return [[`es_d_${d}`, {}], ...(d === "phone" ? [line(1, c.own)] : []), back]; }
    case "sign": case "check": {
      const q = c.quote(s); if ("refused" in q) return [[q.refused, {}], ...end];
      if (s.screen === "sign" && s.sign < q.signs.length) return [["es_look_again", {}], [`es_c_${q.signs[s.sign]!}`, {}], ["ch_s_yes", { n: 1 }], back];
      return [val("es_provider", q.provider), ...(q.holder ? [val("es_holder", q.holder)] : []), val("es_fee", q.fee), val("es_total", q.total), ["ch_s_yes", { n: 1 }], back];
    }
    case "asked": return [[`es_t_${c.asked(s)}`, {}]];
    case "mine": { const rows = c.mine().slice(0, PV_LATEST); return [...(rows.length ? [["es_mine", {}] as ChLine, ...rows.map((x, i) => line(i + 1, x.name))] : [["es_mine_none", {}] as ChLine]), back]; }
    case "one": { const x = c.mine()[s.one!]!; return [[`es_t_${x.says}`, {}], ...(x.code ? [val("es_code", x.code)] : []), ...end]; }
    default: return [["ch_bye", {}]];
  }
}
const pvAmountDone = (s: PvState, c: PvCtx): PvState => ({ ...s, screen: c.detail(s.service!) === "none" ? "sign" : "detail", sign: 0 });
function pvProviderDone(s: PvState, c: PvCtx): PvState {
  const k = c.kind(s.service!), n = { ...s, off: 0 };
  return k === "due" || k === "due_or_open" ? pvAmountDone(n, c) : { ...n, screen: k === "offer" || k === "open_or_offer" ? "offer" : "amount" };
}
function pvBack(s: PvState, c: PvCtx): PvState {
  if (["service", "provider", "offer"].includes(s.screen) && s.off > 0) return { ...s, off: Math.max(0, s.off - CH_PER_PAGE) };
  const k = s.service ? c.kind(s.service) : "", before: PvScreen = s.offer === null && (k === "open" || k === "open_or_offer") ? "amount" : k === "due" || k === "due_or_open" ? "provider" : "offer";
  const to: Partial<Record<PvScreen, PvScreen>> = { service: "home", mine: "home", one: "mine", provider: "service", offer: "provider", amount: k === "open_or_offer" ? "offer" : "provider", detail: before };
  return { ...s, off: 0, screen: to[s.screen] ?? (c.detail(s.service!) === "none" ? before : "detail") };
}
/** One reply; the action to pay comes only after Yes on the page with the full total. */
export function pvStep(state: PvState, text: string, c: PvCtx): [PvState, boolean, { pay: true } | null] {
  let s = { ...state }; const t = (text ?? "").trim();
  if (s.screen === "asked" || s.screen === "bye") return [s, true, null];
  if (s.screen === "home") {
    if (t === "0") return [{ ...s, screen: "bye" }, true, null];
    return [t === "1" || t === "2" ? { ...s, screen: t === "1" ? "service" : "mine", off: 0 } : s, false, null];
  }
  if (t === CH_MAIN_MENU && s.screen !== "amount" && s.screen !== "detail") return [pvStart(), false, null];
  if (t === "0") return [pvBack(s, c), false, null];
  const n = /^[0-9]{1,3}$/.test(t) ? Number(t) : 0;
  if (s.screen === "service" || s.screen === "provider" || s.screen === "offer") {
    const [shown, more] = pvList(pvRows(s, c)[1], s.off);
    if (t === CH_MORE && more) return [{ ...s, off: s.off + CH_PER_PAGE }, false, null];
    if (n < 1 || n > shown.length) return [s, false, null];
    const i = s.off + n - 1; s.off = 0;
    if (s.screen === "service") return [{ ...s, service: c.services()[i]![0], offer: null, amount: null, detail: "", screen: "provider" }, false, null];
    if (s.screen === "provider") return [pvProviderDone({ ...s, provider: c.providers(s.service!)[i]![0], offer: null, amount: null }, c), false, null];
    const offers = c.offers(s.service!, s.provider!);
    return [i >= offers.length ? { ...s, offer: null, screen: "amount" } : pvAmountDone({ ...s, offer: offers[i]![0], amount: null }, c), false, null];
  }
  if (s.screen === "amount") { const a = c.minor(t); return [a ? pvAmountDone({ ...s, amount: a }, c) : s, false, null]; }
  if (s.screen === "detail") {
    if (!t) return [s, false, null];
    s = { ...s, detail: t === "1" && c.detail(s.service!) === "phone" ? c.own : t, screen: "sign", sign: 0 };
    const q = c.quote(s); return [("signs" in q && q.signs.length) ? s : { ...s, screen: "check" }, false, null];
  }
  if (s.screen === "sign" || s.screen === "check") {
    const q = c.quote(s); if ("refused" in q || t !== "1") return [s, false, null];
    if (s.screen === "sign" && s.sign < q.signs.length) { const sign = s.sign + 1; return [{ ...s, sign, screen: sign >= q.signs.length ? "check" : "sign" }, false, null]; }
    return [{ ...s, screen: "asked" }, true, { pay: true }];
  }
  if (s.screen === "mine" && n >= 1 && n <= c.mine().slice(0, PV_LATEST).length) return [{ ...s, screen: "one", one: n - 1 }, false, null];
  return [s, false, null];
}
