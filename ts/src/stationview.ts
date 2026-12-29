/** What every LynkStation screen shows of a pump, a charger and a fill (STATION UPDATE, master blueprint 88.3 to 88.5): the state in a
 *  word and an icon, never by colour alone, the exact quantity and the exact amount. Words: web/station (prefix fu_); styles
 *  web/shell/station.css. A screen never draws a pump or a charger of its own. */
import type { FuGrade, FuUnit } from "./station.js";
import type { FuCharge } from "./stationcharge.js";
import type { FuFill, LiveStation } from "./stationlive.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface FvCtx { t: Tf; icon: (id: string) => string; money: (n: number) => string; /** A price for one unit: thousandths of the smallest coin. */ price: (n: number) => string; num: (n: number, places: number) => string }
const fvEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Every reason of the engine in the station's words. */
export const FV_WHY: Record<string, string> = { fu_why_role: "fd_ask_manager", fu_why_busy: "fu_w_busy", fu_why_unpaid: "fu_w_unpaid", fu_why_amount: "ga_bad_amount", fu_why_twice: "fu_w_twice", fu_why_fill: "fu_w_twice", fu_why_ref: "fu_w_ref", fu_why_second: "fu_w_second", fu_why_differs: "fu_w_differs", fu_why_stopped: "fu_w_stopped", fu_why_price_first: "fu_w_price_first", fu_why_grade: "fu_which_fuel", fu_why_reading: "fu_w_reading", fu_why_quality: "fu_w_quality", fu_why_room: "fu_w_room", fu_why_open: "fu_w_open", fu_why_truck: "fu_w_twice", fu_why_supplier: "fu_w_supplier", fu_why_cylinder: "fu_w_cylinder", fu_why_expired: "fu_w_expired", fu_why_back: "fu_w_back", fu_why_code: "fu_w_code", fu_why_code_locked: "fu_w_code_locked", fu_why_van: "fu_w_van", fu_why_day: "fu_w_day", fu_why_order: "fu_w_order" };
export const FV_GRADE: Partial<Record<FuGrade, string>> = { petrol: "fu_g_petrol", diesel: "fu_g_diesel" };
const FV_UNIT: Record<FuUnit, string> = { litre: "fu_u_litre", us_gallon: "fu_u_us_gallon", imperial_gallon: "fu_u_imperial_gallon", kilogram: "fu_u_kilogram", kwh: "fu_u_kwh" };
const FV_PER: Record<FuUnit, string> = { litre: "fu_p_litre", us_gallon: "fu_p_us_gallon", imperial_gallon: "fu_p_imperial_gallon", kilogram: "fu_p_kilogram", kwh: "fu_p_kwh" };
export const fvQty = (c: FvCtx, qty: number, unit: FuUnit): string => c.t(FV_UNIT[unit], { n: c.num(qty, 3) });
export const fvPer = (c: FvCtx, price: number, unit: FuUnit): string => c.t(FV_PER[unit], { price: c.price(price) });

