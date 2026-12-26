/** Requests from a layout for a seller with a basic phone (LL piece 11, build section 8): the port of hire_start, hire_page and hire_step in core/channels.py;
 *  contract/vectors/channels.v1.json proves the two agree. The seller's yes needs the PIN and is written by the cloud. Words: web/pos (ch_h_). */
import { CH_MAIN_MENU } from "./channels.js";
import type { ChLine } from "./channels.js";

const HP_PAGE = 6;
export interface HpAsk { what: string; day: string; area: string; people: number; price: string; share: string; gets: string }
export interface HpState { screen: "list" | "one" | "pin" | "said" | "bye"; i: number; yes: boolean }
export interface HpCtx { requests: readonly HpAsk[]; pin_ok: (t: string) => boolean }
export const hpStart = (): HpState => ({ screen: "list", i: -1, yes: false });
export function hpPage(s: HpState, ctx: Pick<HpCtx, "requests">): ChLine[] {
  const l = ctx.requests.slice(0, HP_PAGE), back: ChLine[] = [["ch_back", { n: 0 }], ["ch_main_menu", { n: CH_MAIN_MENU }]];
  if (s.screen === "list") return [...(l.length ? [["ch_h_title", { n: ctx.requests.length }] as ChLine, ...l.map((x, i): ChLine => ["ch_h_one", { n: i + 1, what: x.what, day: x.day, people: x.people }])] : [["ch_h_none", {}] as ChLine]), ["ch_end", { n: 0 }]];
  if (s.screen === "one") { const x = l[s.i]!; return [["ch_h_ask", { what: x.what, day: x.day, area: x.area, people: x.people }], ["ch_h_money", { price: x.price, share: x.share, gets: x.gets }], ["ch_h_yes", { n: 1 }], ["ch_h_no", { n: 2 }], ...back]; }
  if (s.screen === "pin") return [["ch_h_pin", {}], ...back]; if (s.screen === "said") return [[s.yes ? "ch_h_said_yes" : "ch_h_said_no", {}]]; return [["ch_bye", {}]];
}
export function hpStep(state: HpState, text: string, ctx: HpCtx): [HpState, boolean, { reply: [number, boolean] } | null] {
  const s = { ...state }, t = (text ?? "").trim(), n = /^\d+$/.test(t) ? Number(t) : 0;
  if (s.screen === "list") return t === "0" ? [{ ...s, screen: "bye" }, true, null] : [n >= 1 && n <= Math.min(HP_PAGE, ctx.requests.length) ? { ...s, screen: "one", i: n - 1 } : s, false, null];
  if ((s.screen === "one" || s.screen === "pin") && t === CH_MAIN_MENU) return [hpStart(), false, null];
  if (s.screen === "one") return t === "0" ? [hpStart(), false, null] : [t === "1" || t === "2" ? { ...s, screen: "pin", yes: t === "1" } : s, false, null];
  if (s.screen === "pin") return t === "0" ? [{ ...s, screen: "one" }, false, null] : ctx.pin_ok(t) ? [{ ...s, screen: "said" }, true, { reply: [s.i, s.yes] }] : [s, false, null];
  return [s, true, null];
}
