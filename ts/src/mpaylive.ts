/** LynkMPay in depth (blueprint 67.8, section 14): the port of core/mpay.py and services/mpay.py on catalog/mpay.v1.json (python3
 *  tools/mpay_vectors.py after a change). Whole minor units; times are seconds. Only a provider's answer, written by the cloud, makes a
 *  payment paid, held or failed; nobody else is asked while nobody knows what happened. It brings in no other service. */
import { MPAY } from "./mpay.generated.js";

const MP_H = 3600, MP_D = 86400, MP_F = 10_000;
export type MpAnswer = "confirmed" | "failed" | "not_reached" | "unknown";
export type MpState = "asked" | "unknown" | "held" | "confirmed" | "failed" | "released" | "refund_due";
export interface MpFee { bp?: number; fixed?: number; least?: number; most?: number | null }
export interface MpProvider { id: string; ways: readonly string[]; currencies: readonly string[]; fee: MpFee; live: boolean; least_amount?: number; most_amount?: number; fault_until?: number; hold_days?: number; over_bp?: number; can_raise?: boolean; most_charges?: number; dispute_fee?: number }
export type MpHeard = readonly [number, string, string, boolean];
export interface MpPay { id: string; ref: string; amount: number; currency: string; way: string; hold: boolean; customer: string | null; device: string | null; opened: number; last: number; sent: number; state: MpState; provider: string | null; line: string[]; tried: string[]; again: number; reason: string | null; outside: string | null; held: number; until: number | null; charged: number; charges: number; givenBack: number; waitingBack: number; disputed: number; look: MpOutcome; signals: string[]; cost: number; freed: number; raiseTo: number | null }
export interface MpBack { id: string; payment: string; amount: number; currency: string; reason: string; by: string; approved?: string; state: "waiting" | "asked" | "confirmed" | "failed"; late: boolean; at: number; provider: string | null }
export interface MpDispute { id: string; payment: string; outside: string; amount: number; currency: string; reason: string; due: number; fee: number; state: "open" | "answered" | "won" | "lost" | "given_in"; have: Record<string, string>; opened: number; said: Set<number>; by?: string; whyMissing?: string | null }
export type MpOutcome = "passed" | "confirm" | "please_check";
export interface MpLook { signals: string[]; points: number; outcome: MpOutcome }
export interface MpRule { confirmed?: boolean; allowed?: boolean; most_bp?: number }
export interface MpTo { to?: string; amount?: number; currency?: string; meant?: boolean; name?: string }
export type MpProblem = readonly [number, string] | readonly [number, string, number];
export interface MpList { id: string; by: string; approved?: string; currency: string; problems: MpProblem[]; state: "draft" | "sent"; lines: { n: number; to: string; name: string; amount: number; state: "ready" | "asked" | "confirmed" | "failed"; turn: number }[] }
export interface MpFigures { charged: number; given_back: number; disputed: number; held: number; cost: number; left: number; unknown: number }

