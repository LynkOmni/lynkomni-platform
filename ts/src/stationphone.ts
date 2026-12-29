/** LynkStation on a phone with no apps (USSD, text or a call; build section 9, blueprint 88.4): the TypeScript port of core/station_phone.py,
 *  proved by contract/vectors/station-phone.v1.json. The owner's tank levels and today's sales, an attendant's meter readings, a customer's
 *  order. What belongs to the station needs the PIN; a reading that cannot be right is asked again; the code of an order is shown once. */
import { CH_MAIN_MENU, CH_MORE } from "./channels.js";
import type { ChLine } from "./channels.js";

export const SB_PAGE = 4;
const SB_LOCKED: readonly string[] = ["tanks", "today", "meters"], SB_MOST = 99;
export type SbItem = "tanks" | "today" | "meters" | "order" | "orders";
export interface SbState { screen: string; want: string; off: number; at: number; read: [number, string][]; bad: boolean; good: string; qty: number; back: number; day: number; id: string; duress: boolean }
type SbRows = readonly (readonly [string, string])[];
export interface SbCtx {
  place: string; can: readonly SbItem[]; names: Readonly<Record<SbItem | "send" | "send_order" | "cancel", string>>; tanks: SbRows; today: SbRows; total: string; meters: readonly (readonly [string, string, string])[]; goods: SbRows; good: (id: string) => { gas: boolean; least: string; most: string };
  days: readonly (readonly [number, string])[]; quote: (id: string, qty: number, back: number) => { what: string; total: string; fee: string; deposit: string } | null; address: boolean; code: string; orders: readonly (readonly [string, string, string, boolean])[];
  pin_ok: (t: string) => boolean; pin_duress?: (t: string) => boolean; reading: (meter: string, t: string) => readonly [number, string] | null; amount: (good: string, t: string) => number | null;
}
export interface SbAction { readings?: [string, number][]; order?: [string, number, number, number]; cancel?: string; duress?: true }
export const sbStart = (): SbState => ({ screen: "menu", want: "", off: 0, at: 0, read: [], bad: false, good: "", qty: 0, back: 0, day: 0, id: "", duress: false });

