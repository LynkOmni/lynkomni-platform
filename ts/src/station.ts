/** LynkStation's prices and measures (STATION UPDATE, master blueprint section 88): the port of core/station.py on
 *  catalog/station.v1.json. Shared cases in contract/vectors/station.v1.json (python3 tools/station_vectors.py after a change). Whole
 *  numbers only: money in minor units, a price per unit in thousandths of a minor unit, a quantity in thousandths of the unit. */
import { STATION_RULES } from "./station.generated.js";
import { plainDigits } from "./freetools.js";

const FU_DAY = 86_400;
export type FuUnit = keyof typeof STATION_RULES.units;
export type FuGrade = (typeof STATION_RULES.grades)[number];
export const fuWhole = (...v: readonly unknown[]): boolean => v.every((x) => typeof x === "number" && Number.isSafeInteger(x) && x >= 0);
/** num / den rounded half up, away from zero below nothing. */
export function fuHalfUp(num: bigint, den: bigint): number { const a = num < 0n ? -num : num, q = Number((2n * a + den) / (2n * den)); return num < 0n && q ? -q : q; }
const fuB = BigInt;

export function fuAmount(qty: number, price: number): number { if (!fuWhole(qty, price)) throw new Error("whole numbers only"); return fuHalfUp(fuB(qty) * fuB(price), 1_000_000n); }
export function fuStopAt(money: number, price: number): number { if (!fuWhole(money, price) || !price) throw new Error("a price above nothing"); return Number((fuB(money) * 1_000_000n + 499_999n) / fuB(price)); }
export const fuCash = (total: number, step: number): number => fuHalfUp(fuB(total), fuB(step)) * step;
export function fuConvert(qty: number, a: FuUnit, b: FuUnit): number {
  if (a === b) return qty; const x = STATION_RULES.units[a].nl, y = STATION_RULES.units[b].nl; if (x === null || y === null) throw new Error("not both volumes"); return fuHalfUp(fuB(qty) * fuB(x), fuB(y));
}
export function fuMeter(start: number, end: number, digits: number): number {
  const top = 10 ** digits; if (!fuWhole(start, end) || start >= top || end >= top) throw new Error("a reading outside the meter"); return end >= start ? end - start : end + top - start;
}
export const fuDiscounted = (price: number, off: number, legal: number | null = null): number => (price >= (legal ?? 0) ? Math.max(price - off, legal ?? 0, 0) : price);

// ---- tanks -------------------------------------------------------------------------------------------------------------------
export const fuAtBase = (qty: number, tenths: number, factor: number | null): number => (factor === null ? qty : fuHalfUp(fuB(qty) * fuB(10_000_000 - factor * (tenths - STATION_RULES.temperature.base_tenths)), 10_000_000n));
export type FuChart = readonly (readonly [number, number])[];
export function fuFromDip(chart: FuChart, mm: number): number | null {
  for (let i = 1; i < chart.length; i++) { const [a, qa] = chart[i - 1]!, [b, qb] = chart[i]!; if (a <= mm && mm <= b) return qa + fuHalfUp(fuB(qb - qa) * fuB(mm - a), fuB(b - a)); }
  return null;
}
export interface FuTankDay { expected: number; diff: number; check: boolean }
export function fuTankDay(opening: number, delivered: number, sold: number, back: number, reading: number): FuTankDay {
  const expected = opening + delivered - sold + back, diff = reading - expected, t = STATION_RULES.tanks;
  return { expected, diff, check: Math.abs(diff) > t.allow_qty + Math.floor((sold * t.allow_bp) / 10_000) };
}
export function fuLeak(diffs: readonly number[]): boolean {
  const r = STATION_RULES.tanks.leak, d = diffs.slice(-r.days_max), n = d.length, s = d.reduce((a, b) => a + b, 0);
  if (n < r.days_min || s >= 0 || -s < n * r.daily_min) return false;
  const S = fuB(s), N = fuB(n), q = d.reduce((a, b) => a + fuB(b) * fuB(b), 0n); return S * S * (N - 1n) > fuB(r.strength_sq) * (N * q - S * S);
}
export interface FuPart { noted: number; noted_tenths: number; before: number; after: number; tenths: number; sold: number }
export interface FuPartOut { came: number; noted: number; short: number; check: boolean; pay: number }
export function fuDelivery(parts: readonly FuPart[], factor: number | null = null, base = false): { parts: FuPartOut[]; short: number; pay: number } {
  const out = parts.map((p): FuPartOut => {
    let came = p.after - p.before + p.sold, noted = p.noted; if (base) { came = fuAtBase(came, p.tenths, factor); noted = fuAtBase(noted, p.noted_tenths, factor); }
    const short = noted - came, check = short > Math.floor((noted * STATION_RULES.delivery.tolerance_bp) / 10_000); return { came, noted, short, check, pay: check ? came : noted };
  });
  return { parts: out, short: out.reduce((a, p) => a + (p.check ? p.short : 0), 0), pay: out.reduce((a, p) => a + p.pay, 0) };
}