const mpWhole = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
/** A share of an amount, rounded once, half up; worked in big whole numbers so a large amount never loses a cent. */
export const mpPart = (amount: number, bp: number): number => Number((BigInt(amount) * BigInt(bp) + BigInt(MP_F / 2)) / BigInt(MP_F));
export function mpFee(r: MpFee, amount: number): number { const f = Math.max(mpPart(amount, r.bp ?? 0) + (r.fixed ?? 0), r.least ?? 0); return r.most === undefined || r.most === null ? f : Math.min(f, r.most); }
export function mpRate(h: readonly MpHeard[], provider: string, way: string, now: number): number | null { const q = MPAY.routing, mine = h.filter(([t, p, w]) => p === provider && w === way && now - t >= 0 && now - t < q.days * MP_D); return mine.length < q.min_answers ? null : Math.floor((mine.filter((x) => x[3]).length * MP_F) / mine.length); }
const mpServes = (p: MpProvider, way: string, amount: number, cur: string, now: number): boolean => p.live && p.ways.includes(way) && p.currencies.includes(cur) && amount >= (p.least_amount ?? 1) && amount <= (p.most_amount ?? Number.MAX_SAFE_INTEGER) && now >= (p.fault_until ?? 0);
export function mpRoute(ps: readonly MpProvider[], way: string, amount: number, cur: string, h: readonly MpHeard[], now: number): string[] {
  const rows = ps.filter((p) => mpServes(p, way, amount, cur, now)).map((p) => ({ id: p.id, rate: mpRate(h, p.id, way, now), fee: mpFee(p.fee, amount) })), known = rows.flatMap((r) => (r.rate === null ? [] : [r.rate])), best = known.length ? Math.max(...known) : null;
  const close = (r: { rate: number | null }): boolean => best === null || r.rate === null || r.rate >= best - MPAY.routing.close_bp;
  return rows.sort((a, b) => { const ca = close(a), cb = close(b); return ca !== cb ? (ca ? -1 : 1) : (ca ? a.fee - b.fee : b.rate! - a.rate!) || a.fee - b.fee || (a.id < b.id ? -1 : 1); }).map((r) => r.id);
}
export function mpAskAgainAt(sent: number, asked: number): number { const q = MPAY.unknown.ask_after_seconds; return sent + (asked < q.length ? q[asked]! : q[q.length - 1]! + (asked - q.length + 1) * 6 * MP_H); }
export function mpChargeProblem(h: { held: number; charged: number; charges: number; over_bp?: number; most_charges?: number | null }, amount: number): string | null { if (!mpWhole(amount) || !amount) return "amount"; if (h.most_charges != null && h.charges >= h.most_charges) return "no_more_charges"; return h.charged + amount > h.held + mpPart(h.held, h.over_bp ?? 0) ? "above_held" : null; }
export const mpLeft = (p: MpPay): number => p.charged - p.givenBack - p.waitingBack - p.disputed;
export function mpExtra(amount: number, cost: number, rule: MpRule | null, way: string): number { if (way === "cash" || !rule?.confirmed || !rule.allowed) return 0; return rule.most_bp === undefined ? cost : Math.min(cost, Number((BigInt(amount) * BigInt(rule.most_bp)) / BigInt(MP_F))); }
const MP_PROOF = MPAY.disputes.evidence as Record<string, readonly string[]>;
export const mpMissing = (reason: string, have: Readonly<Record<string, unknown>>): string[] => (MP_PROOF[reason] ?? MP_PROOF["other"]!).filter((e) => !(e in have));
export function mpRisk(x: { amount: number; now: number; failed?: readonly number[]; ways?: number; customer_paid?: number; country?: string | null; home?: string | null; disputed?: boolean }, usual: readonly number[]): MpLook {
  const q = MPAY.risk, g = q.signals, s: (keyof typeof g)[] = []; if ((x.failed ?? []).filter((t) => x.now - t >= 0 && x.now - t < g.many_failed.minutes * 60).length >= g.many_failed.tries) s.push("many_failed"); if ((x.ways ?? 1) >= g.many_ways.ways) s.push("many_ways");
  if (usual.length >= g.far_above_usual.history) { const mid = [...usual].sort((a, b) => a - b)[Math.floor((usual.length - 1) / 2)]!; if (x.amount >= mid * g.far_above_usual.times) s.push("far_above_usual"); else if (!x.customer_paid && x.amount >= mid * g.new_and_large.times) s.push("new_and_large"); }
  if (x.country && x.home && x.country !== x.home) s.push("other_country"); if (x.disputed) s.push("earlier_dispute"); const n = s.reduce((a, k) => a + g[k].points, 0); let out: MpOutcome = n >= q.check_from ? "please_check" : n >= q.confirm_from ? "confirm" : "passed"; if (out === "please_check" && s.length < 2) out = "confirm"; return { signals: s, points: n, outcome: out };
}
export interface MpRow { ref: string; amount: number; currency: string }
export interface MpDay { agree: string[]; differ: [string, number, number][]; not_theirs: string[]; not_ours: string[]; twice: string[] }
export function mpCompare(ours: readonly MpRow[], theirs: readonly MpRow[]): MpDay {
  const a = new Map(ours.map((x) => [x.ref, x])), b = new Map<string, MpRow>(), twice: string[] = []; for (const x of theirs) if (b.has(x.ref)) twice.push(x.ref); else b.set(x.ref, x); const by = (x: string, y: string): number => (x < y ? -1 : x > y ? 1 : 0);
  const both = [...a.keys()].filter((r) => b.has(r)), same = (r: string): boolean => a.get(r)!.amount === b.get(r)!.amount && a.get(r)!.currency === b.get(r)!.currency;
  return { agree: both.filter(same).sort(by), differ: both.filter((r) => !same(r)).sort(by).map((r) => [r, a.get(r)!.amount, b.get(r)!.amount]), not_theirs: [...a.keys()].filter((r) => !b.has(r)).sort(by), not_ours: [...b.keys()].filter((r) => !a.has(r)).sort(by), twice: twice.sort(by) };
}
export interface MpLine { kind: "payment" | "refund" | "dispute" | "fee" | "dispute_won"; amount: number }
export const mpExpected = (ls: readonly MpLine[]): number => ls.reduce((n, x) => n + (x.kind === "payment" || x.kind === "dispute_won" ? x.amount : -x.amount), 0);
export function mpListProblems(ls: readonly MpTo[], cur: string): MpProblem[] {
  if (!ls.length) return [[0, "empty"]]; if (ls.length > MPAY.sending.most_lines) return [[0, "too_many"]]; const out: MpProblem[] = [], seen = new Map<string, number>();
  ls.forEach((x, i) => { const n = i + 1, k = `${x.amount}|${x.to ?? ""}`; if (!mpWhole(x.amount) || !x.amount) out.push([n, "amount"]); if (!x.to) out.push([n, "to"]); if ((x.currency ?? cur) !== cur) out.push([n, "currency"]); if (x.to && seen.has(k) && !x.meant) out.push([n, "same_as_line", seen.get(k)!]); if (!seen.has(k)) seen.set(k, n); }); return out;
}

