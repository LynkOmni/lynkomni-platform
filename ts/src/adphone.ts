/** LynkAds on a phone with buttons only (build section 12): the TypeScript twin of core/ad_phone.py, on contract/vectors/ad-phone.v1.json. Start an ad for one of
 *  the shop's own products, see it, stop it; the most it can cost is said before the yes, and the yes is the PIN. */
import { CH_MAIN_MENU, CH_MORE } from "./channels.js";
import type { ChLine } from "./channels.js";

const AF_PER_PAGE = 4;                                                             // product names are long, and a page holds about 182 letters
export const AF_DAYS = [3, 7, 14] as const, AF_A_DAY = [100, 200, 500] as const;                    // US cents a day; shown in the shop's own money
export type AfScreen = "menu" | "item" | "cents" | "days" | "sure" | "wrong" | "ads" | "one" | "sent" | "stopping" | "locked" | "bye";
export interface AfState { screen: AfScreen; off: number; item: string; cents: number; days: number; id: string }
type AfRow = readonly [id: string, name: string];
export interface AfCtx { names: Readonly<Record<"new" | "mine" | "stop", string>>; items: readonly AfRow[]; ads: readonly AfRow[]; money: (cents: number) => string; one: (id: string) => { spent: number; most: number; state: "on" | "off" }; left: number; pin: (typed: string) => "ok" | "wrong" | "locked" }
export interface AfAction { start?: [item: string, cents: number, days: number]; stop?: string }
export const afStart = (): AfState => ({ screen: "menu", off: 0, item: "", cents: 0, days: 0, id: "" });
const AF_UP: Readonly<Partial<Record<AfScreen, AfScreen>>> = { item: "menu", ads: "menu", cents: "item", days: "cents", sure: "days", wrong: "days", one: "ads" };

export function afPage(s: AfState, ctx: AfCtx): ChLine[] {
  const back: ChLine = ["ch_back", { n: 0 }], say = (names: readonly string[]): ChLine[] => names.map((name, i): ChLine => ["ch_s_choice", { n: i + 1, name }]);
  const row = (rows: readonly AfRow[]): ChLine[] => [...say(rows.slice(s.off, s.off + AF_PER_PAGE).map((x) => x[1])), ...(rows.length > s.off + AF_PER_PAGE ? [["ch_more", { n: CH_MORE }] as ChLine] : [])];
  switch (s.screen) {
    case "menu": return [["adp_title", {}], ...say([ctx.names.new, ctx.names.mine]), ["ch_end", { n: 0 }]];
    case "item": return [["adp_ph_which", {}], ...row(ctx.items), back];
    case "cents": return [["adp_ph_day", {}], ...say(AF_A_DAY.map(ctx.money)), back];
    case "days": return [["adp_ph_days", {}], ...say(AF_DAYS.map(String)), back];
    case "sure": case "wrong": return [...(s.screen === "wrong" ? [["bp_wrong_pin", { left: ctx.left }] as ChLine] : []), ["adp_ph_most", { n: ctx.money(s.cents * s.days), d: s.days }], ["bp_enter_pin", {}], back];
    case "ads": return ctx.ads.length ? [...row(ctx.ads), back] : [["adp_none", {}], back];
    case "one": { const x = ctx.one(s.id); return [[x.state === "on" ? "adp_s_approved" : "adp_o_stopped", {}], ["adp_ph_spent", { n: ctx.money(x.spent), m: ctx.money(x.most) }], ...(x.state === "on" ? say([ctx.names.stop]) : []), back]; }
    case "sent": return [["adp_o_sent", {}]]; case "stopping": return [["adp_b_stopping", {}]]; case "locked": return [["bp_locked", {}]];
    default: return [["ch_bye", {}]];
  }
}
export function afStep(state: AfState, text: string, ctx: AfCtx): [AfState, boolean, AfAction | null] {
  const s = { ...state }, t = text.trim(), n = /^\d{1,2}$/.test(t) ? Number(t) : -1, go = (screen: AfScreen, more: Partial<AfState> = {}): [AfState, boolean, null] => [{ ...s, ...more, screen }, false, null], stay = (): [AfState, boolean, null] => [s, false, null];
  if (s.screen === "menu") return t === "0" ? [{ ...s, screen: "bye" }, true, null] : n === 1 ? go("item", { off: 0 }) : n === 2 ? go("ads", { off: 0 }) : stay();
  const up = AF_UP[s.screen]; if (!up) return [s, true, null]; if (t === CH_MAIN_MENU) return [afStart(), false, null]; if (t === "0") return go(up, { off: 0 });
  if (s.screen === "item" || s.screen === "ads") {
    const rows = s.screen === "item" ? ctx.items : ctx.ads; if (t === CH_MORE && rows.length > s.off + AF_PER_PAGE) return go(s.screen, { off: s.off + AF_PER_PAGE });
    const x = n >= 1 && n <= AF_PER_PAGE ? rows[s.off + n - 1] : undefined; return !x ? stay() : s.screen === "item" ? go("cents", { item: x[0] }) : go("one", { id: x[0] });
  }
  if (s.screen === "cents") return AF_A_DAY[n - 1] ? go("days", { cents: AF_A_DAY[n - 1]! }) : stay();
  if (s.screen === "days") return AF_DAYS[n - 1] ? go("sure", { days: AF_DAYS[n - 1]! }) : stay();
  if (s.screen === "sure" || s.screen === "wrong") { const r = ctx.pin(t); return r === "ok" ? [{ ...s, screen: "sent" }, true, { start: [s.item, s.cents, s.days] }] : r === "locked" ? [{ ...s, screen: "locked" }, true, null] : go("wrong"); }
  return n === 1 && ctx.one(s.id).state === "on" ? [{ ...s, screen: "stopping" }, true, { stop: s.id }] : stay();
}
