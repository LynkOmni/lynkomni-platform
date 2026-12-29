/** LynkRian's one-tap tasks on a business's own records: the port of core/rian_tasks.py. Rules: catalog/rian-tasks.v1.json; cases:
 *  contract/vectors/rian-tasks.v1.json (python3 tools/rian_tasks_vectors.py). No model is asked and nothing is sent, ordered or changed
 *  here. Amounts are whole minor units; days are "2026-12-25". */
import { RIAN_TASKS } from "./riantasks.generated.js";

/** A real calendar day as a number, or null. */
function rtDay(s: unknown): number | null {
  if (typeof s !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s) || s.startsWith("0000")) return null;
  const at = Date.parse(`${s}T00:00:00Z`); return Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== s ? null : at / 864e5;
}
const rtWhole = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
/** Text in the order of its characters, the same on every device. */
const rtText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** n / d to the nearest whole number, a half away from zero. */
function rtHalfAway(n: number, d: number): number { const [a, b] = [BigInt(Math.abs(n)), BigInt(d)], q = Number((2n * a + b) / (2n * b)); return n < 0 && q ? -q : q; }

export interface RtInvoice { id: string; customer: string; due: string; left: number; currency: string; held?: "dispute" | "plan" | null; /** The day it was paid in full ("" when no day is known); nothing is left of it then. */ paid?: string }
export interface RtDraft { customer: string; currency: string; total: number; days: number; invoices: { id: string; due: string; days: number; left: number }[] }
/** One draft for each customer and currency, the longest overdue first. */
export function rtChaseLate(invoices: readonly RtInvoice[], today: string): { drafts: RtDraft[]; left_out: Record<string, number> } {
  const now = rtDay(today)!, rows = new Map<string, RtDraft>(), out: Record<string, number> = Object.fromEntries(RIAN_TASKS.chase_late.left_out.map((k) => [k, 0]));
  for (const i of invoices) {
    const due = rtDay(i.due); if (due === null || !rtWhole(i.left) || !i.customer || !i.currency) { out["incomplete"]!++; continue; }
    if (!i.left || due >= now) continue; if (i.held && Object.hasOwn(out, i.held)) { out[i.held]!++; continue; }
    const k = JSON.stringify([i.customer, i.currency]), r = rows.get(k) ?? { customer: i.customer, currency: i.currency, total: 0, days: 0, invoices: [] }; rows.set(k, r);
    r.total += i.left; r.days = Math.max(r.days, now - due); r.invoices.push({ id: i.id, due: i.due, days: now - due, left: i.left });
  }
  for (const r of rows.values()) r.invoices.sort((a, b) => b.days - a.days || rtText(a.id, b.id));
  return { drafts: [...rows.values()].sort((a, b) => b.days - a.days || rtText(a.customer, b.customer) || rtText(a.currency, b.currency)), left_out: out };
}

export interface RtItem { id: string; on_hand: number; arriving?: readonly { day: string; quantity: number }[] }
/** What to order for tomorrow, and what is too new to say (quantities in whole thousandths). */
export function rtTomorrowStock(items: readonly RtItem[], sales: readonly { item: string; day: string; quantity: number }[], today: string): { order: { item: string; need: number; there: number; order: number; weeks: number }[]; too_new: string[] } {
  const r = RIAN_TASKS.tomorrow_stock, tomorrow = rtDay(today)! + 1, days = Array.from({ length: r.weeks }, (_, w) => tomorrow - 7 * (w + 1)), sold = new Map<string, Map<number, number>>();
  for (const s of sales) { const d = rtDay(s.day); if (d === null || !rtWhole(s.quantity)) continue; const m = sold.get(s.item) ?? new Map<number, number>(); sold.set(s.item, m); m.set(d, (m.get(d) ?? 0) + s.quantity); }
  const order: { item: string; need: number; there: number; order: number; weeks: number }[] = [], too_new: string[] = [];
  for (const i of items) {
    const m = sold.get(i.id), first = m ? Math.min(...m.keys()) : tomorrow, known = days.filter((d) => first <= d); if (known.length < r.weeks_min) { too_new.push(i.id); continue; }
    const need = Math.ceil(known.reduce((n, d) => n + (m!.get(d) ?? 0), 0) / known.length), there = i.on_hand + (i.arriving ?? []).reduce((n, a) => { const d = rtDay(a.day); return d !== null && d <= tomorrow ? n + a.quantity : n; }, 0);
    if (need > there) order.push({ item: i.id, need, there, order: need - Math.max(0, there), weeks: known.length });
  }
  return { order: order.sort((a, b) => b.order - a.order || rtText(a.item, b.item)), too_new };
}

