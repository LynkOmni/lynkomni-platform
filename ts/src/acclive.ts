/** LynkAcc's working books (owner rule 2026-12-02: every service takes in real data, processes it by its rules and delivers real
 *  results). One business's books as they are kept in the browser and on devices: every number on a LynkAcc screen comes from the
 *  entries made here, never from typed figures. Each action checks its input, applies the rules of catalog/books.v1.json through
 *  books.ts, posts a balanced journal on the chart of contract/chart-of-accounts.v2.json and writes a line in the trail (what came
 *  in, which rule acted, what was posted). The cloud service services/accounting.py applies the same rules to the same events.
 *  Rules kept: money is aclWhole minor units; a journal must balance and name real accounts; nothing posts on or before the lock
 *  date; the person who enters a bill, claim, journal or lock date never approves it and the approver's role must be allowed for
 *  the amount; a card or mobile payment waits in electronic payments clearing until the provider confirms; bank matches are
 *  suggestions a person confirms; nothing is deleted, a reversal is a new entry. */
import { BOOKS, CHART } from "./books.generated.js";
import { approvers, bankMatch, mayPost, statements, trialBalance, twoPerson } from "./books.js";
import type { Account, BooksRegister, Line } from "./books.js";

const ACL_B = BOOKS as unknown as BooksRegister;
export type Way = "cash" | "bank" | "mobile" | "card" | "credit";
/** Where money of each way lands (the chart's codes; card waits in clearing until the provider confirms). */
export const ACC_WAY_ACCOUNT: Record<Way, string> = { cash: "1000", bank: "1020", mobile: "1030", card: "1010", credit: "1100" };
export const ACC_PAY_WAYS: readonly Way[] = ["cash", "bank", "mobile", "card"];
export interface Person { id: string; role: string }
export interface Posted { id: string; no: number; date: string; kind: string; ref: string; lines: Line[]; by: string; approvedBy: string | null; reverses: string | null; reversedBy: string | null }
export interface Pending { id: string; kind: "manual_journal" | "reversal" | "lock_date_change"; date: string; lines: Line[]; ref: string; by: string; lock?: string }
export interface Bill { id: string; supplier: string; account: string; net: number; tax: number; date: string; due: string; state: "awaiting_approval" | "approved" | "paid"; by: string; approvedBy: string | null; entry: string | null }
export interface Claim { id: string; account: string; amount: number; date: string; what: string; state: "submitted" | "approved" | "repaid"; by: string; entry: string | null }
export interface BankLine { id: string; date: string; amount: number; ref: string; matched: string | null }
export interface OwnAccount { code: string; name: string; parent: string }
export interface Step { n: number; key: string; vars: Record<string, string | number>; ok: boolean; entry: string | null }
export interface Result { ok: boolean; why: string | null; id: string | null }

const aclNo = (why: string): Result => ({ ok: false, why, id: null });
const aclYes = (id: string): Result => ({ ok: true, why: null, id });
const aclWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);
const aclDateOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
/** The tax inside a net amount at a rate in basis points, rounded half up to a aclWhole minor unit. */
export const taxOf = (net: number, rateBp: number): number => Math.floor((net * rateBp + 5000) / 10000);
const aclDay = (d: string): number => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);

export class LiveBooks {
  entries: Posted[] = []; pending: Pending[] = []; bills: Bill[] = []; claims: Claim[] = []; bank: BankLine[] = []; own: OwnAccount[] = [];
  trail: Step[] = []; lock: string | null = null; private seq = 0;
  constructor(private people: readonly Person[]) {}

  // ---- accounts ------------------------------------------------------------------------------------------------------------
  /** The chart plus the business's own accounts; an own account always sits under a chart account and adds up into it. */
  chart(): Record<string, Account> {
    const c: Record<string, Account> = { ...(CHART as Record<string, Account>) };
    for (const a of this.own) { const p = c[a.parent]; if (p) c[a.code] = { ...p, name: a.name }; }
    return c;
  }
  isAccount = (code: string): boolean => code in this.chart();
  /** Adds the business's own account under a chart account (for example Rent under Operating expenses). */
  addAccount(name: string, parent: string): Result {
    const clean = name.trim();
    if (!clean) return aclNo("acl_why_name");
    if (!(parent in (CHART as Record<string, Account>))) return aclNo("acl_why_account");
    if (this.own.some((a) => a.name.toLowerCase() === clean.toLowerCase() && a.parent === parent)) return aclNo("acl_why_duplicate");
    const n = this.own.filter((a) => a.parent === parent).length + 1, code = `${parent}.${n}`;
    this.own.push({ code, name: clean, parent });
    this.step("acl_t_account", { name: clean }, true, null);
    return aclYes(code);
  }

