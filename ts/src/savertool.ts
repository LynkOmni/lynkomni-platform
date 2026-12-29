/** The LynkSaver tool for businesses (SAVER everywhere, parts 4, 7, 8, 10, 10b and 11): a seller's own discount on its own price for
 *  buyers who take several things. One sum (ts/src/saver.ts), ten criteria, a profit guard, ceilings, a trial on past sales and the
 *  cut the seller sees before the yes. It works offline at the till with the last saved rules; a sale is never blocked. Every seller
 *  is off until an owner or manager says yes. Whole minor units only. */
import { SAVER_REGISTER } from "./saver.generated.js";
import { SAVER_AREAS, SAVER_LAW, SAVER_NEVER_GOODS } from "./savertool.generated.js";
import { svCut, svPercent, svPrice, svProblems, type SvItem, type SvPrice, type SvSteps, type SvTier } from "./saver.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const ST = SAVER_REGISTER.tool, ST_U = 10_000, ST_DAY = 86_400_000;
export type StReason = "one_buyer" | "one_seller" | "first_step" | "not_paid" | "other_time" | "law" | "not_own_price" | "lowest_price" | "bigger_deal" | "not_on" | "dates" | "branch" | "ceiling_day" | "ceiling_month";
/** One line of a sale: price and cost for the whole line. goods names a kind the law or the never-list may shut out. */
export interface StLine { id: string; group?: string; price: number; cost?: number; deal?: number; goods?: string; partner?: boolean; min?: number }
export interface StRule {
  id: string; name: string; area: string; by: "item" | "group"; steps: SvSteps; least: number; guard: boolean; margin: number; only: readonly string[]; not: readonly string[];
  from: string; to: string; branches: readonly string[]; ceilDay: number; ceilMonth: number;
}
export interface StKept extends StRule { on: boolean; since: string; agreed: number; seen: string; by_whom: string }
/** What was sold with a rule: the rule as it was that day, so a return is worked out by the same rule. */
export interface StSale { id: string; day: string; branch: string; rule: StRule | null; lines: StLine[]; pay: number; normal: number; saved: number; cut: number; rate: number; device: string; cash: boolean }
export interface StQuote { rule: StKept | null; price: SvPrice | null; pay: number; normal: number; saved: number; percent: number; count: number; cut: number; rate: number; lines: number[]; why: { rule: string; reason: StReason }[]; next: { more: number; up_to_bps: number } | null }
export interface StEffect { sales: number; touched: number; normal: number; given: number; cut: number; profitBefore: number; profitAfter: number; costKnown: boolean; below: number }
/** Two discounts compared: they take turns, one day each, so everybody sees the same price on the same day. */
export interface StTrial { a: string; b: string; from: string; days: number }
export interface StStat { orders: number; paid: number; given: number; cut: number; profit: number | null }
/** Whose day it is: a, b, or nobody's before the first and after the last day. */
export function stTurn(t: StTrial | null, day: string): "a" | "b" | "" { if (!t || day < t.from) return ""; const n = stDays(t.from, day); return n >= t.days ? "" : n % 2 ? "b" : "a"; }
export interface StOpts { country: string; tier: SvTier; practice: boolean; role: (person: string) => string; ceiling: number | null; coin?: number }
const stSum = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0);
const stDays = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / ST_DAY);
const stPlus = (a: string, n: number): string => new Date(Date.parse(`${a}T00:00:00Z`) + n * ST_DAY).toISOString().slice(0, 10);
export const saverPrint = (r: StRule): string => shaHex(sha256(shaUtf8(JSON.stringify([r.area, r.by, r.steps, r.least, r.guard, r.margin, r.only, r.not, r.from, r.to, r.branches, r.ceilDay, r.ceilMonth]))));
export const stStart = (area: string, id: string, name: string): StRule => ({ id, name, area, by: "item", steps: SAVER_AREAS[area]!.steps, least: SAVER_REGISTER.least_share_bps, guard: true, margin: 0, only: [], not: [], from: "", to: "", branches: [], ceilDay: 0, ceilMonth: 0 });