const MP_LEADS = ["owner", "manager"], MP_OPEN: readonly string[] = ["asked", "unknown"];
export interface MpTold { what: "nobody_knows" | "hold_over" | "hold_ends_soon" | "dispute_ends_soon"; id: string }
export class LivePayments {
  providers: MpProvider[] = []; heard: MpHeard[] = []; pays = new Map<string, MpPay>(); backs = new Map<string, MpBack>(); disputes = new Map<string, MpDispute>(); lists = new Map<string, MpList>(); rule: MpRule | null = null; limits: { second: number | null; confirm: number | null } = { second: null, confirm: null };
  private byRef = new Map<string, string>(); private told = new Set<string>(); private n = 0;
  private id = (p: string): string => `${p}${String(++this.n).padStart(4, "0")}`;
  private pv = (id: string | null): MpProvider | undefined => this.providers.find((p) => p.id === id);
  connect(role: string, p: Omit<MpProvider, "live">): string | null { if (!MP_LEADS.includes(role)) return "role"; this.providers = [...this.providers.filter((x) => x.id !== p.id), { ...p, live: true }]; return null; }
  fault(id: string, until: number): void { const p = this.pv(id); if (p) p.fault_until = until; }
  setLimits(role: string, second: number | null, confirm: number | null): string | null { if (!MP_LEADS.includes(role)) return "role"; this.limits = { second, confirm }; return null; }
  key = (id: string): string => `${id}:${this.pays.get(id)!.provider}`;
  look(amount: number, now: number, x: { customer?: string | null; device?: string | null; country?: string | null; home?: string | null; way?: string } = {}): MpLook {
    const all = [...this.pays.values()], own = x.customer == null ? [] : all.filter((p) => p.customer === x.customer), ways = new Set(own.filter((p) => now - p.opened < MP_H).map((p) => p.way)); if (x.way) ways.add(x.way);
    const got = mpRisk({ amount, now, country: x.country ?? null, home: x.home ?? null, failed: all.filter((p) => x.device != null && p.device === x.device && p.state === "failed").map((p) => p.last), ways: ways.size, customer_paid: own.filter((p) => p.charged).length, disputed: x.customer != null && [...this.disputes.values()].some((d) => ["open", "answered", "lost"].includes(d.state) && this.pays.get(d.payment)!.customer === x.customer) }, all.filter((p) => p.charged).map((p) => p.charged));
    return got.outcome === "passed" && this.limits.confirm !== null && amount >= this.limits.confirm ? { ...got, outcome: "confirm" } : got;
  }
  /** Ask for a payment: its id, or why not. The same reference is one payment while it is open or paid. */
  pay(ref: string, amount: number, currency: string, way: string, now: number, x: { hold?: boolean; customer?: string | null; device?: string | null; country?: string | null; home?: string | null } = {}): { id: string } | { why: "amount" | "other_amount" } {
    if (!mpWhole(amount) || !amount) return { why: "amount" }; const old = this.pays.get(this.byRef.get(ref) ?? ""); if (old && old.state !== "failed" && old.state !== "released") return old.amount === amount && old.currency === currency ? { id: old.id } : { why: "other_amount" };
    const look: MpLook = way === "cash" ? { signals: [], points: 0, outcome: "passed" } : this.look(amount, now, { ...x, way }), id = this.id("P"), hold = x.hold ?? false;
    const p: MpPay = { id, ref, amount, currency, way, hold, customer: x.customer ?? null, device: x.device ?? null, opened: now, last: now, sent: now, state: "asked", provider: null, line: [], tried: [], again: 0, reason: null, outside: null, held: 0, until: null, charged: 0, charges: 0, givenBack: 0, waitingBack: 0, disputed: 0, look: look.outcome, signals: look.signals, cost: 0, freed: 0, raiseTo: null };
    this.pays.set(id, p); this.byRef.set(ref, id); if (way === "cash") { p.charged = amount; p.charges = 1; p.state = "confirmed"; return { id }; }
    p.line = mpRoute(this.providers, way, amount, currency, this.heard, now).filter((i) => !hold || !!this.pv(i)?.hold_days); if (!p.line.length) { p.reason = "no_provider"; p.state = "failed"; } else this.ask(p, now); return { id };
  }
  private ask(p: MpPay, t: number): void { p.provider = p.line.shift()!; p.tried.push(p.provider); p.sent = t; p.again = 0; p.state = "asked"; }
  answer(id: string, what: MpAnswer, now: number, x: { provider?: string; reason?: string | null; outside?: string | null } = {}): MpState {
    const p = this.pays.get(id)!, provider = x.provider ?? p.provider, outside = x.outside ?? null;
    if (!MP_OPEN.includes(p.state) || provider !== p.provider) return what === "confirmed" && outside !== p.outside && !(p.state === "refund_due" && p.reason === outside) ? this.owed(p, provider, outside, now) : p.state;
    p.last = now; if (what === "unknown") return (p.state = "unknown"); if (what === "not_reached") { if (p.line.length && p.state === "asked") { this.ask(p, now); return "asked"; } p.reason = "network"; return (p.state = "failed"); }
    this.heard.push([now, provider!, p.way, what === "confirmed"]); if (what === "failed") { p.reason = x.reason ?? "unknown"; return (p.state = "failed"); }
    const pv = this.pv(provider)!, cur = this.byRef.get(p.ref)!; p.outside = outside; p.cost = mpFee(pv.fee, p.amount); if (cur !== id && ["confirmed", "held"].includes(this.pays.get(cur)!.state)) return this.owed(p, provider, outside, now);
    if (p.hold) { p.held = p.amount; p.until = now + pv.hold_days! * MP_D; p.cost = 0; return (p.state = "held"); } p.charged = p.amount; p.charges = 1; return (p.state = "confirmed");
  }
  private owed(p: MpPay, provider: string | null, outside: string | null, t: number): MpState { const id = this.id("B"); this.backs.set(id, { id, payment: p.id, amount: p.amount, currency: p.currency, reason: "paid_twice", by: "cloud", state: "asked", late: true, at: t, provider }); if (MP_OPEN.includes(p.state) || p.state === "failed") { p.reason = outside; p.state = "refund_due"; } return "refund_due"; }
  toAskAgain(now: number): { payment: string; provider: string | null; key: string }[] { const out: { payment: string; provider: string | null; key: string }[] = []; for (const p of this.pays.values()) if (p.state === "unknown" && now >= mpAskAgainAt(p.sent, p.again)) { p.again += 1; out.push({ payment: p.id, provider: p.provider, key: this.key(p.id) }); } return out; }

