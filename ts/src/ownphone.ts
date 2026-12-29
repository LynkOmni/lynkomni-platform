/** Where is my vehicle? on a basic phone (LynkMotion and LynkGuard, build section 7B): the port of own_start, own_page and own_step in
 *  core/channels.py; contract/vectors/channels.v1.json proves the two agree. Nothing is said before the PIN, a place is given in words and
 *  never as a map position, and a vehicle is never stopped from here. Words: web/pos (ow_). */
import { CH_MAIN_MENU, CH_MORE, CH_PER_PAGE } from "./channels.js";
import type { ChLine } from "./channels.js";

export interface OwWhere { name: string; place: string | null; km: number | null; min: number | null; moving: boolean; theft: boolean }
export interface OwState { screen: "pin" | "wrong" | "locked" | "list" | "one" | "sure" | "on" | "bye"; id: string; off: number; quiet: boolean }
export interface OwCtx { vehicles: readonly (readonly [string, string])[]; where: (id: string) => OwWhere; names: { stolen: string; sure: string }; left: number; pin: (typed: string) => "ok" | "duress" | "wrong" | "locked" }
export type OwAct = { duress: true } | { theft: string };
export const owStart = (): OwState => ({ screen: "pin", id: "", off: 0, quiet: false });
export function owPage(s: OwState, ctx: Omit<OwCtx, "pin">): ChLine[] {
  const end: ChLine = ["ch_end", { n: 0 }], back: ChLine[] = [["ch_back", { n: 0 }], ["ch_main_menu", { n: CH_MAIN_MENU }]];
  if (s.screen === "pin" || s.screen === "wrong") return [...(s.screen === "wrong" ? [["bp_wrong_pin", { left: ctx.left }] as ChLine] : []), ["ppl_door_pin", {}], end];
  if (s.screen === "locked") return [["bp_locked", {}]];
  if (s.screen === "list") {
    const rows = s.quiet ? [] : ctx.vehicles;
    return [[rows.length ? "ow_title" : "ow_none", {}], ...rows.slice(s.off, s.off + CH_PER_PAGE).map((x, i): ChLine => ["ch_s_choice", { n: i + 1, name: x[1] }]), ...(rows.length > s.off + CH_PER_PAGE ? [["ch_more", { n: CH_MORE }] as ChLine] : []), s.off ? ["ch_back", { n: 0 }] : end];
  }
  if (s.screen === "one") {
    const w = ctx.where(s.id), said: ChLine[] = w.min === null ? [["ow_unknown", { name: w.name }]] : [w.place === null ? ["ow_somewhere", { name: w.name }] : w.km! < 1 ? ["ow_near", { name: w.name, place: w.place }] : ["ow_far", { name: w.name, n: w.km!, place: w.place }], [w.moving ? "ow_moving" : "ow_still", { n: w.min }]];
    return [...said, w.theft ? ["ow_on", {}] : ["ch_s_choice", { n: 1, name: ctx.names.stolen }], ...back];
  }
  if (s.screen === "sure") return [["ch_s_choice", { n: 1, name: ctx.names.sure }], ...back];
  return s.screen === "on" ? [["ow_on", {}]] : [["ch_bye", {}]];
}
export function owStep(state: OwState, text: string, ctx: OwCtx): [OwState, boolean, OwAct | null] {
  const s = { ...state }, t = (text ?? "").trim(), n = /^\d+$/.test(t) ? Number(t) : 0;
  if (s.screen === "pin" || s.screen === "wrong") {
    if (t === "0") return [{ ...s, screen: "bye" }, true, null];
    const r = ctx.pin(t); return [{ ...s, screen: r === "ok" || r === "duress" ? "list" : r, quiet: r === "duress" }, r === "locked", r === "duress" ? { duress: true } : null];
  }
  if (t === CH_MAIN_MENU && (s.screen === "one" || s.screen === "sure")) return [{ ...s, screen: "list", id: "", off: 0 }, false, null];
  if (s.screen === "list") {
    const rows = s.quiet ? [] : ctx.vehicles;
    if (t === "0") return s.off ? [{ ...s, off: s.off - CH_PER_PAGE }, false, null] : [{ ...s, screen: "bye" }, true, null];
    if (t === CH_MORE && rows.length > s.off + CH_PER_PAGE) return [{ ...s, off: s.off + CH_PER_PAGE }, false, null];
    return n >= 1 && n <= CH_PER_PAGE && s.off + n <= rows.length ? [{ ...s, screen: "one", id: rows[s.off + n - 1]![0] }, false, null] : [s, false, null];
  }
  if (s.screen === "one") return t === "0" ? [{ ...s, screen: "list", id: "" }, false, null] : [t === "1" && !ctx.where(s.id).theft ? { ...s, screen: "sure" } : s, false, null];
  if (s.screen === "sure") return t === "0" ? [{ ...s, screen: "one" }, false, null] : t === "1" ? [{ ...s, screen: "on" }, true, { theft: s.id }] : [s, false, null];
  return [s, true, null];
}