export class LiveSaver {
  rules: StKept[] = []; sales: StSale[] = []; trial: StTrial | null = null; first = ""; log: { at: string; who: string; what: string; rule: string; ok: boolean }[] = []; private n = 0;
  constructor(readonly o: StOpts) {}
  private may(who: string): boolean { return ST.may.includes(this.o.role(who)); }
  private note(at: string, who: string, what: string, rule: string, ok = true): void { this.log.push({ at, who, what, rule, ok }); }
  /** May this area be used here for real customers? The lawyer's list decides; the practice mode may try it anywhere. */
  open(area: string): boolean { return !!SAVER_AREAS[area] && (this.o.practice || (SAVER_LAW[this.o.country] ?? []).includes(area)); }
  /** Why a rule cannot be kept; empty when it is fine. */
  problems(r: StRule): string[] {
    const out = svProblems(r.steps, r.least), T = ST.tiers[this.o.tier], others = this.rules.filter((x) => x.id !== r.id).length;
    if (!SAVER_AREAS[r.area]) out.push("no_such_area"); if (!r.name.trim()) out.push("no_name"); if (r.steps.length > ST.most_steps) out.push("too_many_steps");
    if (T.rules !== null && others >= T.rules) out.push("plan_rules"); if (r.branches.length && !T.branches) out.push("plan_branches");
    if (r.from && r.to && r.to < r.from) out.push("dates_turned"); if ([r.ceilDay, r.ceilMonth, r.margin].some((x) => !Number.isSafeInteger(x) || x < 0) || r.margin >= ST_U) out.push("not_whole");
    if (r.ceilDay && r.ceilMonth && r.ceilMonth < r.ceilDay) out.push("ceilings_turned"); return out;
  }
  /** Keeps a rule. A changed rule goes off again until its effect was seen and somebody says yes to it. */
  keep(at: string, who: string, r: StRule): string[] {
    if (!this.may(who)) { this.note(at, who, "keep", r.id, false); return ["not_allowed"]; }
    const bad = this.problems(r); if (bad.length) return bad;
    const old = this.rules.find((x) => x.id === r.id), same = old && saverPrint(old) === saverPrint(r);
    const kept: StKept = { ...structuredClone(r), on: same ? old.on : false, since: same ? old.since : "", agreed: same ? old.agreed : 0, seen: same ? old.seen : "", by_whom: same ? old.by_whom : "" };
    this.rules = old ? this.rules.map((x) => (x.id === r.id ? kept : x)) : [...this.rules, kept]; this.note(at, who, "keep", r.id); return [];
  }
  newId(): string { let id = ""; do id = `r${++this.n}`; while (this.rules.some((r) => r.id === id)); return id; }
  remove(at: string, who: string, id: string): boolean { const ok = this.may(who) && this.rules.some((r) => r.id === id); if (ok) { this.rules = this.rules.filter((r) => r.id !== id); if (this.trial && (this.trial.a === id || this.trial.b === id)) this.trial = null; } this.note(at, who, "remove", id, ok); return ok; }
  /** The cut's rate on a day: free for the first 30 days of a seller. */
  rate(area: string, day: string): number { const f = this.first; return !f || stDays(f, day) < SAVER_REGISTER.cut.free_days ? 0 : SAVER_REGISTER.cut.rates_bps[SAVER_AREAS[area]!.group][this.o.tier]; }
  fullRate(area: string): number { return SAVER_REGISTER.cut.rates_bps[SAVER_AREAS[area]!.group][this.o.tier]; }
  /** The yes: only after the effect of this very rule was seen, and to the rate that applies after the free days. */
  switchOn(day: string, who: string, id: string, agreedRate: number): string {
    const r = this.rules.find((x) => x.id === id); let bad = "";
    if (!this.may(who)) bad = "not_allowed"; else if (!r) bad = "no_such_rule"; else if (!this.open(r.area)) bad = "law"; else if (r.seen !== saverPrint(r)) bad = "see_effect"; else if (agreedRate !== this.fullRate(r.area)) bad = "see_cut";
    this.note(day, who, "on", id, !bad); if (bad) return bad; if (!this.first) this.first = day; r!.on = true; r!.since = day; r!.agreed = agreedRate; r!.by_whom = who; return "";
  }
  switchOff(day: string, who: string, id: string): boolean { const r = this.rules.find((x) => x.id === id), ok = this.may(who) && !!r?.on; if (ok) r!.on = false; this.note(day, who, "off", id, ok); return ok; }