  raiseHold(id: string, to: number): string | null { const p = this.pays.get(id)!; if (p.state !== "held" || !this.pv(p.provider)?.can_raise || !mpWhole(to) || to <= p.held) return "raise"; p.raiseTo = to; return null; }
  raiseAnswer(id: string, ok: boolean): number { const p = this.pays.get(id)!; if (ok && p.raiseTo) p.held = p.raiseTo; p.raiseTo = null; return p.held; }
  mostCharge(id: string): number { const p = this.pays.get(id)!; return p.state === "held" ? p.held + mpPart(p.held, this.pv(p.provider)?.over_bp ?? 0) - p.charged : 0; }
  charge(id: string, amount: number, now: number, final = false): string | null {
    const p = this.pays.get(id)!, pv = this.pv(p.provider); if (p.state !== "held" || now >= p.until!) return "not_held"; const most = pv?.most_charges ?? 1, bad = mpChargeProblem({ held: p.held, charged: p.charged, charges: p.charges, over_bp: pv?.over_bp ?? 0, most_charges: most }, amount); if (bad) return bad;
    p.charged += amount; p.charges += 1; p.cost += mpFee(pv!.fee, amount); if (final || p.charged >= p.held || p.charges >= most) { p.freed = Math.max(0, p.held - p.charged); p.state = "confirmed"; } return null;
  }
  release(id: string): number | null { const p = this.pays.get(id)!; if (p.state !== "held") return null; p.freed = p.held - p.charged; p.state = p.charged ? "confirmed" : "released"; return p.freed; }

