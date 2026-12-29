/** Pay a provider (blueprint 85): the port of core/essential.py, proved by contract/vectors/essential.v1.json. */
import { ESSENTIAL } from "./essential.generated.js";

export type EsServiceId = (typeof ESSENTIAL.services)[number]["id"];
export type EsState = keyof typeof ESSENTIAL.states;
export type EsSign = (typeof ESSENTIAL.checks.signs)[number];
export type EsEvery = (typeof ESSENTIAL.regular.every)[number];
export type EsHealth = "ok" | "slow" | "down" | "unknown";
export interface EsService { id: EsServiceId; group: (typeof ESSENTIAL.groups)[number]; slot: string; detail: string; amount?: string; size?: string; result: string; warn?: EsSign; step_up?: boolean; partner_decides?: boolean }
export interface EsRate { num: number; den: number; source: string; at: number }
export interface EsPrice { pay: number; currency: string; fee: number; total: number; until: number | null }
export interface EsOffer { id: string; amount: number; currency: string; name?: string; size?: number | null; days?: number | null }
export interface EsRule { lengths?: readonly number[]; digits?: boolean; check?: string; least?: number; most?: number; fee?: number }
export interface EsPast { service: string; detail: string; total: number; currency: string; at: number; state: string }
export interface EsNew { service: EsServiceId; detail: string; total: number; currency: string; name_known: boolean | null; moved: boolean }
export interface EsRow { detail?: string | null; amount?: number | null; currency?: string | null; why?: string | null }

export const ES_SERVICES = ESSENTIAL.services as readonly EsService[];
export const esService = (id: string): EsService => ES_SERVICES.find((s) => s.id === id)!;
export const esMayMove = (a: EsState, b: EsState): boolean => (ESSENTIAL.states[a] as readonly string[]).includes(b);
const ES_DAY_LEN = 86400, esWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n), esLower = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function esPrice(amount: number, currency: string, mine: string, rate: EsRate | null = null, fee = 0, _now = 0): EsPrice {
  if (!esWhole(amount) || amount <= 0 || !esWhole(fee) || fee < 0) throw new Error("amount");
  if (currency === mine || !rate) return { pay: amount, currency, fee, total: amount + fee, until: null };
  if (!esWhole(rate.num) || !esWhole(rate.den) || rate.num <= 0 || rate.den <= 0) throw new Error("rate");
  const n = Number((2n * BigInt(amount) * BigInt(rate.num) + BigInt(rate.den)) / (2n * BigInt(rate.den))), pay = Math.max(1, n);
  return { pay, currency: mine, fee, total: pay + fee, until: rate.at + ESSENTIAL.rate_hold_s };
}
export const esHeld = (p: { until: number | null }, now: number): boolean => p.until === null || now < p.until;

export function esBestValue<O extends EsOffer>(offers: readonly O[], size: number | null = null, days: number | null = null): O[] {
  const tally = (rows: readonly O[]): Map<string, number> => { const m = new Map<string, number>(); for (const o of rows) m.set(o.currency, (m.get(o.currency) ?? 0) + 1); return m; };
  const every = tally(offers), fit = offers.filter((o) => !!o.size && (size === null || o.size >= size) && (days === null || o.days === null || o.days === undefined || o.days >= days)); if (!fit.length) return [];
  const count = tally(fit), cur = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || every.get(b)! - every.get(a)! || esLower(a, b))[0], ok = fit.filter((o) => o.currency === cur);
  if (size !== null || days !== null) return ok.sort((a, b) => a.amount - b.amount || b.size! - a.size! || esLower(a.id, b.id));
  return ok.sort((a, b) => { const x = BigInt(a.amount) * BigInt(b.size!), y = BigInt(b.amount) * BigInt(a.size!); return x < y ? -1 : x > y ? 1 : a.amount - b.amount || esLower(a.id, b.id); });
}
export function esOffersAge(at: number, now: number): { days: number; show: boolean } { const days = Math.max(0, Math.floor((now - at) / ES_DAY_LEN)); return { days, show: days <= ESSENTIAL.offers.offline_days }; }

export function esDetailProblem(kind: string, text: string | null | undefined, rule: EsRule | null = null): "missing" | "only_digits" | "length" | "check_digit" | null {
  if (kind === "none") return null;
  const t = (text ?? "").replace(/[\s-]/g, ""), r = rule ?? {}; if (!t) return "missing";
  return r.digits && !/^[0-9]+$/.test(t) ? "only_digits" : r.lengths?.length && !r.lengths.includes([...t].length) ? "length" : r.check === "luhn" && !esLuhn(t) ? "check_digit" : null;
}
export function esLuhn(t: string): boolean { let s = 0; [...t].reverse().forEach((c, i) => { const n = Number(c) * (i % 2 ? 2 : 1); s += n > 9 ? n - 9 : n; }); return s % 10 === 0; }