// ---- charging ----------------------------------------------------------------------------------------------------------------
export interface FuCar { id: string; most: number; least?: number }
export function fuShare(limit: number, cars: readonly FuCar[]): Record<string, number> {
  const least = (c: FuCar): number => Math.min(c.least ?? STATION_RULES.charging.least_watts, c.most), give: Record<string, number> = {}, on: FuCar[] = []; let used = 0;
  for (const c of cars) { give[c.id] = 0; if (used + least(c) <= limit) { on.push(c); used += least(c); } }
  const at = (c: FuCar, level: number): number => Math.min(c.most, Math.max(least(c), level)); let lo = 0, hi = on.reduce((a, c) => Math.max(a, c.most), 0);
  while (lo < hi) { const mid = Math.floor((lo + hi + 1) / 2); if (on.reduce((a, c) => a + at(c, mid), 0) <= limit) lo = mid; else hi = mid - 1; }
  for (const c of on) give[c.id] = at(c, lo); return give;
}
export interface FuBand { from_min: number; to_min: number; kwh: number }
export interface FuPlan { bands: readonly FuBand[]; minute: number; start: number; idle_minute: number; idle_free_s: number }
export interface FuBill { lines: { band: number; wh: number; amount: number }[]; start: number; minutes: number; time: number; idle_minutes: number; idle: number; worked_out: boolean; total: number }
const fuIn = (b: { from_min: number; to_min: number }, m: number): boolean => (b.from_min < b.to_min ? m >= b.from_min && m < b.to_min : m >= b.from_min || m < b.to_min);
export function fuBandAt(bands: readonly FuBand[], t: number, offset: number): number { const m = Math.floor((((t + offset) % FU_DAY) + FU_DAY) % FU_DAY / 60); return bands.findIndex((b) => fuIn(b, m)); }
export function fuChargeBill(readings: readonly (readonly [number, number])[], plan: FuPlan, offset = 0, left: number | null = null): FuBill {
  if (readings.length < 2 || readings.some((r, i) => i > 0 && (r[0] < readings[i - 1]![0] || r[1] < readings[i - 1]![1]))) throw new Error("readings only go up");
  const a = readings[0]![0], b = readings[readings.length - 1]![0]; let worked_out = false;
  /** The meter at a border: the last reading at or before it, or on the straight line to the next one. */
  const meter = (t: number): number => {
    let i = readings.length - 1; while (readings[i]![0] > t) i--; const [t0, w0] = readings[i]!; if (t0 === t) return w0; const [t1, w1] = readings[i + 1]!; worked_out = true; return w0 + fuHalfUp(fuB(w1 - w0) * fuB(t - t0), fuB(t1 - t0));
  };
  const day0 = Math.floor((a + offset) / FU_DAY) * FU_DAY - offset, cut = new Set<number>();
  for (let k = 0; k < Math.floor((b - a) / FU_DAY) + 2; k++) for (const x of plan.bands) { const t = day0 + k * FU_DAY + x.from_min * 60; if (a < t && t < b) cut.add(t); }
  const cuts = [a, ...[...cut].sort((x, y) => x - y)], at = [readings[0]![1], ...cuts.slice(1).map(meter), readings[readings.length - 1]![1]], energy = new Map<number, number>();   // two readings in the same second lose nothing
  cuts.forEach((x, i) => { const k = fuBandAt(plan.bands, x, offset); energy.set(k, (energy.get(k) ?? 0) + at[i + 1]! - at[i]!); });
  const lines = [...energy].sort((x, y) => x[0] - y[0]).map(([band, wh]) => ({ band, wh, amount: fuAmount(wh, plan.bands[band]!.kwh) }));
  const minutes = Math.ceil((b - a) / 60), idle_minutes = Math.ceil(Math.max(0, (left ?? b) - b - plan.idle_free_s) / 60), time = fuHalfUp(fuB(minutes) * fuB(plan.minute), 1000n), idle = fuHalfUp(fuB(idle_minutes) * fuB(plan.idle_minute), 1000n);
  return { lines, start: plan.start, minutes, time, idle_minutes, idle, worked_out, total: lines.reduce((s, x) => s + x.amount, 0) + plan.start + time + idle };
}