  // ---- the core: one checked, balanced posting -------------------------------------------------------------------------------
  private role = (id: string): string => this.people.find((p) => p.id === id)?.role ?? "";
  /** Internal record keys (never shown); people see each entry's own sequential number in this business's journal. */
  private id = (p: string): string => `${p}${++this.seq}`;
  /** The journal number a person sees for an entry, or "". */
  noOf = (entryId: string | null): string => { const e = entryId ? this.entries.find((x) => x.id === entryId) : null; return e ? String(e.no) : ""; };
  private step(key: string, vars: Record<string, string | number>, ok: boolean, entry: string | null): void { this.trail.unshift({ n: this.trail.length + 1, key, vars, ok, entry }); }
  /** Why a set of lines cannot post, or null: aclWhole positive amounts, real accounts, one side per line, debits equal credits. */
  linesProblem(lines: readonly Line[]): string | null {
    if (lines.length < 2) return "acl_why_two_lines";
    let dr = 0, cr = 0;
    for (const [acc, d, c] of lines) {
      if (!this.isAccount(acc)) return "acl_why_account";
      if (!aclWhole(d) || !aclWhole(c) || d < 0 || c < 0 || (d > 0) === (c > 0)) return "acl_why_amount";
      dr += d; cr += c;
    }
    return dr === cr ? null : "acl_why_balance";
  }
  private post(kind: string, date: string, ref: string, lines: Line[], by: string, approvedBy: string | null = null, reverses: string | null = null): Result {
    if (!aclDateOk(date)) return aclNo("acl_why_date");
    if (!mayPost(date, this.lock)) return aclNo("acl_why_locked");
    const bad = this.linesProblem(lines);
    if (bad) return aclNo(bad);
    const id = this.id("e");
    this.entries.push({ id, no: this.entries.length + 1, date, kind, ref, lines: lines.filter(([, d, c]) => d || c), by, approvedBy, reverses, reversedBy: null });
    return aclYes(id);
  }
  private amountProblem(n: number): string | null { return !aclWhole(n) || n <= 0 ? "acl_why_amount" : null; }

