/** LynkSaver over time, the port of core/plan_clock.py (contract/vectors/plan-clock.v1.json): each day stands alone. For each day the
 *  price of the whole set is worked out, what is already paid for that day is taken off, and the rest is charged. The device uses it
 *  to show what a change would cost; the cloud's own answer counts. Days are ISO dates; money is whole minor units, fractions exact. */
import { SAVER_REGISTER } from "./saver.generated.js";
import { svPlans, type SvIncludes, type SvPrice, type SvRule, type SvSteps } from "./saver.js";

export type PcEvery = "month" | "year";
export interface PcPlan { start: number; end: number; n: number; tier: string; next_tier: string; every: PcEvery; on: boolean; due: { until: number; end: number; amount: PcFrac } | null; soft_before?: number | null; /** Paused: asleep from the end of what is paid until this day, or until the owner wakes it. */ nap?: { until: number | null } }
export interface PcAsleep { tier: string; every: PcEvery; until: number | null }
export interface PcBill { day: string; plan: string; why: string; amount: number; until?: string; from?: string }
export interface PcLook { state: "off" | "on" | "late" | "going_down" | "landing"; count: number; price: number; normal: number; saved: number; percent: number; next: { more: number; up_to_bps: number } | null; until?: string; then_saved?: number; paused: string[] }
type PcHeld = Record<string, [string, PcEvery]>;
const PC_FINE = 120, PC_GRACE = 7, PC_SOFT = 30, PC_DAY = 86_400_000;
const pcGcd = (a: bigint, b: bigint): bigint => { let x = a < 0n ? -a : a, y = b; while (y) [x, y] = [y, x % y]; return x || 1n; };
/** An exact fraction. */
export class PcFrac {
  readonly n: bigint; readonly d: bigint;
  constructor(n: bigint, d = 1n) { const g = pcGcd(n, d); this.n = n / g; this.d = d / g; }
  static of(n: number, d = 1): PcFrac { return new PcFrac(BigInt(n), BigInt(d)); }
  add(b: PcFrac): PcFrac { return new PcFrac(this.n * b.d + b.n * this.d, this.d * b.d); }
  sub(b: PcFrac): PcFrac { return new PcFrac(this.n * b.d - b.n * this.d, this.d * b.d); }
  mul(b: PcFrac): PcFrac { return new PcFrac(this.n * b.n, this.d * b.d); }
  less(b: PcFrac): boolean { return this.n * b.d < b.n * this.d; }
  /** Rounded half up to a whole number of coins, as minor units. */
  round(coin: number): number { const n = 2n * this.n + this.d * BigInt(coin), d = 2n * this.d * BigInt(coin); let q = n / d; if (n < 0n && n % d) q -= 1n; return Number(q) * coin; }
}
const PC_ZERO = PcFrac.of(0);
export const pcDay = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / PC_DAY;
export const pcIso = (d: number): string => new Date(d * PC_DAY).toISOString().slice(0, 10);
/** The day n months after start: the same day of the month, or the month's last day. */
export function pcMonthOn(start: number, n: number): number {
  const s = new Date(start * PC_DAY), y = s.getUTCFullYear(), m = s.getUTCMonth() + n, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(s.getUTCDate(), last)) / PC_DAY;
}

