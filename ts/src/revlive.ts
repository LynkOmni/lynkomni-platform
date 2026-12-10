/** LynkAcc's revenue under customer contracts (enterprise step 6a, Johnny's ERP-04, requirements REV-001 and REV-002; rules in
 *  catalog/revenue.v1.json, read through ts/src/revenue.generated.ts). The five steps of IFRS 15 and ASC 606: the contract, its
 *  performance obligations, the transaction price with any constrained variable consideration, the price shared out by relative
 *  standalone selling price, and revenue recognised at a point in time, evenly by day over a service period or by accepted
 *  milestones. Changes are a separate contract, prospective or a cumulative catch-up, each approved by a second person. LynkInv
 *  bills a contract through the door contractBilling (contract asset first, then contract liability); recognition is one monthly
 *  journal (key rev:<month>) approved in LynkAcc by a second person. LynkCRM and LynkProj read frozen copies. Money is whole minor
 *  units of the organisation's currency, shares basis points. */
import { REVENUE } from "./revenue.generated.js";
import type { LiveBooks } from "./acclive.js";
import { dayNumber, fromDayNumber, mulDiv } from "./books.js";

const RV = REVENUE;
type Line = [string, number, number];
export type RvKind = keyof typeof RV.kinds;
export type RvPattern = "point" | "ratable" | "milestone";
export type RvRole = keyof typeof RV.roles;
export type RvState = (typeof RV.states)[number];
export type RvSsp = (typeof RV.ssp_methods)[number];
export type RvChangeKind = (typeof RV.modifications.kinds)[number] | "estimate";
export interface RvRes { ok: boolean; why?: string; id?: string; value?: number }

export interface RvSegment { from: string; to: string; amount: number }
export interface RvMilestone { id: string; text: string; bp: number; accepted: string | null; by: string }
export interface RvObligation {
  id: string; kind: RvKind; pattern: RvPattern; text: string; ssp: number; method: RvSsp; start: string; end: string;
  delivered: string | null; milestones: RvMilestone[]; alloc: number; segments: RvSegment[]; recognised: number; added: string;
}
export interface RvVariable { amount: number; method: "expected_value" | "most_likely"; reason: string }
export interface RvInvoice { no: string; day: string; net: number }
export interface RvChange {
  id: string; contract: string; kind: RvChangeKind; day: string; reason: string; by: string; approvedBy: string | null; state: "waiting" | "approved";
  priceChange: number; variable: RvVariable | null; ssp: Record<string, number>; add: RvLineIn[]; child: string | null;
}
export interface RvContract {
  id: string; customer: string; ref: string; day: string; currency: string; price: number; variable: RvVariable | null;
  obligations: RvObligation[]; state: RvState; preparedBy: string; approvedBy: string | null; billed: number; recognised: number;
  invoices: RvInvoice[]; changes: string[]; parent: string | null; prospective: boolean;
}
export interface RvRun { id: string; month: string; by: string; journal: string | null; amount: number; byKind: Record<string, number>; perContract: { contract: string; amount: number }[]; lines: Line[] }
/** One line of a contract as it is set up: its kind, words, selling price and when it is satisfied. */
export interface RvLineIn { kind: RvKind; text: string; ssp: number; method?: RvSsp; start?: string; end?: string; delivered?: string | null; milestones?: { text: string; bp: number }[] }

const rvDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const whole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);
/** The last day of a month (2027-02 → 2027-02-28). */
export const monthEnd = (m: string): string => { const [y, mo] = m.split("-").map(Number) as [number, number]; return fromDayNumber(dayNumber(`${m}-01`) + new Date(Date.UTC(y, mo, 0)).getUTCDate() - 1); };
const monthOk = (m: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export const rvNextMonth = (m: string): string => { const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };
/** The same day a year later (29 February → 28 February). */
const yearLater = (d: string): string => { const y = Number(d.slice(0, 4)) + 1, md = d.slice(5); return rvDayOk(`${y}-${md}`) ? `${y}-${md}` : `${y}-02-28`; };

/** Shares a price out by weights: each part rounded half away from zero, the last part takes what is left. */
export function rvShare(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, w) => a + w, 0), out: number[] = []; let used = 0;
  weights.forEach((w, i) => { const n = i === weights.length - 1 ? total - used : sum ? mulDiv(total, w, sum) : 0; out.push(n); used += n; });
  return out;
}
/** Revenue to a day (inclusive) for one obligation under its pattern. */
export function rvToDay(o: RvObligation, day: string): number {
  if (o.pattern === "point") return o.delivered && o.delivered <= day ? o.alloc : 0;
  if (o.pattern === "milestone") {
    const parts = rvShare(o.alloc, o.milestones.map((m) => m.bp));
    return o.milestones.reduce((a, m, i) => a + (m.accepted && m.accepted <= day ? parts[i]! : 0), 0);
  }
  let n = 0;
  for (const s of o.segments) {
    const span = dayNumber(s.to) - dayNumber(s.from) + 1, done = Math.max(0, Math.min(span, dayNumber(day) - dayNumber(s.from) + 1));
    n += done === span ? s.amount : mulDiv(s.amount, done, span);
  }
  return n;
}

export class LiveRevenue {
  users: { id: string; role: RvRole }[] = [];
  contracts: RvContract[] = []; changes: RvChange[] = []; runs: RvRun[] = [];
  private seq: Record<string, number> = {};
  constructor(public base: string, private today: () => string) {}
  private next(p: string): string { this.seq[p] = (this.seq[p] ?? 0) + 1; return `${p}-${String(1000 + this.seq[p]).slice(-4)}`; }
  role(u: string): RvRole | "" { return this.users.find((x) => x.id === u)?.role ?? ""; }
  private is(u: string, roles: readonly string[]): boolean { return roles.includes(this.role(u)); }
  contract(id: string): RvContract | undefined { return this.contracts.find((c) => c.id === id); }