export interface RtAmount { day: string; amount: number; currency: string }
export interface RtWeek { currency: string; sales: number; costs: number; before: number; costs_before: number; left: number; change_bp: number | null; best: string | null }
/** The last seven full days beside the seven before, for each currency. */
export function rtWeekSummary(sales: readonly RtAmount[], costs: readonly RtAmount[], today: string): { weeks: RtWeek[]; left_out: number } {
  const now = rtDay(today)!, out = new Map<string, RtWeek>(), best = new Map<string, Map<string, number>>(); let left_out = 0;
  for (const [sold, rows] of [[true, sales], [false, costs]] as const) for (const s of rows) {
    const d = rtDay(s.day); if (d === null || !Number.isSafeInteger(s.amount) || !s.currency) { left_out++; continue; } const back = now - d; if (back < 1 || back > 14) continue;
    const r = out.get(s.currency) ?? { currency: s.currency, sales: 0, costs: 0, before: 0, costs_before: 0, left: 0, change_bp: null, best: null }, m = best.get(s.currency) ?? new Map<string, number>(); out.set(s.currency, r); best.set(s.currency, m);
    if (back > 7) { if (sold) r.before += s.amount; else r.costs_before += s.amount; } else if (sold) { r.sales += s.amount; m.set(s.day, (m.get(s.day) ?? 0) + s.amount); } else r.costs += s.amount;
  }
  for (const r of out.values()) {
    r.left = r.sales - r.costs; r.change_bp = r.before > 0 ? rtHalfAway(10000 * (r.sales - r.before), r.before) : null;
    let top = 0; for (const [day, n] of [...best.get(r.currency)!].sort((a, b) => rtText(a[0], b[0]))) if (n > top) { top = n; r.best = day; }
  }
  return { weeks: [...out.values()].sort((a, b) => rtText(a.currency, b.currency)), left_out };
}

export interface RtBooking { id: string; day: string; start: number; end: number; with: string; state: "booked" | "confirmed" | "cancelled"; /** Where the booking service knows it itself: several people may well share one class or one kind of room. */ clash?: boolean }
/** Tomorrow's bookings in time order, with clashes and what nobody has confirmed. */
export function rtTomorrowBookings(bookings: readonly RtBooking[], today: string): { rows: { id: string; start: number; end: number; with: string; clash: boolean; to_confirm: boolean }[]; clashes: number } {
  const tomorrow = rtDay(today)! + 1, rows = bookings.filter((b) => rtDay(b.day) === tomorrow && b.state !== "cancelled").sort((a, b) => a.start - b.start || a.end - b.end || rtText(a.id, b.id)), clash = new Set<string>();
  rows.forEach((a, n) => { for (const b of rows.slice(n + 1)) if (a.clash === undefined && b.clash === undefined && a.with && a.with === b.with && b.start < a.end && a.start < b.end) { clash.add(a.id); clash.add(b.id); } });
  for (const b of rows) if (b.clash) clash.add(b.id);
  return { rows: rows.map((b) => ({ id: b.id, start: b.start, end: b.end, with: b.with, clash: clash.has(b.id), to_confirm: b.state !== "confirmed" })), clashes: clash.size };
}

export interface RtRent { id: string; tenant: string; due: string; left: number; currency: string }
/** Rent that is late or falls due soon, the longest overdue first. */
export function rtRentDue(rents: readonly RtRent[], today: string): { rows: (RtRent & { days: number })[]; totals: { currency: string; left: number }[]; left_out: number } {
  const now = rtDay(today)!, rows: (RtRent & { days: number })[] = [], totals = new Map<string, number>(); let left_out = 0;
  for (const r of rents) {
    const due = rtDay(r.due); if (due === null || !rtWhole(r.left) || !r.currency) { left_out++; continue; } if (!r.left || due > now + RIAN_TASKS.rent_due.ahead_days) continue;
    rows.push({ id: r.id, tenant: r.tenant, due: r.due, days: now - due, left: r.left, currency: r.currency }); totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.left);
  }
  return { rows: rows.sort((a, b) => b.days - a.days || rtText(a.tenant, b.tenant) || rtText(a.id, b.id)), totals: [...totals].sort((a, b) => rtText(a[0], b[0])).map(([currency, left]) => ({ currency, left })), left_out };
}

export type RtPrice = { ok: false; why: "same_price" | "not_a_price" } | { ok: true; why: null; old: number; new: number; change: number; change_bp: number | null; above_cost: number | null; below_cost: boolean };
/** A Confirm card for a new price, or why there is none. */
export function rtPriceChange(old: number, price: number, cost: number | null): RtPrice {
  if (!rtWhole(price) || !price) return { ok: false, why: "not_a_price" }; if (price === old) return { ok: false, why: "same_price" };
  return { ok: true, why: null, old, new: price, change: price - old, change_bp: old ? rtHalfAway(10000 * (price - old), old) : null, above_cost: cost === null ? null : price - cost, below_cost: cost !== null && price < cost };
}
