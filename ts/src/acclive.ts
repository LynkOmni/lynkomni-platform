/** LynkAcc's working books (owner rule 2026-12-02: every service takes in real data, processes it by its rules and delivers real
 *  results). One business's books as they are kept in the browser and on devices: every number on a LynkAcc screen comes from the
 *  entries made here, never from typed figures. Each action checks its input, applies the rules of catalog/books.v1.json through
 *  books.ts, posts a balanced journal on the chart of contract/chart-of-accounts.v4.json and writes a line in the trail (what came
 *  in, which rule acted, what was posted). The cloud service services/accounting.py applies the same rules to the same events.
 *  Rules kept: money is aclWhole minor units; a journal must balance and name real accounts; nothing posts on or before the lock
 *  date; the person who enters a bill, claim, journal or lock date never approves it and the approver's role must be allowed for
 *  the amount; a card or mobile payment waits in electronic payments clearing until the provider confirms; bank matches are
 *  suggestions a person confirms; nothing is deleted, a reversal is a new entry. */
import { BOOKS, CHART } from "./books.generated.js";
import { approvers, bankGroups, bankMatch, cashFlow, isDuplicateLine, reconcile, depreciation, disposal, mayPost, reversalDate, statements, trialBalance, twoPerson, yearEndLines } from "./books.js";
import type { Account, BooksRegister, Line, RefLink } from "./books.js";