  // ---- set-up ------------------------------------------------------------------------------------------------------------------
  private lineProblem(l: RvLineIn, signed: string): string | null {
    const k = RV.kinds[l.kind as RvKind]; if (!k) return "rv_why_kind";
    if (!l.text.trim()) return "rv_why_text";
    const method = l.method ?? "observable";
    if (!(RV.ssp_methods as readonly string[]).includes(method)) return "rv_why_ssp";
    if (method !== "residual" && (!whole(l.ssp) || l.ssp <= 0)) return "rv_why_ssp";
    if (k.pattern === "ratable" && (!l.start || !l.end || !rvDayOk(l.start) || !rvDayOk(l.end) || l.end < l.start || l.start < signed)) return "rv_why_period";
    if (k.pattern === "point" && l.delivered && (!rvDayOk(l.delivered) || l.delivered < signed)) return "rv_why_day";
    if (k.pattern === "milestone") {
      const ms = l.milestones ?? [];
      if (!ms.length || ms.some((m) => !m.text.trim() || !whole(m.bp) || m.bp <= 0) || ms.reduce((a, m) => a + m.bp, 0) !== 10000) return "rv_why_milestones";
    }
    return null;
  }
  private makeObligation(c: string, i: number, l: RvLineIn, day: string): RvObligation {
    const k = RV.kinds[l.kind]; const p = k.pattern as RvPattern;
    return { id: `${c}/${i + 1}`, kind: l.kind, pattern: p, text: l.text.trim(), ssp: l.ssp, method: l.method ?? "observable", start: l.start ?? day, end: l.end ?? l.start ?? day,
      delivered: l.delivered ?? null, milestones: (l.milestones ?? []).map((m, j) => ({ id: `${c}/${i + 1}/${j + 1}`, text: m.text.trim(), bp: m.bp, accepted: null, by: "" })),
      alloc: 0, segments: [], recognised: 0, added: day };
  }
  /** Selling prices for sharing out: a residual line takes the price less the others' selling prices (never less than nothing). */
  private weights(price: number, obs: readonly { ssp: number; method: RvSsp }[]): number[] | string {
    const resid = obs.filter((o) => o.method === "residual");
    if (resid.length > 1) return "rv_why_residual";
    if (!resid.length) return obs.map((o) => o.ssp);
    const others = obs.filter((o) => o.method !== "residual").reduce((a, o) => a + o.ssp, 0);
    if (price - others < 0) return "rv_why_residual";
    return obs.map((o) => (o.method === "residual" ? price - others : o.ssp));
  }
  private allocate(c: RvContract): string | null {
    const price = c.price + (c.variable?.amount ?? 0);
    const w = this.weights(price, c.obligations); if (typeof w === "string") return w;
    rvShare(price, w).forEach((n, i) => { const o = c.obligations[i]!; o.alloc = n; if (o.pattern === "ratable") o.segments = [{ from: o.start, to: o.end, amount: n }]; });
    return null;
  }
  /** A contract as it is set up (draft): its customer, the day it was signed, the fixed price, any constrained variable estimate
   *  and its lines. The price is shared out at once so the preparer sees it; nothing counts until finance approves. */
  create(o: { customer: string; ref?: string; day: string; currency: string; price: number; variable?: RvVariable | null; lines: RvLineIn[] }, by: string): RvRes {
    if (!this.is(by, RV.approval.prepare)) return { ok: false, why: "rv_why_role" };
    if (!o.customer.trim()) return { ok: false, why: "rv_why_customer" };
    if (!rvDayOk(o.day)) return { ok: false, why: "rv_why_day" };
    if (o.currency !== this.base) return { ok: false, why: "rv_why_currency" };
    if (!whole(o.price) || o.price < 0) return { ok: false, why: "rv_why_amount" };
    if (o.variable && (!whole(o.variable.amount) || !(RV.variable.methods as readonly string[]).includes(o.variable.method) || !o.variable.reason.trim())) return { ok: false, why: "rv_why_variable" };
    if (!o.lines.length) return { ok: false, why: "rv_why_lines" };
    for (const l of o.lines) { const p = this.lineProblem(l, o.day); if (p) return { ok: false, why: p }; }
    const id = this.next("RVC");
    const c: RvContract = { id, customer: o.customer.trim(), ref: (o.ref ?? "").trim(), day: o.day, currency: o.currency, price: o.price, variable: o.variable ? { ...o.variable, reason: o.variable.reason.trim() } : null,
      obligations: o.lines.map((l, i) => this.makeObligation(id, i, l, o.day)), state: "waiting", preparedBy: by, approvedBy: null, billed: 0, recognised: 0, invoices: [], changes: [], parent: null, prospective: false };
    const bad = this.allocate(c); if (bad) return { ok: false, why: bad };
    if (c.price + (c.variable?.amount ?? 0) < 0) return { ok: false, why: "rv_why_amount" };
    this.contracts.push(c); return { ok: true, id };
  }
  /** Finance or the owner, never the preparer, approves the set-up; only then can it be billed or recognised. */
  approve(id: string, by: string): RvRes {
    const c = this.contract(id); if (!c || c.state !== "waiting") return { ok: false, why: "rv_why_state" };
    if (c.preparedBy === by) return { ok: false, why: "rv_why_own" };
    if (!this.is(by, RV.approval.approve)) return { ok: false, why: "rv_why_role" };
    c.state = "active"; c.approvedBy = by; return { ok: true, id };
  }
  /** Control passes to the customer for a point-in-time line (delivered, or the licence ready to use). */
  deliver(id: string, ob: string, day: string, by: string): RvRes {
    if (!this.is(by, ["accountant", "project_manager", "owner"])) return { ok: false, why: "rv_why_role" };
    const c = this.contract(id); if (!c || c.state !== "active") return { ok: false, why: "rv_why_state" };
    const o = c.obligations.find((x) => x.id === ob); if (!o || o.pattern !== "point") return { ok: false, why: "rv_why_line" };
    if (o.delivered) return { ok: false, why: "rv_why_twice" };
    if (!rvDayOk(day) || day < c.day) return { ok: false, why: "rv_why_day" };
    o.delivered = day; return { ok: true };
  }
  /** A milestone of a services line accepted (by a project manager or the owner); its share counts from that day. */
  acceptMilestone(id: string, milestone: string, day: string, by: string): RvRes {
    if (!this.is(by, RV.approval.milestones)) return { ok: false, why: "rv_why_role" };
    const c = this.contract(id); if (!c || c.state !== "active") return { ok: false, why: "rv_why_state" };
    const m = c.obligations.flatMap((o) => o.milestones).find((x) => x.id === milestone); if (!m) return { ok: false, why: "rv_why_line" };
    if (m.accepted) return { ok: false, why: "rv_why_twice" };
    if (!rvDayOk(day) || day < c.day) return { ok: false, why: "rv_why_day" };
    m.accepted = day; m.by = by; return { ok: true };
  }