  /** The things a rule counts: the same item, or the same group, is one thing. */
  private things(r: StRule, lines: readonly StLine[], rate: number): { items: SvItem[]; of: number[] } {
    const items: SvItem[] = [], of: number[] = [], at = new Map<string, number>(), deal: number[] = [];
    for (const l of lines) {
      const own = !l.partner && !(l.goods && SAVER_NEVER_GOODS.includes(l.goods)), key = r.by === "group" ? l.group ?? l.id : l.id;
      const counts = own && l.price > 0 && (!r.only.length || r.only.includes(key)) && !r.not.includes(key);
      const floor = Math.max(l.min ?? 0, r.guard && l.cost !== undefined ? Math.ceil((l.cost * ST_U) / (ST_U - r.margin)) : 0), min = Math.min(l.price, Math.ceil((floor * ST_U) / (ST_U - rate)));
      const k = counts ? `1${key}` : `0${items.length}`, i = at.get(k);
      if (i === undefined) { at.set(k, items.length); of.push(items.length); items.push({ id: key, price: l.price, counts, min }); deal.push(l.price * (l.deal ?? 0)); }
      else { of.push(i); items[i]!.price += l.price; items[i]!.min! += min; deal[i]! += l.price * (l.deal ?? 0); }
    }
    items.forEach((x, i) => { if (deal[i]) x.deal = Math.ceil(deal[i]! / x.price); }); return { items, of };
  }
  /** What a basket costs under one rule, whatever its dates. The rate must be the full one, so the lowest price holds after the free days too. */
  private priceWith(r: StRule, lines: readonly StLine[]): { p: SvPrice; lines: number[] } {
    const { items, of } = this.things(r, lines, this.fullRate(r.area)), p = svPrice(items, r.steps, r.least, [], this.o.coin ?? 1), out: number[] = lines.map(() => 0);
    items.forEach((x, i) => { const mine = lines.map((_, j) => j).filter((j) => of[j] === i); let run = 0, done = 0; for (const j of mine) { run += lines[j]!.price; const now = x.price ? Number((BigInt(p.lines[i]!) * BigInt(run)) / BigInt(x.price)) : 0; out[j] = now - done; done = now; } });
    return { p, lines: out };
  }
  /** What these things cost by a rule kept with an earlier sale: what is kept after a return is priced by the rule of that day. */
  under(r: StRule, lines: readonly StLine[]): number { return lines.length ? this.priceWith(r, lines).p.pay : 0; }
  given(id: string, day: string): { day: number; month: number } { const of = this.sales.filter((s) => s.rule?.id === id); return { day: stSum(of.filter((s) => s.day === day).map((s) => s.saved)), month: stSum(of.filter((s) => s.day.slice(0, 7) === day.slice(0, 7)).map((s) => s.saved)) }; }
  /** The basket's price: the best rule that may be used, never two together. Why the others were not used is always said. */
  /** `area`: only the rules of that area, as every engine asks; without it, all of them (the sample basket). */
  quote(day: string, branch: string, lines: readonly StLine[], area = ""): StQuote {
    const coin = this.o.coin ?? 1, own = svPrice(lines.map((l) => ({ id: l.id, price: l.price, deal: l.deal ?? 0, counts: false })), [], undefined, [], coin), why: StQuote["why"] = [];
    let best: { r: StKept; p: SvPrice; lines: number[] } | null = null, next: StQuote["next"] = null;
    for (const r of this.rules.filter((x) => !area || x.area === area)) {
      const no = (reason: StReason): void => { why.push({ rule: r.id, reason }); };
      if (!r.on) { no("not_on"); continue; } if (!this.open(r.area)) { no("law"); continue; }
      const turn = stTurn(this.trial, day); if (turn && (r.id === this.trial!.a || r.id === this.trial!.b) && this.trial![turn] !== r.id) { no("dates"); continue; }
      if ((r.from && day < r.from) || (r.to && day > r.to)) { no("dates"); continue; } if (r.branches.length && !r.branches.includes(branch)) { no("branch"); continue; }
      const x = this.priceWith(r, lines); if (x.p.next && (!next || x.p.next.more < next.more)) next = x.p.next;
      if (x.p.count < r.steps[0]![0]) { no("first_step"); continue; } if (x.p.pay >= own.pay) { no(lines.some((l) => l.deal) ? "bigger_deal" : "lowest_price"); continue; }
      const g = this.given(r.id, day), more = x.p.normal - x.p.pay; if (r.ceilDay && g.day + more > r.ceilDay) { no("ceiling_day"); continue; } if (r.ceilMonth && g.month + more > r.ceilMonth) { no("ceiling_month"); continue; }
      if (!best || x.p.pay < best.p.pay) best = { r, ...x };
    }
    const p = best?.p ?? own, rate = best ? this.rate(best.r.area, day) : 0;
    return { rule: best?.r ?? null, price: best?.p ?? null, pay: p.pay, normal: p.normal, saved: p.normal - p.pay, percent: svPercent(p), count: best ? best.p.count : 0, rate, cut: best ? this.cutOf(best.p, rate) : 0, lines: best?.lines ?? own.lines, why, next: best ? best.p.next : next };
  }
  /** The cut on the really paid price, without the dearest thing; the ceiling only where a rate for it is known, else no cut at all. */
  private cutOf(p: SvPrice, rate: number, before?: number): number { if (!rate || this.o.ceiling === null || p.by_saver <= 0) return before === undefined ? 0 : 0; const c = Math.min(Math.floor((p.beyond_dearest * rate) / ST_U), this.o.ceiling); return before === undefined ? c : Math.min(c, before); }
  /** A sale at the price that was shown. The till may be offline: it keeps the sale with its rule and sends it later; the same id counts once. */
  sell(id: string, day: string, branch: string, lines: readonly StLine[], o: { device?: string; cash?: boolean } = {}): StSale {
    const same = this.sales.find((s) => s.id === id); if (same) return same;
    const q = this.quote(day, branch, lines), s: StSale = { id, day, branch, rule: q.rule ? stripped(q.rule) : null, lines: structuredClone(lines) as StLine[], pay: q.pay, normal: q.normal, saved: q.saved, cut: q.cut, rate: q.rate, device: o.device ?? "till", cash: o.cash ?? false };
    this.sales.push(s); return s;
  }
  /** Things come back: the refund is what was paid minus the price of what is kept, by the rule of that day. */
  giveBack(id: string, kept: readonly StLine[]): { refund: number; pay: number; cut: number } {
    const s = this.sales.find((x) => x.id === id); if (!s) throw new Error("no such sale");
    for (const k of kept) { const was = s.lines.filter((l) => l.id === k.id); if (!was.length || k.price > stSum(was.map((l) => l.price))) throw new Error("more is kept than was bought"); }
    let pay = 0, cut = 0, normal = 0;
    if (s.rule) { const p = this.priceWith(s.rule, kept).p; pay = p.pay; normal = p.normal; cut = this.cutOf(p, s.rate, s.cut); } else { const p = svPrice(kept.map((l) => ({ id: l.id, price: l.price, deal: l.deal ?? 0, counts: false })), [], undefined, [], this.o.coin ?? 1); pay = p.pay; normal = p.normal; }
    pay = Math.min(pay, s.pay); const refund = s.pay - pay; s.lines = structuredClone(kept) as StLine[]; s.pay = pay; s.normal = normal; s.saved = normal - pay; s.cut = cut; return { refund, pay, cut };
  }
  /** The ceilings when offline tills meet later: what was given stays given; the owner sees by how much it went over. */
  over(day: string): { rule: string; day: number; month: number }[] { return this.rules.map((r) => { const g = this.given(r.id, day); return { rule: r.id, day: r.ceilDay ? Math.max(0, g.day - r.ceilDay) : 0, month: r.ceilMonth ? Math.max(0, g.month - r.ceilMonth) : 0 }; }).filter((x) => x.day || x.month); }
  /** Takes a sale made on another till, once; it is never refused. */
  join(s: StSale): boolean { if (this.sales.some((x) => x.id === s.id)) return false; this.sales.push(structuredClone(s)); return true; }