export type FvLook = { word: string; icon: string; tone: "calm" | "busy" | "ask" | "stop" };
/** One word for a pump: what waits for the cashier comes before what the pump does. */
export function fvPumpLook(s: LiveStation, pump: string): FvLook {
  const p = s.now_[pump]!, back = s.fills.some((f) => f.pump === pump && f.back?.state === "due");
  if (p.state === "stopped") return { word: "fu_s_stopped", icon: "ui-close", tone: "stop" }; if (p.state === "filling") return { word: "fu_s_filling", icon: "ui-sync", tone: "busy" };
  if (p.state === "nozzle_up") return { word: p.need ? "fu_s_card_waits" : "fu_s_nozzle_up", icon: "ui-bell", tone: "ask" }; if (s.unpaid(pump).length) return { word: "fu_s_to_pay", icon: "ui-receipt", tone: "ask" }; if (back) return { word: "fu_s_owed", icon: "ui-undo", tone: "ask" };
  return p.need || p.held ? { word: "fu_s_ready", icon: "ui-check", tone: "busy" } : { word: "fu_s_free", icon: "ui-check", tone: "calm" };
}
export function fvChargeLook(c: FuCharge | undefined, due: number, halted = false): FvLook {
  if (halted && !(c && c.state === "done" && due > 0)) return { word: "fu_s_stopped", icon: "ui-close", tone: "stop" };
  if (!c || c.state === "done") return c && due > 0 ? { word: "fu_s_to_pay", icon: "ui-receipt", tone: "ask" } : { word: "fu_s_free", icon: "ui-check", tone: "calm" };
  return c.state === "stopped" ? { word: "fu_s_stopped", icon: "ui-close", tone: "stop" } : c.state === "idle" ? { word: "fu_s_full", icon: "ui-bell", tone: "ask" } : c.state === "waiting_power" ? { word: "fu_s_power", icon: "ui-clock", tone: "busy" } : { word: "fu_s_charging", icon: "ui-bolt", tone: "busy" };
}
export const fvState = (c: FvCtx, l: FvLook): string => `<span class="fv-state fv-${l.tone}">${c.icon(l.icon)}<span>${fvEsc(c.t(l.word))}</span></span>`;
const fvTile = (c: FvCtx, act: string, name: string, l: FvLook, lines: readonly string[]): string => `<button class="fv-tile" data-act="${fvEsc(act)}"><strong>${fvEsc(name)}</strong>${fvState(c, l)}${lines.filter(Boolean).map((x) => `<span class="fv-line"><bdi>${fvEsc(x)}</bdi></span>`).join("")}</button>`;
export function fvPumpTile(c: FvCtx, s: LiveStation, pump: string, n: number, act: string): string {
  const p = s.now_[pump]!, u = s.unpaid(pump), nz = p.nozzle ? s.s.pumps.flatMap((x) => x.nozzles).find((x) => x.id === p.nozzle) : undefined, owed = s.fills.filter((f) => f.pump === pump && f.back?.state === "due").reduce((a, f) => a + f.back!.amount, 0);
  const lines = nz && p.state !== "nozzle_up" ? [c.t(FV_GRADE[nz.grade] ?? "fu_g_petrol"), fvQty(c, p.qty, s.s.unit), c.money(s.running(pump))] : u.length ? [c.money(u.reduce((a, f) => a + s.due(f), 0))] : owed ? [c.money(owed)] : p.need ? [c.money(p.need.money)] : [];
  return fvTile(c, act, c.t("fu_pump", { n }), fvPumpLook(s, pump), lines);
}
export function fvChargeTile(c: FvCtx, x: FuCharge | undefined, wh: number, due: number, n: number, act: string, halted = false): string {
  return fvTile(c, act, c.t("fu_charger", { n }), fvChargeLook(x, due, halted), x && (x.state !== "done" || due > 0) ? [fvQty(c, wh, "kwh"), x.state === "charging" ? c.t("fu_kw", { n: c.num(x.watts, 3) }) : due > 0 ? c.money(due) : ""] : []);
}
/** One finished fill: what, how much, at which price. */
export const fvFill = (c: FvCtx, s: LiveStation, f: FuFill): string => `<div class="fv-fill"><strong><bdi>${fvEsc(c.money(f.amount))}</bdi></strong><span class="sub">${fvEsc([c.t(FV_GRADE[f.grade] ?? "fu_g_petrol"), fvQty(c, f.qty, s.s.unit), fvPer(c, f.price, s.s.unit)].join(" · "))}</span>${f.flags.includes("meter_gap") ? `<span class="fv-check">${c.icon("ui-warning")}<span>${fvEsc(c.t("fu_meter_gap"))}</span></span>` : ""}</div>`;
/** One word for a customer's order. */
export const FV_ORDER: Record<string, FvLook> = { placed: { word: "fu_o_placed", icon: "ui-clock", tone: "ask" }, accepted: { word: "fu_o_accepted", icon: "ui-check", tone: "calm" }, on_the_way: { word: "fu_t_on_the_way", icon: "ui-route", tone: "busy" }, delivered: { word: "fu_o_delivered", icon: "ui-check", tone: "ask" }, paid: { word: "fu_o_paid", icon: "ui-check", tone: "calm" }, refused: { word: "fu_refused", icon: "ui-close", tone: "stop" }, cancelled: { word: "fu_o_cancelled", icon: "ui-close", tone: "stop" } };