// ---- fleet and rationing -----------------------------------------------------------------------------------------------------
export interface FuCard { state: string; grades: readonly FuGrade[] | null; stations: readonly string[] | null; days: readonly number[] | null; from_min: number | null; to_min: number | null; fill: number | null; day: number | null; month: number | null; used_day: number; used_month: number; fuel: readonly FuGrade[] | null; tank: number | null }
export interface FuAsk { grade: FuGrade; station: string; weekday: number; minute: number; qty: number }
export type FuFleetWhy = "card_off" | "wrong_fuel" | "grade" | "station" | "day" | "hours" | "fill" | "day_limit" | "month_limit";
export function fuFleetWhy(c: FuCard, a: FuAsk): FuFleetWhy[] {
  const out: FuFleetWhy[] = [];
  if (c.state !== "on") out.push("card_off");
  if (c.fuel && !c.fuel.includes(a.grade)) out.push("wrong_fuel");
  if (c.grades && !c.grades.includes(a.grade)) out.push("grade");
  if (c.stations && !c.stations.includes(a.station)) out.push("station");
  if (c.days && !c.days.includes(a.weekday)) out.push("day");
  if (c.from_min !== null && !fuIn({ from_min: c.from_min, to_min: c.to_min ?? 0 }, a.minute)) out.push("hours");
  if (c.fill !== null && a.qty > c.fill) out.push("fill");
  if (c.day !== null && c.used_day + a.qty > c.day) out.push("day_limit");
  if (c.month !== null && c.used_month + a.qty > c.month) out.push("month_limit");
  return out;
}
export function fuFleetLeft(c: FuCard): number | null {
  const x = [c.fill, c.day === null ? null : c.day - c.used_day, c.month === null ? null : c.month - c.used_month, c.tank].filter((v): v is number => v !== null); return x.length ? Math.max(0, Math.min(...x)) : null;
}
export const fuRationLeft = (limit: number, used: number): number => Math.max(0, limit - used);

// ---- the country's own rules ---------------------------------------------------------------------------------------------------
export interface FuCountry { unit: FuUnit | null; regulated_prices: boolean | null; discount_below_legal: boolean | null; base_temperature: boolean | null; card_at_charger: boolean | null; plate_days_max: number | null; confirmed: boolean }
/** What holds at a station: the country's rule once a lawyer confirmed it, else the business's own word, and the careful answer where
 *  neither is known: no discount below an official price, nothing corrected for temperature, and no number plate kept. */
export function fuCountryRules(c: FuCountry | null, own: { unit: FuUnit; regulated: boolean }): { unit: FuUnit; regulated: boolean; no_discount: boolean; base: boolean; card_at_charger: boolean; plate_days: number } {
  const k = c?.confirmed ? c : null, regulated = k?.regulated_prices ?? own.regulated; return { unit: k?.unit ?? own.unit, regulated, no_discount: regulated && k?.discount_below_legal !== true, base: k?.base_temperature === true, card_at_charger: k?.card_at_charger !== false, plate_days: k?.plate_days_max ?? 0 };
}

// ---- what people type --------------------------------------------------------------------------------------------------------
/** A quantity, a meter or a price as it is typed, in whole units of 10 to the minus `places`. One mark with three digits after it is read
 *  the reader's own way: "1.849" is one and a bit in English and one thousand and more in German. Null when it cannot be read. */
export function fuRead(text: string, places: number, locale: string): number | null {
  const s = plainDigits(text).replace(/[\s\u00a0\u202f'\u2019]/g, "").replace(/\u066b/g, ".").replace(/[\u066c\u060c]/g, ","); if (!/^\d[\d.,]*$/.test(s) || /[.,]$/.test(s)) return null;
  const at = Math.max(s.lastIndexOf("."), s.lastIndexOf(",")), after = at < 0 ? 0 : s.length - at - 1, once = at >= 0 && s.split(s[at]!).length === 2, both = s.includes(".") && s.includes(","), group = new Intl.NumberFormat(`${locale}-u-nu-latn`).formatToParts(1_234_567).find((p) => p.type === "group")?.value;
  return fuParts(s, at >= 0 && once && (both || after !== 3 || s[at] !== group) ? at : -1, places);
}
function fuParts(s: string, at: number, places: number): number | null { const whole = (at < 0 ? s : s.slice(0, at)).replace(/[.,]/g, ""), frac = at < 0 ? "" : s.slice(at + 1); if (!whole || whole.length + places > 15 || /[1-9]/.test(frac.slice(places))) return null; return Number(whole + frac.slice(0, places).padEnd(places, "0")); }
/** A new price, read beside the price now: of the two ways to read one mark, the one that is nearer to it. */
export function fuReadPrice(text: string, places: number, locale: string, live: number): number | null {
  const a = fuRead(text, places, locale), s = plainDigits(text).replace(/[\s\u00a0\u202f'\u2019]/g, "").replace(/\u066b/g, ".").replace(/[\u066c\u060c]/g, ","); if (a === null || !live || !/^\d+[.,]\d{3}$/.test(s)) return a;
  const far = (n: number): number => (n ? Math.max(n / live, live / n) : Infinity), ways = [fuParts(s, s.search(/[.,]/), places), fuParts(s, -1, places)].filter((n): n is number => n !== null); return ways.sort((x, y) => far(x) - far(y))[0] ?? null;
}
/** How a number is put into a box for the reader to change: their own mark, no groups. */
export const fuTyped = (n: number, places: number, locale: string): string => new Intl.NumberFormat(`${locale}-u-nu-latn`, { useGrouping: false, minimumFractionDigits: places, maximumFractionDigits: places }).format(n / 10 ** places);
/** A price so far from the one now that a person must say it twice (a wrong mark once sold fuel for nothing in real life). */
export const fuFarPrice = (n: number, live: number): boolean => live > 0 && Math.abs(n - live) * 10_000 > live * STATION_RULES.prices.ask_again_bp;