export class PlanClock {
  plans: Record<string, PcPlan> = {}; asleep: Record<string, PcAsleep> = {}; days = new Map<number, PcHeld>(); paid = new Map<number, PcFrac>(); soft = new Map<number, number>();
  softLast: number | null = null; since: number | null = null; exact = PC_ZERO; charged = 0; bills: PcBill[] = []; private memo = new Map<string, PcFrac>();
  /** What a refund counts from on a day paid with a group's discount, after a company left. */
  low = new Map<number, PcFrac>();
  constructor(public prices: Readonly<Record<string, Readonly<Record<string, number>>>>, public rules: readonly SvRule[] = [], public includes: SvIncludes = [], public deals: Readonly<Record<string, number>> = {}, readonly coin = 1, readonly steps: SvSteps = SAVER_REGISTER.own.plans.steps, readonly least = SAVER_REGISTER.least_share_bps) {}
  /** An exact copy, to show what a change would cost with nothing changed. */
  copy(): PlanClock {
    const c = new PlanClock(this.prices, this.rules, this.includes, this.deals, this.coin, this.steps, this.least);
    c.plans = Object.fromEntries(Object.entries(this.plans).map(([k, p]) => [k, { ...p, due: p.due ? { ...p.due } : null, ...(p.nap ? { nap: { ...p.nap } } : {}) }])); c.asleep = Object.fromEntries(Object.entries(this.asleep).map(([k, x]) => [k, { ...x }])); c.days = new Map([...this.days].map(([d, h]) => [d, { ...h }])); c.paid = new Map(this.paid); c.low = new Map(this.low); c.soft = new Map(this.soft);
    c.softLast = this.softLast; c.since = this.since; c.exact = this.exact; c.charged = this.charged; c.bills = this.bills.slice(); return c;
  }
  /** The set of a day on the one sum, a month's price in so many parts (a multiple of 12). */
  price(held: PcHeld, parts = 12, soft = 0): SvPrice & { prices: number[] } {
    const things = Object.entries(held).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, [tier, every]]) => ({ id, tier, deal: this.deals[id] ?? 0, tiers: Object.fromEntries(Object.entries(this.prices[id]!).map(([k, v]) => [k, v * (every === "year" ? (parts * 10) / 12 : parts)])) }));
    const st = this.steps.map(([at, bps]): [number, number] => [Math.max(1, at - soft), bps]), steps = st.filter((x, i) => i + 1 === st.length || st[i + 1]![0] !== x[0]);
    return svPlans(things, steps, this.least, this.rules, this.includes, parts === PC_FINE ? 1 : parts);
  }
  q(held: PcHeld, soft = 0): PcFrac { const k = `${soft}|${Object.entries(held).sort(([a], [b]) => (a < b ? -1 : 1)).map(([p, v]) => `${p}:${v.join(":")}`).join(",")}`; let v = this.memo.get(k); if (!v) this.memo.set(k, (v = PcFrac.of(this.price(held, PC_FINE, soft).pay, PC_FINE))); return v; }
  private set(plan: string, tier: string | null, a: number, b: number): PcFrac {
    const p = this.plans[plan]!; let total = PC_ZERO, n = 0; while (pcMonthOn(p.start, n + 1) <= a) n++;
    for (let d = a; d < b; n++) { const lo = pcMonthOn(p.start, n), hi = pcMonthOn(p.start, n + 1), share = PcFrac.of(1, hi - lo); let run = PC_ZERO;
      for (; d < Math.min(hi, b); d++) {
        const held: PcHeld = { ...(this.days.get(d) ?? {}) }; delete held[plan]; if (tier !== null) held[plan] = [tier, p.every];
        let now = Object.keys(held).length ? this.q(held, this.soft.get(d) ?? 0) : PC_ZERO; const was = this.paid.get(d) ?? PC_ZERO; if (tier !== null && this.soft.get(d) && now.less(was)) now = was;
        run = run.add(this.move(d, now)); this.days.set(d, held);
      }
      total = total.add(run.mul(share)); }
    return total;
  }
  /** What is still to pay, or comes back, when a day's price becomes now (core/plan_clock.py _move). */
  private move(d: number, now: PcFrac): PcFrac {
    const was = this.paid.get(d) ?? PC_ZERO, low = this.low.get(d) ?? was; if (low.less(was) && !now.less(low) && !was.less(now)) return PC_ZERO;
    const up = was.less(now), diff = now.sub(up ? was : low); this.paid.set(d, now); if (this.low.has(d)) this.low.set(d, up ? low.add(diff) : now); return diff;
  }
  private bill(day: number, plan: string, why: string, amount: PcFrac): PcBill { this.exact = this.exact.add(amount); const now = this.exact.round(this.coin), out: PcBill = { day: pcIso(day), plan, why, amount: now - this.charged }; this.charged = now; this.bills.push(out); return out; }
  private held(plan: string): PcPlan { const p = this.plans[plan]; if (!p) throw new Error("this plan is not held"); return p; }
  buy(iso: string, plan: string, tier: string, every: PcEvery = "month"): PcBill {
    const day = pcDay(iso); if (!this.prices[plan]?.[tier]) throw new Error("no such plan"); this.run(iso); if (this.plans[plan]) throw new Error("one entity counts a plan once"); delete this.asleep[plan];
    const end = pcMonthOn(day, every === "year" ? 12 : 1); this.plans[plan] = { start: day, end, n: 1, tier, next_tier: tier, every, on: true, due: null };
    const b = this.bill(day, plan, "bought", this.set(plan, tier, day, end)); this.watch(day); return b;
  }
  change(iso: string, plan: string, tier: string): PcBill {
    this.run(iso); const p = this.held(plan), day = pcDay(iso);
    if (this.prices[plan]![tier]! <= this.prices[plan]![p.tier]!) { p.next_tier = tier; return { day: iso, plan, why: "lower_from_next_period", amount: 0, from: pcIso(p.end) }; }
    p.tier = p.next_tier = tier; return this.bill(day, plan, "higher_tier", this.set(plan, tier, day, p.end));
  }
  drop(iso: string, plan: string): string { this.run(iso); const p = this.held(plan); delete p.nap; if (p.on) { p.on = false; this.land(p.end); } return pcIso(p.end); }
  keep(iso: string, plan: string): void {
    this.run(iso); const p = this.held(plan); p.on = true; delete p.nap;
    if (this.softLast === p.end && !Object.values(this.plans).some((q) => !q.on && q.end === p.end)) { for (const d of [...this.soft.keys()]) if (d >= p.end) this.soft.delete(d); this.softLast = p.soft_before ?? null; }
  }
  /** One plan becomes another in the middle of a period: only the difference for the days left, and the discount does not drop. */
  swap(iso: string, plan: string, to: string, tier: string): PcBill {
    if (!this.prices[to]?.[tier]) throw new Error("no such plan"); this.run(iso); const p = this.held(plan), day = pcDay(iso); if (this.plans[to]) throw new Error("one entity counts a plan once"); if (p.due || !p.on) throw new Error("a plan that is late or ending is not swapped");
    this.plans[to] = { ...p, tier, next_tier: tier }; let total = PC_ZERO, n = 0; while (pcMonthOn(p.start, n + 1) <= day) n++;
    for (let d = day; d < p.end; n++) { const lo = pcMonthOn(p.start, n), hi = pcMonthOn(p.start, n + 1), share = PcFrac.of(1, hi - lo); let run = PC_ZERO;
      for (; d < Math.min(hi, p.end); d++) { const held: PcHeld = { ...(this.days.get(d) ?? {}) }; delete held[plan]; held[to] = [tier, p.every]; const now = this.q(held, this.soft.get(d) ?? 0); run = run.add(this.move(d, now)); this.days.set(d, held); }
      total = total.add(run.mul(share)); }
    delete this.plans[plan]; delete this.asleep[to]; return this.bill(day, to, "swapped", total);
  }
  /** A pause for a season: asleep from the end of what is paid, not counted, its place kept. */
  pause(iso: string, plan: string, until: string | null = null): string {
    this.run(iso); const p = this.held(plan), u = until === null ? null : pcDay(until); if (p.due) throw new Error("this plan waits for its payment"); if (u !== null && u <= p.end) throw new Error("the pause starts at the end of what is paid");
    p.on = false; p.nap = { until: u }; return pcIso(p.end);
  }
  /** The paused plan is back today, as it was; the discount returns with it. */
  wake(iso: string, plan: string): PcBill {
    this.run(iso); if (this.plans[plan]?.nap) { this.keep(iso, plan); return { day: iso, plan, why: "back", amount: 0 }; }
    const x = this.asleep[plan]; if (!x) throw new Error("this plan is not paused"); return { ...this.buy(iso, plan, x.tier, x.every), why: "back" };
  }
  giveBack(iso: string, plan: string): PcBill { this.run(iso); const p = this.held(plan), day = pcDay(iso), b = this.bill(day, plan, "given_back", this.set(plan, null, day, p.end)); delete this.plans[plan]; this.watch(day); return b; }
  private land(end: number): void {
    if (this.since === null || pcMonthOn(this.since, 12) > end || (this.softLast !== null && pcMonthOn(this.softLast, 12) > end)) return;
    for (const q of Object.values(this.plans)) q.soft_before = this.softLast; this.softLast = end; for (let k = 0; k < PC_SOFT; k++) this.soft.set(end + k, 1);
  }
  run(iso: string, fails: readonly string[] = []): PcBill[] {
    const day = pcDay(iso), out: PcBill[] = [];
    for (;;) {
      const ready = [...Object.entries(this.plans).map(([k, p]): [number, string] => [p.due ? p.due.until : p.end, k]), ...Object.entries(this.asleep).flatMap(([k, x]): [number, string][] => (x.until === null ? [] : [[x.until, k]]))].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1))[0];
      if (!ready || ready[0] > day) return out;
      const [at, plan] = ready, nap = this.asleep[plan];
      if (nap) {
        delete this.asleep[plan]; if (fails.includes(plan)) { this.asleep[plan] = { ...nap, until: null }; out.push({ day: pcIso(at), plan, why: "back_not_paid", amount: 0 }); continue; }
        const end = pcMonthOn(at, nap.every === "year" ? 12 : 1); this.plans[plan] = { start: at, end, n: 1, tier: nap.tier, next_tier: nap.tier, every: nap.every, on: true, due: null }; out.push(this.bill(at, plan, "back", this.set(plan, nap.tier, at, end))); this.watch(at); continue;
      }
      const p = this.plans[plan]!;
      if (p.due || !p.on) { if (p.due) this.bills.push({ day: pcIso(at), plan, why: "never_paid", amount: 0 }); else if (p.nap) this.asleep[plan] = { tier: p.next_tier, every: p.every, until: p.nap.until }; delete this.plans[plan]; this.watch(at); continue; }
      p.tier = p.next_tier; p.n++; const a = p.end, b = pcMonthOn(p.start, p.n * (p.every === "year" ? 12 : 1));
      if (fails.includes(plan)) { const until = Math.min(a + PC_GRACE, b); p.due = { until, end: b, amount: this.set(plan, p.tier, a, until) }; p.end = until; out.push({ day: pcIso(a), plan, why: "payment_late", amount: 0, until: pcIso(until) }); continue; }
      p.end = b; out.push(this.bill(a, plan, "renewed", this.set(plan, p.tier, a, b)));
    }
  }
  payLate(iso: string, plan: string): PcBill { this.run(iso); const p = this.plans[plan]; if (!p?.due) throw new Error("nothing is waiting for this plan"); const d = p.due, amount = d.amount.add(this.set(plan, p.tier, d.until, d.end)); p.end = d.end; p.due = null; return this.bill(pcDay(iso), plan, "paid_late", amount); }
  // ---- companies proven to have the same owner: one clock for all their plans, each other company's named company|plan (core/plan_clock.py)
  /** The same clock with every plan named who|plan. Another deal, and a plan inside another, stay within the one company. */
  named(who: string): PlanClock {
    const f = (p: string): string => `${who}|${p}`, all = <T,>(o: Readonly<Record<string, T>>): Record<string, T> => Object.fromEntries(Object.entries(o).map(([k, v]) => [f(k), v]));
    this.prices = all(this.prices); this.deals = all(this.deals); this.plans = all(this.plans); this.asleep = all(this.asleep); this.days = new Map([...this.days].map(([d, h]) => [d, all(h)]));
    this.rules = this.rules.map((r) => ({ ...r, off: r.off.map(f), with: r.with.map(f), ...(r.kinds ? { kinds: all(r.kinds) } : {}) })); this.includes = this.includes.map((i) => ({ plan: f(i.plan), tier: i.tier, gives: all(i.gives) }));
    this.bills = this.bills.map((b) => ({ ...b, plan: f(b.plan) })); this.memo.clear(); return this;
  }
  /** Another company's plans count with these from today: for days both have paid, the difference comes back at once; nobody pays for joining. */
  join(iso: string, other: PlanClock): PcBill[] {
    const day = pcDay(iso); this.run(iso); other.run(iso); if (Object.keys(other.prices).some((p) => p in this.prices)) throw new Error("this company is already counted");
    const sides = [this as PlanClock, other].map((k) => ({ days: k.days, paid: k.paid, low: k.low, plan: Object.keys(k.plans).sort()[0] ?? "" })), days = new Map<number, PcHeld>(), paid = new Map<number, PcFrac>(), low = new Map<number, PcFrac>(), back = [PC_ZERO, PC_ZERO];
    this.prices = { ...this.prices, ...other.prices }; this.deals = { ...this.deals, ...other.deals }; this.includes = [...this.includes, ...other.includes]; this.rules = [...this.rules, ...other.rules]; Object.assign(this.plans, other.plans); Object.assign(this.asleep, other.asleep);
    this.exact = this.exact.add(other.exact); this.charged += other.charged; this.bills = [...this.bills, ...other.bills]; this.memo.clear(); for (const [d, n] of other.soft) this.soft.set(d, Math.max(n, this.soft.get(d) ?? 0));
    let n = 0;
    for (const d of [...new Set(sides.flatMap((k) => [...k.days.keys()]))].sort((x, y) => x - y)) {
      const [a, b] = sides.map((k) => k.days.get(d) ?? {}) as [PcHeld, PcHeld], was = sides.map((k) => k.paid.get(d) ?? PC_ZERO) as [PcFrac, PcFrac], got = sides.map((k, i) => k.low.get(d) ?? was[i]!) as [PcFrac, PcFrac];
      const held = { ...a, ...b }; days.set(d, held); let top = was[0].add(was[1]), floor = got[0].add(got[1]);
      if (d >= day && Object.keys(a).length && Object.keys(b).length) {
        while (pcMonthOn(day, n + 1) <= d) n++; const share = PcFrac.of(1, pcMonthOn(day, n + 1) - pcMonthOn(day, n)), soft = this.soft.get(d) ?? 0, q = this.q(held, soft), now = q.less(floor) ? q : floor, r = this.price(held, PC_FINE, soft), names = Object.keys(held).sort();
        const mine = PcFrac.of(names.reduce((v, p, i) => v + (p in a ? r.lines[i]! : 0), 0), Math.max(1, r.pay)), all = floor.sub(now); let first = was[0].sub(now.mul(mine)); if (first.less(PC_ZERO)) first = PC_ZERO; if (all.less(first)) first = all;
        back[0] = back[0]!.add(first.mul(share)); back[1] = back[1]!.add(all.sub(first).mul(share)); top = floor = now;
      }
      paid.set(d, top); if (floor.less(top)) low.set(d, floor);
    }
    this.days = days; this.paid = paid; this.low = low; const most = (x: number | null, y: number | null): number | null => (x === null ? y : y === null ? x : Math.max(x, y)); this.softLast = most(this.softLast, other.softLast);
    this.since = this.since === null ? other.since : other.since === null ? this.since : Math.min(this.since, other.since); this.watch(day);
    return sides.flatMap((k, i) => (PC_ZERO.less(back[i]!) ? [this.bill(day, k.plan, "joined", PC_ZERO.sub(back[i]!))] : []));
  }
  /** A company goes its own way from today: nothing already paid is charged again, and only what was really paid can come back. */
  leave(iso: string, who: string): void {
    const day = pcDay(iso); this.run(iso); const gone = (p: string): boolean => p.startsWith(`${who}|`), some = <T,>(o: Readonly<Record<string, T>>): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([p]) => !gone(p))); this.memo.clear();
    for (const [d, h] of [...this.days]) {
      const left = some(h); if (d >= day) {
        if (!Object.keys(left).length) { this.days.delete(d); this.paid.delete(d); this.low.delete(d); continue; }
        const soft = this.soft.get(d) ?? 0, r = this.price(h, PC_FINE, soft), names = Object.keys(h).sort(), got = PcFrac.of(names.reduce((v, p, i) => v + (gone(p) ? 0 : r.lines[i]!), 0), Math.max(1, r.pay)).mul(this.low.get(d) ?? this.paid.get(d) ?? PC_ZERO), alone = this.q(left, soft);
        this.paid.set(d, alone.less(got) ? got : alone); this.low.set(d, got);
      }
      this.days.set(d, left);
    }
    this.prices = some(this.prices); this.deals = some(this.deals); this.plans = some(this.plans); this.asleep = some(this.asleep); this.rules = this.rules.filter((r) => !gone(r.off[0] ?? "")); this.includes = this.includes.filter((i) => !gone(i.plan)); this.bills = this.bills.filter((b) => !gone(b.plan)); this.memo.clear(); this.watch(day);
  }
  private watch(day: number): void { const n = Object.keys(this.days.get(day) ?? {}).length; if (n >= 2) this.since ??= day; else if (!this.soft.get(day)) this.since = null; }
  private full(held: PcHeld): PcFrac { return PcFrac.of(this.price(held, PC_FINE).normal, PC_FINE); }
  look(iso: string): PcLook {
    const day = pcDay(iso), held = this.days.get(day) ?? {}, any = Object.keys(held).length > 0, n = any ? this.price(held, PC_FINE).count : 0, soft = this.soft.get(day) ?? 0;
    const price = (any ? this.q(held, soft) : PC_ZERO).round(this.coin), normal = this.full(held).round(this.coin), saved = normal - price;
    const late = Object.values(this.plans).filter((p) => p.due).map((p) => p.due!.until).sort((a, b) => a - b), going = Object.entries(this.plans).filter(([k, p]) => !p.on && k in held).map(([k, p]): [number, string] => [p.end, k]).sort((a, b) => a[0] - b[0]);
    const state = late.length ? "late" : soft && saved ? "landing" : going.length && n >= 2 ? "going_down" : n >= 2 ? "on" : "off", nx = this.steps.find(([at]) => at > n);
    const out: PcLook = { state, count: n, price, normal, saved, percent: normal ? Math.floor((saved * 100) / normal) : 0, next: nx ? { more: nx[0] - n, up_to_bps: nx[1] } : null, paused: [...Object.keys(this.asleep), ...Object.entries(this.plans).filter(([, p]) => p.nap).map(([k]) => k)].sort() };
    if (late.length) out.until = pcIso(late[0]!);
    else if (state === "landing") out.until = pcIso(Math.max(...this.soft.keys()) + 1);
    else if (state === "going_down") { const end = going[0]![0], left = Object.fromEntries(Object.entries(held).filter(([k]) => !going.some(([e, x]) => e === end && x === k))); out.until = pcIso(end); out.then_saved = Object.keys(left).length ? this.full(left).sub(this.q(left)).round(this.coin) : 0; }
    return out;
  }
}