  /** The effect on profit before the yes: on typed examples for everyone, on the sales of the last month from Pro. Changes no sale. */
  effect(at: string, who: string, id: string, baskets: readonly (readonly StLine[])[]): StEffect | null {
    const r = this.rules.find((x) => x.id === id); if (!r || !this.may(who)) return null;
    const out: StEffect = { sales: baskets.length, touched: 0, normal: 0, given: 0, cut: 0, profitBefore: 0, profitAfter: 0, costKnown: true, below: 0 }, rate = this.fullRate(r.area);
    for (const b of baskets) {
      const { p } = this.priceWith(r, b), own = stSum(b.map((l) => l.price)), hit = p.count >= r.steps[0]![0] && p.pay < p.without_saver, pay = hit ? p.pay : p.without_saver, cut = hit ? this.cutOf(p, rate) : 0, cost = b.every((l) => l.cost !== undefined) ? stSum(b.map((l) => l.cost!)) : null;
      out.normal += own; if (hit) { out.touched++; out.given += p.without_saver - pay; out.cut += cut; }
      if (cost === null) out.costKnown = false; else { out.profitBefore += p.without_saver - cost; out.profitAfter += pay - cut - cost; if (hit && pay - cut < cost && p.without_saver >= cost) out.below++; }
    }
    r.seen = saverPrint(r); this.note(at, who, "effect", id); return out;
  }
  /** A second discount like one that is there; it starts off, and its effect is looked at first. */
  copy(at: string, who: string, id: string, name: string): string[] { const r = this.rules.find((x) => x.id === id); return r ? this.keep(at, who, { ...stripped(r), id: this.newId(), name }) : ["no_such_rule"]; }
  /** What a discount did between two days, both counted. The profit is known only when every cost is. */
  stat(id: string, from: string, to: string): StStat { return this.count(this.sales.filter((s) => s.rule?.id === id && s.day >= from && s.day <= to)); }
  private count(l: readonly StSale[]): StStat { const cost = l.map((s) => (s.lines.every((x) => x.cost !== undefined) ? stSum(s.lines.map((x) => x.cost!)) : null)), paid = stSum(l.map((s) => s.pay)), cut = stSum(l.map((s) => s.cut)); return { orders: l.length, paid, given: stSum(l.map((s) => s.saved)), cut, profit: cost.includes(null) ? null : paid - cut - stSum(cost as number[]) }; }
  /** Told once a discount ran for 60 days and brought no bigger baskets than the same time before it. */
  nudge(id: string, day: string): { given: number; days: number } | null { const r = this.rules.find((x) => x.id === id); if (!r) return null; const w = this.worth(id, day, this.sales.filter((s) => s.day < r.since).map((s) => ({ day: s.day, things: this.things(r, s.lines, 0).items.filter((x) => x.counts).length }))); return w?.ask ? { given: w.given, days: ST.warn_after_days } : null; }
  compare(day: string, who: string, a: string, b: string, days: number): string {
    const x = this.rules.find((r) => r.id === a), y = this.rules.find((r) => r.id === b); let bad = "";
    if (!this.may(who)) bad = "not_allowed"; else if (!this.mayTry()) bad = "plan_trials"; else if (!x?.on || !y?.on || a === b || x.area !== y.area) bad = "two_on"; else if (!(ST.trial_lengths as readonly number[]).includes(days)) bad = "not_whole"; else if (stTurn(this.trial, day)) bad = "running";
    this.note(day, who, "compare", `${a}+${b}`, !bad); if (!bad) this.trial = { a, b, from: day, days }; return bad;
  }
  endCompare(day: string, who: string): boolean { const ok = this.may(who) && !!this.trial; if (ok) this.trial = null; this.note(day, who, "compare_end", "", ok); return ok; }
  /** Everything sold on the days of each, also without a discount, over whole pairs of days; nothing is said on too few sales, and nothing is ever chosen by itself. */
  compared(day: string): { a: StStat; b: StStat; better: "a" | "b" | "same" | "few" } | null {
    const T = this.trial; if (!T) return null; const over = Math.min(Math.max(0, stDays(T.from, day)), T.days), whole = over - (over % 2), l = this.sales.filter((s) => s.day >= T.from && stDays(T.from, s.day) < whole), side = (k: "a" | "b"): StStat => this.count(l.filter((s) => stTurn(T, s.day) === k)), a = side("a"), b = side("b");
    return { a, b, better: a.orders < ST.trial_sales || b.orders < ST.trial_sales || a.profit === null || b.profit === null ? "few" : a.profit > b.profit ? "a" : b.profit > a.profit ? "b" : "same" };
  }
  mayTry(): boolean { return ST.tiers[this.o.tier].trials; }
  /** After 60 days: did it bring anything? Bigger baskets a day after it was switched on, against the same time before. Never stops by itself. */
  worth(id: string, day: string, before: readonly { day: string; things: number }[]): { given: number; before: number; after: number; ask: boolean } | null {
    const r = this.rules.find((x) => x.id === id); if (!r?.on || stDays(r.since, day) < ST.warn_after_days) return null;
    const from = stPlus(day, -ST.warn_after_days), first = r.steps[0]![0], mine = this.sales.filter((s) => s.day > from && s.day <= day), after = mine.filter((s) => this.things(r, s.lines, 0).items.filter((x) => x.counts).length >= first).length;
    const back = stPlus(r.since, -ST.warn_after_days), was = before.filter((b) => b.day >= back && b.day < r.since && b.things >= first).length, given = stSum(mine.filter((s) => s.rule?.id === id).map((s) => s.saved));
    return { given, before: was, after, ask: given > 0 && after <= was };
  }
  /** The month for the seller: what was given and the cut, taken by the partner online or added to the monthly bill for cash. */
  month(m: string): { given: number; cutOnline: number; cutBill: number; sales: number } { const s = this.sales.filter((x) => x.day.startsWith(m) && x.rule); return { given: stSum(s.map((x) => x.saved)), cutOnline: stSum(s.filter((x) => !x.cash).map((x) => x.cut)), cutBill: stSum(s.filter((x) => x.cash).map((x) => x.cut)), sales: s.length }; }
}
const stripped = (r: StKept): StRule => { const { on: _o, since: _s, agreed: _a, seen: _e, by_whom: _b, ...x } = r; return structuredClone(x); };