  // ---- changes: a separate contract, prospective, a cumulative catch-up, or a new variable estimate -----------------------------
  /** A change waits for finance or the owner who did not record it; it counts only from its approval. */
  change(o: { contract: string; kind: RvChangeKind; day: string; reason: string; priceChange?: number; variable?: RvVariable | null; ssp?: Record<string, number>; add?: RvLineIn[] }, by: string): RvRes {
    if (!this.is(by, RV.approval.prepare)) return { ok: false, why: "rv_why_role" };
    const c = this.contract(o.contract); if (!c || c.state !== "active") return { ok: false, why: "rv_why_state" };
    if (!["separate_contract", "prospective", "catch_up", "estimate"].includes(o.kind)) return { ok: false, why: "rv_why_change_kind" };
    if (!rvDayOk(o.day) || o.day < c.day) return { ok: false, why: "rv_why_day" };
    if (!o.reason.trim()) return { ok: false, why: "rv_why_reason" };
    const pc = o.priceChange ?? 0; if (!whole(pc)) return { ok: false, why: "rv_why_amount" };
    const add = o.add ?? [];
    for (const l of add) { const p = this.lineProblem(l, o.day); if (p) return { ok: false, why: p }; }
    if (o.kind === "separate_contract") {
      if (!add.length) return { ok: false, why: "rv_why_lines" };
      if (add.some((l) => (l.method ?? "observable") === "residual") || pc !== add.reduce((a, l) => a + l.ssp, 0)) return { ok: false, why: "rv_why_not_at_ssp" };
    }
    if (o.kind === "estimate") {
      const v = o.variable;
      if (!v || !whole(v.amount) || !(RV.variable.methods as readonly string[]).includes(v.method) || !v.reason.trim()) return { ok: false, why: "rv_why_variable" };
    }
    if ((o.kind === "catch_up" || o.kind === "estimate") && (c.prospective || add.length)) return { ok: false, why: "rv_why_catch_up" };
    if (o.kind === "prospective") {
      if (c.obligations.some((x) => x.pattern === "milestone" && x.milestones.some((m) => m.accepted))) return { ok: false, why: "rv_why_milestone_change" };
      const ssp = o.ssp ?? {};
      const pooled = c.obligations.filter((x) => !(x.pattern === "point" && x.delivered && x.delivered < o.day) && rvToDay(x, fromDayNumber(dayNumber(o.day) - 1)) < x.alloc);
      if (pooled.some((x) => !whole(ssp[x.id]) || ssp[x.id]! <= 0)) return { ok: false, why: "rv_why_ssp" };
    }
    const ch: RvChange = { id: this.next("RVM"), contract: c.id, kind: o.kind, day: o.day, reason: o.reason.trim(), by, approvedBy: null, state: "waiting",
      priceChange: pc, variable: o.variable ? { ...o.variable, reason: o.variable.reason.trim() } : null, ssp: { ...(o.ssp ?? {}) }, add: add.map((l) => ({ ...l })), child: null };
    this.changes.push(ch); c.changes.push(ch.id); return { ok: true, id: ch.id };
  }
  approveChange(id: string, by: string): RvRes {
    const ch = this.changes.find((x) => x.id === id); if (!ch || ch.state !== "waiting") return { ok: false, why: "rv_why_state" };
    if (ch.by === by) return { ok: false, why: "rv_why_own" };
    if (!this.is(by, RV.approval.approve)) return { ok: false, why: "rv_why_role" };
    const c = this.contract(ch.contract)!;
    if (ch.kind === "separate_contract") {
      const kid = this.next("RVC");
      const child: RvContract = { id: kid, customer: c.customer, ref: c.ref, day: ch.day, currency: c.currency, price: ch.priceChange, variable: null, obligations: ch.add.map((l, i) => this.makeObligation(kid, i, l, ch.day)),
        state: "active", preparedBy: ch.by, approvedBy: by, billed: 0, recognised: 0, invoices: [], changes: [], parent: c.id, prospective: false };
      const bad = this.allocate(child); if (bad) return { ok: false, why: bad };
      this.contracts.push(child); ch.child = kid;
    } else if (ch.kind === "catch_up" || ch.kind === "estimate") {
      const keep = { price: c.price, variable: c.variable, alloc: c.obligations.map((o) => [o.alloc, o.segments] as const) };
      c.price += ch.priceChange; if (ch.kind === "estimate") c.variable = ch.variable;
      const bad = this.allocate(c) ?? (c.price + (c.variable?.amount ?? 0) < 0 ? "rv_why_amount" : null);
      if (bad) { c.price = keep.price; c.variable = keep.variable; c.obligations.forEach((o, i) => { o.alloc = keep.alloc[i]![0]; o.segments = keep.alloc[i]![1]; }); return { ok: false, why: bad }; }
    } else {
      // prospective: what is left unearned plus the new price, shared out over the remaining lines by their selling prices from the day
      const before = fromDayNumber(dayNumber(ch.day) - 1);
      const pooled = c.obligations.filter((x) => !(x.pattern === "point" && x.delivered && x.delivered < ch.day) && rvToDay(x, before) < x.alloc);
      const added = ch.add.map((l, i) => this.makeObligation(c.id, c.obligations.length + i, l, ch.day));
      const left = pooled.map((x) => x.alloc - rvToDay(x, before));
      const pool = left.reduce((a, n) => a + n, 0) + ch.priceChange;
      if (pool < 0) return { ok: false, why: "rv_why_amount" };
      const parts = rvShare(pool, [...pooled.map((x) => ch.ssp[x.id]!), ...added.map((x) => x.ssp)]);
      pooled.forEach((x, i) => {
        const part = parts[i]!;
        if (x.pattern === "ratable") {
          const done = rvToDay(x, before);
          x.segments = [...(done > 0 ? [{ from: x.start, to: before, amount: done }] : []), { from: ch.day > x.start ? ch.day : x.start, to: x.end, amount: part }];
          x.alloc = done + part;
        } else x.alloc = part;
        x.ssp = ch.ssp[x.id]!;
      });
      added.forEach((x, i) => { x.alloc = parts[pooled.length + i]!; if (x.pattern === "ratable") x.segments = [{ from: x.start, to: x.end, amount: x.alloc }]; c.obligations.push(x); });
      c.price += ch.priceChange; c.prospective = true;
    }
    ch.state = "approved"; ch.approvedBy = by; return { ok: true, id: ch.child ?? c.id };
  }
  /** The whole price of a contract as it stands (fixed and variable). */
  priceOf(c: RvContract): number { return c.price + (c.variable?.amount ?? 0); }
  /** Billed less recognised: a contract liability above nothing, a contract asset below. */
  position(c: RvContract): { liability: number; asset: number } { const p = c.billed - c.recognised; return { liability: Math.max(0, p), asset: Math.max(0, -p) }; }

