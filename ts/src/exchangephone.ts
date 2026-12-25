/** LynkExchange on a basic phone (core/channels.py xc_start, xc_page and xc_step are the reference, contract/vectors/channels.v1.json
 *  proves the two agree): today's rate, tell me when a rate is reached, my alerts. No money is sent from this menu; a rate always shows
 *  its time and says when it is old. Words: web/exchange (xc_, xb_). */
import { CH_MAIN_MENU, CH_MORE, CH_PER_PAGE } from "./channels.js";
import type { ChLine } from "./channels.js";

export const XQ_MENU = ["rates", "tell", "alerts"] as const;
type XqWant = (typeof XQ_MENU)[number];
export interface XqState { screen: "menu" | "cur" | "rate" | "type" | "told" | "full" | "alerts" | "one" | "bye"; want: XqWant | ""; cur: string; id: string; off: number }
export interface XqCtx { names: Readonly<Record<XqWant | "remove", string>>; home: string; curs: readonly (readonly [code: string, name: string])[]; rate: (cur: string) => { n: string; time: string; old: boolean } | null; alerts: readonly (readonly [id: string, cur: string, n: string])[]; full: boolean; told: string; number: (text: string) => boolean }
export interface XqAction { alert?: [cur: string, typed: string]; stop?: string }
export const xqStart = (): XqState => ({ screen: "menu", want: "", cur: "", id: "", off: 0 });
export function xqPage(s: XqState, ctx: XqCtx): ChLine[] {
  const back: ChLine = ["ch_back", { n: 0 }], pick = (rows: string[]): ChLine[] => [...rows.slice(s.off, s.off + CH_PER_PAGE).map((name, i): ChLine => ["ch_s_choice", { n: i + 1, name }]), ...(rows.length > s.off + CH_PER_PAGE ? [["ch_more", { n: CH_MORE }] as ChLine] : []), back];
  switch (s.screen) {
    case "menu": return [["xc_t_rates", {}], ...XQ_MENU.map((k, i): ChLine => ["ch_s_choice", { n: i + 1, name: ctx.names[k] }]), ["ch_end", { n: 0 }]];
    case "cur": return pick(ctx.curs.map((c) => c[1]));
    case "rate": { const r = ctx.rate(s.cur); return [...(r ? [["xb_b_rate", { a: s.cur, n: r.n, b: ctx.home }] as ChLine, ["xb_changed", { time: r.time }] as ChLine, ...(r.old ? [["xc_old", {}] as ChLine] : [])] : [["xc_none", {}] as ChLine]), back]; }
    case "type": return [["xc_alert", { a: s.cur, b: ctx.home }], back];
    case "told": return [["xc_alert_on", { a: s.cur, n: ctx.told, b: ctx.home }], ["xb_b_where", {}]];
    case "full": return [["xc_full", {}], ["xc_full_how", {}], back];
    case "alerts": return ctx.alerts.length ? pick(ctx.alerts.map(([, c, n]) => `${c} 1 = ${ctx.home} ${n}`)) : [["xb_b_none", {}], back];
    case "one": return [...ctx.alerts.filter((a) => a[0] === s.id).map(([, a, n]): ChLine => ["xb_b_rate", { a, n, b: ctx.home }]), ["ch_s_choice", { n: 1, name: ctx.names.remove }], back];
    default: return [["ch_bye", {}]];
  }
}
export function xqStep(state: XqState, text: string, ctx: XqCtx): [XqState, boolean, XqAction | null] {
  const s = { ...state }, t = (text ?? "").trim(), stay = (): [XqState, boolean, null] => [s, false, null];
  if (s.screen === "menu") { if (t === "0") return [{ ...s, screen: "bye" }, true, null]; const want = /^\d+$/.test(t) ? XQ_MENU[Number(t) - 1] : undefined; return [want ? { ...s, want, off: 0, screen: want === "alerts" ? "alerts" : want === "tell" && ctx.full ? "full" : "cur" } : s, false, null]; }
  if (t === CH_MAIN_MENU && s.screen !== "told") return [xqStart(), false, null];
  if (s.screen === "cur" || s.screen === "alerts") {
    const rows = s.screen === "cur" ? ctx.curs : ctx.alerts, k = /^\d+$/.test(t) ? Number(t) : 0;
    if (t === "0") return s.off ? [{ ...s, off: s.off - CH_PER_PAGE }, false, null] : [xqStart(), false, null];
    if (t === CH_MORE && rows.length > s.off + CH_PER_PAGE) return [{ ...s, off: s.off + CH_PER_PAGE }, false, null];
    const row = k >= 1 && k <= CH_PER_PAGE ? rows[s.off + k - 1] : undefined; if (!row) return stay();
    return [s.screen === "cur" ? { ...s, cur: row[0], screen: s.want === "tell" ? "type" : "rate" } : { ...s, id: row[0], screen: "one" }, false, null];
  }
  if (s.screen === "rate" || s.screen === "full") return t === "0" ? [xqStart(), false, null] : stay();
  if (s.screen === "type") { if (t === "0") return [{ ...s, screen: "cur" }, false, null]; const n = t.replaceAll("*", "."); return ctx.number(n) ? [{ ...s, screen: "told" }, true, { alert: [s.cur, n] }] : stay(); }
  if (s.screen === "one") return t === "1" ? [{ ...s, screen: "alerts", off: 0 }, false, { stop: s.id }] : t === "0" ? [{ ...s, screen: "alerts", off: 0 }, false, null] : stay();
  return [s, true, null];
}