  giveBack(id: string, amount: number, reason: string, by: string, role: string, now: number): { id: string } | { why: "role" | "reason" | "above_left" } {
    const p = this.pays.get(id)!; if (![...MP_LEADS, "cashier"].includes(role)) return { why: "role" }; if (!(MPAY.refunds.reasons as readonly string[]).includes(reason)) return { why: "reason" }; if (!["confirmed", "held"].includes(p.state) || !mpWhole(amount) || !amount || amount > mpLeft(p)) return { why: "above_left" };
    const wait = this.limits.second !== null && amount >= this.limits.second, j = this.id("B"); this.backs.set(j, { id: j, payment: id, amount, currency: p.currency, reason, by, state: wait ? "waiting" : "asked", late: false, at: now, provider: p.provider }); p.waitingBack += amount; if (p.way === "cash" && !wait) this.backAnswer(j, true); return { id: j };
  }
  /** Why this person may not approve it now; asked before the step-up card is shown, so nobody proves who they are for nothing. */
  backNo(j: string, by: string, role: string): string | null { const b = this.backs.get(j)!; return !MP_LEADS.includes(role) ? "role" : b.state !== "waiting" ? "not_waiting" : by === b.by ? "same_person" : null; }
  /** Called only after the shared step-up card (large_payment) passed. */
  approveBack(j: string, by: string, role: string): string | null { const no = this.backNo(j, by, role), b = this.backs.get(j)!; if (no) return no; b.approved = by; b.state = "asked"; if (this.pays.get(b.payment)!.way === "cash") this.backAnswer(j, true); return null; }
  backAnswer(j: string, ok: boolean): MpBack["state"] { const b = this.backs.get(j)!; if (b.state !== "asked") return b.state; const p = this.pays.get(b.payment)!; b.state = ok ? "confirmed" : "failed"; if (!b.late) { p.waitingBack -= b.amount; if (ok) p.givenBack += b.amount; } return b.state; }

  dispute(id: string, outside: string, amount: number, reason: string, due: number, now: number): string {
    const old = [...this.disputes.values()].find((d) => d.outside === outside); if (old) return old.id; const p = this.pays.get(id)!, a = Math.min(amount, p.charged - p.givenBack), d = this.id("D");
    for (const b of this.backs.values()) if (b.payment === id && b.state === "waiting") { b.state = "failed"; p.waitingBack -= b.amount; } p.disputed += a; this.disputes.set(d, { id: d, payment: id, outside, amount: a, currency: p.currency, reason, due, fee: this.pv(p.provider)?.dispute_fee ?? 0, state: "open", have: {}, opened: now, said: new Set() }); return d;
  }
  evidence(d: string, piece: string, where: string): string | null { const x = this.disputes.get(d)!; if (x.state !== "open") return "over"; x.have[piece] = where; return null; }
  desk(now: number): { id: string; amount: number; currency: string; reason: string; hours_left: number; missing: string[]; give_in_costs_less: boolean }[] { return [...this.disputes.values()].filter((d) => d.state === "open").sort((a, b) => a.due - b.due).map((d) => ({ id: d.id, amount: d.amount, currency: d.currency, reason: d.reason, hours_left: Math.max(0, Math.floor(Math.trunc(d.due - now) / MP_H)), missing: mpMissing(d.reason, d.have), give_in_costs_less: d.amount <= d.fee })); }
  answerDispute(d: string, by: string, role: string, now: number, whyMissing: string | null = null): string | null { const x = this.disputes.get(d)!; if (!MP_LEADS.includes(role)) return "role"; if (x.state !== "open") return "over"; if (now > x.due) return "too_late"; if (mpMissing(x.reason, x.have).length && !whyMissing) return "missing"; x.state = "answered"; x.by = by; x.whyMissing = whyMissing; return null; }
  giveIn(d: string, role: string): string | null { if (!MP_LEADS.includes(role)) return "role"; this.end(d, "given_in", ["open"]); return null; }
  disputeAnswer(d: string, won: boolean): MpDispute["state"] { return this.end(d, won ? "won" : "lost", ["open", "answered"]); }
  private end(d: string, state: "won" | "lost" | "given_in", from: readonly string[]): MpDispute["state"] { const x = this.disputes.get(d)!; if (!from.includes(x.state)) return x.state; const p = this.pays.get(x.payment)!; p.disputed -= x.amount; if (state !== "won") p.givenBack += x.amount; return (x.state = state); }