  // ---- the door for LynkInv: which accounts a contract invoice credits, and the invoice once issued ------------------------------
  billingLines(id: string, net: number): [string, number][] | string {
    const c = this.contract(id); if (!c || c.state !== "active") return "rv_why_state";
    if (!whole(net) || net <= 0) return "rv_why_amount";
    const fromAsset = Math.min(this.position(c).asset, net), rest = net - fromAsset;
    return [...(fromAsset ? [[RV.accounts.contract_asset, fromAsset] as [string, number]] : []), ...(rest ? [[RV.accounts.contract_liability, rest] as [string, number]] : [])];
  }
  billed(id: string, no: string, day: string, net: number): void {
    const c = this.contract(id); if (!c || c.invoices.some((i) => i.no === no)) return;
    c.invoices.push({ no, day, net }); c.billed += net;
  }

  // ---- recognition: one month at a time, one journal approved in LynkAcc by a second person --------------------------------------
  lastMonth(): string | null { return this.runs.length ? this.runs[this.runs.length - 1]!.month : null; }
  /** What a month would recognise for each contract and line, and the journal it makes (nothing is posted). */
  preview(month: string): { perContract: { contract: string; amount: number; lines: { ob: string; amount: number }[] }[]; byKind: Record<string, number>; lines: Line[]; amount: number } {
    const end = monthEnd(month), debit = new Map<string, number>(), byKind: Record<string, number> = {}, perContract: { contract: string; amount: number; lines: { ob: string; amount: number }[] }[] = [];
    const add = (a: string, n: number): void => { if (n) debit.set(a, (debit.get(a) ?? 0) + n); };
    for (const c of this.contracts.filter((x) => x.state === "active" || x.state === "completed")) {
      const ls = c.obligations.map((o) => ({ ob: o.id, kind: o.kind, amount: rvToDay(o, end) - o.recognised })).filter((x) => x.amount);
      const r = ls.reduce((a, x) => a + x.amount, 0); if (!ls.length) continue;
      const p0 = this.position(c), pos1 = c.billed - c.recognised - r, liab1 = Math.max(0, pos1), asset1 = Math.max(0, -pos1);
      for (const x of ls) { add(RV.kinds[x.kind].account, -x.amount); byKind[x.kind] = (byKind[x.kind] ?? 0) + x.amount; }
      add(RV.accounts.contract_liability, p0.liability - liab1); add(RV.accounts.contract_asset, asset1 - p0.asset);
      perContract.push({ contract: c.id, amount: r, lines: ls.map(({ ob, amount }) => ({ ob, amount })) });
    }
    const lines: Line[] = [...debit.entries()].filter(([, n]) => n).sort(([a], [b]) => (a < b ? -1 : 1)).map(([a, n]) => [a, Math.max(n, 0), Math.max(-n, 0)] as Line);
    return { perContract, byKind, lines, amount: perContract.reduce((a, x) => a + x.amount, 0) };
  }
  /** Prepares a month's recognition and sends it to LynkAcc as one journal (key rev:<month>) for a second person to approve. */
  recognise(month: string, books: LiveBooks, by: string): RvRes {
    if (!this.is(by, RV.approval.prepare)) return { ok: false, why: "rv_why_role" };
    if (!monthOk(month)) return { ok: false, why: "rv_why_month" };
    const last = this.lastMonth(); if (last && month !== rvNextMonth(last)) return { ok: false, why: last >= month ? "rv_why_twice" : "rv_why_order" };
    const first = this.contracts.filter((c) => c.state !== "waiting").map((c) => c.day.slice(0, 7)).sort()[0];
    if (!last && first && month > first) return { ok: false, why: "rv_why_order" };   // months run in order from the first contract's month
    if (this.changes.some((ch) => ch.state === "waiting" && ch.day <= monthEnd(month))) return { ok: false, why: "rv_why_change_waiting" };
    const p = this.preview(month), id = this.next("REV");
    let journal: string | null = null;
    if (p.lines.length) {
      const r = books.sendKeyed({ date: monthEnd(month), lines: p.lines, ref: id, by, key: `rev:${month}`, src: "revenue" });
      if (!r.ok) return { ok: false, why: r.why ?? "rv_why_state" };
      journal = r.id ?? null;
    }
    for (const pc of p.perContract) {
      const c = this.contract(pc.contract)!;
      for (const l of pc.lines) c.obligations.find((o) => o.id === l.ob)!.recognised += l.amount;
      c.recognised += pc.amount;
      if (c.recognised === this.priceOf(c) && c.obligations.every((o) => o.recognised === o.alloc)) c.state = "completed";
    }
    this.runs.push({ id, month, by, journal, amount: p.amount, byKind: p.byKind, perContract: p.perContract.map(({ contract, amount }) => ({ contract, amount })), lines: p.lines });
    return { ok: true, id, value: p.amount };
  }
  /** What LynkAcc should hold: contract liabilities and contract assets, net per contract. */
  balances(): { liability: number; asset: number } {
    return this.contracts.reduce((a, c) => { const p = this.position(c); return { liability: a.liability + p.liability, asset: a.asset + p.asset }; }, { liability: 0, asset: 0 });
  }
  /** Remaining performance obligations on a day: within twelve months, later, and not yet scheduled (points and milestones). */
  remaining(day: string): { contract: string; ob: string; kind: RvKind; left: number; within12: number; later: number; unscheduled: number }[] {
    const out: { contract: string; ob: string; kind: RvKind; left: number; within12: number; later: number; unscheduled: number }[] = [];
    for (const c of this.contracts.filter((x) => x.state === "active")) for (const o of c.obligations) {
      const left = o.alloc - rvToDay(o, day); if (!left) continue;
      if (o.pattern === "ratable") { const w = rvToDay(o, yearLater(day)) - rvToDay(o, day); out.push({ contract: c.id, ob: o.id, kind: o.kind, left, within12: w, later: left - w, unscheduled: 0 }); }
      else out.push({ contract: c.id, ob: o.id, kind: o.kind, left, within12: 0, later: 0, unscheduled: left });
    }
    return out;
  }

