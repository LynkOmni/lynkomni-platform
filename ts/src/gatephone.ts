/** LynkGate on a basic phone (core/channels.py gate_start, gate_page and gate_step are the reference, contract/vectors/channels.v1.json
 *  proves the two agree): open my gate, my balance, a code for a visitor, pay a road charge by plate. Opening and making a code need the
 *  PIN every time; a charge is paid only when the provider says so. Words: web/gate (ga_). */
import type { ChLine } from "./channels.js";

export const GB_MENU = ["open", "balance", "visitor", "plate"] as const;
type GbWant = (typeof GB_MENU)[number];
export interface GbState { screen: "menu" | "pin" | GbWant | "owed" | "asked" | "bye"; want: GbWant | ""; plate: string }
export interface GbCtx { place: string; names: Readonly<Record<GbWant | "pay", string>>; balance: string | null; opened: boolean; code: readonly [string, string] | null; owed: (plate: string) => string | null; pinOk: (t: string) => boolean; pinDuress?: (t: string) => boolean }
export interface GbAction { open?: true; visitor?: true; pay?: string; duress?: true }
export const gbStart = (): GbState => ({ screen: "menu", want: "", plate: "" });
export function gbPage(s: GbState, ctx: GbCtx): ChLine[] {
  const back: ChLine = ["ch_back", { n: 0 }];
  switch (s.screen) {
    case "menu": return [["ga_b_title", { place: ctx.place }], ...GB_MENU.map((k, i): ChLine => ["ch_s_choice", { n: i + 1, name: ctx.names[k] }]), ["ch_end", { n: 0 }]];
    case "pin": return [["ppl_door_pin", {}]];
    case "open": return [[ctx.opened ? "ga_opened" : "ga_b_not_open", {}]];
    case "balance": return [ctx.balance !== null ? ["ga_p_balance", { amount: ctx.balance }] : ["ga_k_no_account", {}], back];
    case "visitor": return [ctx.code ? ["ga_b_code", { code: ctx.code[0], time: ctx.code[1] }] : ["ga_b_no_code", {}]];
    case "plate": return [["ga_b_plate", {}], back];
    case "owed": { const due = ctx.owed(s.plate); return due ? [["ga_to_pay", { amount: due }], ["ch_s_choice", { n: 1, name: ctx.names.pay }], back] : [["ga_k_no_charge", {}], back]; }
    case "asked": return [["ga_b_approve", {}]];
    default: return [["ch_bye", {}]];
  }
}
export function gbStep(state: GbState, text: string, ctx: GbCtx): [GbState, boolean, GbAction | null] {
  const s = { ...state }, t = (text ?? "").trim();
  if (s.screen === "menu") { if (t === "0") return [{ ...s, screen: "bye" }, true, null]; const want = /^\d$/.test(t) ? GB_MENU[Number(t) - 1] : undefined; return [want ? { ...s, want, screen: want === "open" || want === "visitor" ? "pin" : want } : s, false, null]; }
  if (s.screen === "pin") {
    const duress = ctx.pinDuress?.(t) ?? false; if (!duress && !ctx.pinOk(t)) return [gbStart(), false, null];   // a wrong PIN opens nothing
    const want = s.want as "open" | "visitor"; return [{ ...s, screen: want }, true, { [want]: true, ...(duress ? { duress: true as const } : {}) }];
  }
  if (s.screen === "plate") return t === "0" ? [gbStart(), false, null] : [t ? { ...s, plate: t.slice(0, 20), screen: "owed" } : s, false, null];
  if (s.screen === "owed") return t === "0" ? [gbStart(), false, null] : t === "1" && ctx.owed(s.plate) ? [{ ...s, screen: "asked" }, true, { pay: s.plate }] : [s, false, null];
  if (s.screen === "balance") return t === "0" ? [gbStart(), false, null] : [s, false, null];
  return [s, true, null];
}