export function esSigns(buy: EsNew, past: readonly EsPast[], now: number): EsSign[] {
  const C = ESSENTIAL.checks, out: EsSign[] = [], done = past.filter((x) => !["payment_failed", "stopped", "refunded"].includes(x.state)), same = done.filter((x) => x.service === buy.service && x.detail === buy.detail);
  if (same.some((x) => x.total === buy.total && now - x.at < C.same_again_s)) out.push("same_again");
  if (buy.detail && !same.length) out.push("new_detail");
  if (done.filter((x) => now - x.at < ES_DAY_LEN).length >= C.many_in_day) out.push("many_today");
  const usual = done.filter((x) => x.service === buy.service && x.currency === buy.currency).map((x) => x.total).sort((a, b) => a - b);
  if (usual.length >= C.usual_needs && buy.total > usual[Math.floor(usual.length / 2)]! * C.larger_than_usual) out.push("larger_than_usual");
  if (buy.name_known === false) out.push("name_unknown");
  const warn = esService(buy.service).warn; if (warn) out.push(warn);
  if (buy.moved) out.push("moved_network");
  return out;
}
export const esMustConfirm = (found: readonly EsSign[]): EsSign[] => found.filter((x) => ["same_again", "larger_than_usual", "name_unknown", "nobody_asks"].includes(x));

export function esAskAgainAt(paidAt: number, asked: number): number | null { const w = ESSENTIAL.asking.again_after_s[asked]; return w === undefined ? null : paidAt + w; }
export function esHealth(answers: readonly string[], said: string | null = null): EsHealth {
  const H = ESSENTIAL.health, last = answers.slice(-H.last); if (said === "down") return "down"; if (last.length < H.least) return "unknown";
  const bad = last.filter((a) => a !== "delivered").length * 10000; return bad >= H.down_bp * last.length ? "down" : bad >= H.slow_bp * last.length ? "slow" : "ok";
}
export function esNextDay(first: number, every: EsEvery, n: number): number {
  if (every !== "month") return first + ESSENTIAL.regular.days[every] * n;
  const d = new Date(first * ES_DAY_LEN * 1000), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return Date.UTC(y, m, Math.min(d.getUTCDate(), last)) / 1000 / ES_DAY_LEN;
}
/** What a person buys again and again, about a week, two weeks or a month apart; only a suggestion (core/essential.py habit). */
export function esHabit(past: readonly { service: string; detail: string; day: number }[], regular: readonly (readonly [string, string])[] = []): { service: string; detail: string; every: EsEvery }[] {
  const H = ESSENTIAL.habit, spans: Record<string, number> = { ...ESSENTIAL.regular.days, month: H.month_days }, seen = new Set<string>(), out: { service: string; detail: string; every: EsEvery }[] = [];
  for (const x of [...past].sort((a, b) => b.day - a.day)) {
    const k = JSON.stringify([x.service, x.detail]); if (seen.has(k)) continue; seen.add(k);
    const days = past.filter((y) => y.service === x.service && y.detail === x.detail).map((y) => y.day).sort((a, b) => a - b).slice(-H.times);
    if (!x.detail || days.length < H.times || regular.some((r) => r[0] === x.service && r[1] === x.detail)) continue;
    const far = (e: EsEvery): number => Math.abs(days.at(-1)! - days[0]! - spans[e]! * (days.length - 1)), every = ESSENTIAL.regular.every.filter((e) => days.slice(1).every((d, i) => Math.abs(d - days[i]! - spans[e]!) <= H.slack_days)).reduce<EsEvery | null>((a, e) => (a === null || far(e) < far(a) ? e : a), null); if (every) out.push({ service: x.service, detail: x.detail, every });
  }
  return out;
}
export const esRegularDue = (total: number, told: number | null, most: number): "go" | "ask" => (told === null || total > told || total > most ? "ask" : "go");
export function esBudget(spent: number, limit: number, add = 0): { left: number; near: boolean; over: boolean } { const after = spent + add; return { left: limit - after, near: after * 10000 >= limit * ESSENTIAL.household.near_bp, over: after > limit }; }
export function esBulkCheck(rows: readonly EsRow[]): { rows: [number, string][]; total: number; ok: boolean } {
  if (!rows.length || rows.length > ESSENTIAL.bulk.most_rows) return { rows: [[0, "rows"]], total: 0, ok: false };
  const bad: [number, string][] = [], seen = new Set<string>(), cur = rows[0]!.currency; let total = 0;
  rows.forEach((r, i) => {
    const why = !r.detail ? "missing" : !esWhole(r.amount) || r.amount <= 0 ? "amount" : r.currency !== cur ? "currency" : seen.has(r.detail) ? "twice" : r.why;
    if (why) bad.push([i + 1, why]); else total += r.amount!;
    if (r.detail) seen.add(r.detail);
  });
  return { rows: bad, total, ok: !bad.length };
}
export const esMayReport = (state: string, reason: string, deliveredAt: number | null, now: number): boolean => (ESSENTIAL.problems.reasons as readonly string[]).includes(reason) && state === "delivered" && deliveredAt !== null && now - deliveredAt <= ESSENTIAL.problems.within_s;