export function sbPage(s: SbState, ctx: SbCtx): ChLine[] {
  const back: ChLine = ["ch_back", { n: 0 }], cut = <T>(r: readonly T[]): readonly T[] => r.slice(s.off, s.off + SB_PAGE), choice = (n: number, name: string): ChLine => ["ch_s_choice", { n, name }];
  const more = (r: readonly unknown[]): ChLine[] => (r.length > s.off + SB_PAGE ? [["ch_more", { n: CH_MORE }]] : []), pick = (r: readonly (readonly unknown[])[]): ChLine[] => [...cut(r).map((x, i) => choice(i + 1, String(x[1]))), ...more(r)], lines = (r: SbRows): ChLine[] => [...cut(r).map((x): ChLine => ["fu_b_line", { name: x[0], text: x[1] }]), ...more(r)];
  switch (s.screen) {
    case "menu": return [["fu_b_title", { place: ctx.place }], ...ctx.can.map((k, i) => choice(i + 1, ctx.names[k])), ["ch_end", { n: 0 }]];
    case "pin": return [["ppl_door_pin", {}], back];
    case "tanks": return [...lines(ctx.tanks), back];
    case "today": return [...lines(ctx.today), ["fu_b_total", { amount: ctx.total }], back];
    case "read": { const m = ctx.meters[s.at]!; return [...(s.bad ? [["fu_w_reading", {}] as ChLine] : []), ["fu_b_read", { name: m[1], last: m[2] }], back]; }
    case "check": return [...lines(s.read.map((r, i) => [ctx.meters[i]![1], r[1]] as const)), choice(1, ctx.names.send), back];
    case "saved": return [["fu_reading_saved", {}]];
    case "no_address": return [["fu_b_address", {}], back];
    case "good": return [["fu_y_what", {}], ...pick(ctx.goods), back];
    case "qty": { const g = ctx.good(s.good); return [...(s.bad ? [["fu_w_amount", {}] as ChLine] : []), [g.gas ? "fu_y_count" : "fu_y_how_much", {}], ...(g.gas ? [] : [["fu_y_between", { a: g.least, b: g.most }] as ChLine]), back]; }
    case "empties": return [["fu_y_empties", {}]];
    case "day": return [["fu_y_day", {}], ...pick(ctx.days), back];
    case "sure": { const q = ctx.quote(s.good, s.qty, s.back); if (!q) return [["fu_w_amount", {}], back]; return [["fu_b_line", { name: q.what, text: q.total }], ["fu_b_fee", { fee: q.fee }], ctx.good(s.good).gas ? ["fu_deposit", { amount: q.deposit }] : ["fu_y_most", {}], choice(1, ctx.names.send_order), back]; }
    case "placed": return [["fu_o_placed", {}], ["fu_b_code", { code: ctx.code }], ["fu_b_once", {}], ["fu_y_code_how", {}]];
    case "orders": return ctx.orders.length ? [...pick(ctx.orders), back] : [["fu_y_none", {}], back];
    case "one": { const o = ctx.orders.find((x) => x[0] === s.id); return o ? [["fu_b_line", { name: o[1], text: o[2] }], ...(o[3] ? [choice(1, ctx.names.cancel)] : []), back] : [["fu_y_none", {}], back]; }
    case "cancelled": return [["fu_o_cancelled", {}]];
    default: return [["ch_bye", {}]];
  }
}
const SB_BACK: Readonly<Record<string, string>> = { tanks: "menu", today: "menu", no_address: "menu", good: "menu", qty: "good", orders: "menu", one: "orders" };
export function sbStep(was: SbState, text: string, ctx: SbCtx): [SbState, boolean, SbAction | null] {
  const s: SbState = { ...was }, t = (text ?? "").trim(), scr = s.screen, n = /^[0-9]{1,2}$/.test(t) ? Number(t) : -1, same: [SbState, boolean, null] = [s, false, null];
  const go = (to: string, more: Partial<SbState> = {}, action: SbAction | null = null, ends = false): [SbState, boolean, SbAction | null] => [{ ...s, screen: to, off: 0, bad: false, ...more }, ends, action];
  if (scr === "menu") {
    if (t === "0") return go("bye", {}, null, true); const want = ctx.can[n - 1]; if (!want) return same;
    return SB_LOCKED.includes(want) ? go("pin", { want }) : want === "orders" ? go("orders") : go(ctx.address ? "good" : "no_address");
  }
  if (t === CH_MAIN_MENU && !["read", "qty", "empties"].includes(scr)) return [sbStart(), false, null];   // where a number is typed, 00 is a number
  if (scr === "pin") {
    if (t === "0") return [sbStart(), false, null]; const duress = ctx.pin_duress?.(t) ?? false; if (!duress && !ctx.pin_ok(t)) return [sbStart(), false, null];   // a wrong PIN shows nothing
    const act: SbAction | null = duress ? { duress: true } : null; return s.want !== "meters" ? go(s.want, { duress }, act) : go(ctx.meters.length ? "read" : "menu", { duress, at: 0, read: [] }, act);
  }
  const rows: readonly (readonly unknown[])[] | undefined = { tanks: ctx.tanks, today: ctx.today, check: s.read, good: ctx.goods, day: ctx.days, orders: ctx.orders }[scr];
  if (rows) { if (t === CH_MORE && rows.length > s.off + SB_PAGE) return [{ ...s, off: s.off + SB_PAGE }, false, null]; if (t === "0" && s.off) return [{ ...s, off: s.off - SB_PAGE }, false, null]; }
  if (scr === "read") {
    if (t === "0") return s.at ? [{ ...s, at: s.at - 1, read: s.read.slice(0, -1), bad: false }, false, null] : [sbStart(), false, null];
    const r = ctx.reading(ctx.meters[s.at]![0], t.replaceAll("*", ".")); if (!r) return [{ ...s, bad: true }, false, null];
    const next: Partial<SbState> = { read: [...s.read, [r[0], r[1]]], at: s.at + 1, bad: false }; return s.at + 1 === ctx.meters.length ? go("check", next) : [{ ...s, ...next }, false, null];
  }
  if (scr === "check") {
    if (t === "0") return go("read", { at: s.read.length - 1, read: s.read.slice(0, -1) });
    return t === "1" ? go("saved", {}, { readings: s.read.map((r, i): [string, number] => [ctx.meters[i]![0], r[0]]), ...(s.duress ? { duress: true as const } : {}) }, true) : same;
  }
  if (scr === "day" && t === "0") return go(ctx.good(s.good).gas ? "empties" : "qty");
  if (scr === "sure") { if (t === "0") return go("day"); return t === "1" && ctx.quote(s.good, s.qty, s.back) ? go("placed", {}, { order: [s.good, s.qty, s.back, s.day] }, true) : same; }
  if (scr === "empties") return n >= 0 && n <= s.qty ? go("day", { back: n }) : same;      // 0 is an answer here: none come back
  if (scr === "qty" && t !== "0") { const gas = ctx.good(s.good).gas, q = gas ? (n >= 1 && n <= SB_MOST ? n : null) : ctx.amount(s.good, t.replaceAll("*", ".")); return q === null ? [{ ...s, bad: true }, false, null] : go(gas ? "empties" : "day", { qty: q, back: 0 }); }
  if (t === "0" && SB_BACK[scr]) return SB_BACK[scr] === "menu" ? [sbStart(), false, null] : go(SB_BACK[scr]!);
  const x = n >= 1 && n <= SB_PAGE ? rows?.[s.off + n - 1] : undefined;
  if (x && scr === "good") return go("qty", { good: String(x[0]) }); if (x && scr === "day") return go("sure", { day: Number(x[0]) }); if (x && scr === "orders") return go("one", { id: String(x[0]) });
  if (scr === "one" && t === "1" && ctx.orders.some((o) => o[0] === s.id && o[3])) return go("cancelled", {}, { cancel: s.id }, true);
  return same;
}
