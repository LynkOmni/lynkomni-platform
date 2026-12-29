/** A village's shares for a family with a basic phone (section 8, task HOM-28): the port of share_start, share_page and share_step in core/channels.py; contract/vectors/channels.v1.json proves the two
 *  agree. A family hears its own part and the sums to check it by, never another family's. Words: web/pos (ch_v_). */
import { CH_MAIN_MENU } from "./channels.js";
import type { ChLine } from "./channels.js";

export interface VpMonth { month: string; nights: number; meals: number; amount: string; income: string; fund: string }
export interface VpState { screen: "month" | "said" | "bye"; i: number }
export interface VpCtx { name: string; months: readonly VpMonth[] }
export const vpStart = (): VpState => ({ screen: "month", i: 0 });
export function vpPage(s: VpState, ctx: VpCtx): ChLine[] {
  if (!ctx.months.length) return [["ch_v_none", {}]]; if (s.screen === "said") return [["ch_v_said", {}]]; if (s.screen === "bye") return [["ch_bye", {}]]; const x = ctx.months[s.i]!;
  return [["ch_v_month", { name: ctx.name, month: x.month, nights: x.nights, meals: x.meals }], ["ch_v_part", { amount: x.amount }], ["ch_v_all", { income: x.income, fund: x.fund }], ...(s.i === 0 && ctx.months.length > 1 ? [["ch_v_last", { n: 1 }] as ChLine] : []), ["ch_v_wrong", { n: 2 }], [s.i ? "ch_back" : "ch_end", { n: 0 }], ...(s.i ? [["ch_main_menu", { n: CH_MAIN_MENU }] as ChLine] : [])];
}
export function vpStep(state: VpState, text: string, ctx: VpCtx): [VpState, boolean, { doubt: number } | null] {
  const s = { ...state }, t = (text ?? "").trim(); if (!ctx.months.length || s.screen !== "month") return [s, true, null];
  if (t === CH_MAIN_MENU || (t === "0" && s.i)) return [vpStart(), false, null]; if (t === "0") return [{ ...s, screen: "bye" }, true, null];
  if (t === "1" && s.i === 0 && ctx.months.length > 1) return [{ ...s, i: 1 }, false, null]; return t === "2" ? [{ ...s, screen: "said" }, true, { doubt: s.i }] : [s, false, null];
}