  dayCheck(provider: string, theirs: readonly MpRow[], start: number, end: number): MpDay { return mpCompare([...this.pays.values()].filter((p) => p.provider === provider && p.charged && start <= p.last && p.last < end).map((p) => ({ ref: p.outside ?? p.id, amount: p.charged, currency: p.currency })), theirs); }
  payoutCheck(paid: number, ls: readonly MpLine[]): { expected: number; paid: number; difference: number } { const expected = mpExpected(ls); return { expected, paid, difference: paid - expected }; }

  prepareList(by: string, ls: readonly MpTo[], currency: string): string { const id = this.id("L"); this.lists.set(id, { id, by, currency, problems: mpListProblems(ls, currency), state: "draft", lines: ls.map((x, i) => ({ n: i + 1, to: x.to ?? "", name: x.name ?? "", amount: x.amount ?? 0, state: "ready", turn: 0 })) }); return id; }
  listNo(id: string, by: string, role: string): string | null { const x = this.lists.get(id)!; return !MP_LEADS.includes(role) ? "role" : x.problems.length ? "problems" : x.state !== "draft" ? "sent" : by === x.by ? "same_person" : null; }
  /** Called only after the shared step-up card (large_payment) passed. */
  approveList(id: string, by: string, role: string): string | null { const no = this.listNo(id, by, role), x = this.lists.get(id)!; if (no) return no; x.state = "sent"; x.approved = by; this.send(x); return null; }
  private send(x: MpList): number { let n = 0; for (const l of x.lines) if (l.state === "ready") { l.state = "asked"; n += 1; } return n; }
  lineAnswer(id: string, n: number, ok: boolean): string { const l = this.lists.get(id)!.lines[n - 1]!; if (l.state === "asked") l.state = ok ? "confirmed" : "failed"; return l.state; }
  sendFailedAgain(id: string, role: string): number | null { const x = this.lists.get(id)!; if (!MP_LEADS.includes(role)) return null; for (const l of x.lines) if (l.state === "failed") { l.state = "ready"; l.turn += 1; } return this.send(x); }
  listSums(id: string): Record<string, number> { const ls = this.lists.get(id)!.lines; return Object.fromEntries(MPAY.states.line.map((k) => [k, ls.filter((l) => l.state === k).reduce((a, l) => a + l.amount, 0)])); }

  tick(now: number): MpTold[] {
    const out: MpTold[] = [], once = (what: MpTold["what"], id: string): void => { if (!this.told.has(`${what}|${id}`)) { this.told.add(`${what}|${id}`); out.push({ what, id }); } };
    for (const p of this.pays.values()) { if (p.state === "unknown" && now - p.sent >= MPAY.unknown.tell_after_hours * MP_H) once("nobody_knows", p.id); if (p.state === "held" && now >= p.until!) { this.release(p.id); once("hold_over", p.id); } else if (p.state === "held" && p.until! - now <= MPAY.holds.warn_hours * MP_H) once("hold_ends_soon", p.id); }
    for (const d of [...this.disputes.values()].sort((a, b) => a.due - b.due)) if (d.state === "open") for (const n of MPAY.disputes.warn_days) if (now <= d.due && d.due - now <= n * MP_D && !d.said.has(n)) { for (const k of MPAY.disputes.warn_days) if (k >= n) d.said.add(k); out.push({ what: "dispute_ends_soon", id: d.id }); break; }
    return out;
  }
  figures(): Record<string, MpFigures> { const out: Record<string, MpFigures> = {}; for (const p of this.pays.values()) { const f = (out[p.currency] ??= { charged: 0, given_back: 0, disputed: 0, held: 0, cost: 0, left: 0, unknown: 0 }); f.charged += p.charged; f.given_back += p.givenBack; f.disputed += p.disputed; f.cost += p.cost; if (p.state === "held") f.held += p.held - p.charged; if (p.state === "unknown") f.unknown += p.amount; f.left = f.charged - f.given_back - f.disputed - f.cost; } return out; }
  extra(way: string, amount: number, provider: string): number { return mpExtra(amount, mpFee(this.pv(provider)!.fee, amount), this.rule, way); }
}
