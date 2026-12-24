/** LynkOmni's free templates on the website (ADDRESS SYSTEM 110.9, blueprint 71.9): an invoice, a quote, a receipt and the other
 *  everyday documents, filled in on the visitor's own device and printed or saved as a file. The rows are typed in the shared
 *  editable table (datagrid.ts) and the document is the shared OutDoc (outputs.ts). Money is whole minor units of the currency
 *  typed, quantities whole hundredths, times whole minutes; each line is rounded once and the tax once on the total. Nothing typed
 *  is kept or sent. */
import { DataGrid, type GridCol, type GridRow } from "./datagrid.js";
import type { DocCell, OutDoc } from "./outputs.js";
import { plainDigits, readHundredths, readUnits } from "./freetools.js";

export type TplKind = "credit_note" | "delivery_note" | "invoice" | "payslip" | "purchase_order" | "quote" | "receipt" | "timesheet";
export type TplShape = "money" | "goods" | "pay" | "time";
type Tw = (key: string, vars?: Record<string, string | number>) => string;
/** What each template asks for above its rows (long: an address of several lines), and the kind of rows it has. */
export const TPL: Record<TplKind, { shape: TplShape; top: readonly string[] }> = {
  credit_note: { shape: "money", top: ["from", "customer", "number", "date", "invoice", "currency"] },
  delivery_note: { shape: "goods", top: ["from", "customer", "number", "date"] },
  invoice: { shape: "money", top: ["from", "customer", "number", "date", "due", "currency"] },
  payslip: { shape: "pay", top: ["from", "employee", "period", "date", "currency"] },
  purchase_order: { shape: "money", top: ["from", "supplier", "number", "date", "due", "currency"] },
  quote: { shape: "money", top: ["from", "customer", "number", "date", "valid", "currency"] },
  receipt: { shape: "money", top: ["from", "customer", "number", "date", "currency"] },
  timesheet: { shape: "time", top: ["from", "employee", "period"] },
};
export const TPL_LONG: readonly string[] = ["from", "customer", "supplier"];
const LINE = { amount: (q: number, p: number): number => Number(half(BigInt(q) * BigInt(p), 100n)), tax: (net: number, rate: number): number => Number(half(BigInt(net) * BigInt(rate), 10000n)) };
const half = (a: bigint, b: bigint): bigint => (2n * a + b) / (2n * b);
/** The decimals a currency is written with (0 for some, 3 for others), from the device's own list; null when it is not a currency code. */
export function tplPlaces(code: string): number | null {
  if (!/^[A-Z]{3}$/.test(code)) return null;
  try { return new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return null; }
}
/** A time of day as minutes (08:30, 8.30, 17h00, digits of any script); null when it is not one. */
export function tplTime(text: string): number | null {
  const m = plainDigits(text).trim().match(/^(\d{1,2})\s*[:.h]\s*(\d{2})$/i), h = Number(m?.[1]), min = Number(m?.[2]);
  return m && h <= 23 && min <= 59 ? h * 60 + min : null;
}
export interface TplSums { bad: (string | null)[]; amounts: number[]; net: number; tax: number; total: number; plus: number; minus: number }
/** The sums of the rows typed: the problem of each row (a word key) and the totals. rate is the tax rate in hundredths of a percent. */
export function tplSums(shape: TplShape, rows: readonly GridRow[], places: number, rate: number): TplSums {
  const out: TplSums = { bad: [], amounts: [], net: 0, tax: 0, total: 0, plus: 0, minus: 0 };
  for (const r of rows) {
    const item = (r["item"] ?? "").trim(); let why: string | null = null, n = 0;
    if (shape === "time") {
      const a = tplTime(r["start"] ?? ""), b = tplTime(r["end"] ?? ""), pause = (r["pause"] ?? "").trim() ? plainDigits(r["pause"] ?? "").trim() : "0";
      if (!item || a === null || b === null || a === b || !/^\d{1,3}$/.test(pause)) why = "ws_tp_bad_time"; else { n = (b > a ? b - a : b + 1440 - a) - Number(pause); if (n <= 0) why = "ws_tp_bad_time"; }   // an end before the start is the next day
    } else if (shape === "pay") {
      const get = (k: string): number | null => ((r[k] ?? "").trim() ? readUnits(r[k] ?? "", places) : 0), p = get("plus"), m = get("minus");
      if (!item || p === null || m === null || p + m === 0) why = "ws_tp_bad_pay"; else { n = p - m; out.plus += p; out.minus += m; }
    } else {
      const q = readHundredths(r["qty"] ?? ""), p = shape === "goods" ? 0 : readUnits(r["price"] ?? "", places);
      if (!item || !q || p === null) why = shape === "goods" ? "ws_tp_bad_qty" : "ws_tp_bad_row"; else n = shape === "goods" ? q : LINE.amount(q, p);
    }
    out.bad.push(why); out.amounts.push(why ? 0 : n); if (!why) out.net += n;
  }
  out.tax = shape === "money" ? LINE.tax(out.net, rate) : 0; out.total = out.net + out.tax;
  return out;
}
const COLS: Record<TplShape, readonly GridCol[]> = {
  money: [{ key: "item", label: "ws_tp_item", kind: "text", hint: "ws_tp_eg_item" }, { key: "qty", label: "ws_tp_qty", kind: "amount", eg: "2" }, { key: "price", label: "ws_tp_price", kind: "amount", eg: "50" }],
  goods: [{ key: "item", label: "ws_tp_item", kind: "text", hint: "ws_tp_eg_item" }, { key: "qty", label: "ws_tp_qty", kind: "amount", eg: "2" }],
  pay: [{ key: "item", label: "ws_tp_desc", kind: "text", hint: "ws_tp_pay" }, { key: "plus", label: "ws_tp_pay", kind: "amount", eg: "500" }, { key: "minus", label: "ws_tp_off", kind: "amount", eg: "50" }],
  time: [{ key: "item", label: "ws_tp_day", kind: "text", eg: "2026-12-01" }, { key: "start", label: "ws_tp_start", kind: "text", eg: "08:30" }, { key: "end", label: "ws_tp_end", kind: "text", eg: "17:00" }, { key: "pause", label: "ws_tp_pause", kind: "amount", eg: "60" }],
};
/** What the visitor typed in each template, on this page only. */
export class TemplateDesk {
  v: Record<string, string> = {}; bad: { fields: Record<string, string>; rows: (string | null)[]; empty: boolean } | null = null; doc: OutDoc | null = null; made: TplKind | null = null;
  private grids = new Map<TplKind, DataGrid>();
  grid(kind: TplKind): DataGrid { let g = this.grids.get(kind); if (!g) { g = new DataGrid(kind, COLS[TPL[kind].shape], 3); this.grids.set(kind, g); } return g; }
  /** Show the Document: checks what was typed and makes the document, or says what is missing. fmt writes a number in the reader's language (exact: always with all its decimals, as money is written). */
  make(kind: TplKind, t: Tw, name: string, look: { lang: string; dir: "ltr" | "rtl"; fmt: (n: number, places: number, exact: boolean) => string; currency: string }): void {
    const { shape, top } = TPL[kind], g = this.grid(kind), v = (k: string): string => (this.v[k] ?? "").trim(), fields: Record<string, string> = {};
    const kept = g.filled(); if (kept.length) g.rows = kept;                                       // empty rows are left out, so a problem stands on its own row
    const code = (this.v["currency"] ?? look.currency).trim().toUpperCase(), places = top.includes("currency") ? tplPlaces(code) : 2, rate = v("tax") ? readHundredths(v("tax")) : 0;
    if (places === null) fields["currency"] = "ws_tp_bad_currency";
    if (shape === "money" && (rate === null || rate > 10000)) fields["tax"] = "ws_tl_bad_how";
    const s = tplSums(shape, kept, places ?? 2, rate ?? 0);
    this.made = kind; this.doc = null; this.bad = { fields, rows: s.bad, empty: !kept.length };
    if (Object.keys(fields).length || s.bad.some(Boolean) || !kept.length) return;
    this.bad = null;
    const pl = places ?? 2, amount = (minor: number): DocCell => ({ text: look.fmt(minor, pl, true), minor, decimals: pl }), hours = (m: number): string => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`, qty = (h: number): DocCell => ({ text: look.fmt(h, 2, false), minor: h, decimals: 2 });
    const cell = (r: GridRow, k: string): string => (r[k] ?? "").trim(), money = (k: string): string => `${t(k)} (${code})`, units = (x: string): number => readUnits(x, pl) ?? 0;
    const table = shape === "time" ? { head: [t("ws_tp_day"), t("ws_tp_start"), t("ws_tp_end"), t("ws_tp_pause"), t("ws_tp_hours")], num: [3, 4], rows: [...kept.map((r, i): DocCell[] => [cell(r, "item"), cell(r, "start"), cell(r, "end"), cell(r, "pause") || "0", hours(s.amounts[i]!)]), [t("ws_s_total"), "", "", "", hours(s.net)]] }
      : shape === "goods" ? { head: [t("ws_tp_item"), t("ws_tp_qty")], num: [1], rows: kept.map((r, i): DocCell[] => [cell(r, "item"), qty(s.amounts[i]!)]) }
      : shape === "pay" ? { head: [t("ws_tp_desc"), money("ws_tp_pay"), money("ws_tp_off")], num: [1, 2], rows: [...kept.map((r): DocCell[] => [cell(r, "item"), units(cell(r, "plus")) ? amount(units(cell(r, "plus"))) : "", units(cell(r, "minus")) ? amount(units(cell(r, "minus"))) : ""]), [t("ws_s_total"), amount(s.plus), amount(s.minus)], [t("ws_tp_netpay"), amount(s.net), ""]] }
      : { head: [t("ws_tp_item"), t("ws_tp_qty"), money("ws_tp_price"), money("ws_tp_amount")], num: [1, 2, 3], rows: [...kept.map((r, i): DocCell[] => [cell(r, "item"), qty(readHundredths(cell(r, "qty")) ?? 0), amount(units(cell(r, "price"))), amount(s.amounts[i]!)]), ...(rate ? [[t("ws_tp_net"), "", "", amount(s.net)] as DocCell[], [`${t("ws_tp_taxed")} (${look.fmt(rate, 2, false)}%)`, "", "", amount(s.tax)] as DocCell[]] : []), [t("ws_s_total"), "", "", amount(s.total)]] };
    const about = top.filter((k) => k !== "currency" && v(k)).flatMap((k) => { const [first = "", ...rest] = v(k).split(/\r?\n/).map((x) => x.trim()).filter(Boolean); return [`${t(`ws_tp_${k}`)}: ${first}`, ...rest]; });
    this.doc = { title: name, about, sections: [{ heading: t(shape === "time" ? "ws_tp_hours" : shape === "pay" ? "ws_tp_pay" : "ws_tp_item"), table }, ...(v("note") ? [{ heading: t("ws_tp_note"), lines: v("note").split(/\r?\n/).filter((x) => x.trim()) }] : [])], lang: look.lang, dir: look.dir, file: [name, v("number") || v("period")].filter(Boolean).join(" ") };
  }
  /** A press inside the rows; what was made before no longer matches them, so it goes away. */
  press(kind: TplKind, rest: string): boolean { if (this.grid(kind).act(rest) < 0) return false; this.doc = null; this.bad = null; return true; }
}