  // ---- money in ---------------------------------------------------------------------------------------------------------------
  /** A sale: the way it was paid (credit means the customer owes it), sales, and the tax it carries. */
  sale(o: { date: string; net: number; taxBp: number; way: Way; ref: string; by: string }): Result {
    const bad = this.amountProblem(o.net); if (bad) return this.fail("acl_t_sale", bad);
    const tax = taxOf(o.net, o.taxBp), total = o.net + tax;
    const r = this.post("sale", o.date, o.ref, [[ACC_WAY_ACCOUNT[o.way], total, 0], ["4000", 0, o.net], ...(tax ? [["2100", 0, tax] as Line] : [])], o.by);
    this.step(r.ok ? "acl_t_sale" : "acl_t_refused", { amount: total, way: o.way, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** A customer pays what they owe. */
  received(o: { date: string; amount: number; way: Way; ref: string; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.way === "credit" ? "acl_why_way" : null); if (bad) return this.fail("acl_t_received", bad);
    if (o.amount > this.balance("1100")) return this.fail("acl_t_received", "acl_why_more_than_owed");
    const r = this.post("receipt", o.date, o.ref, [[ACC_WAY_ACCOUNT[o.way], o.amount, 0], ["1100", 0, o.amount]], o.by);
    this.step(r.ok ? "acl_t_received" : "acl_t_refused", { amount: o.amount, way: o.way, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** The owner puts money in (or takes it out with a negative amount is refused: use drawing). */
  ownerIn(o: { date: string; amount: number; way: Way; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.way === "credit" ? "acl_why_way" : null); if (bad) return this.fail("acl_t_owner_in", bad);
    const r = this.post("owner_in", o.date, "", [[ACC_WAY_ACCOUNT[o.way], o.amount, 0], ["3000", 0, o.amount]], o.by);
    this.step(r.ok ? "acl_t_owner_in" : "acl_t_refused", { amount: o.amount, way: o.way, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** A card or mobile payment the provider has now confirmed and paid out to the bank, less its fee. */
  payout(o: { date: string; amount: number; fee: number; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (aclWhole(o.fee) && o.fee >= 0 && o.fee < o.amount ? null : "acl_why_amount"); if (bad) return this.fail("acl_t_payout", bad);
    if (o.amount > this.balance("1010")) return this.fail("acl_t_payout", "acl_why_more_than_waiting");
    const r = this.post("payout", o.date, "", [["1020", o.amount - o.fee, 0], ...(o.fee ? [["6100", o.fee, 0] as Line] : []), ["1010", 0, o.amount]], o.by);
    this.step(r.ok ? "acl_t_payout" : "acl_t_refused", { amount: o.amount - o.fee, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }

  // ---- money out ----------------------------------------------------------------------------------------------------------------
  /** A cost paid straight away; tax on it can be reclaimed. */
  expense(o: { date: string; account: string; net: number; taxBp: number; way: Way; ref: string; by: string }): Result {
    const bad = this.amountProblem(o.net) ?? (o.way === "credit" ? "acl_why_way" : null) ?? (this.isAccount(o.account) && this.typeOf(o.account) === "expense" ? null : "acl_why_account");
    if (bad) return this.fail("acl_t_expense", bad);
    const tax = taxOf(o.net, o.taxBp), total = o.net + tax;
    const r = this.post("expense", o.date, o.ref, [[o.account, o.net, 0], ...(tax ? [["1400", tax, 0] as Line] : []), [ACC_WAY_ACCOUNT[o.way], 0, total]], o.by);
    this.step(r.ok ? "acl_t_expense" : "acl_t_refused", { amount: total, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** A supplier's bill: entered by one person, waits for another whose role may approve its amount, then is owed, then paid. */
  enterBill(o: { date: string; due: string; supplier: string; account: string; net: number; taxBp: number; by: string }): Result {
    const bad = this.amountProblem(o.net) ?? (o.supplier.trim() ? null : "acl_why_supplier") ?? (aclDateOk(o.date) && aclDateOk(o.due) && o.due >= o.date ? null : "acl_why_date")
      ?? (this.isAccount(o.account) && ["expense", "asset"].includes(this.typeOf(o.account)) ? null : "acl_why_account");
    if (bad) return this.fail("acl_t_bill", bad);
    const id = this.id("b");
    this.bills.push({ id, supplier: o.supplier.trim(), account: o.account, net: o.net, tax: taxOf(o.net, o.taxBp), date: o.date, due: o.due, state: "awaiting_approval", by: o.by, approvedBy: null, entry: null });
    this.step("acl_t_bill", { supplier: o.supplier.trim(), amount: o.net + taxOf(o.net, o.taxBp) }, true, null);
    return aclYes(id);
  }
  /** Who may approve this bill: never the person who entered it, and only a role allowed for its amount. */
  mayApproveBill(b: Bill, who: string): string | null {
    if (who === b.by) return "acl_why_own";
    return approvers(ACL_B, b.net + b.tax).includes(this.role(who)) ? null : "acl_why_role";
  }
  approveBill(id: string, who: string): Result {
    const b = this.bills.find((x) => x.id === id);
    if (!b || b.state !== "awaiting_approval") return aclNo("acl_why_state");
    const why = this.mayApproveBill(b, who); if (why) return this.fail("acl_t_bill_approved", why);
    const r = this.post("bill", b.date, b.supplier, [[b.account, b.net, 0], ...(b.tax ? [["1400", b.tax, 0] as Line] : []), ["2000", 0, b.net + b.tax]], b.by, who);
    if (r.ok) { b.state = "approved"; b.approvedBy = who; b.entry = r.id; }
    this.step(r.ok ? "acl_t_bill_approved" : "acl_t_refused", { supplier: b.supplier, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  payBill(id: string, o: { date: string; way: Way; by: string }): Result {
    const b = this.bills.find((x) => x.id === id);
    if (!b || b.state !== "approved") return aclNo("acl_why_state");
    if (o.way === "credit") return aclNo("acl_why_way");
    const r = this.post("bill_paid", o.date, b.supplier, [["2000", b.net + b.tax, 0], [ACC_WAY_ACCOUNT[o.way], 0, b.net + b.tax]], o.by);
    if (r.ok) b.state = "paid";
    this.step(r.ok ? "acl_t_bill_paid" : "acl_t_refused", { supplier: b.supplier, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** A staff member's expense claim: approved by someone else, owed to them, then repaid. */
  claim(o: { date: string; account: string; amount: number; what: string; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.what.trim() ? null : "acl_why_what") ?? (this.isAccount(o.account) && this.typeOf(o.account) === "expense" ? null : "acl_why_account");
    if (bad) return this.fail("acl_t_claim", bad);
    const id = this.id("c");
    this.claims.push({ id, account: o.account, amount: o.amount, date: o.date, what: o.what.trim(), state: "submitted", by: o.by, entry: null });
    this.step("acl_t_claim", { amount: o.amount }, true, null);
    return aclYes(id);
  }
  approveClaim(id: string, who: string): Result {
    const c = this.claims.find((x) => x.id === id);
    if (!c || c.state !== "submitted") return aclNo("acl_why_state");
    if (who === c.by) return this.fail("acl_t_claim_approved", "acl_why_own");
    const r = this.post("claim", c.date, c.what, [[c.account, c.amount, 0], ["2800", 0, c.amount]], c.by, who);
    if (r.ok) { c.state = "approved"; c.entry = r.id; }
    this.step(r.ok ? "acl_t_claim_approved" : "acl_t_refused", { amount: c.amount, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  repayClaim(id: string, o: { date: string; way: Way; by: string }): Result {
    const c = this.claims.find((x) => x.id === id);
    if (!c || c.state !== "approved" || o.way === "credit") return aclNo("acl_why_state");
    const r = this.post("claim_repaid", o.date, c.what, [["2800", c.amount, 0], [ACC_WAY_ACCOUNT[o.way], 0, c.amount]], o.by);
    if (r.ok) c.state = "repaid";
    this.step(r.ok ? "acl_t_claim_repaid" : "acl_t_refused", { amount: c.amount, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }

  // ---- journals, reversals and the lock date: prepared by one person, approved by another ----------------------------------
  prepareJournal(o: { date: string; lines: Line[]; ref: string; by: string }): Result {
    const bad = (aclDateOk(o.date) ? null : "acl_why_date") ?? this.linesProblem(o.lines) ?? (mayPost(o.date, this.lock) ? null : "acl_why_locked");
    if (bad) return this.fail("acl_t_journal", bad);
    const id = this.id("p");
    this.pending.push({ id, kind: "manual_journal", date: o.date, lines: o.lines, ref: o.ref, by: o.by });
    this.step("acl_t_journal", { ref: o.ref }, true, null);
    return aclYes(id);
  }
  prepareReversal(entryId: string, o: { date: string; by: string }): Result {
    const e = this.entries.find((x) => x.id === entryId);
    if (!e || e.reversedBy || e.reverses) return aclNo("acl_why_state");
    const id = this.id("p");
    this.pending.push({ id, kind: "reversal", date: o.date, lines: e.lines.map(([a, d, c]) => [a, c, d]), ref: e.id, by: o.by });
    this.step("acl_t_reversal", { ref: String(e.no) }, true, null);
    return aclYes(id);
  }
  prepareLock(date: string, by: string): Result {
    if (!aclDateOk(date)) return aclNo("acl_why_date");
    if (this.lock && date < this.lock) return aclNo("acl_why_lock_back");
    const id = this.id("p");
    this.pending.push({ id, kind: "lock_date_change", date, lines: [], ref: date, by, lock: date });
    this.step("acl_t_lock", { date }, true, null);
    return aclYes(id);
  }
  approvePending(id: string, who: string): Result {
    const p = this.pending.find((x) => x.id === id);
    if (!p) return aclNo("acl_why_state");
    if (!twoPerson(ACL_B, p.kind, p.by, who).ok) return this.fail("acl_t_approved", "acl_why_own");
    let r: Result;
    if (p.kind === "lock_date_change") { this.lock = p.lock ?? null; r = aclYes(p.id); }
    else {
      r = this.post(p.kind === "reversal" ? "reversal" : "journal", p.date, p.ref, p.lines, p.by, who, p.kind === "reversal" ? p.ref : null);
      if (r.ok && p.kind === "reversal") { const e = this.entries.find((x) => x.id === p.ref); if (e) e.reversedBy = r.id; }
    }
    if (r.ok) this.pending = this.pending.filter((x) => x.id !== id);
    this.step(r.ok ? "acl_t_approved" : "acl_t_refused", { ref: p.kind === "reversal" ? this.noOf(p.ref) : p.ref, why: r.why ?? "" }, r.ok, r.ok && p.kind !== "lock_date_change" ? r.id : null);
    return r;
  }
  rejectPending(id: string, who: string): Result {
    const p = this.pending.find((x) => x.id === id);
    if (!p || p.by === who) return aclNo("acl_why_own");
    this.pending = this.pending.filter((x) => x.id !== id);
    this.step("acl_t_rejected", { ref: p.kind === "reversal" ? this.noOf(p.ref) : p.ref }, true, null);
    return aclYes(id);
  }

  // ---- the bank ---------------------------------------------------------------------------------------------------------------
  /** A line from the bank statement (typed or read from the bank's file); amounts in, out as negative. */
  addBankLine(o: { date: string; amount: number; ref: string }): Result {
    if (!aclDateOk(o.date)) return aclNo("acl_why_date");
    if (!aclWhole(o.amount) || o.amount === 0) return aclNo("acl_why_amount");
    const id = this.id("l");
    this.bank.push({ id, date: o.date, amount: o.amount, ref: o.ref.trim(), matched: null });
    this.step("acl_t_bank_line", { amount: o.amount }, true, null);
    return aclYes(id);
  }
  /** Book movements of the bank account not yet matched, as the matcher reads them. */
  bankItems(): { id: string; amount: number; day: number; ref: string }[] {
    const used = new Set(this.bank.map((l) => l.matched).filter(Boolean));
    return this.entries.filter((e) => !used.has(e.id)).flatMap((e) => {
      const n = e.lines.filter(([a]) => a === "1020").reduce((s, [, d, c]) => s + d - c, 0);
      return n ? [{ id: e.id, amount: n, day: aclDay(e.date), ref: e.ref }] : [];
    });
  }
  /** Suggested matches (never applied until a person confirms), and the lines with none. */
  suggestions(): { pairs: [string, string][]; unmatched: string[] } {
    const lines = this.bank.filter((l) => !l.matched).map((l) => ({ id: l.id, amount: l.amount, day: aclDay(l.date), ref: l.ref }));
    const m = bankMatch(ACL_B, lines, this.bankItems());
    return { pairs: m.matched as [string, string][], unmatched: m.unmatched as string[] };
  }
  confirmMatch(lineId: string, entryId: string): Result {
    const l = this.bank.find((x) => x.id === lineId), ok = this.bankItems().some((i) => i.id === entryId);
    if (!l || l.matched || !ok) return aclNo("acl_why_state");
    l.matched = entryId;
    this.step("acl_t_matched", { amount: l.amount }, true, entryId);
    return aclYes(lineId);
  }
  /** A bank line with nothing in the books (a fee, interest, a deposit): record it from the line itself, then it is matched. */
  recordFromBank(lineId: string, o: { account: string; by: string }): Result {
    const l = this.bank.find((x) => x.id === lineId);
    if (!l || l.matched) return aclNo("acl_why_state");
    if (!this.isAccount(o.account)) return aclNo("acl_why_account");
    const n = Math.abs(l.amount), lines: Line[] = l.amount > 0 ? [["1020", n, 0], [o.account, 0, n]] : [[o.account, n, 0], ["1020", 0, n]];
    const r = this.post("bank", l.date, l.ref, lines, o.by);
    if (r.ok) l.matched = r.id;
    this.step(r.ok ? "acl_t_from_bank" : "acl_t_refused", { amount: l.amount, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }

  // ---- results ------------------------------------------------------------------------------------------------------------
  private typeOf(code: string): string { return this.chart()[code]?.type ?? ""; }
  /** Balance of an account as the reader expects it: assets and costs debit side, the rest credit side. */
  balance(code: string): number {
    const t = this.typeOf(code), debitSide = t === "asset" || t === "expense";
    return this.entries.reduce((s, e) => s + e.lines.filter(([a]) => a === code).reduce((x, [, d, c]) => x + (debitSide ? d - c : c - d), 0), 0);
  }
  /** Trial balance of the chart's accounts (own accounts add into their parent). */
  tb(upTo?: string): Record<string, number> {
    const parentOf = (a: string): string => this.own.find((o) => o.code === a)?.parent ?? a;
    const es = this.entries.filter((e) => !upTo || e.date <= upTo).map((e) => ({ lines: e.lines.map(([a, d, c]) => [parentOf(a), d, c] as Line) }));
    return trialBalance(CHART as Record<string, Account>, es);
  }
  report(upTo?: string) { return statements(CHART as Record<string, Account>, this.tb(upTo)); }
  /** One account's movements with the running balance. */
  ledger(code: string): { id: string; date: string; ref: string; kind: string; amount: number; balance: number }[] {
    const t = this.typeOf(code), debitSide = t === "asset" || t === "expense"; let run = 0;
    return this.entries.filter((e) => e.lines.some(([a]) => a === code)).map((e) => {
      const amount = e.lines.filter(([a]) => a === code).reduce((x, [, d, c]) => x + (debitSide ? d - c : c - d), 0);
      run += amount; return { id: e.id, date: e.date, ref: e.ref, kind: e.kind, amount, balance: run };
    });
  }
  /** The figures a person asks first: money in each place, owed both ways, tax due, and what is waiting for someone. */
  summary() {
    return {
      cash: this.balance("1000"), bank: this.balance("1020"), mobile: this.balance("1030"), waiting_provider: this.balance("1010"),
      owed_by_customers: this.balance("1100"), owed_to_suppliers: this.balance("2000"), owed_to_staff: this.balance("2800"),
      tax_due: this.balance("2100") - this.balance("1400"),
      to_approve: this.bills.filter((b) => b.state === "awaiting_approval").length + this.claims.filter((c) => c.state === "submitted").length + this.pending.length,
      bank_unmatched: this.bank.filter((l) => !l.matched).length,
    };
  }
  /** Bills still owed, oldest due first, with the days past due on a given day. */
  payables(today: string): { bill: Bill; late: number }[] {
    return this.bills.filter((b) => b.state === "approved").map((b) => ({ bill: b, late: Math.max(0, aclDay(today) - aclDay(b.due)) })).sort((a, b) => a.bill.due.localeCompare(b.bill.due));
  }
  /** Files for the accountant: the journal and the trial balance as CSV (amounts in minor units, one header row). */
  journalCsv(): string {
    const rows = [["entry", "date", "kind", "reference", "account", "debit", "credit"].join(",")];
    for (const e of this.entries) for (const [a, d, c] of e.lines) rows.push([e.no, e.date, e.kind, `"${e.ref.replace(/"/g, '""')}"`, a, d, c].join(","));
    return rows.join("\n");
  }
  tbCsv(): string {
    const tb = this.tb();
    return ["account,name,balance", ...Object.keys(tb).sort().filter((k) => tb[k]).map((k) => `${k},"${((CHART as Record<string, Account>)[k]?.name ?? k).replace(/"/g, '""')}",${tb[k]}`)].join("\n");
  }
  private fail(key: string, why: string): Result { this.step("acl_t_refused", { why, what: key }, false, null); return aclNo(why); }
}

/** A small business entered through the same actions a person uses, so every figure on the sample comes from real entries. */
export function sampleBooks(people: readonly Person[], taxBp: number): LiveBooks {
  const L = new LiveBooks(people), [staff, manager, owner] = ["u-amina", "u-jean", "u-owner"];
  L.ownerIn({ date: "2026-11-01", amount: 500000, way: "bank", by: owner });
  L.sale({ date: "2026-11-03", net: 120000, taxBp, way: "cash", ref: "", by: staff });
  L.sale({ date: "2026-11-05", net: 300000, taxBp, way: "credit", ref: "LOINV-1001", by: staff });
  L.sale({ date: "2026-11-06", net: 80000, taxBp, way: "card", ref: "", by: staff });
  const rent = L.addAccount("Rent", "6000").id ?? "6000";
  L.expense({ date: "2026-11-02", account: rent, net: 150000, taxBp: 0, way: "bank", ref: "", by: owner });
  const b = L.enterBill({ date: "2026-11-04", due: "2026-11-30", supplier: "Sample supplier", account: "6000", net: 40000, taxBp, by: staff }).id;
  if (b) L.approveBill(b, manager);
  L.addBankLine({ date: "2026-11-01", amount: 500000, ref: "" });
  L.addBankLine({ date: "2026-11-02", amount: -150000, ref: "" });
  L.addBankLine({ date: "2026-11-07", amount: -2500, ref: "" });
  return L;
}