  // ---- frozen copies for the doors ----------------------------------------------------------------------------------------------
  /** LynkCRM's door: a customer's contracts with what is billed, earned and still to come. */
  statusFor(customer: string): readonly { readonly contract: string; readonly ref: string; readonly price: number; readonly billed: number; readonly recognised: number; readonly left: number; readonly state: RvState }[] {
    return this.contracts.filter((c) => c.customer === customer).map((c) => Object.freeze({ contract: c.id, ref: c.ref, price: this.priceOf(c), billed: c.billed, recognised: c.recognised, left: this.priceOf(c) - c.recognised, state: c.state }));
  }
  /** LynkProj's door: every milestone of every active services line, with its share. */
  milestones(): readonly { readonly contract: string; readonly customer: string; readonly ob: string; readonly text: string; readonly id: string; readonly name: string; readonly bp: number; readonly amount: number; readonly accepted: string | null }[] {
    return this.contracts.filter((c) => c.state === "active").flatMap((c) => c.obligations.filter((o) => o.pattern === "milestone").flatMap((o) => {
      const parts = rvShare(o.alloc, o.milestones.map((m) => m.bp));
      return o.milestones.map((m, i) => Object.freeze({ contract: c.id, customer: c.customer, ob: o.id, text: o.text, id: m.id, name: m.text, bp: m.bp, amount: parts[i]!, accepted: m.accepted }));
    }));
  }
  monthNow(): string { return this.today().slice(0, 7); }
}
