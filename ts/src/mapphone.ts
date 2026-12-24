/** LynkMap on a basic phone (MAP 20 and 49; core/channels.py map_start, map_page and map_step are the reference, contract/vectors/channels.v1.json
 *  proves the two agree): the person types where they are and picks what they need. No device location is used, asked for or kept.
 *  Words: web/map (mp_f_, mp_h_). */
import { CH_MAIN_MENU, CH_MORE } from "./channels.js";
import type { ChLine } from "./channels.js";

export const MF_NEEDS = ["clinic", "pharmacy", "fuel"] as const, MF_PAGE = 3;
export type MfNeed = (typeof MF_NEEDS)[number];
/** The words of this menu that come through a variable name, kept with the page. */
export const MF_WORDS = ["mp_nothing", "mp_f_where", "mp_f_need", "mp_h_near", "mp_h_clinic", "mp_h_pharmacy", "mp_h_fuel", "mp_h_unknown", "mp_v_open", "mp_v_closed"] as const;
export interface MfState { screen: "where" | "lost" | "need" | "near" | "bye"; place: string; need: MfNeed | ""; off: number }
export interface MfCtx { names: Readonly<Record<MfNeed, string>>; place: (text: string) => string | null; find: (place: string, need: MfNeed) => string[] }
export const mfStart = (): MfState => ({ screen: "where", place: "", need: "", off: 0 });
export function mfPage(s: MfState, ctx: MfCtx): ChLine[] {
  if (s.screen === "where" || s.screen === "lost") return [...(s.screen === "lost" ? [["mp_nothing", {}] as ChLine] : []), ["mp_f_where", {}], ["ch_end", { n: 0 }]];
  if (s.screen === "need") return [["mp_f_need", { place: s.place }], ...MF_NEEDS.map((k, i): ChLine => ["ch_s_choice", { n: i + 1, name: ctx.names[k] }]), ["ch_back", { n: 0 }]];
  if (s.screen === "near") { const rows = ctx.find(s.place, s.need as MfNeed), shown = rows.slice(s.off, s.off + MF_PAGE); return [...(shown.length ? shown.map((x, i): ChLine => ["ch_s_choice", { n: s.off + i + 1, name: x }]) : [["mp_nothing", {}] as ChLine]), ...(s.off + MF_PAGE < rows.length ? [["ch_more", { n: CH_MORE }] as ChLine] : []), ["ch_back", { n: 0 }], ["ch_main_menu", { n: CH_MAIN_MENU }]]; }
  return [["ch_bye", {}]];
}
export function mfStep(state: MfState, text: string, ctx: MfCtx): [MfState, boolean] {
  const s = { ...state }, t = (text ?? "").trim();
  if (s.screen === "where" || s.screen === "lost") { if (t === "0") return [{ ...s, screen: "bye" }, true]; const name = t ? ctx.place(t) : null; return [name ? { ...s, screen: "need", place: name } : { ...s, screen: "lost" }, false]; }
  if (s.screen === "need") { if (t === "0") return [mfStart(), false]; const k = /^\d$/.test(t) ? MF_NEEDS[Number(t) - 1] : undefined; return [k ? { ...s, screen: "near", need: k, off: 0 } : s, false]; }
  if (s.screen === "near") { if (t === CH_MAIN_MENU) return [mfStart(), false]; if (t === "0") return [{ ...s, screen: "need" }, false]; if (t === String(CH_MORE) && s.off + MF_PAGE < ctx.find(s.place, s.need as MfNeed).length) return [{ ...s, off: s.off + MF_PAGE }, false]; return [s, false]; }
  return [s, true];
}