const ACL_B = BOOKS as unknown as BooksRegister;
/** The ways an asset may lose value (catalog/books.v1.json assets.methods). */
export const ACC_ASSET_METHODS: readonly string[] = (BOOKS as unknown as { assets: { methods: string[] } }).assets.methods;
export type Way = "cash" | "bank" | "mobile" | "card" | "credit";
/** Where money of each way lands (the chart's codes; card waits in clearing until the provider confirms). */
export const ACC_WAY_ACCOUNT: Record<Way, string> = { cash: "1000", bank: "1020", mobile: "1030", card: "1010", credit: "1100" };
export const ACC_PAY_WAYS: readonly Way[] = ["cash", "bank", "mobile", "card"];
export interface Person { id: string; role: string }
export interface Posted { id: string; no: number; date: string; kind: string; ref: string; lines: Line[]; by: string; approvedBy: string | null; reverses: string | null; reversedBy: string | null; party: string; due: string; lp?: string[]; returned?: string }
export interface Pending { id: string; kind: "manual_journal" | "reversal" | "lock_date_change" | "opening_balance" | "write_off"; date: string; lines: Line[]; ref: string; by: string; lock?: string; adj?: Adj; party?: string; asset?: string; lp?: string[]; bankLine?: string; src?: "bank" | "returned"; returnOf?: string }
/** Period-end adjustments of the accounting cycle (ACCA): each is prepared by one person and posted only when another approves. */
export const ACC_ADJ = ["accrual", "prepayment", "accrued_income", "deferred_income", "provision", "allowance", "bad_debt", "closing_stock", "depreciation", "year_end"] as const;
export type Adj = typeof ACC_ADJ[number];
export interface Asset { id: string; name: string; cost: number; residual: number; years: number; method: string; rateBp: number; date: string; years_done: number; so_far: number; disposed: boolean }
export interface Bill { id: string; supplier: string; account: string; net: number; tax: number; date: string; due: string; state: "awaiting_approval" | "approved" | "paid"; by: string; approvedBy: string | null; entry: string | null }
export interface Claim { id: string; account: string; amount: number; date: string; what: string; state: "submitted" | "approved" | "repaid"; by: string; entry: string | null }
/** A statement line: kind is the kind of payment (its matching window), matched the book entries it is matched to (none yet: []). */
export interface BankLine { id: string; date: string; amount: number; ref: string; desc: string; kind: string; matched: string[] }
/** The kinds of payment a statement line can be, each with the business's own matching window (catalog/books.v1.json bank.windows). */
export const ACC_BANK_KINDS: readonly string[] = Object.keys((BOOKS as unknown as { bank: { windows: Record<string, number> } }).bank.windows);
/** A bank reconciliation: one statement period, prepared by one person and approved by another. */
export interface Rec { id: string; from: string; to: string; opening: number; closing: number; lines: string[]; by: string; approvedBy: string | null }
/** Accounts that are lists of people: every movement on them names the customer or supplier it belongs to. */
export const ACC_PARTY_ACCOUNTS: readonly string[] = ["1100", "2000", "2510"];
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
  entries: Posted[] = []; pending: Pending[] = []; bills: Bill[] = []; claims: Claim[] = []; bank: BankLine[] = []; own: OwnAccount[] = []; assets: Asset[] = [];
  trail: Step[] = []; lock: string | null = null; private seq = 0;
  /** The business's own settings: matching window for each kind of payment, saved reference links, and whether lines recorded from the bank post at once. */
  windows: Record<string, number> = { ...ACL_B.bank.windows }; links: RefLink[] = []; recordDirect = false; recs: Rec[] = [];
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
  private post(kind: string, date: string, ref: string, lines: Line[], by: string, approvedBy: string | null = null, reverses: string | null = null, party = "", due = "", lp: string[] = []): Result {
    if (!aclDateOk(date)) return aclNo("acl_why_date");
    if (!mayPost(date, this.lock)) return aclNo("acl_why_locked");
    const bad = this.linesProblem(lines);
    if (bad) return aclNo(bad);
    const id = this.id("e");
    const keep = lines.map((l, i) => [l, lp[i] ?? ""] as const).filter(([[, d, c]]) => d || c);
    this.entries.push({ id, no: this.entries.length + 1, date, kind, ref, lines: keep.map(([l]) => l), by, approvedBy, reverses, reversedBy: null, party, due: due || date, ...(keep.some(([, q]) => q) ? { lp: keep.map(([, q]) => q) } : {}) });
    return aclYes(id);
  }
  private amountProblem(n: number): string | null { return !aclWhole(n) || n <= 0 ? "acl_why_amount" : null; }
  /** Why lines on a customer or supplier account cannot post without naming whose they are, or null. */
  partyProblem(lines: readonly Line[], lp: readonly string[] = [], party = ""): string | null {
    const base = (a: string): string => this.own.find((o) => o.code === a)?.parent ?? a;
    return lines.some(([a], i) => ACC_PARTY_ACCOUNTS.includes(base(a)) && !(lp[i] ?? "").trim() && !party.trim()) ? "acl_why_party" : null;
  }

  // ---- money in ---------------------------------------------------------------------------------------------------------------
  /** A sale: the way it was paid (credit means the customer owes it), sales, and the tax it carries. */
  sale(o: { date: string; net: number; taxBp: number; way: Way; ref: string; by: string; customer?: string; due?: string }): Result {
    const customer = (o.customer ?? "").trim();
    const bad = this.amountProblem(o.net) ?? (o.way === "credit" && !customer ? "acl_why_customer" : null) ?? (o.due && (!aclDateOk(o.due) || o.due < o.date) ? "acl_why_date" : null);
    if (bad) return this.fail("acl_t_sale", bad);
    const tax = taxOf(o.net, o.taxBp), total = o.net + tax;
    const r = this.post("sale", o.date, o.ref, [[ACC_WAY_ACCOUNT[o.way], total, 0], ["4000", 0, o.net], ...(tax ? [["2100", 0, tax] as Line] : [])], o.by, null, null, o.way === "credit" ? customer : "", o.due ?? "");
    this.step(r.ok ? "acl_t_sale" : "acl_t_refused", { amount: total, way: o.way, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** A customer pays what they owe. */
  received(o: { date: string; amount: number; way: Way; ref: string; by: string; customer?: string }): Result {
    const customer = (o.customer ?? "").trim();
    const bad = this.amountProblem(o.amount) ?? (o.way === "credit" ? "acl_why_way" : null) ?? (customer ? null : "acl_why_customer"); if (bad) return this.fail("acl_t_received", bad);
    // What is owed is settled first; anything more is a payment on account: the customer's credit balance, used later for invoices, never income.
    const settles = Math.min(o.amount, Math.max(0, this.owedBy(customer))), extra = o.amount - settles;
    const r = this.post("receipt", o.date, o.ref, [[ACC_WAY_ACCOUNT[o.way], o.amount, 0], ...(settles ? [["1100", 0, settles] as Line] : []), ...(extra ? [["2510", 0, extra] as Line] : [])], o.by, null, null, customer);
    this.step(r.ok ? (extra ? "acl_t_on_account" : "acl_t_received") : "acl_t_refused", { amount: o.amount, extra, way: o.way, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** A customer's credit balance (paid on account, not yet used). */
  creditOf = (customer: string): number => (this.partyMoves("2510", -1).get(customer) ?? []).reduce((s, x) => s + x.amount, 0);
  /** Uses a customer's credit balance against what they owe (oldest first), as far as both go. */
  applyCredit(customer: string, o: { date: string; by: string }): Result {
    const n = Math.min(this.creditOf(customer), this.owedBy(customer));
    if (n <= 0) return this.fail("acl_t_credit_used", "acl_why_no_change");
    const r = this.post("credit_used", o.date, "", [["2510", n, 0], ["1100", 0, n]], o.by, null, null, customer);
    this.step(r.ok ? "acl_t_credit_used" : "acl_t_refused", { amount: n, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** The owner puts money in (or takes it out with a negative amount is refused: use drawing). */
  ownerIn(o: { date: string; amount: number; way: Way; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.way === "credit" ? "acl_why_way" : null); if (bad) return this.fail("acl_t_owner_in", bad);
    const r = this.post("owner_in", o.date, "", [[ACC_WAY_ACCOUNT[o.way], o.amount, 0], ["3000", 0, o.amount]], o.by);
    this.step(r.ok ? "acl_t_owner_in" : "acl_t_refused", { amount: o.amount, way: o.way, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** The owner takes money out of the business for their own use: owner's drawings, never a cost of the business. */
  drawings(o: { date: string; amount: number; way: Way; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.way === "credit" ? "acl_why_way" : null); if (bad) return this.fail("acl_t_drawings", bad);
    const r = this.post("drawings", o.date, "", [["3050", o.amount, 0], [ACC_WAY_ACCOUNT[o.way], 0, o.amount]], o.by);
    this.step(r.ok ? "acl_t_drawings" : "acl_t_refused", { amount: o.amount, why: r.why ?? "" }, r.ok, r.id);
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
    const r = this.post("bill", b.date, b.supplier, [[b.account, b.net, 0], ...(b.tax ? [["1400", b.tax, 0] as Line] : []), ["2000", 0, b.net + b.tax]], b.by, who, null, b.supplier, b.due);
    if (r.ok) { b.state = "approved"; b.approvedBy = who; b.entry = r.id; }
    this.step(r.ok ? "acl_t_bill_approved" : "acl_t_refused", { supplier: b.supplier, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  payBill(id: string, o: { date: string; way: Way; by: string }): Result {
    const b = this.bills.find((x) => x.id === id);
    if (!b || b.state !== "approved") return aclNo("acl_why_state");
    if (o.way === "credit") return aclNo("acl_why_way");
    const r = this.post("bill_paid", o.date, b.supplier, [["2000", b.net + b.tax, 0], [ACC_WAY_ACCOUNT[o.way], 0, b.net + b.tax]], o.by, null, null, b.supplier);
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
  prepareJournal(o: { date: string; lines: Line[]; ref: string; by: string; parties?: string[] }): Result {
    const lp = (o.parties ?? []).map((x) => x.trim());
    const bad = (aclDateOk(o.date) ? null : "acl_why_date") ?? this.linesProblem(o.lines) ?? (mayPost(o.date, this.lock) ? null : "acl_why_locked") ?? this.partyProblem(o.lines, lp);
    if (bad) return this.fail("acl_t_journal", bad);
    const id = this.id("p");
    this.pending.push({ id, kind: "manual_journal", date: o.date, lines: o.lines, ref: o.ref, by: o.by, ...(lp.some(Boolean) ? { lp } : {}) });
    this.step("acl_t_journal", { ref: o.ref }, true, null);
    return aclYes(id);
  }
  prepareReversal(entryId: string, o: { date: string; by: string }): Result {
    const e = this.entries.find((x) => x.id === entryId);
    if (!e || e.reversedBy || e.reverses) return aclNo("acl_why_state");
    const id = this.id("p");
    this.pending.push({ id, kind: "reversal", date: o.date, lines: e.lines.map(([a, d, c]) => [a, c, d]), ref: e.id, by: o.by, party: e.party, ...(e.lp ? { lp: [...e.lp] } : {}) });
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
      const kind = p.kind === "reversal" ? "reversal" : p.kind === "opening_balance" ? "opening" : p.adj ? `adj_${p.adj}` : p.asset ? "disposal" : p.src === "returned" ? "returned" : p.src === "bank" ? "bank" : "journal";
      r = this.post(kind, p.date, p.kind === "reversal" ? "" : p.ref, p.lines, p.by, who, p.kind === "reversal" ? p.ref : null, p.party ?? "", "", p.lp ?? []);
      if (r.ok && p.bankLine) { const l = this.bank.find((x) => x.id === p.bankLine); if (l) l.matched = [r.id!]; }
      if (r.ok && p.returnOf) { const e = this.entries.find((x) => x.id === p.returnOf); if (e) e.returned = p.bankLine ?? r.id!; }
      if (r.ok && p.kind === "reversal") { const e = this.entries.find((x) => x.id === p.ref); if (e) e.reversedBy = r.id; }
      if (r.ok && p.adj === "accrual") this.post("adj_accrual_back", reversalDate(p.date), p.ref, p.lines.map(([a, d, c]) => [a, c, d] as Line), p.by, who);
      if (r.ok && p.adj === "depreciation") for (const a of this.assets) { const n = this.nextDepreciation(a); if (n) { a.years_done += 1; a.so_far += n; } }
      if (r.ok && p.asset) { const a = this.assets.find((x) => x.id === p.asset); if (a) a.disposed = true; }
      if (r.ok && p.adj === "year_end" && (!this.lock || p.date > this.lock)) this.lock = p.date;
    }
    if (r.ok) this.pending = this.pending.filter((x) => x.id !== id);
    this.step(r.ok ? "acl_t_approved" : "acl_t_refused", { ref: p.kind === "reversal" ? this.noOf(p.ref) : p.ref || this.adjWord(p), why: r.why ?? "" }, r.ok, r.ok && p.kind !== "lock_date_change" ? r.id : null);
    return r;
  }
  /** Approves several waiting items at once: each is still checked on its own and never by the person who prepared it. */
  approveMany(ids: readonly string[], who: string): { done: number; refused: { id: string; why: string }[] } {
    let done = 0; const refused: { id: string; why: string }[] = [];
    for (const id of ids) { const r = this.approvePending(id, who); if (r.ok) done++; else refused.push({ id, why: r.why ?? "acl_why_state" }); }
    return { done, refused };
  }
  rejectPending(id: string, who: string): Result {
    const p = this.pending.find((x) => x.id === id);
    if (!p || p.by === who) return aclNo("acl_why_own");
    this.pending = this.pending.filter((x) => x.id !== id);
    this.step("acl_t_rejected", { ref: p.kind === "reversal" ? this.noOf(p.ref) : p.ref || this.adjWord(p) }, true, null);
    return aclYes(id);
  }


  // ---- opening balances and the period-end adjustments of the accounting cycle (ACCA) ---------------------------------------
  /** Opening balances from earlier books or a move in: once per business, prepared by one person, posted when another approves. */
  prepareOpening(o: { date: string; lines: Line[]; by: string; parties?: string[] }): Result {
    const lp = (o.parties ?? []).map((x) => x.trim());
    const bad = (aclDateOk(o.date) ? null : "acl_why_date") ?? this.linesProblem(o.lines) ?? (mayPost(o.date, this.lock) ? null : "acl_why_locked") ?? this.partyProblem(o.lines, lp)
      ?? (this.entries.some((e) => e.kind === "opening") || this.pending.some((p) => p.kind === "opening_balance") ? "acl_why_opening_once" : null);
    if (bad) return this.fail("acl_t_opening", bad);
    const id = this.id("p");
    this.pending.push({ id, kind: "opening_balance", date: o.date, lines: o.lines, ref: "", by: o.by, ...(lp.some(Boolean) ? { lp } : {}) });
    this.step("acl_t_opening", {}, true, null);
    return aclYes(id);
  }
  /** A word key naming what a waiting item is, for screens and the trail. */
  adjWord(p: Pending): string { return p.adj ? `acl_adj_${p.adj}` : p.kind === "opening_balance" ? "acl_pk_opening_balance" : p.asset ? "acl_pk_write_off" : ""; }
  /** The lines one adjustment posts, worked out from what the person typed and the books as they are; or the reason it cannot be made. */
  adjustmentLines(adj: Adj, o: { date: string; amount: number; account?: string; customer?: string }): { lines: Line[]; why: string | null } {
    const no = (why: string) => ({ lines: [] as Line[], why }), a = o.account ?? "", n = o.amount, ty = this.typeOf(a);
    const positive = aclWhole(n) && n > 0, atLeastZero = aclWhole(n) && n >= 0;
    switch (adj) {
      case "accrual": return !positive ? no("acl_why_amount") : ty !== "expense" ? no("acl_why_account") : { lines: [[a, n, 0], ["2010", 0, n]], why: null };
      case "prepayment": return !positive ? no("acl_why_amount") : ty !== "expense" ? no("acl_why_account") : n > this.balance(a) ? no("acl_why_more_than_spent") : { lines: [["1300", n, 0], [a, 0, n]], why: null };
      case "accrued_income": return !positive ? no("acl_why_amount") : ty !== "income" ? no("acl_why_account") : { lines: [["1310", n, 0], [a, 0, n]], why: null };
      case "deferred_income": return !positive ? no("acl_why_amount") : ty !== "income" ? no("acl_why_account") : n > this.balance(a) ? no("acl_why_more_than_earned") : { lines: [[a, n, 0], ["2500", 0, n]], why: null };
      case "provision": return !positive ? no("acl_why_amount") : ty !== "expense" ? no("acl_why_account") : { lines: [[a, n, 0], ["2900", 0, n]], why: null };
      case "allowance": {
        if (!atLeastZero) return no("acl_why_amount");
        if (n > this.balance("1100")) return no("acl_why_more_than_owed");
        const diff = n - this.allowanceNow();
        return diff > 0 ? { lines: [["6800", diff, 0], ["1105", 0, diff]], why: null } : diff < 0 ? { lines: [["1105", -diff, 0], ["6800", 0, -diff]], why: null } : no("acl_why_no_change");
      }
      case "bad_debt": {
        const who = (o.customer ?? "").trim();
        if (!who) return no("acl_why_customer");
        if (!positive) return no("acl_why_amount");
        return n > this.owedBy(who) ? no("acl_why_more_than_owed") : { lines: [["6800", n, 0], ["1100", 0, n]], why: null };
      }
      case "closing_stock": {
        if (!atLeastZero) return no("acl_why_amount");
        const diff = n - this.balance("1200");
        return diff > 0 ? { lines: [["1200", diff, 0], ["5000", 0, diff]], why: null } : diff < 0 ? { lines: [["5000", -diff, 0], ["1200", 0, -diff]], why: null } : no("acl_why_no_change");
      }
      case "depreciation": {
        const total = this.assets.reduce((s, x) => s + this.nextDepreciation(x), 0);
        return total ? { lines: [["6500", total, 0], ["1510", 0, total]], why: null } : no("acl_why_nothing_due");
      }
      case "year_end": {
        if (this.balance("1900") !== 0) return no("acl_why_suspense");
        const lines = yearEndLines(ACL_B, this.chart(), this.rawTb(o.date, (e) => e.kind !== "adj_year_end")), drawn = -this.balance("3050");
        if (drawn > 0) lines.push(["3000", drawn, 0], ["3050", 0, drawn]);
        return lines.length ? { lines, why: null } : no("acl_why_nothing_due");
      }
    }
  }
  /** Prepares one adjustment for a second person's approval. Writing off a customer's debt is a write-off (two people as well). */
  prepareAdjustment(adj: Adj, o: { date: string; amount: number; account?: string; customer?: string; by: string }): Result {
    if (!aclDateOk(o.date)) return this.fail("acl_t_adjustment", "acl_why_date");
    if (!mayPost(o.date, this.lock)) return this.fail("acl_t_adjustment", "acl_why_locked");
    if (this.pending.some((p) => p.adj === adj && (adj === "depreciation" || adj === "year_end" || adj === "allowance" || adj === "closing_stock"))) return this.fail("acl_t_adjustment", "acl_why_waiting_already");
    const { lines, why } = this.adjustmentLines(adj, o);
    if (why) return this.fail("acl_t_adjustment", why);
    const id = this.id("p");
    this.pending.push({ id, kind: adj === "bad_debt" ? "write_off" : "manual_journal", date: o.date, lines, ref: "", by: o.by, adj, ...(adj === "bad_debt" ? { party: (o.customer ?? "").trim() } : {}) });
    this.step("acl_t_adjustment", { what: `acl_adj_${adj}` }, true, null);
    return aclYes(id);
  }
  /** The doubtful-debts allowance now (a positive amount set against what customers owe). */
  allowanceNow(): number { return -this.balance("1105"); }

  // ---- assets: bought, losing value each year, sold or written off --------------------------------------------------------
  buyAsset(o: { date: string; name: string; cost: number; residual: number; years: number; method: string; rateBp: number; way: Way; by: string }): Result {
    const name = o.name.trim();
    const bad = (name ? null : "acl_why_name") ?? this.amountProblem(o.cost) ?? (aclWhole(o.residual) && o.residual >= 0 && o.residual < o.cost ? null : "acl_why_residual")
      ?? (Number.isInteger(o.years) && o.years >= 1 && o.years <= 100 ? null : "acl_why_years") ?? (ACC_ASSET_METHODS.includes(o.method) ? null : "acl_why_method")
      ?? (o.method === "reducing_balance" && !(aclWhole(o.rateBp) && o.rateBp > 0 && o.rateBp <= 10000) ? "acl_why_rate" : null) ?? (o.way === "credit" ? "acl_why_way" : null);
    if (bad) return this.fail("acl_t_asset", bad);
    const r = this.post("asset", o.date, name, [["1500", o.cost, 0], [ACC_WAY_ACCOUNT[o.way], 0, o.cost]], o.by);
    if (r.ok) this.assets.push({ id: this.id("a"), name, cost: o.cost, residual: o.residual, years: o.years, method: o.method, rateBp: o.rateBp, date: o.date, years_done: 0, so_far: 0, disposed: false });
    this.step(r.ok ? "acl_t_asset" : "acl_t_refused", { name, amount: o.cost, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** This asset's loss of value for its next year (0 once it is fully used or gone). */
  nextDepreciation(a: Asset): number { return a.disposed ? 0 : depreciation(a.cost, a.residual, a.years, a.method, a.rateBp)[a.years_done] ?? 0; }
  /** Selling or writing off an asset: removes its cost and its loss of value so far and posts the gain or loss (two people). */
  prepareDisposal(id: string, o: { date: string; proceeds: number; way: Way; by: string }): Result {
    const a = this.assets.find((x) => x.id === id);
    if (!a || a.disposed || this.pending.some((p) => p.asset === id)) return aclNo("acl_why_state");
    if (!aclWhole(o.proceeds) || o.proceeds < 0) return this.fail("acl_t_disposal", "acl_why_amount");
    if (!aclDateOk(o.date) || !mayPost(o.date, this.lock)) return this.fail("acl_t_disposal", aclDateOk(o.date) ? "acl_why_locked" : "acl_why_date");
    if (o.way === "credit") return this.fail("acl_t_disposal", "acl_why_way");
    const lines = disposal(a.cost, a.so_far, o.proceeds).map(([acc, d, c]) => [acc === "1020" && o.proceeds ? ACC_WAY_ACCOUNT[o.way] : acc, d, c] as Line);
    const pid = this.id("p");
    this.pending.push({ id: pid, kind: "write_off", date: o.date, lines, ref: a.name, by: o.by, asset: id });
    this.step("acl_t_disposal", { name: a.name }, true, null);
    return aclYes(pid);
  }

  // ---- customers and suppliers: the lists behind the control accounts -----------------------------------------------------
  private partyMoves(account: string, sign: 1 | -1): Map<string, { date: string; due: string; amount: number }[]> {
    const m = new Map<string, { date: string; due: string; amount: number }[]>();
    for (const e of this.entries) e.lines.forEach(([a, d, c], i) => {
      const who = e.lp?.[i] || e.party;
      if (a !== account || !who) return;
      const list = m.get(who) ?? []; list.push({ date: e.date, due: e.due, amount: sign * (d - c) }); m.set(who, list);
    });
    return m;
  }
  owedBy = (customer: string): number => (this.partyMoves("1100", 1).get(customer) ?? []).reduce((s, x) => s + x.amount, 0);
  owedTo = (supplier: string): number => (this.partyMoves("2000", -1).get(supplier) ?? []).reduce((s, x) => s + x.amount, 0);
  /** Each customer's or supplier's balance, aged by days past the due date (payments settle the oldest first). */
  aged(side: "customers" | "suppliers", today: string): { party: string; total: number; buckets: [number, number, number, number, number] }[] {
    const out: { party: string; total: number; buckets: [number, number, number, number, number] }[] = [];
    for (const [party, moves] of this.partyMoves(side === "customers" ? "1100" : "2000", side === "customers" ? 1 : -1)) {
      const open = moves.filter((x) => x.amount > 0).sort((x, y) => x.due.localeCompare(y.due)).map((x) => ({ ...x }));
      let paid = moves.filter((x) => x.amount < 0).reduce((s, x) => s - x.amount, 0);
      for (const o of open) { const take = Math.min(paid, o.amount); o.amount -= take; paid -= take; }
      const b: [number, number, number, number, number] = [0, 0, 0, 0, 0];
      for (const o of open) { const late = aclDay(today) - aclDay(o.due); b[late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4] += o.amount; }
      const total = b.reduce((s, x) => s + x, 0);
      if (total) out.push({ party, total, buckets: b });
    }
    return out.sort((x, y) => y.total - x.total);
  }
  /** Control account reconciliation: the customer and supplier lists must add up to the control accounts. */
  controls() {
    const rl = [...this.partyMoves("1100", 1).values()].flat().reduce((s, x) => s + x.amount, 0), pl = [...this.partyMoves("2000", -1).values()].flat().reduce((s, x) => s + x.amount, 0);
    const rc = this.balance("1100"), pc = this.balance("2000");
    return { receivables_list: rl, receivables_control: rc, receivables_agree: rl === rc, payables_list: pl, payables_control: pc, payables_agree: pl === pc, suspense: this.balance("1900") };
  }
  // ---- the bank ---------------------------------------------------------------------------------------------------------------
  /** A line from the bank statement (typed, pasted or read from the bank's file); amounts in, out as negative. A line with the same
   *  date, amount and reference as one already in is kept out unless the person says it is a second line (again). */
  addBankLine(o: { date: string; amount: number; ref: string; desc?: string; kind?: string; again?: boolean }): Result {
    if (!aclDateOk(o.date)) return aclNo("acl_why_date");
    if (!aclWhole(o.amount) || o.amount === 0) return aclNo("acl_why_amount");
    const ref = o.ref.trim(), kind = o.kind && o.kind in this.windows ? o.kind : "other";
    if (!o.again && isDuplicateLine({ date: o.date, amount: o.amount, ref }, this.bank)) return aclNo("acl_why_duplicate_line");
    const id = this.id("l");
    this.bank.push({ id, date: o.date, amount: o.amount, ref, desc: (o.desc ?? "").trim(), kind, matched: [] });
    this.step("acl_t_bank_line", { amount: o.amount }, true, null);
    return aclYes(id);
  }
  /** A bank line not yet matched and not waiting for an approver. */
  lineOpen = (l: BankLine): boolean => !l.matched.length && !this.pending.some((p) => p.bankLine === l.id);
  /** Every book entry already matched to a statement line. */
  private usedEntries(): Set<string> { return new Set(this.bank.flatMap((l) => l.matched)); }
  /** One entry's movement on the bank account. */
  bankMove = (e: Posted): number => e.lines.filter(([a]) => a === "1020").reduce((s, [, d, c]) => s + d - c, 0);
  /** Book movements of the bank account not yet matched, as the matcher reads them (opening balances are never on a statement). */
  bankItems(): { id: string; amount: number; day: number; ref: string }[] {
    const used = this.usedEntries();
    return this.entries.filter((e) => !used.has(e.id) && e.kind !== "opening").flatMap((e) => { const n = this.bankMove(e); return n ? [{ id: e.id, amount: n, day: aclDay(e.date), ref: e.ref }] : []; });
  }
  /** Suggested matches (never applied until a person confirms): one to one, and groups whose amounts add up exactly. */
  suggestions(): { pairs: [string, string][]; groups: { lines: string[]; items: string[] }[]; unmatched: string[] } {
    const lines = this.bank.filter(this.lineOpen).map((l) => ({ id: l.id, amount: l.amount, day: aclDay(l.date), ref: `${l.ref} ${l.desc}`.trim(), kind: l.kind }));
    const items = this.bankItems(), m = bankMatch(ACL_B, lines, items, undefined, this.windows, this.links);
    const pairs = m.matched as [string, string][], takenI = new Set(pairs.map(([, e]) => e));
    const restL = lines.filter((l) => (m.unmatched as string[]).includes(l.id)), restI = items.filter((i) => !takenI.has(i.id));
    const groups = bankGroups(ACL_B, restL, restI, this.windows), inGroup = new Set(groups.flatMap((g) => g.lines));
    return { pairs, groups, unmatched: (m.unmatched as string[]).filter((id) => !inGroup.has(id)) };
  }
  /** Confirms a match of one line to one entry; remember saves the two references as a link for later months. */
  confirmMatch(lineId: string, entryId: string, remember = false): Result {
    return this.matchGroup([lineId], [entryId], remember);
  }
  /** Matches one line to several entries, or several lines to one entry, only when the amounts add up exactly. */
  matchGroup(lineIds: readonly string[], entryIds: readonly string[], remember = false): Result {
    const ls = lineIds.map((id) => this.bank.find((x) => x.id === id)), items = this.bankItems(), es = entryIds.map((id) => items.find((i) => i.id === id));
    if (!ls.length || !es.length || (ls.length > 1 && es.length > 1) || ls.some((l) => !l || !this.lineOpen(l)) || es.some((e) => !e) || new Set(lineIds).size !== lineIds.length || new Set(entryIds).size !== entryIds.length) return aclNo("acl_why_state");
    const lt = ls.reduce((s, l) => s + l!.amount, 0), et = es.reduce((s, e) => s + e!.amount, 0);
    if (lt !== et) return aclNo("acl_why_not_add_up");
    for (const l of ls) l!.matched = [...entryIds];
    if (remember && ls.length === 1 && es.length === 1 && ls[0]!.ref && es[0]!.ref && !this.links.some((k) => k.bank === ls[0]!.ref && k.book === es[0]!.ref)) this.links.push({ bank: ls[0]!.ref, book: es[0]!.ref });
    this.step("acl_t_matched", { amount: lt }, true, entryIds[0] ?? null);
    return aclYes(lineIds[0]!);
  }
  /** Takes a match back while its month is not yet reconciled and approved. */
  unmatch(lineId: string): Result {
    const l = this.bank.find((x) => x.id === lineId);
    if (!l || !l.matched.length || this.recs.some((r) => r.approvedBy && r.lines.includes(lineId)) || l.matched.some((e) => this.entries.find((x) => x.id === e)?.kind === "bank" || this.entries.find((x) => x.id === e)?.kind === "returned")) return aclNo("acl_why_state");
    l.matched = [];
    this.step("acl_t_unmatched", { amount: l.amount }, true, null);
    return aclYes(lineId);
  }
  /** A bank line with nothing in the books (a fee, interest, a deposit): recorded from the line itself, then matched. It waits for a
   *  second person unless the owner lets lines from the bank post at once. */
  recordFromBank(lineId: string, o: { account: string; by: string; party?: string }): Result {
    const l = this.bank.find((x) => x.id === lineId);
    if (!l || !this.lineOpen(l)) return aclNo("acl_why_state");
    if (!this.isAccount(o.account) || o.account === "1020") return aclNo("acl_why_account");
    const n = Math.abs(l.amount), lines: Line[] = l.amount > 0 ? [["1020", n, 0], [o.account, 0, n]] : [[o.account, n, 0], ["1020", 0, n]];
    const party = (o.party ?? "").trim(), bad = this.partyProblem(lines, [], party) ?? (mayPost(l.date, this.lock) ? null : "acl_why_locked");
    if (bad) return this.fail("acl_t_from_bank", bad);
    if (!this.recordDirect) {
      const id = this.id("p");
      this.pending.push({ id, kind: "manual_journal", date: l.date, lines, ref: l.ref || l.desc, by: o.by, bankLine: l.id, src: "bank", ...(party ? { party } : {}) });
      this.step("acl_t_from_bank_waits", { amount: l.amount }, true, null);
      return aclYes(id);
    }
    const r = this.post("bank", l.date, l.ref || l.desc, lines, o.by, null, null, party);
    if (r.ok) l.matched = [r.id!];
    this.step(r.ok ? "acl_t_from_bank" : "acl_t_refused", { amount: l.amount, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** Receipts a returned cheque on this line can belong to: money paid into the bank from a customer, not already returned. */
  returnable(lineId: string): Posted[] {
    const l = this.bank.find((x) => x.id === lineId);
    if (!l || l.amount >= 0) return [];
    // The same amount, or a cheque line that also carries the bank's fee.
    return this.entries.filter((e) => e.party && !e.returned && !e.reversedBy && this.bankMove(e) > 0 && (this.bankMove(e) === -l.amount || (l.kind === "cheque" && this.bankMove(e) < -l.amount)) && e.lines.some(([a, , c]) => (a === "1100" || a === "2510") && c > 0));
  }
  /** A cheque that came back unpaid: puts the amount back on the customer, records the bank's fee on the same line if any, and
   *  marks the receipt returned so it is chased again. Waits for a second person unless the owner lets bank lines post at once. */
  returnedCheque(lineId: string, o: { receipt: string; by: string }): Result {
    const l = this.bank.find((x) => x.id === lineId), e = this.returnable(lineId).find((x) => x.id === o.receipt);
    if (!l || !this.lineOpen(l) || !e) return aclNo("acl_why_state");
    const back = this.bankMove(e), fee = -l.amount - back;
    const lines: Line[] = [["1100", back, 0], ...(fee ? [["6110", fee, 0] as Line] : []), ["1020", 0, -l.amount]], lp = [e.party];
    if (!mayPost(l.date, this.lock)) return this.fail("acl_t_returned", "acl_why_locked");
    if (!this.recordDirect) {
      const id = this.id("p");
      this.pending.push({ id, kind: "manual_journal", date: l.date, lines, ref: e.ref || l.ref, by: o.by, bankLine: l.id, src: "returned", returnOf: e.id, party: e.party, lp });
      this.step("acl_t_returned_waits", { amount: back, who: e.party }, true, null);
      return aclYes(id);
    }
    const r = this.post("returned", l.date, e.ref || l.ref, lines, o.by, null, null, e.party, "", lp);
    if (r.ok) { l.matched = [r.id!]; e.returned = l.id; }
    this.step(r.ok ? "acl_t_returned" : "acl_t_refused", { amount: back, who: e.party, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }

  // ---- bank reconciliation: from the statement's own balances, prepared by one person, approved by another -------------------
  /** The last approved reconciliation. */
  lastRec(): Rec | null { return [...this.recs].filter((r) => r.approvedBy).sort((a, b) => a.to.localeCompare(b.to)).pop() ?? null; }
  /** The day after a date. */
  static nextDay(d: string): string { return new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10); }
  /** Where the next reconciliation starts: the day after the last approved one, at its closing balance. */
  nextRec(): { from: string; opening: number } | null { const r = this.lastRec(); return r ? { from: LiveBooks.nextDay(r.to), opening: r.closing } : null; }
  /** The bank reconciliation for one statement period, worked out from the statement's own opening and closing balances. */
  recFigures(o: { from: string; to: string; opening: number; closing: number }) {
    const prev = this.lastRec(), start = this.recs[0]?.from ?? o.from;
    const why = !aclDateOk(o.from) || !aclDateOk(o.to) || o.to < o.from ? "acl_why_date" : !aclWhole(o.opening) || !aclWhole(o.closing) ? "acl_why_amount"
      : prev && o.from !== LiveBooks.nextDay(prev.to) ? "acl_why_rec_from" : prev && o.opening !== prev.closing ? "acl_why_rec_opening" : null;
    const lines = this.bank.filter((l) => l.date >= o.from && l.date <= o.to).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const dateOf = (id: string): string => this.entries.find((e) => e.id === id)?.date ?? "9999-12-31";
    const clearedBy = new Set(this.bank.filter((l) => l.date <= o.to).flatMap((l) => l.matched));
    const open = this.entries.filter((e) => e.date >= start && e.date <= o.to && e.kind !== "opening" && this.bankMove(e) && !clearedBy.has(e.id))
      .sort((a, b) => a.date.localeCompare(b.date) || a.no - b.no).map((e) => ({ id: e.id, no: e.no, date: e.date, ref: e.ref, amount: this.bankMove(e) }));
    const notInBooks = lines.filter((l) => !l.matched.length || l.matched.every((id) => dateOf(id) > o.to));
    const books = this.entries.filter((e) => e.date <= o.to).reduce((s, e) => s + this.bankMove(e), 0);
    const f = reconcile(o.opening, o.closing, lines.map((l) => l.amount), books, open.map((x) => x.amount), notInBooks.map((l) => l.amount));
    return { ...f, why, lines, open, notInBooks, from: o.from, to: o.to, opening: o.opening, closing: o.closing };
  }
  /** Saves this period's reconciliation for a second person's approval: only when the lines add up and nothing is unexplained. */
  prepareRec(o: { from: string; to: string; opening: number; closing: number; by: string }): Result {
    const f = this.recFigures(o);
    const why = f.why ?? (this.recs.some((r) => !r.approvedBy) ? "acl_why_waiting_already" : !f.lines_agree ? "acl_why_rec_lines" : f.difference ? "acl_why_rec_difference" : null);
    if (why) return this.fail("acl_t_rec", why);
    const id = this.id("r");
    this.recs.push({ id, from: o.from, to: o.to, opening: o.opening, closing: o.closing, lines: f.lines.map((l) => l.id), by: o.by, approvedBy: null });
    this.step("acl_t_rec", { date: o.to }, true, null);
    return aclYes(id);
  }
  approveRec(id: string, who: string): Result {
    const r = this.recs.find((x) => x.id === id);
    if (!r || r.approvedBy) return aclNo("acl_why_state");
    if (!twoPerson(ACL_B, "bank_reconciliation", r.by, who).ok) return this.fail("acl_t_rec_approved", "acl_why_own");
    const f = this.recFigures(r);
    if (!f.agrees) return this.fail("acl_t_rec_approved", "acl_why_rec_changed");
    r.approvedBy = who;
    this.step("acl_t_rec_approved", { date: r.to }, true, null);
    return aclYes(id);
  }
  rejectRec(id: string, who: string): Result {
    const r = this.recs.find((x) => x.id === id);
    if (!r || r.approvedBy || r.by === who) return aclNo("acl_why_own");
    this.recs = this.recs.filter((x) => x.id !== id);
    this.step("acl_t_rec_rejected", { date: r.to }, true, null);
    return aclYes(id);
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
  /** Trial balance of every account as entered (own accounts kept apart), optionally only some entries. */
  rawTb(upTo?: string, keep: (e: Posted) => boolean = () => true): Record<string, number> {
    return trialBalance(this.chart(), this.entries.filter((e) => (!upTo || e.date <= upTo) && keep(e)));
  }
  /** The extended trial balance: each account before the period-end adjustments, the adjustments, and the final balance. */
  etb(upTo?: string): { code: string; before: number; adjust: number; final: number }[] {
    const adj = (e: Posted): boolean => e.kind.startsWith("adj_") && e.kind !== "adj_year_end";
    const before = this.rawTb(upTo, (e) => !adj(e) && e.kind !== "adj_year_end"), after = this.rawTb(upTo, adj);
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().map((code) => ({ code, before: before[code] ?? 0, adjust: after[code] ?? 0, final: (before[code] ?? 0) + (after[code] ?? 0) })).filter((r) => r.before || r.adjust);
  }
  /** Opening balances are where a period starts, never a movement inside it. */
  private before = (e: Posted, from: string): boolean => e.date < from || (e.kind === "opening" && e.date <= from);
  private between = (from: string, to: string) => this.entries.filter((e) => !this.before(e, from) && e.date <= to && e.kind !== "adj_year_end");
  /** The statement of cash flows for a period: cash from operating, investing and financing activities. */
  cashFlowFor(from: string, to: string) {
    const ch = this.chart(), opening = this.entries.filter((e) => this.before(e, from)).reduce((s, e) => s + e.lines.reduce((x, [a, d, c]) => ch[a]?.group === "cash" ? x + d - c : x, 0), 0);
    const f = cashFlow(ACL_B, ch, this.between(from, to));
    return { ...f, opening, closing: opening + f.net };
  }
  /** The statement of changes in equity for a period: opening, profit, money put in, drawings and closing. */
  equityFor(from: string, to: string) {
    const es = this.between(from, to), sum = (acc: string, sign: 1 | -1) => es.reduce((s, e) => s + e.lines.reduce((x, [a, d, c]) => a === acc ? x + sign * (c - d) : x, 0), 0);
    const opening = statements(this.chart(), this.rawTb(undefined, (e) => this.before(e, from))).equity_with_profit;
    const profit = statements(this.chart(), trialBalance(this.chart(), es)).profit, put_in = sum("3000", 1), drawn = sum("3050", -1);
    return { opening, profit, put_in, drawn, closing: opening + profit + put_in - drawn };
  }
  /** One account's movements with the running balance. */
  ledger(code: string): { id: string; date: string; ref: string; kind: string; amount: number; balance: number }[] {
    const t = this.typeOf(code), debitSide = t === "asset" || t === "expense"; let run = 0;
    return this.entries.filter((e) => e.lines.some(([a]) => a === code)).sort((x, y) => x.date.localeCompare(y.date) || x.no - y.no).map((e) => {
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
      bank_unmatched: this.bank.filter((l) => !l.matched.length).length, suspense: this.balance("1900"),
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
  L.sale({ date: "2026-11-05", net: 300000, taxBp, way: "credit", ref: "LOINV-1001", by: staff, customer: "Sample customer", due: "2026-11-20" });
  L.received({ date: "2026-11-12", amount: 100000, way: "mobile", ref: "LOINV-1001", by: staff, customer: "Sample customer" });
  L.buyAsset({ date: "2026-11-02", name: "Laptop", cost: 240000, residual: 0, years: 3, method: "straight_line", rateBp: 0, way: "bank", by: owner });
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
