/** LynkLayout on a basic phone (SEAT, build section 8): the port of seats_start, seats_page and seats_step in core/channels.py; contract/vectors/channels.v1.json
 *  proves the two agree. The menu only asks: places are booked when the payment provider confirms. Words: web/pos (ch_b_). */
import { CH_MAIN_MENU } from "./channels.js";
import type { ChLine } from "./channels.js";

export const SP_MAX = 6;
export interface SpState { screen: "sections" | "many" | "offer" | "asked" | "bye"; section: number; n: number; off: number }
/** A section: its name, its price as the person reads it, and how many are free. An offer: the places and what they cost together. */
export interface SpCtx { name: string; sections: readonly (readonly [string, string, number])[]; offers: (section: number, n: number) => readonly (readonly [string, string])[] }
export interface SpAction { ask: [number, number, number] }
export const spStart = (): SpState => ({ screen: "sections", section: -1, n: 0, off: 0 });
export function spPage(s: SpState, ctx: SpCtx): ChLine[] {
  const back: ChLine[] = [["ch_back", { n: 0 }], ["ch_main_menu", { n: CH_MAIN_MENU }]];
  if (s.screen === "sections") return [["ch_b_title", { name: ctx.name }], ...ctx.sections.map(([name, price, left], i): ChLine => [left ? "ch_b_section" : "ch_b_full", { n: i + 1, name, price, left }]), ["ch_end", { n: 0 }]];
  if (s.screen === "many") return [["ch_b_many", { max: SP_MAX }], ...back];
  if (s.screen === "offer") {
    const l = ctx.offers(s.section, s.n), o = l[s.off]; if (!o) return [["ch_b_none", {}], ...back];
    return [["ch_b_offer", { places: o[0], total: o[1] }], ["ch_b_take", { n: 1 }], ...(s.off + 1 < l.length ? [["ch_b_other", { n: 2 }] as ChLine] : []), ...back];
  }
  if (s.screen === "asked") return [["ch_b_asked", { places: ctx.offers(s.section, s.n)[s.off]?.[0] ?? "" }]];
  return [["ch_bye", {}]];
}
export function spStep(state: SpState, text: string, ctx: SpCtx): [SpState, boolean, SpAction | null] {
  const s = { ...state }, t = (text ?? "").trim(), n = /^\d+$/.test(t) ? Number(t) : 0;
  if (s.screen === "sections") { if (t === "0") return [{ ...s, screen: "bye" }, true, null]; return [ctx.sections[n - 1]?.[2] ? { ...s, screen: "many", section: n - 1 } : s, false, null]; }
  if ((s.screen === "many" || s.screen === "offer") && t === CH_MAIN_MENU) return [spStart(), false, null];
  if (s.screen === "many") { if (t === "0") return [spStart(), false, null]; return [n >= 1 && n <= SP_MAX ? { ...s, screen: "offer", n, off: 0 } : s, false, null]; }
  if (s.screen === "offer") {
    const l = ctx.offers(s.section, s.n); if (t === "0") return [{ ...s, screen: "many", off: 0 }, false, null];
    if (t === "1" && s.off < l.length) return [{ ...s, screen: "asked" }, true, { ask: [s.section, s.n, s.off] }];
    return [t === "2" && s.off + 1 < l.length ? { ...s, off: s.off + 1 } : s, false, null];
  }
  return [s, true, null];
}
