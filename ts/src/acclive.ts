/** LynkAcc's working books (owner rule 2026-12-02: every service takes in real data, processes it by its rules and delivers real
 *  results). One business's books as they are kept in the browser and on devices: every number on a LynkAcc screen comes from the
 *  entries made here, never from typed figures. Each action checks its input, applies the rules of catalog/books.v1.json through
 *  books.ts, posts a balanced journal on the chart of contract/chart-of-accounts.v18.json and writes a line in the trail (what came
 *  in, which rule acted, what was posted). The cloud service services/accounting.py applies the same rules to the same events.
 *  Rules kept: money is aclWhole minor units; a journal must balance and name real accounts; nothing posts on or before the lock
 *  date; the person who enters a bill, claim, journal or lock date never approves it and the approver's role must be allowed for
 *  the amount; a card or mobile payment waits in electronic payments clearing until the provider confirms; bank matches are
 *  suggestions a person confirms; nothing is deleted, a reversal is a new entry. */
import { BOOKS, CHART } from "./books.generated.js";
import { approvers, bankGroups, bankMatch, billDuplicate, cashFlow, dueAfter, expectedLoss, isDuplicateLine, matchLines, reconcile, depMonths, depreciationTo, addMonths, mayPost, reversalDate, statements, trialBalance, twoPerson, yearEndLines } from "./books.js";
import type { Account, AssetAnchor, BooksRegister, Line, RefLink } from "./books.js";
import { GlCore, convert, fxLines, glDayOk, glDecimals, isCurrency, mayMove, GL_RATE_SOURCES } from "./glcore.js";
import type { GlState, Rate } from "./glcore.js";
import { GL } from "./gl.generated.js";
const GL_ESCALATE = GL.approval_matrix.escalate_days;
/** The accounts a currency revaluation reaches, with their own sub-accounts (catalog/gl.v1.json currency.revaluation). */
/** An amount in another currency's minor units, written with that currency's own decimals, exactly (for a working line). */
const aclFx = (n: number, code: string): string => { const d = glDecimals(code) ?? 2, per = 10 ** d, w = Math.trunc(Math.abs(n) / per), f = Math.abs(n) % per; return `${n < 0 ? "-" : ""}${code} ${w}${d ? `.${String(f).padStart(d, "0")}` : ""}`; };
const GL_REVAL = GL.currency.revaluation as unknown as { accounts: readonly string[]; gain: string; loss: string };
import { GlReports } from "./glreport.js";
import { GlBank, GL_BANK_PARENT, GL_DIFFERENCE_ACCOUNT, GL_REOPEN_ROLES, GL_TOLERANCE_MAX } from "./glbank.js";
import { GlControl, monthOf, shareOut, driverShares, spread, splitLines, addMonth, dayIn } from "./glclose.js";

const ACL_B = BOOKS as unknown as BooksRegister;
/** The ways an asset may lose value (catalog/books.v1.json assets.methods). */
export const ACC_ASSET_METHODS: readonly string[] = (BOOKS as unknown as { assets: { methods: string[] } }).assets.methods;
export type Way = "cash" | "bank" | "mobile" | "card" | "credit" | "cheque";
/** Where money of each way lands (the chart's codes; card waits in clearing until the provider confirms). */
export const ACC_WAY_ACCOUNT: Record<Way, string> = { cash: "1000", bank: "1020", mobile: "1030", card: "1010", credit: "1100", cheque: "1040" };
/** A cheque of the business: written by one person, signed by another, and only then in the books. A number is used once, also when it is stopped. */
export interface Cheque { id: string; acct: string; no: number; payee: string; date: string; amount: number; words: string; what: string; bills: string[]; account: string; by: string; at: string; state: "to_sign" | "signed" | "stopped"; signedBy: string | null; entry: string | null; why: string }
/** Cash and cheques taken to the bank together: one line on the statement, one entry in the books. */
export interface Deposit { entry: string; acct: string; cash: number; cheques: string[]; by: string }
/** Where a bank's own cheque paper wants each word, in millimetres from its left and upper edge. */
export type ChequeSpots = Record<"date" | "payee" | "words" | "amount", [number, number]>;
export const ACC_CHEQUE_SPOTS: ChequeSpots = { date: [140, 12], payee: [25, 28], words: [25, 38], amount: [145, 38] };
export interface Helper { name: string; handle: string; from: string; until: string; state: "asked" | "on" | "ended"; by: string }
export const ACC_PAY_WAYS: readonly Way[] = ["cash", "bank", "mobile", "card"];
export interface Person { id: string; role: string }
/** An invoice's own number, date and due date on a customer or supplier line (an opening balance names each old invoice). */
export interface InvInfo { no: string; date: string; due: string }
/** What a receipt, payment or credit note settled: each open item (entry id # line) and how much of it. */
export interface Alloc { item: string; amount: number }
/** How an asset's cost, loss of value so far and impairment moved in one entry (the register's history, read by the movement schedule). */
export interface AssetMove { id: string; cost?: number; dep?: number; imp?: number }
export interface Posted { id: string; no: number; date: string; kind: string; ref: string; lines: Line[]; by: string; approvedBy: string | null; reverses: string | null; reversedBy: string | null; party: string; due: string; lp?: string[]; returned?: string; inv?: (InvInfo | null)[]; alloc?: Alloc[]; am?: AssetMove[];
  /** Enterprise details (catalog/gl.v1.json): ledgers reached (all when absent), the transaction currency with its rate and each line's
   *  transaction amounts, the document date, the source and its idempotency key, each line's dimensions, the lifecycle state, and for
   *  a reversal or correction its reason and authority. */
  ledgers?: string[]; cur?: { code: string; rate: Rate; tx: [number, number][] }; docDate?: string; src?: string; key?: string; dims?: Record<string, string>[];
  state?: GlState; reason?: string; authority?: string; corrects?: string; hist?: { state: GlState; by: string; at: string }[];
  /** Where a posting meant for a closed month landed: the day it was meant for, and for an approved correction the month it belongs to. */
  movedFrom?: string; priorPeriod?: string;
  /** A currency revaluation: the currency and the month-end rate it was worked out at (catalog/gl.v1.json currency.revaluation). */
  reval?: { code: string; rate: Rate };
  /** Moves an amount of an earlier entry to another account; the earlier entry itself never changes. */ recode?: Recode }
/** An amount of one entry that belongs on another account. */
export interface Recode { of: string; from: string; to: string; amount: number }
/** What a posting carries beyond its lines (catalog/gl.v1.json). */
export interface PostEnv { ledgers?: string[]; cur?: { code: string; rate: Rate; tx: [number, number][] }; docDate?: string; src?: string; key?: string; dims?: Record<string, string>[]; reason?: string; authority?: string; corrects?: string; hist?: { state: GlState; by: string; at: string }[] }
/** A journal written but not yet posted: draft, then submitted (waiting in pending), approved and posted. */
export interface Draft { id: string; state: GlState; date: string; lines: Line[]; ref: string; by: string; parties: string[]; env: PostEnv; pending: string | null; entry: string | null; hist: { state: GlState; by: string; at: string }[] }
export interface Pending { id: string; kind: "manual_journal" | "reversal" | "lock_date_change" | "opening_balance" | "correction" | "write_off" | "asset_in" | "asset_review" | "impairment" | "asset_reval"; date: string; lines: Line[]; ref: string; by: string; lock?: string; adj?: Adj; party?: string; asset?: string; lp?: string[]; bankLine?: string; src?: "bank" | "returned" | "settle" | "recode" | "join"; returnOf?: string; alsoMatch?: string[]; evidence?: boolean;
  inv?: (InvInfo | null)[]; am?: AssetMove[]; assetsIn?: Asset[]; review?: { years: number; residual: number; reason: string; method?: string; rateBp?: number }; revalue?: { fair: number; surplus: number; loss: number; basis: string; note: string }; env?: PostEnv; draft?: string; correction?: Line[]; risk?: string; since?: string; steps?: { role: string; by: string; at: string }[]; up?: Record<string, string>; upto?: string; working?: { key: string; vars: Record<string, string | number> }[]; gain?: number; reval?: { code: string; rate: Rate }; recode?: Recode; /** The account this journal empties and then closes. */ joins?: string }
/** Period-end adjustments of the accounting cycle (ACCA): each is prepared by one person and posted only when another approves. */
export const ACC_ADJ = ["accrual", "prepayment", "accrued_income", "deferred_income", "provision", "allowance", "bad_debt", "closing_stock", "depreciation", "year_end"] as const;
export type Adj = typeof ACC_ADJ[number];
/** An asset in the register: its own ID (unique), what and where it is, when it was bought and when it was ready for use, its cost,
 *  its loss of value so far and impairment so far, and its schedule (anchor: from when, on what carrying amount, over how many
 *  months; done is what has been charged since the anchor). Every depreciation, impairment and disposal is posted from here. */
export interface Asset { id: string; code: string; name: string; category: string; supplier: string; invoice: string; location: string; condition: string; notes: string;
  cost: number; residual: number; years: number; method: string; rateBp: number; date: string; useFrom: string; so_far: number; imp: number; disposed: boolean; disposedOn?: string;
  anchor: AssetAnchor & { done: number }; depTo: string; tests: { date: string; carrying: number; recoverable: number; basis: string; note: string; loss: number; by: string }[]; reviews: { date: string; years: number; residual: number; reason: string; by: string; method?: string }[];
  /** Enterprise step 6b (catalog/fixed.v1.json): the asset or group it is a component of, who looks after it, its cost centre,
   *  the surplus a revaluation keeps in equity for it, the revaluation loss charged for it so far, and its revaluations. */
  parent?: string; custodian?: string; costCentre?: string; surplus?: number; revLoss?: number; revals?: { date: string; fair: number; carrying: number; basis: string; note: string; by: string }[] }
/** An open invoice or bill: what it was, whose it is, when it falls due and what is still open on a given day. */
export interface OpenItem { item: string; party: string; no: string; date: string; due: string; amount: number; open: number; late: number; bucket: number; disputed: number }
/** A disputed invoice: the amount in dispute, the reason, who raised it and whether it is still open. */
export interface Dispute { id: string; item: string; party: string; amount: number; reason: string; note: string; by: string; at: string; state: "open" | "resolved"; outcome?: string }
/** A customer's credit risk and collection stage, with a dated note (catalog/books.v1.json receivables.collection). */
export interface Risk { level: string; stage: string; note: string; by: string; at: string }
/** A documented customer-specific adjustment to the expected credit loss (for example a restructuring). */
export interface EclAdj { party: string; amount: number; reason: string; by: string; at: string }
/** A bill line as the invoice writes it: item, purchase order number, quantity in whole thousandths, unit price in minor units. */
export interface BillLine { item: string; po: string; qty: number; price: number; account: string }
/** A supplier's bill. approved is the part approved and posted (before tax); a held part keeps its reason, who held it and when. */
export interface Bill { id: string; number: string; supplier: string; account: string; net: number; tax: number; taxBp: number; date: string; due: string; terms: number;
  state: "awaiting_approval" | "approved" | "part_approved" | "held" | "rejected" | "void" | "scheduled" | "paid"; by: string; approvedBy: string | null; entry: string | null;
  lines: BillLine[]; approved: number; paid: number; hold: { amount: number; reason: string; note: string; by: string; at: string } | null; flags: string[] }
/** A supplier record with its agreed payment terms (days). */
export interface Supplier { name: string; terms: number }
/** A purchase order line and a goods received line (from LynkStock's records, or brought in from a file). */
export interface OrderLine { number: string; supplier: string; item: string; qty: number; price: number }
export interface ReceivedLine { number: string; order: string; item: string; qty: number; date: string; entry: string | null }
/** A payment run: approved bills due by a date, prepared by one person, approved by another, paid when the bank confirms. */
export interface PayRun { id: string; dueBy: string; bills: { id: string; amount: number }[]; total: number; by: string; approvedBy: string | null; state: "prepared" | "approved" | "paid" }
export interface Claim { id: string; account: string; amount: number; date: string; what: string; state: "submitted" | "approved" | "repaid"; by: string; entry: string | null }
/** A statement line: kind is the kind of payment (its matching window), matched the book entries it is matched to (none yet: []). */
export interface BankLine { id: string; date: string; amount: number; ref: string; desc: string; kind: string; matched: string[];
  /** The bank account (a ledger account under 1020); absent means 1020. */ acct?: string; /** The statement file it came in. */ batch?: string;
  /** A line the bank itself reversed with another line: the two cancel out and need nothing in the books. */ reversedWith?: string; partial?: boolean;
  /** Left out by a person because the bank or a file wrote it twice: it is kept, and counts for nothing. */ out?: { why: string; by: string; at: string } }
/** The kinds of payment a statement line can be, each with the business's own matching window (catalog/books.v1.json bank.windows). */
export const ACC_BANK_KINDS: readonly string[] = Object.keys((BOOKS as unknown as { bank: { windows: Record<string, number> } }).bank.windows);
/** A bank reconciliation: one statement period, prepared by one person and approved by another. */
export interface Rec { id: string; from: string; to: string; opening: number; closing: number; lines: string[]; by: string; approvedBy: string | null; acct?: string }
/** Accounts that are lists of people: every movement on them names the customer or supplier it belongs to. */
export const ACC_PARTY_ACCOUNTS: readonly string[] = ["1100", "2000", "2510"];
/** Accounts the books post to by themselves (catalog of the chart): cash, clearing, bank, mobile money, tax, allowance, suspense and the people lists. */
export const ACC_KEPT_ACCOUNTS: readonly string[] = ["1000", "1010", "1020", "1030", "1100", "1105", "1400", "1900", "2000", "2100", "2510", "3000", "3050", "3100"];
export interface OwnAccount { code: string; name: string; parent: string }
/** One line of the audit trail: what happened, by whom and when (every step is kept; screens show the latest first). */
export interface Step { n: number; key: string; vars: Record<string, string | number>; ok: boolean; entry: string | null; by?: string; at?: string }
/** A supporting document on an entry: its name, its type read from its bytes and its size (the file itself is kept by LynkFiles). */
export interface Doc { name: string; type: string; size: number; by: string; at: string }
/** A piece of assigned work (a reconciliation, a month-end close): a LynkProject task (tracking kind task), done by one person and
 *  approved by another. state uses only the five user states. */
export interface Work { id: string; what: string; to: string; by: string; due: string; state: "sent" | "accepted" | "confirmed" | "failed"; step: "to_do" | "in_progress" | "task_waiting" | "task_done" | "sent_back"; approvedBy: string | null }
export interface Result { ok: boolean; why: string | null; id: string | null }

const aclNo = (why: string): Result => ({ ok: false, why, id: null });
const aclYes = (id: string): Result => ({ ok: true, why: null, id });
const aclWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);
/** A real calendar day (31 November is not one: the day must come back the same, never roll over into the next month). */
const aclDateOk = (d: string): boolean => glDayOk(d);
/** The tax inside a net amount at a rate in basis points, rounded half up to a aclWhole minor unit. */
export const taxOf = (net: number, rateBp: number): number => Math.floor((net * rateBp + 5000) / 10000);
const aclDay = (d: string): number => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
const aclMonthEnd = (d: string): string => { const [y, m] = d.split("-").map(Number); return new Date(Date.UTC(y!, m!, 0)).toISOString().slice(0, 10); };
const ACL_RECV = (BOOKS as unknown as { receivables: { ecl: { buckets: string[]; rates_bp: number[] }; collection: { stages: string[]; risks: string[] } } }).receivables;
export const ACC_RISKS: readonly string[] = ACL_RECV.collection.risks;
export const ACC_STAGES: readonly string[] = ACL_RECV.collection.stages;
export const ACC_ASSET_CONDITIONS: readonly string[] = (BOOKS as unknown as { assets: { conditions: string[] } }).assets.conditions;
export const ACC_IMPAIR_BASES: readonly string[] = (BOOKS as unknown as { assets: { impairment: { bases: string[] } } }).assets.impairment.bases;

export class LiveBooks {
  entries: Posted[] = []; pending: Pending[] = []; bills: Bill[] = []; claims: Claim[] = []; bank: BankLine[] = []; own: OwnAccount[] = []; assets: Asset[] = [];
  trail: Step[] = []; lock: string | null = null; private seq = 0;
  /** The business's own settings: matching window for each kind of payment, saved reference links, and whether lines recorded from the bank post at once. */
  windows: Record<string, number> = { ...ACL_B.bank.windows }; links: RefLink[] = []; recordDirect = false; recs: Rec[] = [];
  /** Who is acting now and the clock, so every step of the trail says who and when. */
  actor = ""; now: () => string = () => new Date().toISOString().slice(0, 16).replace("T", " ");
  docs: Record<string, Doc[]> = {}; work: Work[] = [];
  /** Accounts nobody chooses any more (their history stays), and notes people wrote on entries. */
  closedAccts: string[] = []; notes: Record<string, { by: string; at: string; text: string }[]> = {};
  disputes: Dispute[] = []; risks: Record<string, Risk> = {}; eclAdj: EclAdj[] = []; eclRatesBp: number[] = [...ACL_RECV.ecl.rates_bp];
  /** The forward-looking overlay (AR-006): a documented percentage on the matrix for what is expected ahead (an economic outlook),
   *  with its reason, source and who set it; the history is kept. Basis points, from minus 50% to plus 100%. */
  eclOverlay: { bp: number; reason: string; source: string; by: string; at: string } | null = null; eclOverlays: { bp: number; reason: string; source: string; by: string; at: string }[] = [];
  suppliers: Supplier[] = []; orders: OrderLine[] = []; goodsIn: ReceivedLine[] = []; runs: PayRun[] = []; toleranceBp = 0; standardTerms = (ACL_B as unknown as { bills: { terms: { standard_days: number } } }).bills.terms.standard_days;
  /** The enterprise settings and records of this legal entity (ts/src/glcore.ts). */
  gl = new GlCore(); drafts: Draft[] = [];
  /** Months and their close, templates, recurring journals, schedules, approval rules and documents (ts/src/glclose.ts). */
  ctl = new GlControl();
  /** The bank accounts, saved matching rules, statement files and reconciliation reopenings (enterprise step 2c). */
  banks = new GlBank();
  /** Report runs, budgets, saved views, bulk actions and imports (enterprise step 2c). */
  reps = new GlReports();
  /** The bank account being worked on: lines, matches and reconciliations below belong to it. */
  bankCode = GL_BANK_PARENT;
  constructor(readonly people: readonly Person[]) { this.gl.now = () => this.now(); this.ctl.now = () => this.now(); this.banks.now = () => this.now(); this.reps.now = () => this.now(); }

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

  /** Accounts the books themselves post to, and lists of people: never renamed, closed, joined or moved between by hand. */
  keptAccount = (code: string): boolean => ACC_KEPT_ACCOUNTS.includes(code) || ACC_PARTY_ACCOUNTS.includes(this.own.find((a) => a.code === code)?.parent ?? "") || this.banks.all().includes(code);
  /** An own account gets another name; a chart account keeps the name everybody knows. */
  renameAccount(code: string, name: string): Result {
    const a = this.own.find((x) => x.code === code), clean = name.trim(); if (!a) return aclNo("ad_why_chart_name"); if (!clean) return aclNo("acl_why_name");
    if (this.own.some((x) => x !== a && x.parent === a.parent && x.name.toLowerCase() === clean.toLowerCase())) return aclNo("acl_why_duplicate");
    const was = a.name; a.name = clean; this.step("ad_t_renamed", { was, name: clean }, true, null); return aclYes(code);
  }
  /** Closed for new work: it is offered nowhere any more, and every report still shows what was on it. */
  closeAccount(code: string): Result {
    if (!this.isAccount(code) || this.closedAccts.includes(code)) return aclNo("acl_why_state"); if (this.keptAccount(code)) return aclNo("ad_why_kept"); if (this.balance(code)) return aclNo("ad_why_balance");
    if (this.pending.some((p) => p.lines.some(([a]) => a === code))) return aclNo("ad_why_waiting"); this.closedAccts.push(code); this.step("ad_t_closed", { ref: code }, true, null); return aclYes(code);
  }
  openAccount(code: string): Result { if (!this.closedAccts.includes(code)) return aclNo("acl_why_state"); this.closedAccts = this.closedAccts.filter((x) => x !== code); this.step("ad_t_opened", { ref: code }, true, null); return aclYes(code); }
  /** Joins one account into another of the same kind: its balance moves with one journal a second person approves, then it closes.
   *  Nothing in the past is written again. */
  joinAccounts(from: string, into: string, o: { date: string; by: string }): Result {
    const ch = this.chart(), a = ch[from], b = ch[into]; if (!a || !b || from === into || this.closedAccts.includes(from) || this.closedAccts.includes(into)) return aclNo("acl_why_account");
    if (this.keptAccount(from) || this.keptAccount(into)) return aclNo("ad_why_kept"); if (a.type !== b.type) return aclNo("ad_why_type"); if (!this.own.some((x) => x.code === from) && !this.plain(from)) return aclNo("ad_why_kept"); if (this.pending.some((p) => p.lines.some(([x]) => x === from))) return aclNo("ad_why_waiting");
    const n = this.entries.reduce((s, e) => s + e.lines.filter(([x]) => x === from).reduce((q, [, d, c]) => q + d - c, 0), 0); if (!n) return this.closeAccount(from);
    const r = this.prepareJournal({ date: o.date, lines: n > 0 ? [[into, n, 0], [from, 0, n]] : [[from, -n, 0], [into, 0, -n]], ref: `${from} → ${into}`, by: o.by }); if (r.ok) { const p = this.pending.find((x) => x.id === r.id)!; p.src = "join"; p.joins = from; } return r;
  }

  // ---- everyday work on entries ------------------------------------------------------------------------------------------
  /** The business's own places for money: cash, mobile money and each bank account in the books' currency. */
  moneyPlaces(): string[] { return [...new Set(["1000", "1030", ...this.banks.codes().filter((c) => this.bankCurrency(c) === this.gl.entity.currency)])].filter((c) => !this.closedAccts.includes(c)); }
  /** Money moved between two of its own places: never income and never a cost. */
  moveMoney(o: { date: string; from: string; to: string; amount: number; ref: string; by: string }): Result {
    const P = this.moneyPlaces(), bad = this.amountProblem(o.amount) ?? (o.from === o.to ? "ad_why_same_place" : !P.includes(o.from) || !(P.includes(o.to) || this.banks.cards().some((x) => x.code === o.to)) ? "acl_why_account" : null); if (bad) return this.fail("ad_t_moved", bad);
    const r = this.post("move", o.date, o.ref.trim(), [[o.to, o.amount, 0], [o.from, 0, o.amount]], o.by); this.step(r.ok ? "ad_t_moved" : "acl_t_refused", { amount: o.amount, why: r.why ?? "" }, r.ok, r.id); return r;
  }
  // ---- cheques, deposits, cards and what is usual for a supplier -----------------------------------------------------------
  cheques: Cheque[] = []; deposits: Deposit[] = []; spots: Record<string, ChequeSpots> = {}; usual: Record<string, { account: string; taxBp: number }> = {}; helpers: Helper[] = [];
  private stands = (entry: string | null): boolean => this.entries.some((e) => e.id === entry && !e.reversedBy);
  private chequeOf = (e: Posted): number => e.lines.reduce((s, [a, d, c]) => (a === "1040" ? s + d - c : s), 0);
  /** Customers' cheques that are still in the drawer: received, not in a deposit, not given back. */
  chequesHeld(): { entry: string; party: string; ref: string; date: string; amount: number }[] {
    const gone = new Set(this.deposits.filter((d) => this.stands(d.entry)).flatMap((d) => d.cheques)); return this.entries.filter((e) => e.kind === "receipt" && !e.reversedBy && !gone.has(e.id) && this.chequeOf(e) > 0).map((e) => ({ entry: e.id, party: e.party, ref: e.ref, date: e.date, amount: this.chequeOf(e) }));
  }
  /** Cash and cheques taken to the bank together. */
  makeDeposit(o: { date: string; acct: string; cash: number; cheques: readonly string[]; ref: string; by: string }): Result {
    const held = this.chequesHeld(), L = o.cheques.map((id) => held.find((h) => h.entry === id)), sum = L.reduce((s, x) => s + (x?.amount ?? 0), 0), bad = !this.banks.codes().includes(o.acct) || this.bankCurrency(o.acct) !== this.gl.entity.currency ? "acl_why_account" : !aclWhole(o.cash) || o.cash < 0 || L.some((x) => !x) || new Set(o.cheques).size !== L.length ? "acl_why_state" : o.cash + sum <= 0 ? "cq_why_empty" : null;
    if (bad) return this.fail("cq_t_deposit", bad); const last = L.reduce((d, x) => (x!.date > d ? x!.date : d), ""); if (o.date < last) return this.fail("cq_t_deposit", "cq_why_before");
    const r = this.post("deposit", o.date, o.ref.trim(), [[o.acct, o.cash + sum, 0], ...(o.cash ? [["1000", 0, o.cash] as Line] : []), ...L.map((x) => ["1040", 0, x!.amount] as Line)], o.by); if (r.ok) this.deposits.push({ entry: r.id!, acct: o.acct, cash: o.cash, cheques: [...o.cheques], by: o.by });
    this.step(r.ok ? "cq_t_deposit" : "acl_t_refused", { amount: o.cash + sum, why: r.why ?? "" }, r.ok, r.id); return r;
  }
  nextCheque(acct: string): number { return this.cheques.filter((c) => c.acct === acct).reduce((n, c) => Math.max(n, c.no + 1), 1); }
  /** Writes a cheque. Nothing is in the books until somebody else signs it. For a supplier it pays what is owed, for anybody else a cost. */
  writeCheque(o: { acct: string; no: number; payee: string; date: string; amount: number; words: string; what: string; bills?: readonly string[]; account?: string; by: string }): Result {
    const payee = o.payee.trim(), owed = this.owedTo(payee), waits = this.cheques.filter((c) => c.state === "to_sign" && c.payee === payee && !c.account).reduce((s, c) => s + c.amount, 0), account = o.account ?? "";
    const bad = !this.banks.codes().includes(o.acct) || this.bankCurrency(o.acct) !== this.gl.entity.currency ? "acl_why_account" : !payee ? "cq_why_payee" : !aclDateOk(o.date) ? "acl_why_date" : this.amountProblem(o.amount) ?? (!o.words.trim() ? "cq_why_words" : !aclWhole(o.no) || o.no < 1 ? "cq_why_no" : this.cheques.some((c) => c.acct === o.acct && c.no === o.no) ? "cq_why_no_used" : account ? (this.typeOf(account) === "expense" && !this.closedAccts.includes(account) ? null : "acl_why_account") : o.amount > owed - waits ? "cq_why_not_owed" : null);
    if (bad) return this.fail("cq_t_cheque", bad); const id = this.id("q"); this.cheques.push({ id, acct: o.acct, no: o.no, payee, date: o.date, amount: o.amount, words: o.words.trim(), what: o.what.trim(), bills: [...(o.bills ?? [])], account, by: o.by, at: this.now(), state: "to_sign", signedBy: null, entry: null, why: "" });
    this.step("cq_t_cheque", { ref: o.no, amount: o.amount }, true, null); return aclYes(id);
  }
  /** Signed by an owner or a manager who did not write it: now it is paid out in the books. */
  signCheque(id: string, who: string): Result {
    const c = this.cheques.find((x) => x.id === id); if (!c || c.state !== "to_sign") return aclNo("acl_why_state"); if (who === c.by) return this.fail("cq_t_signed", "acl_why_own"); if (!["owner", "manager"].includes(this.role(who))) return this.fail("cq_t_signed", "acl_why_role"); if (!c.account && c.amount > this.owedTo(c.payee)) return this.fail("cq_t_signed", "cq_why_not_owed");
    const r = this.post("cheque", c.date, `${c.no}${c.what ? ` · ${c.what}` : ""}`, [[c.account || "2000", c.amount, 0], [c.acct, 0, c.amount]], c.by, who, null, c.payee, "", [], c.account ? {} : { alloc: this.allocate("2000", c.payee, c.amount, c.bills, c.date) });
    if (r.ok) { c.state = "signed"; c.signedBy = who; c.entry = r.id; if (!c.account) this.billsPaid(c, 1); } this.step(r.ok ? "cq_t_signed" : "acl_t_refused", { ref: c.no, amount: c.amount, why: r.why ?? "" }, r.ok, r.id); return r;
  }
  /** The bills a cheque settles, the oldest first; taken back when the cheque is stopped. */
  private billsPaid(c: Cheque, sign: 1 | -1): void {
    let left = c.amount; const mine = this.bills.filter((b) => b.supplier.toLowerCase() === c.payee.toLowerCase() && ["approved", "part_approved", "scheduled", "paid"].includes(b.state)), order = [...mine.filter((b) => c.bills.includes(b.number)), ...mine.filter((b) => !c.bills.includes(b.number)).sort((a, b) => a.due.localeCompare(b.due))];
    for (const b of order) { const n = Math.min(left, sign > 0 ? this.billOwed(b) : b.paid); if (n <= 0) continue; b.paid += sign * n; left -= n; if (b.state !== "part_approved") b.state = this.billOwed(b) <= 0 ? "paid" : "approved"; if (left <= 0) break; }
  }
  /** The cheque's line on the statement, once it is matched. */
  cleared = (c: Cheque): string => (c.entry ? this.bank.find((l) => l.matched.includes(c.entry!))?.date ?? "" : "");
  /** Stops a cheque: its number stays used, and what it paid is owed again. The bank has to be told by the business itself. */
  stopCheque(id: string, o: { date: string; why: string; by: string }): Result {
    const c = this.cheques.find((x) => x.id === id); if (!c || c.state === "stopped") return aclNo("acl_why_state"); if (!o.why.trim()) return aclNo("gl_why_reason"); if (this.cleared(c)) return this.fail("cq_t_stopped", "cq_why_cleared"); if (c.state === "signed" && !["owner", "manager"].includes(this.role(o.by))) return this.fail("cq_t_stopped", "acl_why_role");
    if (c.entry) { const e = this.entries.find((x) => x.id === c.entry)!, r = this.post("cheque_stopped", o.date, e.ref, e.lines.map(([a, d, k]) => [a, k, d] as Line), o.by, null, e.id, e.party); if (!r.ok) return this.fail("cq_t_stopped", r.why!); e.reversedBy = r.id; e.state = "reversed"; if (!c.account) this.billsPaid(c, -1); }
    c.state = "stopped"; c.why = o.why.trim(); this.step("cq_t_stopped", { ref: c.no, amount: c.amount }, true, c.entry); return aclYes(id);
  }
  /** A credit card of the business: an account of its own under what is owed, with its statement like a bank account. */
  addCard(o: { name: string; issuer: string; limit: number | null; plus: boolean; by: string }): Result {
    if (!o.name.trim() || !o.issuer.trim()) return aclNo("cq_why_card"); if (o.limit !== null && (!aclWhole(o.limit) || o.limit <= 0)) return aclNo("acl_why_amount"); if (/\d{6,}/.test(o.name.replace(/[\s-]/g, ""))) return aclNo("cq_why_card_no");
    const a = this.addAccount(o.name, "2440"); if (!a.ok) return a; const cur = this.gl.entity.currency, r = this.banks.describe({ code: a.id!, name: o.name, bank: o.issuer, currency: cur, by: o.by, currencies: [cur] }); if (!r.ok) { this.own = this.own.filter((x) => x.code !== a.id); return aclNo(r.why!); }
    this.banks.accounts.find((x) => x.code === a.id)!.card = { limit: o.limit, plus: o.plus }; this.step("cq_t_card", { name: o.name.trim() }, true, null); return aclYes(a.id!);
  }
  /** A card statement that writes spending with a plus is turned, so that money out is always minus here. */
  private turned<T extends { amount: number | null }>(rows: readonly T[]): T[] { return this.banks.account(this.bankCode, "").card?.plus ? rows.map((r) => ({ ...r, amount: r.amount === null ? null : -r.amount })) : [...rows]; }
  /** The account and tax a supplier's bills usually have: what the person set, else those of the last approved bill. */
  usualFor(supplier: string): { account: string; taxBp: number; set: boolean } | null {
    const n = supplier.trim().toLowerCase(), k = Object.keys(this.usual).find((x) => x.toLowerCase() === n); if (!n) return null; if (k) return { ...this.usual[k]!, set: true };
    const b = this.bills.filter((x) => x.supplier.toLowerCase() === n && ["approved", "part_approved", "scheduled", "paid"].includes(x.state)).sort((a, z) => (a.date < z.date ? 1 : -1))[0]; return b && !this.closedAccts.includes(b.account) ? { account: b.account, taxBp: b.taxBp, set: false } : null;
  }
  setUsual(supplier: string, u: { account: string; taxBp: number } | null): Result { const n = supplier.trim(); if (!n) return aclNo("acl_why_supplier"); if (!u) { delete this.usual[n]; return aclYes(n); } if (!["expense", "asset"].includes(this.typeOf(u.account)) || this.closedAccts.includes(u.account)) return aclNo("acl_why_account"); if (!aclWhole(u.taxBp) || u.taxBp < 0 || u.taxBp > 10000) return aclNo("acl_why_amount"); this.usual[n] = { ...u }; this.step("cq_t_usual", { name: n }, true, null); return aclYes(n); }
  /** How much of an entry still stands on an account, after what was moved off it or is waiting to be. Costs are plus, income minus. */
  standsOn(entryId: string, code: string): number {
    const e = this.entries.find((x) => x.id === entryId); if (!e || e.reversedBy) return 0; let n = e.lines.filter(([a]) => a === code).reduce((s, [, d, c]) => s + d - c, 0);
    for (const m of [...this.entries.filter((x) => !x.reversedBy && !x.reverses).map((x) => x.recode), ...this.pending.map((x) => x.recode)]) if (m?.of === entryId) { if (m.from === code) n -= m.amount; if (m.to === code) n += m.amount; } return n;
  }
  /** An account of income or cost: what may be sorted again by hand. Stock, assets, debts and money have their own pages. */
  plain = (code: string): boolean => ["income", "expense"].includes(this.chart()[code]?.type ?? "") && !this.keptAccount(code);
  /** Moves what chosen entries put on one account to another: one journal for each, all waiting for a second person. An entry stays as it
   *  was written; its own labels (department, project) go along. Dry gives the same answer and writes nothing. */
  recodeMany(ids: readonly string[], from: string, to: string, o: { reason: string; by: string; today: string; dry?: boolean }): { ok: boolean; why: string | null; made: string[]; amount: number; left: { id: string; why: string }[] } {
    const no = (why: string) => ({ ok: false, why, made: [], amount: 0, left: [] }), made: string[] = [], left: { id: string; why: string }[] = []; let amount = 0;
    if (!this.isAccount(from) || !this.isAccount(to) || from === to || this.closedAccts.includes(to)) return no("acl_why_account"); if (!this.plain(from) || (!this.plain(to) && to !== "3050")) return no("ad_why_kept"); if (!o.dry && !o.reason.trim()) return no("gl_why_reason"); if (!ids.length) return no("ad_why_none");
    for (const id of ids) {
      const e = this.entries.find((x) => x.id === id), n = this.standsOn(id, from); if (!e || !n) { left.push({ id, why: "ad_why_not_on" }); continue; }
      if (o.dry) { made.push(id); amount += n; continue; }
      const date = mayPost(e.date, this.lock) ? e.date : o.today, dims = e.dims?.[e.lines.findIndex(([a]) => a === from)] ?? {}, k = Math.abs(n), bad = this.envProblem([[to, k, 0], [from, 0, k]], { dims: [dims, dims] }, date);
      const r = bad ? aclNo(bad) : this.prepareJournal({ date, lines: n > 0 ? [[to, k, 0], [from, 0, k]] : [[from, k, 0], [to, 0, k]], ref: e.ref || this.noOf(e.id), by: o.by }); if (!r.ok) { left.push({ id, why: r.why! }); continue; }
      const p = this.pending.find((x) => x.id === r.id)!; p.src = "recode"; p.recode = { of: id, from, to, amount: n }; p.env = { src: "recode", reason: o.reason.trim(), ...(Object.keys(dims).length ? { dims: [dims, dims] } : {}) }; made.push(r.id!); amount += n;
    }
    return { ok: made.length > 0, why: made.length ? null : left[0]?.why ?? "ad_why_none", made, amount, left };
  }
  /** A note on an entry, seen by everybody who sees the entry. A note is never changed; who wrote it may take it back. */
  addNote(entryId: string, text: string, by: string): Result { const clean = text.trim(); if (!this.entries.some((e) => e.id === entryId)) return aclNo("acl_why_state"); if (!clean) return aclNo("ad_why_note"); (this.notes[entryId] ??= []).push({ by, at: this.now(), text: clean.slice(0, 500) }); this.step("ad_t_note", { ref: this.noOf(entryId) }, true, entryId); return aclYes(entryId); }
  dropNote(entryId: string, i: number, by: string): Result { const L = this.notes[entryId]; if (!L?.[i]) return aclNo("acl_why_state"); if (L[i]!.by !== by) return aclNo("ad_why_own_note"); L.splice(i, 1); if (!L.length) delete this.notes[entryId]; this.step("ad_t_note_gone", { ref: this.noOf(entryId) }, true, entryId); return aclYes(entryId); }

  // ---- the core: one checked, balanced posting -------------------------------------------------------------------------------
  private role = (id: string): string => this.people.find((p) => p.id === id)?.role ?? "";
  /** Internal record keys (never shown); people see each entry's own sequential number in this business's journal. */
  private id = (p: string): string => `${p}${++this.seq}`;
  /** The journal number a person sees for an entry, or "". */
  noOf = (entryId: string | null): string => { const e = entryId ? this.entries.find((x) => x.id === entryId) : null; return e ? String(e.no) : ""; };
  /** A line in the trail from a part of LynkAcc that keeps its rules in its own file. */
  told(key: string, vars: Record<string, string | number>): void { this.step(key, vars, true, null); }
  private step(key: string, vars: Record<string, string | number>, ok: boolean, entry: string | null, by = this.actor): void { this.trail.unshift({ n: this.trail.length + 1, key, vars, ok, entry, by, at: this.now() }); if (ok) this.gl.link(key, entry ?? String(vars["ref"] ?? ""), by); }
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
  private post(kind: string, date: string, ref: string, lines: Line[], by: string, approvedBy: string | null = null, reverses: string | null = null, party = "", due = "", lp: string[] = [], extra: { inv?: (InvInfo | null)[]; alloc?: Alloc[]; am?: AssetMove[]; env?: PostEnv; reval?: { code: string; rate: Rate }; recode?: Recode } = {}): Result {
    const env = extra.env ?? {};
    const again = this.gl.posted(env.key);
    if (again) return aclYes(again);                                                       // the same source posts once (GL-006)
    if (!aclDateOk(date)) return aclNo("acl_why_date");
    const land = this.ctl.landing(date, !!approvedBy);                                    // a closed month never refuses: it moves (GL-007, GL-012)
    date = land.day;
    if (!mayPost(date, this.lock)) return aclNo("acl_why_locked");
    const bad = this.linesProblem(lines) ?? this.envProblem(lines, env, date);
    if (bad) return aclNo(bad);
    const id = this.id("e");
    const keep = lines.map((l, i) => [l, lp[i] ?? "", extra.inv?.[i] ?? null, i] as const).filter(([[, d, c]]) => d || c);
    this.entries.push({ id, no: this.entries.length + 1, date, kind, ref, lines: keep.map(([l]) => l), by, approvedBy, reverses, reversedBy: null, party, due: due || date,
      ...(keep.some(([, q]) => q) ? { lp: keep.map(([, q]) => q) } : {}), ...(keep.some(([, , v]) => v) ? { inv: keep.map(([, , v]) => v) } : {}),
      ...(extra.alloc?.length ? { alloc: extra.alloc.filter((x) => x.amount > 0) } : {}), ...(extra.am?.length ? { am: extra.am } : {}), ...(extra.reval ? { reval: extra.reval } : {}), ...(extra.recode ? { recode: extra.recode } : {}),
      ...(env.ledgers?.length ? { ledgers: [...env.ledgers] } : {}), ...(env.cur ? { cur: env.cur } : {}), ...(env.docDate ? { docDate: env.docDate } : {}), ...(env.src ? { src: env.src } : {}), ...(env.key ? { key: env.key } : {}),
      ...(env.dims?.some((d) => Object.keys(d).length) ? { dims: keep.map(([, , , i]) => env.dims?.[i] ?? {}) } : {}), state: "posted", ...(env.reason ? { reason: env.reason } : {}), ...(env.authority ? { authority: env.authority } : {}), ...(env.corrects ? { corrects: env.corrects } : {}),
      hist: [...(env.hist ?? []), { state: "posted", by: approvedBy ?? by, at: this.now() }], ...(land.movedFrom ? { movedFrom: land.movedFrom } : {}), ...(land.priorPeriod ? { priorPeriod: land.priorPeriod } : {}) });
    this.gl.remember(env.key, id);
    return aclYes(id);
  }
  /** Why a posting's enterprise details cannot go through, or null: the ledgers exist, every line's dimensions are allowed on the day,
   *  and a foreign-currency journal's functional lines are exactly its transaction amounts at its rate (rounding on its own line). */
  private envProblem(lines: readonly Line[], env: PostEnv, date: string): string | null {
    if (env.ledgers?.length && !this.gl.ledgersFor(env.ledgers)) return "gl_why_ledger";
    if (env.docDate && !glDayOk(env.docDate)) return "acl_why_date";
    for (let i = 0; i < lines.length; i++) { const b = this.gl.dimsProblem(lines[i]![0], env.dims?.[i], date); if (b) return b; }
    if (env.cur) {
      const c = env.cur;
      if (!isCurrency(c.code) || !GL_RATE_SOURCES.includes(c.rate.source) || !glDayOk(c.rate.date)) return "gl_why_rate";
      // the rounding line has no transaction amount of its own: it is worked out again from the other lines, never taken as given
      const last = c.tx.length - 1, rounding = last > 0 && c.tx[last]![0] === 0 && c.tx[last]![1] === 0 && ["4400", "6700"].includes(lines[last]?.[0] ?? "");
      const fx = fxLines((rounding ? c.tx.slice(0, last) : c.tx).map((t, i) => [lines[i]?.[0] ?? "", t[0], t[1]] as [string, number, number]), c.code, this.gl.entity.currency, c.rate);
      if (!fx || fx.lines.length !== lines.length || fx.lines.some((l, i) => l[0] !== lines[i]![0] || l[1] !== lines[i]![1] || l[2] !== lines[i]![2])) return "gl_why_rate";
    }
    return null;
  }

  // ---- the journal lifecycle: draft, submitted, approved, posted, reversed or corrected, archived (GL-004, GL-008) ------------
  /** Writes a journal as a draft. A journal in another currency gives each line's transaction amounts and the rate; its functional
   *  lines are worked out exactly, with any rounding difference on its own visible line. */
  draftJournal(o: { date: string; docDate?: string; lines: Line[]; ref: string; by: string; parties?: string[]; ledgers?: string[]; dims?: Record<string, string>[]; currency?: string; rate?: Rate; key?: string; src?: string }): Result {
    if (!aclDateOk(o.date) || (o.docDate && !glDayOk(o.docDate))) return this.fail("acl_t_draft", "acl_why_date");
    let lines = o.lines.map((l) => [...l] as Line), env: PostEnv = { ...(o.ledgers?.length ? { ledgers: o.ledgers } : {}), ...(o.docDate ? { docDate: o.docDate } : {}), ...(o.key ? { key: o.key } : {}), src: o.src ?? "manual", ...(o.dims ? { dims: o.dims } : {}) };
    if (o.currency && o.currency !== this.gl.entity.currency) {
      if (!o.rate) return this.fail("acl_t_draft", "gl_why_rate");
      const fx = fxLines(o.lines.map(([a, d, c]) => [a, d, c]), o.currency, this.gl.entity.currency, o.rate);
      if (!fx) return this.fail("acl_t_draft", "gl_why_rate");
      lines = fx.lines; env = { ...env, cur: { code: o.currency, rate: o.rate, tx: [...o.lines.map(([, d, c]) => [d, c] as [number, number]), ...(fx.rounding ? [[0, 0] as [number, number]] : [])] }, ...(o.dims ? { dims: [...o.dims, ...(fx.rounding ? [{}] : [])] } : {}) };
    }
    const bad = this.linesProblem(lines) ?? this.envProblem(lines, env, o.date);
    if (bad) return this.fail("acl_t_draft", bad);
    const id = this.id("d");
    this.drafts.push({ id, state: "draft", date: o.date, lines, ref: o.ref, by: o.by, parties: (o.parties ?? []).map((x) => x.trim()), env, pending: null, entry: null, hist: [{ state: "draft", by: o.by, at: this.now() }] });
    this.step("acl_t_draft", { ref: o.ref }, true, null);
    return aclYes(id);
  }
  /** Submits a draft for approval: it waits with the other journals; whoever approves must be someone else. */
  submitDraft(id: string, by: string): Result {
    const d = this.drafts.find((x) => x.id === id);
    if (!d || !mayMove(d.state, "submitted")) return aclNo("acl_why_state");
    const r = this.prepareJournal({ date: d.date, lines: d.lines, ref: d.ref, by: d.by, parties: d.parties });
    if (!r.ok) return r;
    const p = this.pending.find((x) => x.id === r.id)!;
    p.env = { ...d.env }; p.draft = d.id;
    d.state = "submitted"; d.pending = r.id; d.hist.push({ state: "submitted", by, at: this.now() });
    return aclYes(d.id);
  }
  /** Writes a journal and submits it at once (the Record page's journal): it is a draft, then waits for someone else's approval. */
  sendJournal(o: { date: string; lines: Line[]; ref: string; by: string; parties?: string[] }): Result {
    const d = this.draftJournal(o);
    if (!d.ok) { this.drafts = this.drafts.filter((x) => x.id !== d.id); return d; }
    const s = this.submitDraft(d.id!, o.by);
    if (!s.ok) { this.drafts = this.drafts.filter((x) => x.id !== d.id); return s; }
    return aclYes(this.drafts.find((x) => x.id === d.id)!.pending!);
  }
  /** Sends a submitted draft back to draft (it leaves the approval list). */
  returnDraft(id: string, who: string): Result {
    const d = this.drafts.find((x) => x.id === id);
    if (!d || d.state !== "submitted" || !d.pending) return aclNo("acl_why_state");
    this.pending = this.pending.filter((x) => x.id !== d.pending);
    d.state = "draft"; d.pending = null; d.hist.push({ state: "draft", by: who, at: this.now() });
    this.step("acl_t_returned", { ref: d.ref }, true, null);
    return aclYes(id);
  }
  /** The lifecycle state of a posted journal: posted, reversed, corrected or archived. */
  stateOf = (entryId: string): GlState | null => { const e = this.entries.find((x) => x.id === entryId); return e ? (e.state ?? (e.reversedBy ? "reversed" : "posted")) : null; };
  /** Prepares a reversal that names the original, the reason and who authorised it (GL-008). */
  reverseJournal(entryId: string, o: { date: string; reason: string; authority: string; by: string }): Result {
    if (!o.reason.trim() || !o.authority.trim()) return this.fail("acl_t_reversal", "gl_why_reason");
    const r = this.prepareReversal(entryId, { date: o.date, by: o.by });
    if (r.ok) { const p = this.pending.find((x) => x.id === r.id)!; p.env = { reason: o.reason.trim(), authority: o.authority.trim(), src: "reversal" }; }
    return r;
  }
  /** Prepares a correction: the original is reversed and the right journal posted, both at once on approval. */
  correctJournal(entryId: string, o: { date: string; lines: Line[]; reason: string; authority: string; by: string }): Result {
    const e = this.entries.find((x) => x.id === entryId);
    if (!e || e.reversedBy || e.reverses || (e.state && e.state !== "posted")) return aclNo("acl_why_state");
    if (!o.reason.trim() || !o.authority.trim()) return this.fail("acl_t_correction", "gl_why_reason");
    const bad = (aclDateOk(o.date) ? null : "acl_why_date") ?? this.linesProblem(o.lines) ?? (mayPost(o.date, this.lock) ? null : "acl_why_locked");
    if (bad) return this.fail("acl_t_correction", bad);
    const id = this.id("p");
    this.pending.push({ id, kind: "correction", date: o.date, lines: e.lines.map(([a, d, c]) => [a, c, d]), correction: o.lines.map((l) => [...l] as Line), ref: e.id, by: o.by, party: e.party, env: { reason: o.reason.trim(), authority: o.authority.trim(), src: "correction", corrects: e.id } });
    this.step("acl_t_correction", { ref: String(e.no) }, true, null);
    return aclYes(id);
  }
  /** Archives a journal that is finished with; it stays in every report and can still be opened. */
  archiveJournal(entryId: string, by: string): Result {
    const e = this.entries.find((x) => x.id === entryId), st = this.stateOf(entryId);
    if (!e || !st || !mayMove(st, "archived")) return aclNo("acl_why_state");
    e.state = "archived"; (e.hist ??= []).push({ state: "archived", by, at: this.now() });
    this.step("acl_t_archived", { ref: String(e.no) }, true, e.id);
    return aclYes(e.id);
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
  received(o: { date: string; amount: number; way: Way; ref: string; by: string; customer?: string; invoices?: string[] }): Result {
    const customer = (o.customer ?? "").trim();
    const bad = this.amountProblem(o.amount) ?? (o.way === "credit" ? "acl_why_way" : null) ?? (customer ? null : "acl_why_customer")
      ?? (o.invoices?.some((n) => n.trim() && !this.findItem("1100", customer, n)) ? "acl_why_no_invoice" : null);
    if (bad) return this.fail("acl_t_received", bad);
    // What is owed is settled first, named invoices first and then the oldest; anything more is a payment on account: the
    // customer's credit balance, used later for invoices, never income.
    const settles = Math.min(o.amount, Math.max(0, this.owedBy(customer))), extra = o.amount - settles;
    const alloc = this.allocate("1100", customer, settles, o.invoices ?? [], o.date);
    const r = this.post("receipt", o.date, o.ref, [[ACC_WAY_ACCOUNT[o.way], o.amount, 0], ...(settles ? [["1100", 0, settles] as Line] : []), ...(extra ? [["2510", 0, extra] as Line] : [])], o.by, null, null, customer, "", [], { alloc });
    this.step(r.ok ? (extra ? "acl_t_on_account" : "acl_t_received") : "acl_t_refused", { amount: o.amount, extra, way: o.way, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** Money from abroad arrived as more or less than the books had it: the difference is an exchange gain or loss, on its own line. */
  exchangeDifference(o: { date: string; amount: number; way: Way; ref: string; by: string }): Result {
    if (!Number.isSafeInteger(o.amount) || !o.amount || o.way === "credit") return this.fail("acl_t_received", "acl_why_amount"); const n = Math.abs(o.amount), money = ACC_WAY_ACCOUNT[o.way];
    const r = this.post("receipt", o.date, o.ref, o.amount > 0 ? [[money, n, 0], [GL_REVAL.gain, 0, n]] : [[GL_REVAL.loss, n, 0], [money, 0, n]], o.by); this.step(r.ok ? "acl_t_received" : "acl_t_refused", { amount: o.amount, way: o.way, why: r.why ?? "" }, r.ok, r.id); return r;
  }
  /** A customer's credit balance (paid on account, not yet used). */
  creditOf = (customer: string): number => (this.partyMoves("2510", -1, customer).get(customer) ?? []).reduce((s, x) => s + x.amount, 0);
  /** Uses a customer's credit balance against what they owe (oldest first), as far as both go. */
  applyCredit(customer: string, o: { date: string; by: string }): Result {
    const n = Math.min(this.creditOf(customer), this.owedBy(customer));
    if (n <= 0) return this.fail("acl_t_credit_used", "acl_why_no_change");
    const r = this.post("credit_used", o.date, "", [["2510", n, 0], ["1100", 0, n]], o.by, null, null, customer, "", [], { alloc: this.allocate("1100", customer, n, [], o.date) });
    this.step(r.ok ? "acl_t_credit_used" : "acl_t_refused", { amount: n, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** A customer's credit balance given back through the provider (LynkInv records it only once the provider confirms): the credit
   *  balance goes down and the money leaves by the same way. */
  refundCredit(o: { date: string; customer: string; amount: number; way: Way; ref: string; by: string }): Result {
    const customer = o.customer.trim();
    const bad = this.amountProblem(o.amount) ?? (o.way === "credit" ? "acl_why_way" : null) ?? (customer ? null : "acl_why_customer") ?? (o.amount > this.creditOf(customer) ? "acl_why_more_than_owed" : null);
    if (bad) return this.fail("acl_t_refund", bad);
    const r = this.post("refund", o.date, o.ref, [["2510", o.amount, 0], [ACC_WAY_ACCOUNT[o.way], 0, o.amount]], o.by, null, null, customer);
    this.step(r.ok ? "acl_t_refund" : "acl_t_refused", { amount: o.amount, way: o.way, why: r.why ?? "" }, r.ok, r.id);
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
  /** A supplier with agreed payment terms; the same name (any case) is one supplier. */
  addSupplier(name: string, terms: number): Result {
    const n = name.trim();
    if (!n) return aclNo("acl_why_supplier");
    if (!Number.isInteger(terms) || terms < 0 || terms > 365) return aclNo("acl_why_terms");
    const s = this.suppliers.find((x) => x.name.toLowerCase() === n.toLowerCase());
    if (s) s.terms = terms; else this.suppliers.push({ name: n, terms });
    this.step("acl_t_supplier", { name: n }, true, null);
    return aclYes(n);
  }
  supplierTerms = (name: string): number => this.suppliers.find((x) => x.name.toLowerCase() === name.trim().toLowerCase())?.terms ?? this.standardTerms;
  /** A supplier's bill: entered by one person with the supplier's invoice number, waits for another whose role may approve its
   *  amount. The same supplier and number again is refused; the same supplier, total and date under another number is held. */
  enterBill(o: { date: string; due?: string; supplier: string; account: string; net?: number; taxBp: number; by: string; number?: string; lines?: BillLine[]; terms?: number }): Result {
    const supplier = o.supplier.trim(), number = (o.number ?? "").trim(), lines = (o.lines ?? []).filter((l) => l.qty || l.price);
    const lineNet = lines.reduce((s, l) => s + Math.round(l.qty * l.price / 1000), 0), net = o.net ?? lineNet;
    const terms = o.terms ?? this.supplierTerms(supplier), due = o.due || (aclDateOk(o.date) ? dueAfter(o.date, terms) : "");
    const bad = this.amountProblem(net) ?? (supplier ? null : "acl_why_supplier") ?? (number ? null : "acl_why_invoice_no") ?? (aclDateOk(o.date) && aclDateOk(due) && due >= o.date ? null : "acl_why_date")
      ?? (lines.length && lineNet !== net ? "acl_why_lines_total" : null) ?? (lines.some((l) => !aclWhole(l.qty) || l.qty <= 0 || !aclWhole(l.price) || l.price < 0 || !this.isAccount(l.account || o.account)) ? "acl_why_amount" : null)
      ?? (this.isAccount(o.account) && ["expense", "asset"].includes(this.typeOf(o.account)) ? null : "acl_why_account");
    if (bad) return this.fail("acl_t_bill", bad);
    const tax = taxOf(net, o.taxBp), dup = billDuplicate({ supplier, number, total: net + tax, date: o.date }, this.bills.filter((b) => b.state !== "void").map((b) => ({ supplier: b.supplier, number: b.number, total: b.net + b.tax, date: b.date })));
    if (dup === "same_number") return this.fail("acl_t_bill", "acl_why_duplicate_bill");
    const id = this.id("b"), flags = terms !== this.supplierTerms(supplier) ? ["terms"] : [];
    this.bills.push({ id, number, supplier, account: o.account, net, tax, taxBp: o.taxBp, date: o.date, due, terms, state: dup ? "held" : "awaiting_approval", by: o.by, approvedBy: null, entry: null,
      lines: lines.map((l) => ({ ...l, item: l.item.trim(), po: l.po.trim(), account: l.account || o.account })), approved: 0, paid: 0,
      hold: dup ? { amount: net, reason: "duplicate", note: "", by: o.by, at: this.now() } : null, flags });
    this.step(dup ? "acl_t_bill_duplicate" : "acl_t_bill", { supplier, amount: net + tax, number }, true, null);
    return aclYes(id);
  }
  /** Who may approve this bill: never the person who entered it, and only a role allowed for its amount. */
  mayApproveBill(b: Bill, who: string): string | null {
    if (who === b.by) return "acl_why_own";
    return approvers(ACL_B, b.net + b.tax).includes(this.role(who)) ? null : "acl_why_role";
  }
  /** The bill's lines against their purchase orders and the goods received (empty when the bill has no order lines). */
  billMatch(b: Bill) {
    const pos = new Set(b.lines.map((l) => l.po).filter(Boolean));
    if (!pos.size) return [];
    const po = this.orders.filter((o) => pos.has(o.number)).map((o) => ({ sku: `${o.number}|${o.item}`, qty: o.qty, price_minor: o.price }));
    const rec = this.goodsIn.filter((r) => pos.has(r.order)).map((r) => ({ sku: `${r.order}|${r.item}`, qty: r.qty }));
    return matchLines(po, rec, b.lines.map((l) => ({ sku: `${l.po}|${l.item}`, qty: l.qty, price_minor: l.price })), this.toleranceBp);
  }
  /** What approval would post: the matched part (all of it for a bill without order lines) and the reasons the rest is held. */
  approvable(b: Bill): { ok: number; held: number; reasons: string[] } {
    const m = this.billMatch(b), open = b.net - b.approved;
    if (!m.length) return { ok: open, held: 0, reasons: [] };
    const ok = Math.min(open, Math.max(0, m.reduce((s, x) => s + x.ok, 0) - b.approved));
    return { ok, held: open - ok, reasons: [...new Set(m.flatMap((x) => x.issues))] };
  }
  /** The lines that post a bill's approved part: goods received against an order clear what was owed for them (2010) at the
   *  order's price, any price difference goes to stock; other lines go to their own account. */
  private billPostLines(b: Bill, amount: number): Line[] {
    const m = this.billMatch(b), tax = amount === b.net - b.approved ? b.tax - taxOf(b.approved, b.taxBp) : taxOf(amount, b.taxBp);
    let lines: Line[];
    if (m.length && amount === m.reduce((s, x) => s + x.ok, 0) - b.approved && b.approved === 0) {
      const grni = m.reduce((s, x) => s + (x.ok ? Math.round(Math.min(x.billed, x.received, x.ordered) * x.po_price / 1000) : 0), 0);
      lines = [["2010", grni, 0], ...(amount - grni > 0 ? [["1200", amount - grni, 0] as Line] : amount - grni < 0 ? [["1200", 0, grni - amount] as Line] : [])];
    } else lines = [[b.account, amount, 0]];
    return [...lines, ...(tax ? [["1400", tax, 0] as Line] : []), ["2000", 0, amount + tax]];
  }
  /** Approves the matched part of a bill (the whole bill when nothing is held); the rest stays held on the same bill. */
  approveBill(id: string, who: string): Result {
    const b = this.bills.find((x) => x.id === id);
    if (!b || !["awaiting_approval", "part_approved"].includes(b.state) || (b.state === "part_approved" && !b.hold)) return aclNo("acl_why_state");
    const why = this.mayApproveBill(b, who); if (why) return this.fail("acl_t_bill_approved", why);
    const a = this.approvable(b);
    if (!a.ok) { b.state = "held"; b.hold = { amount: a.held, reason: a.reasons[0] ?? "other", note: "", by: who, at: this.now() }; this.step("acl_t_bill_held", { supplier: b.supplier, number: b.number, why: `acl_hold_${b.hold.reason}` }, true, null); return aclNo(`acl_hold_${b.hold.reason}`); }
    const bl = this.billPostLines(b, a.ok);
    const r = this.post("bill", b.date, `${b.supplier} ${b.number}`.trim(), bl, b.by, who, null, b.supplier, b.due, [], { inv: bl.map(([acc]) => acc === "2000" ? { no: b.number, date: b.date, due: b.due } : null) });
    if (r.ok) {
      b.approved += a.ok; b.approvedBy = who; b.entry = r.id;
      if (a.held) { b.state = "part_approved"; b.hold = { amount: a.held, reason: a.reasons[0] ?? "other", note: "", by: who, at: this.now() }; } else { b.state = "approved"; b.hold = null; }
    }
    this.step(r.ok ? (a.held ? "acl_t_bill_part" : "acl_t_bill_approved") : "acl_t_refused", { supplier: b.supplier, number: b.number, amount: a.ok, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** Holds, disputes, rejects or voids a bill, always with a reason; only a bill not yet posted can be rejected or voided whole. */
  holdBill(id: string, act: "hold" | "reject" | "void", reason: string, note: string, who: string): Result {
    const b = this.bills.find((x) => x.id === id);
    if (!b || ["paid", "void", "rejected", "scheduled"].includes(b.state)) return aclNo("acl_why_state");
    const reasons = (ACL_B as unknown as { bills: { hold: { reasons: string[] } } }).bills.hold.reasons;
    if (!reasons.includes(reason)) return this.fail("acl_t_bill_held", "acl_why_reason");
    if (act !== "hold" && b.approved) { if (act === "void" && b.hold) { b.hold = null; b.net = b.approved; b.tax = taxOf(b.approved, b.taxBp); b.state = "approved"; this.step("acl_t_bill_voided_rest", { supplier: b.supplier, number: b.number }, true, null); return aclYes(id); } return aclNo("acl_why_state"); }
    if (act === "hold") { b.hold = { amount: b.net - b.approved, reason, note: note.trim(), by: who, at: this.now() }; b.state = b.approved ? "part_approved" : "held"; }
    else { b.state = act === "reject" ? "rejected" : "void"; b.hold = { amount: b.net, reason, note: note.trim(), by: who, at: this.now() }; }
    this.step(`acl_t_bill_${act === "hold" ? "held" : act === "reject" ? "rejected" : "voided"}`, { supplier: b.supplier, number: b.number, why: `acl_hold_${reason}` }, true, null);
    return aclYes(id);
  }
  /** Releases a held bill back to approval (an owner or manager only, never the person who entered it). */
  releaseBill(id: string, who: string): Result {
    const b = this.bills.find((x) => x.id === id);
    if (!b || !b.hold || !["held", "part_approved"].includes(b.state)) return aclNo("acl_why_state");
    if (!["owner", "manager"].includes(this.role(who))) return this.fail("acl_t_bill_released", "acl_why_role");
    if (who === b.by) return this.fail("acl_t_bill_released", "acl_why_own");
    if (b.hold.reason === "duplicate" && b.approved === 0) { b.flags = [...b.flags, "released_duplicate"]; }
    b.hold = null; if (b.state === "held") b.state = "awaiting_approval";
    if (b.state === "part_approved") { const a = b.net - b.approved, tx = b.tax - taxOf(b.approved, b.taxBp), ls: Line[] = [[b.account, a, 0], ...(tx ? [["1400", tx, 0] as Line] : []), ["2000", 0, a + tx]]; const r = this.post("bill", b.date, `${b.supplier} ${b.number}`.trim(), ls, b.by, who, null, b.supplier, b.due, [], { inv: ls.map(([acc]) => acc === "2000" ? { no: b.number, date: b.date, due: b.due } : null) }); if (!r.ok) return r; b.approved = b.net; b.state = "approved"; }
    this.step("acl_t_bill_released", { supplier: b.supplier, number: b.number }, true, null);
    return aclYes(id);
  }
  /** What is still owed on a bill (approved, not yet paid), with tax. */
  billOwed = (b: Bill): number => b.approved + taxOf(b.approved, b.taxBp) - b.paid;
  payBill(id: string, o: { date: string; way: Way; by: string }): Result {
    const b = this.bills.find((x) => x.id === id);
    if (!b || !["approved", "part_approved", "scheduled"].includes(b.state) || this.billOwed(b) <= 0) return aclNo("acl_why_state");
    if (o.way === "credit") return aclNo("acl_why_way");
    const n = this.billOwed(b);
    const r = this.post("bill_paid", o.date, `${b.supplier} ${b.number}`.trim(), [["2000", n, 0], [ACC_WAY_ACCOUNT[o.way], 0, n]], o.by, null, null, b.supplier, "", [], { alloc: this.allocate("2000", b.supplier, n, [b.number], o.date) });
    if (r.ok) { b.paid += n; if (b.state !== "part_approved") b.state = "paid"; }
    this.step(r.ok ? "acl_t_bill_paid" : "acl_t_refused", { supplier: b.supplier, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** A payment proposal: every approved bill due by the date with something owed; held, disputed and duplicate parts never enter. */
  proposeRun(dueBy: string, by: string): Result {
    if (!aclDateOk(dueBy)) return this.fail("acl_t_run", "acl_why_date");
    if (this.runs.some((r) => r.state !== "paid")) return this.fail("acl_t_run", "acl_why_waiting_already");
    const bills = this.bills.filter((b) => ["approved", "part_approved"].includes(b.state) && b.due <= dueBy && this.billOwed(b) > 0).map((b) => ({ id: b.id, amount: this.billOwed(b) }));
    if (!bills.length) return this.fail("acl_t_run", "acl_why_nothing_due");
    const id = this.id("r"), total = bills.reduce((s, x) => s + x.amount, 0);
    this.runs.push({ id, dueBy, bills, total, by, approvedBy: null, state: "prepared" });
    for (const x of bills) { const b = this.bills.find((y) => y.id === x.id)!; if (b.state === "approved") b.state = "scheduled"; }
    this.step("acl_t_run", { amount: total, n: bills.length }, true, null);
    return aclYes(id);
  }
  approveRun(id: string, who: string): Result {
    const r = this.runs.find((x) => x.id === id);
    if (!r || r.state !== "prepared") return aclNo("acl_why_state");
    if (who === r.by) return this.fail("acl_t_run_approved", "acl_why_own");
    if (!approvers(ACL_B, r.total).includes(this.role(who))) return this.fail("acl_t_run_approved", "acl_why_role");
    r.approvedBy = who; r.state = "approved";
    this.step("acl_t_run_approved", { amount: r.total }, true, null);
    return aclYes(id);
  }
  /** The bank (or the licensed provider) has confirmed the run: each bill is paid now, never before. */
  runPaid(id: string, o: { date: string; by: string }): Result {
    const r = this.runs.find((x) => x.id === id);
    if (!r || r.state !== "approved") return aclNo("acl_why_state");
    for (const x of r.bills) { const b = this.bills.find((y) => y.id === x.id); if (b) { const p = this.post("bill_paid", o.date, `${b.supplier} ${b.number}`.trim(), [["2000", x.amount, 0], ["1020", 0, x.amount]], o.by, r.approvedBy, null, b.supplier, "", [], { alloc: this.allocate("2000", b.supplier, x.amount, [b.number], o.date) }); if (p.ok) { b.paid += x.amount; if (b.state === "scheduled") b.state = "paid"; } } }
    r.state = "paid";
    this.step("acl_t_run_paid", { amount: r.total }, true, null);
    return aclYes(id);
  }
  /** A purchase order line (from LynkStock, or a file); the same order number and item is one line. */
  addOrder(o: OrderLine): Result {
    if (!o.number.trim() || !o.supplier.trim() || !o.item.trim()) return aclNo("acl_why_what");
    if (!aclWhole(o.qty) || o.qty <= 0 || !aclWhole(o.price) || o.price < 0) return aclNo("acl_why_amount");
    if (this.orders.some((x) => x.number === o.number.trim() && x.item === o.item.trim())) return aclNo("acl_why_duplicate");
    this.orders.push({ number: o.number.trim(), supplier: o.supplier.trim(), item: o.item.trim(), qty: o.qty, price: o.price });
    return aclYes(o.number);
  }
  /** Goods received against an order: stock comes in at the order's price and is owed until the bill arrives (2010). */
  addReceipt(o: { number: string; order: string; item: string; qty: number; date: string; by: string; account?: string }): Result {
    const ol = this.orders.find((x) => x.number === o.order.trim() && x.item === o.item.trim());
    if (!o.number.trim() || !ol) return aclNo("acl_why_not_ordered");
    if (!aclWhole(o.qty) || o.qty <= 0) return aclNo("acl_why_amount");
    if (!aclDateOk(o.date)) return aclNo("acl_why_date");
    if (this.goodsIn.some((x) => x.number === o.number.trim() && x.item === o.item.trim())) return aclNo("acl_why_duplicate");
    const value = Math.round(o.qty * ol.price / 1000);
    const acct = o.account ?? "1200";                                                 // goods to stock; a service entry to its own cost account
    if (!this.isAccount(acct)) return aclNo("acl_why_account");
    const r = value ? this.post("received", o.date, o.number.trim(), [[acct, value, 0], ["2010", 0, value]], o.by) : aclYes("");
    this.goodsIn.push({ number: o.number.trim(), order: ol.number, item: ol.item, qty: o.qty, date: o.date, entry: r.ok ? r.id : null });
    this.step("acl_t_received_goods", { number: o.number.trim(), amount: value }, true, r.ok ? r.id : null);
    return r.ok ? aclYes(o.number) : r;
  }
  /** Goods sent back to the supplier before their bill: what was owed for them (2010) goes, at the order's price, and they leave stock
   *  (or the cost account a service entry used). Never more than came in on that order line less what went back before. */
  returnReceipt(o: { number: string; order: string; item: string; qty: number; date: string; by: string; account?: string }): Result {
    const ol = this.orders.find((x) => x.number === o.order.trim() && x.item === o.item.trim());
    if (!o.number.trim() || !ol) return aclNo("acl_why_not_ordered");
    if (!aclWhole(o.qty) || o.qty <= 0) return aclNo("acl_why_amount");
    if (!aclDateOk(o.date)) return aclNo("acl_why_date");
    const inNow = this.goodsIn.filter((x) => x.order === ol.number && x.item === ol.item).reduce((s2, x) => s2 + x.qty, 0);
    if (o.qty > inNow) return aclNo("pr_why_more_than_received");
    if (this.goodsIn.some((x) => x.number === o.number.trim() && x.item === o.item.trim())) return aclNo("acl_why_duplicate");
    const value = Math.round(o.qty * ol.price / 1000), acct = o.account ?? "1200";
    const r = value ? this.post("goods_returned", o.date, o.number.trim(), [["2010", value, 0], [acct, 0, value]], o.by) : aclYes("");
    if (!r.ok) return r;
    this.goodsIn.push({ number: o.number.trim(), order: ol.number, item: ol.item, qty: -o.qty, date: o.date, entry: r.id });
    this.step("acl_t_goods_returned", { number: o.number.trim(), amount: value }, true, r.id);
    return aclYes(o.number);
  }

  // ---- what the supplier engine posts (enterprise step 4a; ts/src/aplive.ts LiveAP, catalog/p2p.v1.json) -------------------------
  /** A supplier's credit note (lowers what is owed on the bill it names) or debit note (owed like a bill), approved by someone else. */
  supplierNote(o: { kind: "credit" | "debit"; supplier: string; number: string; bill: string; account: string; net: number; taxBp: number; date: string; by: string; approvedBy: string }): Result {
    const bad = this.amountProblem(o.net) ?? (o.supplier.trim() ? null : "acl_why_supplier") ?? (o.number.trim() ? null : "acl_why_invoice_no") ?? (this.isAccount(o.account) ? null : "acl_why_account");
    if (bad) return this.fail("acl_t_supplier_note", bad);
    if (o.by === o.approvedBy) return this.fail("acl_t_supplier_note", "acl_why_own");
    const tax = taxOf(o.net, o.taxBp), total = o.net + tax, sup = o.supplier.trim();
    let r: Result;
    if (o.kind === "credit") {
      const it = this.findItem("2000", sup, o.bill);
      if (!it) return this.fail("acl_t_supplier_note", "acl_why_no_invoice");
      if (total > it.open) return this.fail("acl_t_supplier_note", "acl_why_more_than_open");
      r = this.post("supplier_credit", o.date, `${sup} ${o.number.trim()}`, [["2000", total, 0], [o.account, 0, o.net], ...(tax ? [["1400", 0, tax] as Line] : [])], o.by, o.approvedBy, null, sup, "", [], { alloc: [{ item: it.item, amount: total }] });
    } else {
      const due = dueAfter(o.date, this.supplierTerms(sup)), lines: Line[] = [[o.account, o.net, 0], ...(tax ? [["1400", tax, 0] as Line] : []), ["2000", 0, total]];
      r = this.post("supplier_debit", o.date, `${sup} ${o.number.trim()}`, lines, o.by, o.approvedBy, null, sup, due, [], { inv: lines.map(([a]) => a === "2000" ? { no: o.number.trim(), date: o.date, due } : null) });
    }
    this.step(r.ok ? "acl_t_supplier_note" : "acl_t_refused", { supplier: sup, number: o.number.trim(), amount: total, why: r.why ?? "" }, r.ok, r.ok ? r.id : null);
    return r;
  }
  /** Money paid to a supplier before their bill (only when the payment partner confirms it): it waits in 1320. */
  prepaySupplier(o: { supplier: string; amount: number; date: string; ref: string; by: string; approvedBy: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.supplier.trim() ? null : "acl_why_supplier");
    if (bad) return this.fail("acl_t_prepaid", bad);
    const r = this.post("supplier_prepaid", o.date, o.ref, [["1320", o.amount, 0], ["1020", 0, o.amount]], o.by, o.approvedBy, null, o.supplier.trim());
    this.step(r.ok ? "acl_t_prepaid" : "acl_t_refused", { supplier: o.supplier.trim(), amount: o.amount, why: r.why ?? "" }, r.ok, r.ok ? r.id : null);
    return r;
  }
  /** What a supplier was paid in advance, still waiting to be used by their bills. */
  prepaidTo = (supplier: string): number => this.entries.filter((e) => !e.reversedBy && e.party === supplier.trim()).reduce((s2, e) => s2 + e.lines.filter(([a]) => a === "1320").reduce((t, [, d, c]) => t + d - c, 0), 0);
  /** Uses money paid in advance against a bill it was paid for. */
  usePrepayment(o: { supplier: string; bill: string; amount: number; date: string; by: string }): Result {
    const sup = o.supplier.trim(), it = this.findItem("2000", sup, o.bill);
    if (!it) return this.fail("acl_t_prepay_used", "acl_why_no_invoice");
    if (!aclWhole(o.amount) || o.amount <= 0 || o.amount > it.open || o.amount > this.prepaidTo(sup)) return this.fail("acl_t_prepay_used", "acl_why_more_than_open");
    const r = this.post("prepay_used", o.date, `${sup} ${o.bill}`, [["2000", o.amount, 0], ["1320", 0, o.amount]], o.by, null, null, sup, "", [], { alloc: [{ item: it.item, amount: o.amount }] });
    this.step(r.ok ? "acl_t_prepay_used" : "acl_t_refused", { supplier: sup, number: o.bill, amount: o.amount, why: r.why ?? "" }, r.ok, r.ok ? r.id : null);
    return r;
  }
  /** Holds back part of an approved bill (retention) in 2020 until the work is accepted. */
  holdRetention(o: { supplier: string; bill: string; amount: number; date: string; by: string }): Result {
    const sup = o.supplier.trim(), it = this.findItem("2000", sup, o.bill);
    if (!it) return this.fail("acl_t_retention_held", "acl_why_no_invoice");
    if (!aclWhole(o.amount) || o.amount <= 0 || o.amount > it.open) return this.fail("acl_t_retention_held", "acl_why_more_than_open");
    const r = this.post("retention_held", o.date, `${sup} ${o.bill}`, [["2000", o.amount, 0], ["2020", 0, o.amount]], o.by, null, null, sup, "", [], { alloc: [{ item: it.item, amount: o.amount }] });
    this.step(r.ok ? "acl_t_retention_held" : "acl_t_refused", { supplier: sup, number: o.bill, amount: o.amount, why: r.why ?? "" }, r.ok, r.ok ? r.id : null);
    return r;
  }
  /** Releases held-back money for payment once the work is accepted (a person other than the one who held it back). */
  releaseRetention(o: { supplier: string; bill: string; amount: number; date: string; by: string; approvedBy: string }): Result {
    const sup = o.supplier.trim();
    if (o.by === o.approvedBy) return this.fail("acl_t_retention_released", "acl_why_own");
    const held = this.entries.filter((e) => !e.reversedBy && e.party === sup && e.ref === `${sup} ${o.bill}`).reduce((s2, e) => s2 + e.lines.filter(([a]) => a === "2020").reduce((t, [, d, c]) => t + c - d, 0), 0);
    if (!aclWhole(o.amount) || o.amount <= 0 || o.amount > held) return this.fail("acl_t_retention_released", "acl_why_more_than_open");
    const no = `${o.bill}/R`, lines: Line[] = [["2020", o.amount, 0], ["2000", 0, o.amount]];
    const r = this.post("retention_released", o.date, `${sup} ${o.bill}`, lines, o.by, o.approvedBy, null, sup, o.date, [], { inv: lines.map(([a]) => a === "2000" ? { no, date: o.date, due: o.date } : null) });
    this.step(r.ok ? "acl_t_retention_released" : "acl_t_refused", { supplier: sup, number: o.bill, amount: o.amount, why: r.why ?? "" }, r.ok, r.ok ? r.id : null);
    return r;
  }
  /** A payment the payment partner has confirmed: it settles the named bills (then the oldest) on the supplier's account. */
  paySupplier(o: { supplier: string; amount: number; date: string; ref: string; by: string; approvedBy: string; bills: string[] }): Result {
    const sup = o.supplier.trim(), bad = this.amountProblem(o.amount);
    if (bad) return this.fail("acl_t_supplier_paid", bad);
    const r = this.post("bill_paid", o.date, o.ref, [["2000", o.amount, 0], ["1020", 0, o.amount]], o.by, o.approvedBy, null, sup, "", [], { alloc: this.allocate("2000", sup, o.amount, o.bills, o.date) });
    if (r.ok) {
      let left = o.amount;
      for (const no of o.bills) { const b = this.bills.find((x) => x.supplier.toLowerCase() === sup.toLowerCase() && x.number === no); if (!b || left <= 0) continue; const n = Math.min(left, this.billOwed(b)); b.paid += n; left -= n; if (b.paid >= b.approved + taxOf(b.approved, b.taxBp) && b.state !== "part_approved") b.state = "paid"; }
    }
    this.step(r.ok ? "acl_t_supplier_paid" : "acl_t_refused", { supplier: sup, amount: o.amount, why: r.why ?? "" }, r.ok, r.ok ? r.id : null);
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
    if (e.am?.length) return this.fail("acl_t_reversal", "acl_why_from_register");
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
    if (p.evidence && !(p.bankLine && this.docs[p.bankLine]?.length)) return this.fail("acl_t_approved", "gl_why_evidence");
    const gate = this.stepGate(p, who);
    if (gate) return gate;
    let r: Result;
    if (p.kind === "lock_date_change") { this.lock = p.lock ?? null; r = aclYes(p.id); }
    else {
      // the register's postings always wait for a second person (catalog/books.v1.json assets.rule and impairment.rule)
      if ((p.kind === "asset_reval" || p.kind === "asset_in" || p.kind === "impairment") && p.by === who) return this.fail("acl_t_approved", "acl_why_own");
      if (p.kind === "asset_review") { r = this.applyReview(p, who); if (r.ok) this.pending = this.pending.filter((x) => x.id !== id); this.step(r.ok ? "acl_t_approved" : "acl_t_refused", { ref: p.ref || this.adjWord(p), why: r.why ?? "" }, r.ok, null); return r; }
      const kind = p.kind === "reversal" ? "reversal" : p.kind === "opening_balance" ? "opening" : p.kind === "asset_in" ? (p.src === "settle" ? "asset_settle" : "asset_in") : p.kind === "impairment" ? "impairment" : p.kind === "asset_reval" ? "asset_reval" : p.adj ? `adj_${p.adj}` : p.reval ? "revaluation" : p.asset ? "disposal" : p.src === "returned" ? "returned" : p.src === "bank" ? "bank" : "journal";
      if (p.kind === "correction") return this.approveCorrection(p, who);
      if (p.adj === "depreciation" && p.am?.some((m) => { const a = this.assets.find((x) => x.id === m.id); return !a || a.disposed; })) return this.fail("acl_t_approved", "acl_why_state");
      r = this.post(kind, p.date, p.kind === "reversal" ? "" : p.ref, p.lines, p.by, who, p.kind === "reversal" ? p.ref : null, p.party ?? "", "", p.lp ?? [], { ...(p.inv ? { inv: p.inv } : {}), ...(p.am ? { am: p.am } : {}), ...(p.reval ? { reval: p.reval } : {}), ...(p.recode ? { recode: p.recode } : {}), env: this.approvedEnv(p, who) });
      if (r.ok && p.joins) this.closedAccts = [...new Set([...this.closedAccts, p.joins])];
      if (r.ok && p.assetsIn) for (const a of p.assetsIn) this.assets.push(a);
      if (r.ok && p.kind === "impairment") this.applyImpairment(p);
      if (r.ok && p.kind === "asset_reval") this.applyRevaluation(p, who);
      if (r.ok && p.bankLine) { const l = this.bank.find((x) => x.id === p.bankLine); if (l) l.matched = [...(p.alsoMatch ?? []), r.id!]; }
      if (r.ok && p.returnOf) { const e = this.entries.find((x) => x.id === p.returnOf); if (e) e.returned = p.bankLine ?? r.id!; }
      if (r.ok && p.kind === "reversal") { const e = this.entries.find((x) => x.id === p.ref); if (e) { e.reversedBy = r.id; e.state = "reversed"; (e.hist ??= []).push({ state: "reversed", by: who, at: this.now() }); } }
      if (r.ok && p.draft) { const d = this.drafts.find((x) => x.id === p.draft); if (d) { d.state = "posted"; d.entry = r.id; d.pending = null; d.hist.push({ state: "approved", by: who, at: this.now() }, { state: "posted", by: who, at: this.now() }); } }
      if (r.ok && p.adj === "accrual") this.post("adj_accrual_back", reversalDate(p.date), p.ref, p.lines.map(([a, d, c]) => [a, c, d] as Line), p.by, who);
      if (r.ok && p.adj === "depreciation") for (const m of p.am ?? []) { const a = this.assets.find((x) => x.id === m.id); if (a) { a.so_far += m.dep ?? 0; a.anchor.done += m.dep ?? 0; if (p.upto && p.upto > a.depTo) a.depTo = p.upto; } }
      if (r.ok && p.asset && p.kind === "write_off") { const a = this.assets.find((x) => x.id === p.asset); if (a) { a.so_far = 0; a.imp = 0; a.disposed = true; a.disposedOn = p.date; } }
      if (r.ok && p.adj === "year_end" && (!this.lock || p.date > this.lock)) this.lock = p.date;
    }
    if (r.ok) this.pending = this.pending.filter((x) => x.id !== id);
    this.step(r.ok ? "acl_t_approved" : "acl_t_refused", { ref: p.kind === "reversal" ? this.noOf(p.ref) : p.ref || this.adjWord(p), why: r.why ?? "" }, r.ok, r.ok && p.kind !== "lock_date_change" ? r.id : null);
    return r;
  }
  /** The enterprise details a waiting item posts with: its own, plus the draft's history and the approval. */
  private approvedEnv(p: Pending, who: string): PostEnv {
    const d = p.draft ? this.drafts.find((x) => x.id === p.draft) : undefined;
    return { ...(p.env ?? {}), hist: [...(d?.hist ?? [{ state: "submitted" as GlState, by: p.by, at: this.now() }]), { state: "approved", by: who, at: this.now() }] };
  }
  /** A correction posts the reversal and the right journal together, or neither. */
  private approveCorrection(p: Pending, who: string): Result {
    const e = this.entries.find((x) => x.id === p.ref);
    if (!e || e.reversedBy || (e.state && e.state !== "posted")) return this.fail("acl_t_approved", "acl_why_state");
    const fix = p.correction ?? [];
    const bad = this.linesProblem(fix) ?? (mayPost(p.date, this.lock) ? null : "acl_why_locked");
    if (bad) return this.fail("acl_t_approved", bad);
    const env = this.approvedEnv(p, who);
    const r1 = this.post("reversal", p.date, "", p.lines, p.by, who, e.id, e.party, "", e.lp ? e.lp.map((x) => x) : [], { env: { ...env, src: "reversal" } });
    if (!r1.ok) return this.fail("acl_t_approved", r1.why ?? "acl_why_state");
    const r2 = this.post("correction", p.date, e.ref, fix, p.by, who, null, e.party, "", [], { env });
    if (!r2.ok) { this.entries = this.entries.filter((x) => x.id !== r1.id); return this.fail("acl_t_approved", r2.why ?? "acl_why_state"); }   // all or nothing
    e.reversedBy = r1.id; e.state = "corrected"; (e.hist ??= []).push({ state: "corrected", by: who, at: this.now() });
    this.pending = this.pending.filter((x) => x.id !== p.id);
    this.step("acl_t_approved", { ref: String(e.no) }, true, r2.id);
    return r2;
  }
  /** The approval rules (SOD-001): when a rule names roles for this kind, amount and risk, each role approves in turn, each a
   *  different person who is not the preparer, in their own role or one delegated to them; the item posts after the last step. */
  private stepGate(p: Pending, who: string): Result | null {
    const amount = p.lines.reduce((s, [, d]) => s + d, 0), need = this.ctl.steps(p.kind, amount, p.risk ?? "normal");
    if (!need.length) return null;
    const done = p.steps ?? [], role = p.up?.[String(done.length)] ?? need[done.length];
    if (!role) return null;
    if (who === p.by || done.some((d) => d.by === who)) return this.fail("acl_t_approved", "acl_why_own");
    const roles = this.ctl.rolesOf(who, this.role(who), this.now().slice(0, 10), (x) => this.role(x));
    if (!roles.includes(role) && !roles.includes("owner")) return this.fail("acl_t_approved", "gl_why_step_role");
    (p.steps ??= []).push({ role, by: who, at: this.now() });
    if (p.steps.length < need.length) { this.step("acl_t_step", { ref: p.ref || this.adjWord(p), n: p.steps.length, of: need.length }, true, null); return aclYes(p.id); }
    return null;
  }
  /** Moves a step that has waited longer than the escalation days to the next role up (manager, then owner). */
  escalate(today: string): number {
    const days = (GL_ESCALATE as number), up: Record<string, string> = { staff: "accountant", accountant: "manager", manager: "owner" }; let n = 0;
    for (const p of this.pending) {
      const since = p.since ?? today, waited = Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${since.slice(0, 10)}T00:00:00Z`)) / 86400000);
      const amount = p.lines.reduce((s, [, d]) => s + d, 0), need = this.ctl.steps(p.kind, amount, p.risk ?? "normal"), i = (p.steps ?? []).length, role = need[i];
      const cur = p.up?.[String(i)] ?? role;
      if (cur && waited > days && up[cur]) { (p.up ??= {})[String(i)] = up[cur]!; p.since = `${today} 00:00`; n++; }
    }
    return n;
  }
  /** People whose duties conflict: they entered bills and also paid them, or entered receipts and also matched the bank. */
  conflicts(): { person: string; what: string }[] {
    const out: { person: string; what: string }[] = [], by = (kind: string): Set<string> => new Set(this.entries.filter((e) => e.kind === kind).map((e) => e.by));
    for (const x of by("bill")) if (by("bill_paid").has(x)) out.push({ person: x, what: "gl_sod_bills" });
    for (const x of by("receipt")) if (this.trail.some((t) => t.key === "acl_t_matched" && t.by === x)) out.push({ person: x, what: "gl_sod_bank" });
    return out;
  }

  // ---- months and their close (GL-007, GL-012) ------------------------------------------------------------------------------
  closePeriod(month: string, to: "soft_closed" | "hard_closed", by: string): Result {
    const c = this.controls() as unknown as Record<string, unknown>, agree = Object.entries(c).filter(([k]) => k.endsWith("_agree")).every(([, v]) => v === true);
    const r = this.ctl.close(month, to, by, { suspense: this.balance("1900"), controlsAgree: agree });
    if (!r.ok) return this.fail("acl_t_period", r.why ?? "acl_why_state");
    this.step(to === "hard_closed" ? "acl_t_hard_closed" : "acl_t_soft_closed", { ref: month }, true, null, by);
    return aclYes(month);
  }
  askReopen(month: string, reason: string, by: string): Result { const r = this.ctl.askReopen(month, reason, by); if (!r.ok) return this.fail("acl_t_period", r.why ?? "acl_why_state"); this.step("acl_t_reopen_asked", { ref: month }, true, null, by); return aclYes(r.id!); }
  approveReopen(id: string, who: string): Result { const r = this.ctl.approveReopen(id, who); if (!r.ok) return this.fail("acl_t_period", r.why ?? "acl_why_state"); this.step("acl_t_reopened", { ref: r.id! }, true, null, who); return aclYes(r.id!); }
  /** What sits on the suspense account (each line with its day), which must be empty before a hard close. */
  suspenseItems(): { entry: string; date: string; amount: number }[] { return this.entries.flatMap((e) => e.lines.filter(([a]) => a === "1900").map(([, d, c]) => ({ entry: e.id, date: e.date, amount: d - c }))).filter((x) => x.amount !== 0); }

  // ---- recurring journals, schedules and allocations (GL-011, AUT-001) -----------------------------------------------------
  /** Runs (or with tryOnly, shows without writing) every recurring journal due up to a day: each date once, as a draft submitted
   *  for approval in its owner's name, never more than the register's cap in one run. */
  runRecurring(upTo: string, tryOnly = false): { day: string; template: string; version: number; made: boolean; why: string | null }[] {
    const out: { day: string; template: string; version: number; made: boolean; why: string | null }[] = [];
    for (const { rec, template, day } of this.ctl.plan(upTo)) {
      const key = `rec:${rec.id}:${day}`;
      if (tryOnly) { out.push({ day, template: template.name, version: template.version, made: false, why: null }); continue; }
      const r = this.sendKeyed({ date: day, lines: template.lines, ref: `${template.name} v${template.version}`, by: rec.owner, key, src: "recurring" });
      if (r.ok) rec.made.push(day);
      out.push({ day, template: template.name, version: template.version, made: r.ok, why: r.why });
    }
    return out;
  }
  /** Makes each schedule's journal for every month up to a day that has not been made, once each. */
  runSchedules(upTo: string): number {
    let n = 0;
    for (const s of this.ctl.schedules) {
      const parts = spread(s.total, s.months) ?? [];
      parts.forEach((amount, i) => {
        const m = addMonth(s.start, i), day = dayIn(m, s.day);
        if (day > upTo || s.made.includes(m)) return;
        const r = this.sendKeyed({ date: day, lines: this.ctl.scheduleLines(s, amount), ref: `${s.ref} ${i + 1}/${s.months}`, by: s.owner, key: `sch:${s.id}:${m}`, src: "schedule" });
        if (r.ok) { s.made.push(m); n++; }
      });
    }
    return n;
  }
  /** Shares an amount from one account to targets, by basis points or by a statistical driver, exactly; drafted for approval. */
  allocateCost(o: { date: string; amount: number; from: string; targets: { account: string; dims?: Record<string, string>; bp?: number; qty?: number }[]; ref: string; by: string }): Result {
    const bps = o.targets.every((t) => t.bp !== undefined) ? o.targets.map((t) => t.bp!) : driverShares(o.targets.map((t) => t.qty ?? -1));
    const parts = bps ? shareOut(o.amount, bps) : null;
    if (!parts || !o.amount) return this.fail("acl_t_draft", "gl_why_allocation");
    const lines: Line[] = [...o.targets.map((t, i) => [t.account, parts[i]!, 0] as Line), [o.from, 0, o.amount]];
    return this.sendKeyed({ date: o.date, lines, ref: o.ref, by: o.by, dims: [...o.targets.map((t) => t.dims ?? {}), {}], src: "allocation" });
  }
  /** A charge to another group company: both sides written with one reference, each approved in its own books (GL-014). The
   *  charge is in this company's currency; a company keeping its books in another currency writes it as a journal in this one,
   *  at the rate given (one unit of this company's currency in its own), so both sides owe the same amount. */
  chargeGroup(other: LiveBooks, o: { date: string; amount: number; income: string; cost: string; ref: string; by: string; rate?: Rate }): Result {
    if (!aclWhole(o.amount) || o.amount <= 0) return this.fail("acl_t_draft", "acl_why_amount");
    const cur = this.gl.entity.currency, apart = cur !== other.gl.entity.currency;
    if (apart && !o.rate) return this.fail("acl_t_draft", "gl_why_rate");
    const key = `ic:${this.gl.entity.id}:${other.gl.entity.id}:${o.ref}`;
    for (const [here, there] of [[this, other], [other, this]] as const) if (!here.gl.dims["intercompany_partner"]?.some((v) => v.code === there.gl.entity.id)) here.gl.addDimValue("intercompany_partner", there.gl.entity.id, there.gl.entity.name || there.gl.entity.id, o.by);
    const a = this.sendKeyed({ date: o.date, lines: [["1600", o.amount, 0], [o.income, 0, o.amount]], ref: o.ref, by: o.by, key: `${key}:a`, src: "intercompany", dims: [{ intercompany_partner: other.gl.entity.id }, {}] });
    if (!a.ok) return a;
    const b = other.sendKeyed({ date: o.date, lines: [[o.cost, o.amount, 0], ["2700", 0, o.amount]], ref: o.ref, by: o.by, key: `${key}:b`, src: "intercompany", dims: [{}, { intercompany_partner: this.gl.entity.id }], ...(apart ? { currency: cur, rate: o.rate! } : {}) });
    if (!b.ok) { this.pending = this.pending.filter((p) => p.id !== a.id); this.drafts = this.drafts.filter((d) => d.pending !== a.id); return b; }   // both or neither are written
    return a;
  }
  /** Writes a keyed draft and submits it; with a segment dimension set, every segment is balanced on the clearing account first. */
  sendKeyed(o: { date: string; lines: Line[]; ref: string; by: string; key?: string; src?: string; dims?: Record<string, string>[]; currency?: string; rate?: Rate }): Result {
    if (o.key && (this.gl.posted(o.key) || this.drafts.some((d) => d.env.key === o.key))) return aclNo("gl_why_twice");
    let lines = o.lines, dims = o.dims;
    if (this.ctl.splitBy && dims) { const s = splitLines(lines, dims, this.ctl.splitBy); lines = s.lines; dims = s.dims; }
    const d = this.draftJournal({ date: o.date, lines, ref: o.ref, by: o.by, ...(o.key ? { key: o.key } : {}), ...(o.src ? { src: o.src } : {}), ...(dims ? { dims } : {}), ...(o.currency && o.rate ? { currency: o.currency, rate: o.rate } : {}) });
    if (!d.ok) { this.drafts = this.drafts.filter((x) => x.id !== d.id); return d; }
    const s = this.submitDraft(d.id!, o.by);
    if (!s.ok) { this.drafts = this.drafts.filter((x) => x.id !== d.id); return s; }
    const p = this.pending.find((x) => x.id === this.drafts.find((x2) => x2.id === d.id)!.pending)!;
    p.since = this.now();
    return aclYes(p.id);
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
  prepareOpening(o: { date: string; lines: Line[]; by: string; parties?: string[]; invoices?: (InvInfo | null)[] }): Result {
    const lp = (o.parties ?? []).map((x) => x.trim()), inv = (o.invoices ?? []).map((x) => x && x.no.trim() ? { no: x.no.trim(), date: x.date || o.date, due: x.due || x.date || o.date } : null);
    const bad = (aclDateOk(o.date) ? null : "acl_why_date") ?? this.linesProblem(o.lines) ?? (mayPost(o.date, this.lock) ? null : "acl_why_locked") ?? this.partyProblem(o.lines, lp)
      ?? (inv.some((x) => x && (!aclDateOk(x.date) || !aclDateOk(x.due) || x.due < x.date || x.date > o.date)) ? "acl_why_invoice_dates" : null)
      ?? (this.entries.some((e) => e.kind === "opening") || this.pending.some((p) => p.kind === "opening_balance") ? "acl_why_opening_once" : null);
    if (bad) return this.fail("acl_t_opening", bad);
    const id = this.id("p");
    this.pending.push({ id, kind: "opening_balance", date: o.date, lines: o.lines, ref: "", by: o.by, ...(lp.some(Boolean) ? { lp } : {}), ...(inv.some(Boolean) ? { inv } : {}) });
    this.step("acl_t_opening", {}, true, null);
    return aclYes(id);
  }
  /** A word key naming what a waiting item is, for screens and the trail. */
  adjWord(p: Pending): string { return p.adj ? `acl_adj_${p.adj}` : p.reval ? "acl_e_revaluation" : p.kind === "opening_balance" ? "acl_pk_opening_balance" : p.kind === "asset_in" || p.kind === "asset_review" || p.kind === "impairment" ? `acl_pk_${p.kind}` : p.asset ? "acl_pk_write_off" : ""; }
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
        return diff > 0 ? { lines: [["6810", diff, 0], ["1105", 0, diff]], why: null } : diff < 0 ? { lines: [["1105", -diff, 0], ["6810", 0, -diff]], why: null } : no("acl_why_no_change");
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
        const total = this.depreciationDue(o.date).reduce((s, x) => s + x.amount, 0);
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
    const am = adj === "depreciation" ? this.depreciationDue(o.date).map((x) => ({ id: x.asset.id, dep: x.amount })) : undefined;
    const working = adj === "allowance" ? this.eclWorkingLines(o.date) : undefined;
    this.pending.push({ id, kind: adj === "bad_debt" ? "write_off" : "manual_journal", date: o.date, lines, ref: "", by: o.by, adj, ...(adj === "bad_debt" ? { party: (o.customer ?? "").trim() } : {}),
      ...(am ? { am, upto: o.date } : {}), ...(working ? { working } : {}) });
    this.step("acl_t_adjustment", { what: `acl_adj_${adj}` }, true, null);
    return aclYes(id);
  }
  /** The doubtful-debts allowance now (a positive amount set against what customers owe). */
  allowanceNow(): number { return -this.balance("1105"); }

  // ---- currency revaluation at the month end (GL-002, ERP-01; catalog/gl.v1.json currency.revaluation) --------------------------
  /** Money in another currency on a day: for each account the revaluation reaches (and each customer or supplier on a party
   *  account), the amount in that currency and what it is booked at in this entity's currency, earlier revaluations included. */
  foreignOpen(currency: string, asOf: string): { account: string; party: string; foreign: number; booked: number }[] {
    const parentOf = (a: string): string => this.own.find((o) => o.code === a)?.parent ?? a, rows = new Map<string, { account: string; party: string; foreign: number; booked: number }>();
    for (const e of this.entries) {
      const tagged = e.cur?.code === currency, again = e.reval?.code === currency;
      if (e.date > asOf || (!tagged && !again) || !this.inLedger(e)) continue;
      e.lines.forEach(([a, d, c], i) => {
        if (!GL_REVAL.accounts.includes(parentOf(a))) return;
        const party = ACC_PARTY_ACCOUNTS.includes(parentOf(a)) ? (e.lp?.[i] || e.party || "").trim() : "", k = `${a}|${party}`;
        const r = rows.get(k) ?? { account: a, party, foreign: 0, booked: 0 };
        r.booked += d - c;
        if (tagged) r.foreign += (e.cur!.tx[i]?.[0] ?? 0) - (e.cur!.tx[i]?.[1] ?? 0);
        rows.set(k, r);
      });
    }
    return [...rows.values()].filter((r) => r.foreign !== 0 || r.booked !== 0).sort((a, b) => a.account.localeCompare(b.account) || a.party.localeCompare(b.party));
  }
  /** The revaluation of one currency at a month-end rate: each row's new value and difference, and the balanced lines (the net
   *  difference is one exchange gain or loss); or the reason it cannot be made. */
  revaluation(currency: string, rate: Rate, date: string): { rows: { account: string; party: string; foreign: number; booked: number; value: number; diff: number }[]; lines: Line[]; lp: string[]; gain: number; why: string | null } {
    const none = (why: string) => ({ rows: [], lines: [] as Line[], lp: [] as string[], gain: 0, why });
    const home = this.gl.entity.currency;
    if (!aclDateOk(date)) return none("acl_why_date");
    if (!isCurrency(currency) || currency === home) return none("gl_why_currency");
    if (!GL_RATE_SOURCES.includes(rate.source) || !glDayOk(rate.date) || rate.date > date || convert(1, currency, home, rate) === null) return none("gl_why_rate");
    const rows = this.foreignOpen(currency, date).map((r) => { const value = convert(r.foreign, currency, home, rate)!; return { ...r, value, diff: value - r.booked }; });
    const moved = rows.filter((r) => r.diff !== 0);
    if (!moved.length) return none("gl_why_reval_nothing");
    const lines: Line[] = moved.map((r) => [r.account, r.diff > 0 ? r.diff : 0, r.diff < 0 ? -r.diff : 0]), lp = moved.map((r) => r.party);
    const gain = moved.reduce((s, r) => s + r.diff, 0);
    if (gain > 0) { lines.push([GL_REVAL.gain, 0, gain]); lp.push(""); } else if (gain < 0) { lines.push([GL_REVAL.loss, -gain, 0]); lp.push(""); }
    return { rows, lines, lp, gain, why: null };
  }
  /** Prepares one currency's revaluation for a second person's approval: once per currency and day, its working kept with it. */
  prepareRevaluation(o: { date: string; currency: string; rate: Rate; by: string }): Result {
    const key = `reval:${o.currency}:${o.date}`;
    if (this.gl.posted(key) || this.pending.some((p) => p.reval?.code === o.currency && p.date === o.date)) return this.fail("acl_t_adjustment", "acl_why_waiting_already");
    if (aclDateOk(o.date) && !mayPost(o.date, this.lock)) return this.fail("acl_t_adjustment", "acl_why_locked");
    const r = this.revaluation(o.currency, o.rate, o.date);
    if (r.why) return this.fail("acl_t_adjustment", r.why);
    const id = this.id("p"), money = (n: number): string => aclFx(n, o.currency);
    this.pending.push({ id, kind: "manual_journal", date: o.date, lines: r.lines, ref: `${o.currency} ${o.rate.num}/${o.rate.den}`, by: o.by, lp: r.lp, reval: { code: o.currency, rate: { ...o.rate } }, env: { key, src: "revaluation" },
      working: r.rows.filter((x) => x.diff).map((x) => ({ key: "gl_reval_working", vars: { account: x.party ? `${x.account} · ${x.party}` : x.account, foreign: money(x.foreign), booked: x.booked, value: x.value, diff: x.diff } })) });
    this.step("acl_t_adjustment", { what: "acl_e_revaluation" }, true, null);
    return aclYes(id);
  }

  // ---- assets: the register drives every posting (bought, brought in, losing value each period, impaired, reviewed, sold) ----
  private assetProblem(o: { code: string; name: string; cost: number; residual: number; years: number; method: string; rateBp: number; date: string; useFrom?: string }, except = ""): string | null {
    const code = o.code.trim();
    return (o.name.trim() ? null : "acl_why_name") ?? (code ? null : "acl_why_asset_code") ?? (this.assets.some((x) => x.id !== except && x.code.toLowerCase() === code.toLowerCase()) || this.pending.some((p) => p.assetsIn?.some((x) => x.code.toLowerCase() === code.toLowerCase())) ? "acl_why_asset_code_taken" : null)
      ?? this.amountProblem(o.cost) ?? (aclWhole(o.residual) && o.residual >= 0 && o.residual < o.cost ? null : "acl_why_residual")
      ?? (Number.isInteger(o.years) && o.years >= 1 && o.years <= 100 ? null : "acl_why_years") ?? (ACC_ASSET_METHODS.includes(o.method) ? null : "acl_why_method")
      ?? (o.method === "reducing_balance" && !(aclWhole(o.rateBp) && o.rateBp > 0 && o.rateBp <= 10000) ? "acl_why_rate" : null)
      ?? (aclDateOk(o.date) && (!o.useFrom || (aclDateOk(o.useFrom) && o.useFrom >= o.date)) ? null : "acl_why_use_date");
  }
  private newAsset(o: { code: string; name: string; category?: string; supplier?: string; invoice?: string; location?: string; condition?: string; notes?: string; cost: number; residual: number; years: number; method: string; rateBp: number; date: string; useFrom?: string }, soFar = 0, imp = 0, asAt = ""): Asset {
    const useFrom = o.useFrom || o.date, total = o.years * 12;
    // brought in with loss of value so far: the schedule starts again from the month after that date, on what is left, over the life left
    const used = asAt ? Math.min(total, depMonths(ACL_B, useFrom, asAt)) : 0, from = asAt ? addMonths(`${asAt.slice(0, 8)}01`, 1) : useFrom;
    const base = o.cost - soFar - imp, residual = Math.min(o.residual, base);
    return { id: this.id("a"), code: o.code.trim(), name: o.name.trim(), category: (o.category ?? "").trim(), supplier: (o.supplier ?? "").trim(), invoice: (o.invoice ?? "").trim(), location: (o.location ?? "").trim(),
      condition: o.condition && ACC_ASSET_CONDITIONS.includes(o.condition) ? o.condition : "in_use", notes: (o.notes ?? "").trim(), cost: o.cost, residual: o.residual, years: o.years, method: o.method, rateBp: o.rateBp,
      date: o.date, useFrom, so_far: soFar, imp, disposed: false, anchor: { from, base, residual, months: Math.max(0, total - used), method: o.method, rate_bp: o.rateBp, done: 0 }, depTo: asAt, tests: [], reviews: [] };
  }
  /** Buys an asset: paid now (cash, bank, mobile money, card) or on a supplier's invoice (credit), which is owed to that supplier
   *  as an approved bill until the payment run settles it. Loss of value starts on the date it is ready for use. */
  buyAsset(o: { date: string; code?: string; name: string; category?: string; supplier?: string; invoice?: string; location?: string; useFrom?: string; cost: number; residual: number; years: number; method: string; rateBp: number; way: Way; taxBp?: number; by: string }): Result {
    const code = (o.code ?? "").trim(), supplier = (o.supplier ?? "").trim();
    const bad = this.assetProblem({ ...o, code }) ?? (o.way === "credit" && !supplier ? "acl_why_supplier" : null) ?? (o.way === "credit" && !(o.invoice ?? "").trim() ? "acl_why_invoice_no" : null);
    if (bad) return this.fail("acl_t_asset", bad);
    const a = this.newAsset({ ...o, code });
    let r: Result;
    if (o.way === "credit") {
      const tax = taxOf(o.cost, o.taxBp ?? 0), number = (o.invoice ?? "").trim(), terms = this.supplierTerms(supplier), due = dueAfter(o.date, terms);
      if (this.bills.some((b) => b.state !== "void" && b.supplier.toLowerCase() === supplier.toLowerCase() && b.number.toLowerCase() === number.toLowerCase())) return this.fail("acl_t_asset", "acl_why_duplicate_bill");
      const ls: Line[] = [["1500", o.cost, 0], ...(tax ? [["1400", tax, 0] as Line] : []), ["2000", 0, o.cost + tax]];
      r = this.post("asset", o.date, `${a.code} ${a.name}`, ls, o.by, null, null, supplier, due, [], { inv: ls.map(([acc]) => acc === "2000" ? { no: number, date: o.date, due } : null), am: [{ id: a.id, cost: o.cost }] });
      if (r.ok) this.bills.push({ id: this.id("b"), number, supplier, account: "1500", net: o.cost, tax, taxBp: o.taxBp ?? 0, date: o.date, due, terms, state: "approved", by: o.by, approvedBy: o.by, entry: r.id, lines: [], approved: o.cost, paid: 0, hold: null, flags: ["asset"] });
    } else r = this.post("asset", o.date, `${a.code} ${a.name}`, [["1500", o.cost, 0], [ACC_WAY_ACCOUNT[o.way], 0, o.cost]], o.by, null, null, "", "", [], { am: [{ id: a.id, cost: o.cost }] });
    if (r.ok) this.assets.push(a);
    this.step(r.ok ? "acl_t_asset" : "acl_t_refused", { name: `${a.code} ${a.name}`, amount: o.cost, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** Brings in assets the business already had (a register moved in): each with its own history. Their cost, loss of value so far
   *  and impairment so far go in as opening balances against 3900, never as a payment, and wait for a second person. */
  prepareAssetsIn(rows: readonly { code: string; name: string; category?: string; supplier?: string; invoice?: string; location?: string; condition?: string; date: string; useFrom?: string; cost: number; residual: number; years: number; method: string; rateBp: number; soFar: number; imp?: number; asAt: string }[], o: { date: string; by: string }): { id: string | null; why: (string | null)[] } {
    const why: (string | null)[] = [], taken = new Set<string>(), add: Asset[] = [];
    for (const r of rows) {
      const k = r.code.trim().toLowerCase();
      const w = this.assetProblem(r) ?? (taken.has(k) ? "acl_why_asset_code_taken" : null) ?? (aclWhole(r.soFar) && r.soFar >= 0 && aclWhole(r.imp ?? 0) && (r.imp ?? 0) >= 0 && r.soFar + (r.imp ?? 0) <= r.cost - Math.min(r.residual, r.cost) ? null : "acl_why_so_far")
        ?? (aclDateOk(r.asAt) && r.asAt <= o.date && r.asAt >= r.date ? null : "acl_why_as_at");
      why.push(w); taken.add(k);
      if (!w) add.push(this.newAsset(r, r.soFar, r.imp ?? 0, r.asAt));
    }
    if (why.some(Boolean) || !add.length) { this.fail("acl_t_assets_in", why.find(Boolean) ?? "acl_why_nothing"); return { id: null, why }; }
    if (!aclDateOk(o.date) || !mayPost(o.date, this.lock)) { this.fail("acl_t_assets_in", aclDateOk(o.date) ? "acl_why_locked" : "acl_why_date"); return { id: null, why: rows.map(() => null) }; }
    const cost = add.reduce((s, x) => s + x.cost, 0), dep = add.reduce((s, x) => s + x.so_far, 0), imp = add.reduce((s, x) => s + x.imp, 0);
    const lines: Line[] = [["1500", cost, 0], ...(dep ? [["1510", 0, dep] as Line] : []), ...(imp ? [["1520", 0, imp] as Line] : []), ["3900", 0, cost - dep - imp]];
    const id = this.id("p");
    this.pending.push({ id, kind: "asset_in", date: o.date, lines, ref: "", by: o.by, assetsIn: add, am: add.map((x) => ({ id: x.id, cost: x.cost, dep: x.so_far, imp: x.imp })) });
    this.step("acl_t_assets_in", { n: add.length, amount: cost }, true, null);
    return { id, why };
  }
  /** What an asset is carried at now: cost less loss of value so far and impairment so far. */
  carrying = (a: Asset): number => a.cost - a.so_far - a.imp;
  /** The loss of value each asset has not yet been charged up to a date (the period's depreciation), by the business's convention. */
  depreciationDue(upto: string): { asset: Asset; amount: number }[] {
    if (!aclDateOk(upto)) return [];
    return this.assets.filter((a) => !a.disposed && !this.pending.some((p) => p.asset === a.id || p.am?.some((m) => m.id === a.id && p.adj === "depreciation")))
      .map((a) => ({ asset: a, amount: Math.max(0, depreciationTo(ACL_B, a.anchor, upto) - a.anchor.done) })).filter((x) => x.amount > 0);
  }
  /** Kept for screens that ask what one asset would be charged up to a date. */
  nextDepreciation(a: Asset, upto = ""): number { return a.disposed ? 0 : Math.max(0, depreciationTo(ACL_B, a.anchor, upto || aclMonthEnd(a.depTo && a.depTo >= a.useFrom ? addMonths(a.depTo, 1) : a.useFrom)) - a.anchor.done); }
  /** Selling or writing off an asset: loss of value is charged up to the day it goes, then its cost, loss of value so far and
   *  impairment so far leave the books and the gain or loss is posted (two people; the approver sees every line first). */
  disposalLines(id: string, o: { date: string; proceeds: number; way: Way; customer?: string }): { lines: Line[]; catchUp: number; gain: number; why: string | null } {
    const a = this.assets.find((x) => x.id === id), no = (why: string) => ({ lines: [] as Line[], catchUp: 0, gain: 0, why });
    if (!a || a.disposed || this.pending.some((p) => p.asset === id)) return no("acl_why_state");
    if (!aclWhole(o.proceeds) || o.proceeds < 0) return no("acl_why_amount");
    if (!aclDateOk(o.date)) return no("acl_why_date");
    if (o.date < a.date) return no("acl_why_use_date");
    if (o.way === "credit" && !(o.customer ?? "").trim()) return no("acl_why_customer");
    const catchUp = Math.max(0, depreciationTo(ACL_B, a.anchor, o.date) - a.anchor.done), dep = a.so_far + catchUp, gain = o.proceeds + dep + a.imp - a.cost;
    const lines: Line[] = [...(catchUp ? [["6500", catchUp, 0], ["1510", 0, catchUp]] as Line[] : []), ...(o.proceeds ? [[ACC_WAY_ACCOUNT[o.way], o.proceeds, 0] as Line] : []),
      ...(dep ? [["1510", dep, 0] as Line] : []), ...(a.imp ? [["1520", a.imp, 0] as Line] : []), ["1500", 0, a.cost], ...(gain > 0 ? [["4200", 0, gain] as Line] : gain < 0 ? [["6900", -gain, 0] as Line] : [])];
    return { lines, catchUp, gain, why: null };
  }
  prepareDisposal(id: string, o: { date: string; proceeds: number; way: Way; by: string; customer?: string }): Result {
    const a = this.assets.find((x) => x.id === id);
    const { lines, catchUp, gain, why } = this.disposalLines(id, o);
    if (why) return why === "acl_why_state" ? aclNo(why) : this.fail("acl_t_disposal", why);
    if (!mayPost(o.date, this.lock)) return this.fail("acl_t_disposal", "acl_why_locked");
    const pid = this.id("p"), customer = (o.customer ?? "").trim();
    this.pending.push({ id: pid, kind: "write_off", date: o.date, lines, ref: `${a!.code} ${a!.name}`, by: o.by, asset: id, gain, am: [...(catchUp ? [{ id, dep: catchUp }] : []), { id, cost: -a!.cost, dep: -(a!.so_far + catchUp), imp: -a!.imp }],
      ...(o.way === "credit" ? { lp: lines.map(([acc]) => acc === "1100" ? customer : "") } : {}) });
    this.step("acl_t_disposal", { name: `${a!.code} ${a!.name}` }, true, null);
    return aclYes(pid);
  }
  /** An impairment test: always kept (carrying amount, recoverable amount, basis, note); when the carrying amount is higher, the
   *  difference is prepared as an impairment loss for a second person. Depreciation must be up to date first. */
  impairmentTest(id: string, o: { date: string; recoverable: number; basis: string; note: string; by: string }): Result {
    const a = this.assets.find((x) => x.id === id);
    if (!a || a.disposed || this.pending.some((p) => p.asset === id)) return aclNo("acl_why_state");
    const bad = (aclDateOk(o.date) ? null : "acl_why_date") ?? (aclWhole(o.recoverable) && o.recoverable >= 0 ? null : "acl_why_amount") ?? (ACC_IMPAIR_BASES.includes(o.basis) ? null : "acl_why_basis")
      ?? (depreciationTo(ACL_B, a.anchor, o.date) > a.anchor.done ? "acl_why_dep_first" : depreciationTo(ACL_B, a.anchor, o.date) < a.anchor.done ? "acl_why_charged_past" : null);
    if (bad) return this.fail("acl_t_impairment", bad);
    const carrying = this.carrying(a), loss = Math.max(0, carrying - o.recoverable);
    a.tests.push({ date: o.date, carrying, recoverable: o.recoverable, basis: o.basis, note: o.note.trim(), loss, by: o.by });
    if (!loss) { this.step("acl_t_impairment_none", { name: `${a.code} ${a.name}`, amount: carrying }, true, null); return aclYes(a.id); }
    if (!mayPost(o.date, this.lock)) return this.fail("acl_t_impairment", "acl_why_locked");
    const pid = this.id("p");
    this.pending.push({ id: pid, kind: "impairment", date: o.date, lines: [["6910", loss, 0], ["1520", 0, loss]], ref: `${a.code} ${a.name}`, by: o.by, asset: id, am: [{ id, imp: loss }] });
    this.step("acl_t_impairment", { name: `${a.code} ${a.name}`, amount: loss }, true, null);
    return aclYes(pid);
  }
  /** After an approved impairment the schedule starts again on the lower carrying amount, over the life left. */
  private applyImpairment(p: Pending): void {
    const a = this.assets.find((x) => x.id === p.asset), loss = p.am?.[0]?.imp ?? 0;
    if (!a) return;
    a.imp += loss; this.rebase(a, p.date);
  }
  /** Restarts an asset's schedule from the month after a date, on its carrying amount then, over its life left. */
  private rebase(a: Asset, date: string, years = a.years, residual = a.residual): void {
    const used = depMonths(ACL_B, a.useFrom, date), base = this.carrying(a);
    a.years = years; a.residual = residual;
    a.anchor = { from: addMonths(`${date.slice(0, 8)}01`, 1), base, residual: Math.min(residual, base), months: Math.max(0, years * 12 - used), method: a.method, rate_bp: a.rateBp, done: 0 };
    if (date > a.depTo) a.depTo = date;
  }
  /** A change of useful life or residual value (a change of estimate): applied from then on, with a reason, after a second person. */
  prepareReview(id: string, o: { date: string; years: number; residual: number; reason: string; by: string; method?: string; rateBp?: number }): Result {
    const a = this.assets.find((x) => x.id === id);
    if (!a || a.disposed || this.pending.some((p) => p.asset === id)) return aclNo("acl_why_state");
    const bad = (aclDateOk(o.date) ? null : "acl_why_date") ?? (o.reason.trim() ? null : "acl_why_reason") ?? (Number.isInteger(o.years) && o.years >= 1 && o.years <= 100 ? null : "acl_why_years")
      ?? (depMonths(ACL_B, a.useFrom, o.date) >= o.years * 12 ? "acl_why_life_used" : null) ?? (aclWhole(o.residual) && o.residual >= 0 && o.residual <= this.carrying(a) ? null : "acl_why_residual")
      ?? (o.method !== undefined && !ACC_ASSET_METHODS.includes(o.method) ? "acl_why_method" : null)
      ?? (o.method === "reducing_balance" && !(aclWhole(o.rateBp ?? 0) && (o.rateBp ?? 0) > 0 && (o.rateBp ?? 0) <= 10000) ? "acl_why_rate" : null)
      ?? (o.years === a.years && o.residual === a.residual && (o.method === undefined || (o.method === a.method && (o.rateBp ?? 0) === a.rateBp)) ? "acl_why_no_change" : null) ?? (depreciationTo(ACL_B, a.anchor, o.date) > a.anchor.done ? "acl_why_dep_first" : depreciationTo(ACL_B, a.anchor, o.date) < a.anchor.done ? "acl_why_charged_past" : null);
    if (bad) return this.fail("acl_t_review", bad);
    const pid = this.id("p");
    this.pending.push({ id: pid, kind: "asset_review", date: o.date, lines: [], ref: `${a.code} ${a.name}`, by: o.by, asset: id, review: { years: o.years, residual: o.residual, reason: o.reason.trim(), ...(o.method !== undefined && (o.method !== a.method || (o.rateBp ?? 0) !== a.rateBp) ? { method: o.method, rateBp: o.rateBp ?? 0 } : {}) } });
    this.step("acl_t_review", { name: `${a.code} ${a.name}` }, true, null);
    return aclYes(pid);
  }
  private applyReview(p: Pending, who: string): Result {
    const a = this.assets.find((x) => x.id === p.asset);
    if (!a || !p.review || a.disposed) return aclNo("acl_why_state");
    if (!twoPerson(ACL_B, "manual_journal", p.by, who).ok) return aclNo("acl_why_own");
    a.reviews.push({ date: p.date, years: p.review.years, residual: p.review.residual, reason: p.review.reason, by: p.by, ...(p.review.method ? { method: p.review.method } : {}) });
    if (p.review.method) { a.method = p.review.method; a.rateBp = p.review.rateBp ?? 0; }
    this.rebase(a, p.date, p.review.years, p.review.residual);
    return aclYes(a.id);
  }
  /** Settles construction in progress (1530) into the register: each row becomes an asset (a component when it names its parent),
   *  with its own life and method, ready for use from its own date. The settled cost leaves 1530 and waits for a second person;
   *  the caller has checked that it is no more than what the project holds (catalog/fixed.v1.json cip). */
  prepareSettlement(rows: readonly { code: string; name: string; category?: string; location?: string; useFrom: string; cost: number; residual: number; years: number; method: string; rateBp: number; parent?: string; custodian?: string; costCentre?: string }[], o: { date: string; by: string; ref: string }): { id: string | null; why: (string | null)[] } {
    const why: (string | null)[] = [], taken = new Set<string>(), add: Asset[] = [];
    for (const r of rows) {
      const k = r.code.trim().toLowerCase();
      const w = this.assetProblem({ ...r, date: o.date }) ?? (taken.has(k) ? "acl_why_asset_code_taken" : null);
      why.push(w); taken.add(k);
      if (!w) add.push({ ...this.newAsset({ ...r, date: o.date }), ...(r.parent?.trim() ? { parent: r.parent.trim() } : {}), ...(r.custodian?.trim() ? { custodian: r.custodian.trim() } : {}), ...(r.costCentre?.trim() ? { costCentre: r.costCentre.trim() } : {}) });
    }
    if (why.some(Boolean) || !add.length) { this.fail("acl_t_settle", why.find(Boolean) ?? "acl_why_nothing"); return { id: null, why }; }
    if (!aclDateOk(o.date) || !mayPost(o.date, this.lock)) { this.fail("acl_t_settle", aclDateOk(o.date) ? "acl_why_locked" : "acl_why_date"); return { id: null, why: rows.map(() => null) }; }
    const cost = add.reduce((x, a) => x + a.cost, 0), id = this.id("p");
    this.pending.push({ id, kind: "asset_in", src: "settle", date: o.date, lines: [["1500", cost, 0], ["1530", 0, cost]], ref: o.ref, by: o.by, assetsIn: add, am: add.map((x) => ({ id: x.id, cost: x.cost })) });
    this.step("acl_t_settle", { n: add.length, amount: cost }, true, null);
    return { id, why };
  }
  /** A revaluation to fair value (the revaluation model): depreciation must be up to date first. The loss of value and impairment
   *  so far are set against cost, cost becomes the fair value, an increase first reverses this asset's earlier revaluation loss
   *  (6920) and the rest goes to the revaluation surplus (3500); a decrease first uses this asset's surplus and the rest is a loss
   *  (6920). It waits for a second person; the schedule then starts again on the fair value over the life left. */
  prepareAssetRevaluation(id: string, o: { date: string; fair: number; basis: string; note: string; by: string }): Result {
    const a = this.assets.find((x) => x.id === id);
    if (!a || a.disposed || this.pending.some((p) => p.asset === id)) return aclNo("acl_why_state");
    const bad = (aclDateOk(o.date) ? null : "acl_why_date") ?? (aclWhole(o.fair) && o.fair >= 0 ? null : "acl_why_amount") ?? (ACC_IMPAIR_BASES.includes(o.basis) ? null : "acl_why_basis")
      ?? (o.note.trim() ? null : "acl_why_reason")
      ?? (depreciationTo(ACL_B, a.anchor, o.date) > a.anchor.done ? "acl_why_dep_first" : depreciationTo(ACL_B, a.anchor, o.date) < a.anchor.done ? "acl_why_charged_past" : null)
      ?? (mayPost(o.date, this.lock) ? null : "acl_why_locked");
    if (bad) return this.fail("acl_t_revalue", bad);
    const carrying = this.carrying(a), diff = o.fair - carrying, held = a.surplus ?? 0, lost = a.revLoss ?? 0;
    const back = diff > 0 ? Math.min(diff, lost) : 0, surplus = diff > 0 ? diff - back : -Math.min(-diff, held), loss = diff < 0 ? -diff - Math.min(-diff, held) : -back;
    const lines: Line[] = [...(a.so_far ? [["1510", a.so_far, 0] as Line] : []), ...(a.imp ? [["1520", a.imp, 0] as Line] : []),
      ...(o.fair > a.cost ? [["1500", o.fair - a.cost, 0] as Line] : o.fair < a.cost ? [["1500", 0, a.cost - o.fair] as Line] : []),
      ...(surplus > 0 ? [["3500", 0, surplus] as Line] : surplus < 0 ? [["3500", -surplus, 0] as Line] : []),
      ...(loss > 0 ? [["6920", loss, 0] as Line] : loss < 0 ? [["6920", 0, -loss] as Line] : [])];
    const pid = this.id("p");
    this.pending.push({ id: pid, kind: "asset_reval", date: o.date, lines, ref: `${a.code} ${a.name}`, by: o.by, asset: id, am: [{ id, cost: o.fair - a.cost, dep: -a.so_far, imp: -a.imp }],
      revalue: { fair: o.fair, surplus, loss, basis: o.basis, note: o.note.trim() } });
    this.step("acl_t_revalue", { name: `${a.code} ${a.name}`, amount: o.fair }, true, null);
    return aclYes(pid);
  }
  private applyRevaluation(p: Pending, who: string): void {
    const a = this.assets.find((x) => x.id === p.asset), v = p.revalue;
    if (!a || !v) return;
    (a.revals ??= []).push({ date: p.date, fair: v.fair, carrying: this.carrying(a), basis: v.basis, note: v.note, by: `${p.by}/${who}` });
    a.surplus = (a.surplus ?? 0) + v.surplus; a.revLoss = (a.revLoss ?? 0) + v.loss;
    a.cost = v.fair; a.so_far = 0; a.imp = 0;
    this.rebase(a, p.date);
  }
  /** Moves an asset to another location, custodian or cost centre from a day on; the history is kept in the trail. */
  moveAsset(id: string, o: { location?: string; custodian?: string; costCentre?: string }): Result {
    const a = this.assets.find((x) => x.id === id);
    if (!a || a.disposed) return aclNo("acl_why_state");
    if (o.location !== undefined) a.location = o.location.trim();
    if (o.custodian !== undefined) a.custodian = o.custodian.trim();
    if (o.costCentre !== undefined) a.costCentre = o.costCentre.trim();
    this.step("acl_t_moved", { name: `${a.code} ${a.name}` }, true, null);
    return aclYes(id);
  }
  /** An asset's condition and notes (in use, idle, obsolete, broken down, under repair): kept with who and when in the trail. */
  setCondition(id: string, condition: string, notes: string): Result {
    const a = this.assets.find((x) => x.id === id);
    if (!a) return aclNo("acl_why_state");
    if (!ACC_ASSET_CONDITIONS.includes(condition)) return aclNo("acl_why_condition");
    a.condition = condition; a.notes = notes.trim();
    this.step("acl_t_condition", { name: `${a.code} ${a.name}`, what: `acl_cond_${condition}` }, true, null);
    return aclYes(id);
  }
  /** Assets fully depreciated and still held: worth reviewing (still in use, or to write off). */
  fullyDepreciated(): Asset[] { return this.assets.filter((a) => !a.disposed && this.carrying(a) <= a.residual); }
  /** The fixed asset movement schedule for a period, asset by asset: opening, additions, disposals and closing cost; opening loss
   *  of value, the period's charge, what left on disposal and closing; impairment the same way; and the value left. The totals are
   *  checked against accounts 1500, 1510 and 1520 at the end of the period. */
  assetMovements(from: string, to: string) {
    const rows = this.assets.map((a) => {
      const r = { asset: a, cost_open: 0, cost_add: 0, cost_out: 0, cost_rev: 0, dep_open: 0, dep_charge: 0, dep_out: 0, dep_rev: 0, imp_open: 0, imp_charge: 0, imp_out: 0, imp_rev: 0, cost_close: 0, dep_close: 0, imp_close: 0, value: 0 };
      for (const e of this.entries) for (const m of e.am ?? []) {
        if (m.id !== a.id || e.date > to) continue;
        const c = m.cost ?? 0, d = m.dep ?? 0, i = m.imp ?? 0;
        // what was there before the period, and a register brought in, is the opening position
        if (e.date < from || e.kind === "asset_in") { r.cost_open += c; r.dep_open += d; r.imp_open += i; continue; }
        if (e.kind === "asset_reval") { r.cost_rev += c; r.dep_rev += d; r.imp_rev += i; continue; }
        if (c > 0) r.cost_add += c; else r.cost_out -= c;
        if (d > 0) r.dep_charge += d; else r.dep_out -= d;
        if (i > 0) r.imp_charge += i; else r.imp_out -= i;
      }
      r.cost_close = r.cost_open + r.cost_add - r.cost_out + r.cost_rev; r.dep_close = r.dep_open + r.dep_charge - r.dep_out + r.dep_rev; r.imp_close = r.imp_open + r.imp_charge - r.imp_out + r.imp_rev; r.value = r.cost_close - r.dep_close - r.imp_close;
      return r;
    });
    const sum = (k: keyof typeof rows[number]) => rows.reduce((s, r) => s + (typeof r[k] === "number" ? r[k] as number : 0), 0);
    const tb = this.tb(to), ledger = { cost: tb["1500"] ?? 0, dep: tb["1510"] ?? 0, imp: tb["1520"] ?? 0 };
    const total = { cost_close: sum("cost_close"), dep_close: sum("dep_close"), imp_close: sum("imp_close") };
    return { rows, totals: Object.fromEntries((["cost_open", "cost_add", "cost_out", "cost_rev", "cost_close", "dep_open", "dep_charge", "dep_out", "dep_rev", "dep_close", "imp_open", "imp_charge", "imp_out", "imp_rev", "imp_close", "value"] as const).map((k) => [k, sum(k)])) as Record<string, number>,
      ledger, agrees: total.cost_close === ledger.cost && total.dep_close === ledger.dep && total.imp_close === ledger.imp };
  }

  // ---- customers and suppliers: the lists behind the control accounts -----------------------------------------------------
  /** `only` reads one customer or supplier, so a large business does not wait for the lists of all the others. */
  private partyMoves(account: string, sign: 1 | -1, only?: string): Map<string, { date: string; due: string; amount: number }[]> {
    const m = new Map<string, { date: string; due: string; amount: number }[]>();
    for (const e of this.entries) e.lines.forEach(([a, d, c], i) => {
      const who = e.lp?.[i] || e.party;
      if (a !== account || !who || (only !== undefined && who !== only)) return;
      const list = m.get(who) ?? []; list.push({ date: e.date, due: e.due, amount: sign * (d - c) }); m.set(who, list);
    });
    return m;
  }
  owedBy = (customer: string): number => (this.partyMoves("1100", 1, customer).get(customer) ?? []).reduce((s, x) => s + x.amount, 0);
  owedTo = (supplier: string): number => (this.partyMoves("2000", -1, supplier).get(supplier) ?? []).reduce((s, x) => s + x.amount, 0);
  private base = (a: string): string => this.own.find((o) => o.code === a)?.parent ?? a;
  /** Every invoice or bill on a customer or supplier account as at a day, with what is still open on it: receipts, payments and
   *  credit notes settle the items they were allocated to; anything left unallocated settles the oldest (and is counted). */
  openItems(side: "customers" | "suppliers", asOf = "9999-12-31", only?: string): { items: OpenItem[]; unallocated: Record<string, number>; onAccount: Record<string, number> } {
    const acct = side === "customers" ? "1100" : "2000", sign = side === "customers" ? 1 : -1;
    const items = new Map<string, OpenItem>(), credits: { party: string; amount: number; alloc: Alloc[]; date: string }[] = [];
    for (const e of this.entries) {
      if (e.date > asOf) continue;
      let credit = 0; const who = (i: number) => e.lp?.[i] || e.party;
      e.lines.forEach(([a, d, c], i) => {
        if (!who(i) || (only !== undefined && who(i) !== only) || this.base(a) !== acct) return;
        const v = sign * (d - c);
        if (v > 0) { const inv = e.inv?.[i]; items.set(`${e.id}#${i}`, { item: `${e.id}#${i}`, party: who(i), no: inv?.no || e.ref || String(e.no), date: inv?.date || e.date, due: inv?.due || e.due || e.date, amount: v, open: v, late: 0, bucket: 0, disputed: 0 }); }
        else if (v < 0) credit += -v;
      });
      if (credit && (only === undefined || (e.lp?.find(Boolean) || e.party) === only)) credits.push({ party: e.lp?.find(Boolean) || e.party, amount: credit, alloc: e.alloc ?? [], date: e.date });
    }
    const unallocated: Record<string, number> = {}, onAccount: Record<string, number> = {};
    for (const c of credits) {
      let left = c.amount;
      for (const x of c.alloc) { const it = items.get(x.item); if (!it || it.party !== c.party) continue; const n = Math.min(x.amount, it.open, left); it.open -= n; left -= n; }
      if (left > 0) {
        const mine = [...items.values()].filter((it) => it.party === c.party && it.open > 0).sort((p, q) => p.due.localeCompare(q.due) || p.date.localeCompare(q.date));
        for (const it of mine) { const n = Math.min(it.open, left); it.open -= n; left -= n; unallocated[c.party] = (unallocated[c.party] ?? 0) + n; if (!left) break; }
        if (left > 0) onAccount[c.party] = (onAccount[c.party] ?? 0) + left;
      }
    }
    const out = [...items.values()].filter((it) => it.open > 0);
    for (const it of out) {
      it.late = aclDay(asOf === "9999-12-31" ? it.due : asOf) - aclDay(it.due);
      it.bucket = it.late <= 0 ? 0 : it.late <= 30 ? 1 : it.late <= 60 ? 2 : it.late <= 90 ? 3 : 4;
      it.disputed = Math.min(it.open, this.disputes.filter((d) => d.state === "open" && d.item === it.item).reduce((s2, d) => s2 + d.amount, 0));
    }
    return { items: out.sort((p, q) => p.party.localeCompare(q.party) || p.due.localeCompare(q.due) || p.no.localeCompare(q.no)), unallocated, onAccount };
  }
  /** An open item found by its invoice or bill number (or its key) for one customer or supplier. */
  findItem(acct: string, party: string, no: string): OpenItem | null {
    const n = no.trim().toLowerCase();
    return this.openItems(acct === "1100" ? "customers" : "suppliers", undefined, party).items.find((it) => it.party === party && (it.item === no || it.no.toLowerCase() === n)) ?? null;
  }
  /** How an amount settles one customer's or supplier's open items: the named invoices first, then the oldest due. */
  private allocate(acct: string, party: string, amount: number, named: readonly string[], asOf: string): Alloc[] {
    const items = this.openItems(acct === "1100" ? "customers" : "suppliers", asOf, party).items.filter((it) => it.party === party);
    const order = [...named.map((n) => items.find((it) => it.item === n || it.no.toLowerCase() === n.trim().toLowerCase())).filter((x): x is OpenItem => !!x), ...items];
    const out: Alloc[] = [], seen = new Set<string>(); let left = amount;
    for (const it of order) { if (seen.has(it.item) || left <= 0) continue; seen.add(it.item); const n = Math.min(it.open, left); if (n > 0) { out.push({ item: it.item, amount: n }); left -= n; } }
    return out;
  }
  /** Each customer's or supplier's balance as at a day, aged by days past the due date, with what is disputed. */
  aged(side: "customers" | "suppliers", asOf: string): { party: string; total: number; buckets: [number, number, number, number, number]; disputed: number }[] {
    const m = new Map<string, { party: string; total: number; buckets: [number, number, number, number, number]; disputed: number }>();
    for (const it of this.openItems(side, asOf).items) {
      const r = m.get(it.party) ?? { party: it.party, total: 0, buckets: [0, 0, 0, 0, 0], disputed: 0 };
      r.buckets[it.bucket]! += it.open; r.total += it.open; r.disputed += it.disputed; m.set(it.party, r);
    }
    return [...m.values()].sort((x, y) => y.total - x.total);
  }
  /** Every receipt and payment with the invoices it settled (the allocation register). */
  allocations(side: "customers" | "suppliers"): { entry: Posted; party: string; amount: number; items: { no: string; amount: number }[]; unallocated: number }[] {
    const acct = side === "customers" ? "1100" : "2000", sign = side === "customers" ? 1 : -1, nos = new Map<string, string>();
    for (const e of this.entries) e.lines.forEach(([a], i) => { if (this.base(a) === acct) nos.set(`${e.id}#${i}`, e.inv?.[i]?.no || e.ref || String(e.no)); });
    return this.entries.flatMap((e) => {
      const amount = e.lines.reduce((s2, [a, d, c]) => this.base(a) === acct && sign * (d - c) < 0 ? s2 - sign * (d - c) : s2, 0);
      if (!amount) return [];
      const items = (e.alloc ?? []).map((x) => ({ no: nos.get(x.item) ?? x.item, amount: x.amount }));
      return [{ entry: e, party: e.lp?.find(Boolean) || e.party, amount, items, unallocated: amount - items.reduce((s2, x) => s2 + x.amount, 0) }];
    });
  }
  /** A credit note on a customer's invoice: names the invoice and the reason, can never take more than is open on it, lowers the
   *  customer's balance and shows as sales returns against income (4050), with its tax. */
  creditNote(o: { date: string; customer: string; invoice: string; net: number; taxBp: number; reason: string; ref: string; by: string }): Result {
    const customer = o.customer.trim(), it = customer ? this.findItem("1100", customer, o.invoice) : null, tax = taxOf(o.net, o.taxBp), total = o.net + tax;
    const bad = this.amountProblem(o.net) ?? (customer ? null : "acl_why_customer") ?? (it ? null : "acl_why_no_invoice") ?? (o.reason.trim() ? null : "acl_why_reason")
      ?? (it && total > it.open ? "acl_why_more_than_open" : null);
    if (bad) return this.fail("acl_t_credit_note", bad);
    const r = this.post("credit_note", o.date, o.ref.trim() || `${it!.no}`, [["4050", o.net, 0], ...(tax ? [["2100", tax, 0] as Line] : []), ["1100", 0, total]], o.by, null, null, customer, "", [], { alloc: [{ item: it!.item, amount: total }] });
    if (r.ok) for (const d of this.disputes) if (d.state === "open" && d.item === it!.item && d.amount > it!.open - total) d.amount = Math.max(0, it!.open - total);
    this.step(r.ok ? "acl_t_credit_note" : "acl_t_refused", { amount: total, no: it!.no, why: r.why ?? o.reason }, r.ok, r.id);
    return r;
  }
  // ---- documents from LynkInv and LynkStock (order to cash, enterprise step 3) ---------------------------------------------------
  /** An invoice made by LynkInv from delivered goods: several sales lines and several taxes, owed by the payer as one open item
   *  numbered by the invoice. An invoice number posts once. */
  invoiceFromSales(o: { date: string; customer: string; due: string; no: string; income: readonly [string, number][]; taxes: readonly [string, number][]; by: string }): Result {
    const customer = o.customer.trim(), net = o.income.reduce((s, [, n]) => s + n, 0), tax = o.taxes.reduce((s, [, n]) => s + n, 0);
    const bad = (customer ? null : "acl_why_customer") ?? (o.no.trim() ? null : "acl_why_ref") ?? this.amountProblem(net + tax)
      ?? (o.income.concat(o.taxes).some(([a, n]) => !this.isAccount(a) || !aclWhole(n) || n < 0) ? "acl_why_account" : null)
      ?? (this.entries.some((e) => e.kind === "sales_invoice" && e.ref === o.no.trim()) ? "acl_why_twice" : null)
      ?? (!aclDateOk(o.due) || o.due < o.date ? "acl_why_date" : null);
    if (bad) return this.fail("acl_t_sale", bad);
    const lines: Line[] = [["1100", net + tax, 0], ...o.income.filter(([, n]) => n).map(([a, n]) => [a, 0, n] as Line), ...o.taxes.filter(([, n]) => n).map(([a, n]) => [a, 0, n] as Line)];
    const r = this.post("sales_invoice", o.date, o.no.trim(), lines, o.by, null, null, customer, o.due);
    this.step(r.ok ? "acl_t_sale" : "acl_t_refused", { amount: net + tax, way: "credit", why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** Cost of goods leaving at a delivery (positive) or coming back with a good return (negative), from LynkStock; one posting per
   *  delivery or return number. */
  stockCost(o: { date: string; ref: string; amount: number; by: string }): Result {
    if (!aclWhole(o.amount) || !o.amount) return aclNo("acl_why_amount");
    if (!o.ref.trim() || this.entries.some((e) => e.kind === "stock_cost" && e.ref === o.ref.trim())) return aclNo("acl_why_twice");
    const n = Math.abs(o.amount), lines: Line[] = o.amount > 0 ? [["5000", n, 0], ["1200", 0, n]] : [["1200", n, 0], ["5000", 0, n]];
    return this.post("stock_cost", o.date, o.ref.trim(), lines, o.by);
  }
  /** A transfer between warehouses from LynkStock (catalog/stock.v1.json transfers): shipped, stock goes into transit (1210); received,
   *  it comes back to stock at the same cost. Once per shipment or receipt number (a receipt is TRF-n/k). */
  stockTransfer(o: { date: string; ref: string; amount: number; dir: "out" | "in"; by: string }): Result {
    if (!aclWhole(o.amount) || o.amount <= 0) return aclNo("acl_why_amount");
    const ref = `${o.ref.trim()}:${o.dir}`;
    if (!o.ref.trim() || this.entries.some((e) => e.kind === "stock_transfer" && e.ref === ref)) return aclNo("acl_why_twice");
    const lines: Line[] = o.dir === "out" ? [["1210", o.amount, 0], ["1200", 0, o.amount]] : [["1200", o.amount, 0], ["1210", 0, o.amount]];
    return this.post("stock_transfer", o.date, ref, lines, o.by);
  }
  /** A count difference or write-off from LynkStock, approved by a second person (catalog/stock.v1.json counts and write_offs):
   *  a surplus (positive) adds to stock against 5010, a shortage or write-off (negative) leaves stock to 5010. Once per number. */
  stockDifference(o: { date: string; ref: string; amount: number; by: string; approvedBy: string; transit?: boolean }): Result {
    if (!aclWhole(o.amount) || !o.amount) return aclNo("acl_why_amount");
    if (o.by === o.approvedBy) return aclNo("acl_why_own");
    if (!o.ref.trim() || this.entries.some((e) => e.kind === "stock_count" && e.ref === o.ref.trim())) return aclNo("acl_why_twice");
    const acct = o.transit ? "1210" : "1200", n = Math.abs(o.amount), lines: Line[] = o.amount > 0 ? [[acct, n, 0], ["5010", 0, n]] : [["5010", n, 0], [acct, 0, n]];
    return this.post("stock_count", o.date, o.ref.trim(), lines, o.by);
  }
  /** What a production order moves (catalog/making.v1.json order): materials from stock and time and overhead from running costs into
   *  work in progress, good units into stock at standard, what is left to production variances, and rework time. Once per number;
   *  a negative amount goes the other way (material back to stock, a cost below standard). */
  production(o: { kind: "material" | "absorbed" | "finished" | "variance" | "rework"; date: string; ref: string; amount: number; by: string }): Result {
    if (!aclWhole(o.amount) || !o.amount) return aclNo("acl_why_amount");
    const kind = `making_${o.kind}`, ref = o.ref.trim(), n = Math.abs(o.amount);
    if (!ref || this.entries.some((e) => e.kind === kind && e.ref === ref)) return aclNo("acl_why_twice");
    const A = { material: ["1220", "1200"], absorbed: ["1220", "6970"], finished: ["1200", "1220"], variance: ["5020", "1220"], rework: ["5020", "6970"] }[o.kind] as [string, string];
    const [d, c] = o.amount > 0 ? A : [A[1], A[0]];
    return this.post(kind, o.date, ref, [[d, n, 0], [c, 0, n]], o.by);
  }
  /** A maintenance work order's spares (from stock, at the cost they left at) and own labour go to repairs and maintenance (6140;
   *  catalog/supply.v1.json care). Once per number; they never add to the asset's cost. */
  maintenance(o: { kind: "spares" | "labour"; date: string; ref: string; amount: number; by: string }): Result {
    if (!aclWhole(o.amount) || !o.amount) return aclNo("acl_why_amount");
    const kind = `care_${o.kind}`, ref = o.ref.trim(), n = Math.abs(o.amount), other = o.kind === "spares" ? "1200" : "6970";
    if (!ref || this.entries.some((e) => e.kind === kind && e.ref === ref)) return aclNo("acl_why_twice");
    return this.post(kind, o.date, ref, o.amount > 0 ? [["6140", n, 0], [other, 0, n]] : [[other, n, 0], ["6140", 0, n]], o.by);
  }
  /** Net wages paid from the bank, on the payment partner's confirmation of LynkHR's wages file (what the run owed, now paid). */
  wagesPaid(o: { date: string; ref: string; amount: number; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.ref.trim() ? null : "acl_why_what");
    if (bad) return aclNo(bad);
    if (this.entries.some((e) => e.kind === "wages_paid" && e.ref === o.ref.trim())) return aclNo("acl_why_twice");
    return this.post("wages_paid", o.date, o.ref.trim(), [["2400", o.amount, 0], [ACC_WAY_ACCOUNT.bank, 0, o.amount]], o.by);
  }
  /** Expense claims repaid through the payment partner (on its confirmation): what is owed to the person, less what they owe back. */
  staffRepaid(o: { date: string; ref: string; owed: number; netted: number; by: string }): Result {
    const bad = this.amountProblem(o.owed) ?? (Number.isSafeInteger(o.netted) && o.netted >= 0 && o.netted <= o.owed ? null : "acl_why_amount") ?? (o.ref.trim() ? null : "acl_why_what");
    if (bad) return aclNo(bad);
    if (this.entries.some((e) => e.kind === "staff_repaid" && e.ref === o.ref.trim())) return aclNo("acl_why_twice");
    const paid = o.owed - o.netted;
    return this.post("staff_repaid", o.date, o.ref.trim(), [["2800", o.owed, 0], ...(o.netted ? [["1330", 0, o.netted] as Line] : []), ...(paid ? [[ACC_WAY_ACCOUNT.bank, 0, paid] as Line] : [])], o.by);
  }
  /** A partner fee statement paid by the payment partner (CRM-06): partner fees payable cleared from the bank, once per payment. */
  partnerFeesPaid(o: { date: string; ref: string; amount: number; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.ref.trim() ? null : "acl_why_what");
    if (bad) return aclNo(bad);
    if (this.entries.some((e) => e.kind === "partner_fees_paid" && e.ref === o.ref.trim())) return aclNo("acl_why_twice");
    return this.post("partner_fees_paid", o.date, o.ref.trim(), [["2460", o.amount, 0], [ACC_WAY_ACCOUNT.bank, 0, o.amount]], o.by);
  }
  /** The company card issuer's statement paid from the bank. */
  cardSettled(o: { date: string; ref: string; amount: number; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.ref.trim() ? null : "acl_why_what");
    if (bad) return aclNo(bad);
    if (this.entries.some((e) => e.kind === "card_settled" && e.ref === o.ref.trim())) return aclNo("acl_why_twice");
    return this.post("card_settled", o.date, o.ref.trim(), [["2440", o.amount, 0], [ACC_WAY_ACCOUNT.bank, 0, o.amount]], o.by);
  }
  /** A person pays back their own spending on a company card. */
  staffPaidBack(o: { date: string; ref: string; amount: number; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.ref.trim() ? null : "acl_why_what");
    if (bad) return aclNo(bad);
    if (this.entries.some((e) => e.kind === "staff_paid_back" && e.ref === o.ref.trim())) return aclNo("acl_why_twice");
    return this.post("staff_paid_back", o.date, o.ref.trim(), [[ACC_WAY_ACCOUNT.bank, o.amount, 0], ["1330", 0, o.amount]], o.by);
  }
  /** What an account holds for each value of a dimension (lines without the dimension under ""), from posted journals. */
  byDimension(account: string, kind: string): Record<string, number> {
    const t = this.typeOf(account), debitSide = t === "asset" || t === "expense", out: Record<string, number> = {};
    for (const e of this.entries.filter(this.inLedger)) e.lines.forEach(([a, d, c], i) => { if (a !== account) return; const v = (e as unknown as { dims?: Record<string, string>[] }).dims?.[i]?.[kind] ?? ""; out[v] = (out[v] ?? 0) + (debitSide ? d - c : c - d); });
    return out;
  }
  /** Stock bought for cash or on account, from LynkStock's receipt (stock on hand against cash or what the supplier is owed). */
  stockIn(o: { date: string; ref: string; amount: number; way: Way; supplier?: string; by: string }): Result {
    const bad = this.amountProblem(o.amount) ?? (o.way === "credit" && !(o.supplier ?? "").trim() ? "acl_why_supplier" : null);
    if (bad) return aclNo(bad);
    const credit: Line = o.way === "credit" ? ["2000", 0, o.amount] : [ACC_WAY_ACCOUNT[o.way], 0, o.amount];
    return this.post("stock_in", o.date, o.ref.trim(), [["1200", o.amount, 0], credit], o.by, null, null, o.way === "credit" ? (o.supplier ?? "").trim() : "");
  }
  /** A credit note from LynkInv for returned goods: the same sales and tax accounts as the invoice line, never more than is open;
   *  with `paid`, what the customer had already paid becomes their credit balance, to use or to have back. */
  creditNoteFromSales(o: { date: string; customer: string; invoice: string; income: readonly [string, number][]; taxes: readonly [string, number][]; reason: string; ref: string; by: string; /** Goods came back on an invoice that was paid, or partly: what is more than still open becomes the customer's credit balance, never more than they paid. */ paid?: boolean }): Result {
    const customer = o.customer.trim(), it = customer ? this.findItem("1100", customer, o.invoice) : null, sold = o.paid && customer ? this.entries.find((e) => e.kind === "sales_invoice" && e.party === customer && e.ref.toLowerCase() === o.invoice.trim().toLowerCase()) : undefined;
    const net = o.income.reduce((s, [, n]) => s + n, 0), total = net + o.taxes.reduce((s, [, n]) => s + n, 0), item = it?.item ?? (sold ? `${sold.id}#${sold.lines.findIndex(([a]) => this.base(a) === "1100")}` : ""), now = Math.min(total, it?.open ?? 0), back = total - now;
    const room = (): number => this.entries.reduce((n, e) => { const x = e.alloc?.find((y) => y.item === item); return !x ? n : e.kind === "receipt" || e.kind === "credit_used" ? n + x.amount : e.kind === "credit_note" ? n - e.lines.reduce((m, [a, , c]) => m + (a === "2510" ? c : 0), 0) : n; }, 0);
    const bad = this.amountProblem(total) ?? (item ? null : "acl_why_no_invoice") ?? (o.reason.trim() ? null : "acl_why_reason") ?? (back > 0 && (!sold || back > room()) ? "acl_why_more_than_open" : null);
    if (bad) return this.fail("acl_t_credit_note", bad);
    const lines: Line[] = [...o.income.filter(([, n]) => n).map(([, n]) => ["4050", n, 0] as Line), ...o.taxes.filter(([, n]) => n).map(([a, n]) => [a, n, 0] as Line), ...(now ? [["1100", 0, now] as Line] : []), ...(back ? [["2510", 0, back] as Line] : [])], no = it?.no ?? o.invoice.trim();
    const r = this.post("credit_note", o.date, o.ref.trim() || no, lines, o.by, null, null, customer, "", [], { alloc: [{ item, amount: now }] });
    this.step(r.ok ? "acl_t_credit_note" : "acl_t_refused", { amount: total, no, why: r.why ?? o.reason }, r.ok, r.id);
    return r;
  }
  /** Days sales outstanding for a period: receivables at its end times its days, over its credit sales (whole days, rounded). */
  dso(from: string, to: string): number | null {
    const sales = this.entries.filter((e) => e.date >= from && e.date <= to && !e.reversedBy).reduce((s, e) => s + e.lines.filter(([a]) => this.base(a) === "1100").reduce((t, [, d]) => t + d, 0), 0);
    if (!sales) return null;
    const days = aclDay(to) - aclDay(from) + 1, owed = this.openItems("customers", to).items.reduce((s, it) => s + it.open, 0);
    return Math.round((owed * days) / sales);
  }
  /** A disputed amount on a customer's invoice: kept in the gross balance, shown on its own and left out of reminders and of the
   *  provision matrix (it is assessed on its own), until it is resolved. */
  dispute(o: { customer: string; invoice: string; amount: number; reason: string; note: string; by: string }): Result {
    const it = this.findItem("1100", o.customer.trim(), o.invoice);
    const bad = (it ? null : "acl_why_no_invoice") ?? this.amountProblem(o.amount) ?? (o.reason.trim() ? null : "acl_why_reason") ?? (it && o.amount > it.open - it.disputed ? "acl_why_more_than_open" : null);
    if (bad) return this.fail("acl_t_dispute", bad);
    const id = this.id("d");
    this.disputes.push({ id, item: it!.item, party: it!.party, amount: o.amount, reason: o.reason.trim(), note: o.note.trim(), by: o.by, at: this.now(), state: "open" });
    this.step("acl_t_dispute", { no: it!.no, amount: o.amount }, true, null);
    return aclYes(id);
  }
  resolveDispute(id: string, outcome: string, who: string): Result {
    const d = this.disputes.find((x) => x.id === id && x.state === "open");
    if (!d) return aclNo("acl_why_state");
    d.state = "resolved"; d.outcome = outcome.trim() || "resolved";
    this.step("acl_t_dispute_resolved", { amount: d.amount, by: who }, true, null);
    return aclYes(id);
  }
  /** A customer's credit risk and collection stage with a dated note. */
  setRisk(party: string, o: { level: string; stage: string; note: string; by: string }): Result {
    const p = party.trim();
    if (!p) return aclNo("acl_why_customer");
    if (!ACC_RISKS.includes(o.level) || !ACC_STAGES.includes(o.stage)) return aclNo("acl_why_state");
    this.risks[p] = { level: o.level, stage: o.stage, note: o.note.trim(), by: o.by, at: this.now() };
    this.step("acl_t_risk", { name: p, what: `acl_risk_${o.level}` }, true, null);
    return aclYes(p);
  }
  /** A documented customer-specific adjustment to the expected credit loss (positive adds, negative lowers). */
  addEclAdj(o: { party: string; amount: number; reason: string; by: string }): Result {
    const p = o.party.trim();
    if (!p) return aclNo("acl_why_customer");
    if (!aclWhole(o.amount) || !o.amount) return aclNo("acl_why_amount");
    if (!o.reason.trim()) return aclNo("acl_why_reason");
    this.eclAdj.push({ party: p, amount: o.amount, reason: o.reason.trim(), by: o.by, at: this.now() });
    this.step("acl_t_ecl_adj", { name: p, amount: o.amount }, true, null);
    return aclYes(p);
  }
  /** Sets (or with 0 clears) the forward-looking overlay on the matrix: a reason and its source are needed; the old one is kept. */
  setEclOverlay(o: { bp: number; reason: string; source: string; by: string }): Result {
    if (!Number.isInteger(o.bp) || o.bp < -5000 || o.bp > 10000) return aclNo("acl_why_amount");
    if (!o.reason.trim() || !o.source.trim()) return aclNo("acl_why_reason");
    const x = { bp: o.bp, reason: o.reason.trim(), source: o.source.trim(), by: o.by, at: this.now() };
    this.eclOverlays.push(x); this.eclOverlay = o.bp ? x : null;
    this.step("acl_t_ecl_overlay", { name: `${o.bp / 100}%` }, true, null);
    return aclYes(String(o.bp));
  }
  /** The expected credit loss as at a day by the business's provision matrix: each ageing bucket (disputed amounts left out) times
   *  its rate, the forward-looking overlay on that, plus the documented customer-specific adjustments. */
  ecl(asOf: string) {
    const items = this.openItems("customers", asOf).items, buckets = [0, 0, 0, 0, 0];
    let disputed = 0;
    for (const it of items) { buckets[it.bucket]! += it.open - it.disputed; disputed += it.disputed; }
    const m = expectedLoss(ACL_B, buckets, this.eclRatesBp), adj = this.eclAdj.reduce((s2, x) => s2 + x.amount, 0);
    const overlayBp = this.eclOverlay?.bp ?? 0, overlay = Math.round((m.total * overlayBp) / 10000);   // whole minor units, half away from zero for positives
    return { buckets, rates: [...this.eclRatesBp], by_bucket: m.by_bucket, matrix: m.total, overlay_bp: overlayBp, overlay, disputed, adjustments: adj, total: Math.max(0, m.total + overlay + adj), gross: items.reduce((s2, it) => s2 + it.open, 0) };
  }
  /** The working kept with the allowance adjustment, so the approver sees how it was worked out. */
  private eclWorkingLines(asOf: string): { key: string; vars: Record<string, string | number> }[] {
    const e = this.ecl(asOf);
    return [...e.buckets.map((b, i) => ({ key: "acl_ecl_line", vars: { bucket: `acl_age_${ACL_RECV.ecl.buckets[i]}`, amount: b, rate: e.rates[i]!, loss: e.by_bucket[i]! } })).filter((x) => x.vars.amount),
      ...(e.overlay ? [{ key: "acl_ecl_overlay_line", vars: { rate: e.overlay_bp, amount: e.overlay, why: this.eclOverlay!.reason, source: this.eclOverlay!.source } }] : []),
      ...this.eclAdj.map((x) => ({ key: "acl_ecl_adj_line", vars: { name: x.party, amount: x.amount, why: x.reason } })), ...(e.disputed ? [{ key: "acl_ecl_disputed_line", vars: { amount: e.disputed } }] : [])];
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
  addBankLine(o: { date: string; amount: number; ref: string; desc?: string; kind?: string; again?: boolean; batch?: string }): Result {
    if (!aclDateOk(o.date)) return aclNo("acl_why_date");
    if (!aclWhole(o.amount) || o.amount === 0) return aclNo("acl_why_amount");
    const ref = o.ref.trim(), kind = o.kind && o.kind in this.windows ? o.kind : "other", last = this.lastRec();
    if (last && o.date <= last.to) return aclNo("gl_why_rec_locked");
    if (!o.again && isDuplicateLine({ date: o.date, amount: o.amount, ref }, this.bank.filter(this.onBank))) return aclNo("acl_why_duplicate_line");
    const id = this.id("l");
    this.bank.push({ id, date: o.date, amount: o.amount, ref, desc: (o.desc ?? "").trim(), kind, matched: [], ...(this.bankCode !== GL_BANK_PARENT ? { acct: this.bankCode } : {}), ...(o.batch ? { batch: o.batch } : {}) });
    this.step("acl_t_bank_line", { amount: o.amount }, true, null);
    return aclYes(id);
  }
  /** A bank line not yet matched and not waiting for an approver. */
  lineOpen = (l: BankLine): boolean => !l.matched.length && !l.reversedWith && !l.out && !this.pending.some((p) => p.bankLine === l.id);
  /** The bank account a statement line belongs to. */
  acctOf = (l: BankLine): string => l.acct ?? GL_BANK_PARENT;
  /** Whether a line belongs to the bank account being worked on. */
  onBank = (l: BankLine): boolean => this.acctOf(l) === this.bankCode;
  /** The bank account being worked on, by its ledger account (1020 or one of its sub-accounts). */
  useBank(code: string): Result { if (!this.banks.all().includes(code)) return aclNo("acl_why_account"); this.bankCode = code; return aclYes(code); }
  /** The currency of a bank account (the company's own unless the account says otherwise). */
  bankCurrency = (code = this.bankCode): string => this.banks.account(code, this.gl.entity.currency).currency || this.gl.entity.currency;
  /** Entries fully matched to a statement line, and how much of each entry partial lines have paid so far. */
  private coverage(upTo = "9999-12-31"): { full: Set<string>; part: Map<string, number> } {
    const full = new Set<string>(), part = new Map<string, number>();
    for (const l of this.bank) if (l.date <= upTo && this.acctOf(l) === this.bankCode) for (const e of l.matched) {
      if (l.partial) part.set(e, (part.get(e) ?? 0) + l.amount); else full.add(e);
    }
    return { full, part };
  }
  /** One entry's movement on the bank account being worked on: in the account's own currency when the entry was written in it. */
  bankMove = (e: Posted): number => {
    const code = this.bankCode, cur = this.bankCurrency(code), foreign = cur !== this.gl.entity.currency;
    if (foreign) return e.cur?.code === cur ? e.lines.reduce((s, [a], i) => a === code ? s + (e.cur!.tx[i]?.[0] ?? 0) - (e.cur!.tx[i]?.[1] ?? 0) : s, 0) : 0;
    return e.lines.filter(([a]) => a === code).reduce((s, [, d, c]) => s + d - c, 0);
  };
  /** Book movements of the bank account not yet matched, as the matcher reads them (opening balances are never on a statement). A
   *  partly paid entry shows what is still open. */
  bankItems(): { id: string; amount: number; day: number; ref: string }[] {
    const { full, part } = this.coverage();
    return this.entries.filter((e) => !full.has(e.id) && e.kind !== "opening").flatMap((e) => { const n = this.bankMove(e) - (part.get(e.id) ?? 0); return n ? [{ id: e.id, amount: n, day: aclDay(e.date), ref: e.ref }] : []; });
  }
  /** Suggested matches (never applied until a person confirms): one to one, and groups whose amounts add up exactly. */
  suggestions(): { pairs: [string, string][]; groups: { lines: string[]; items: string[] }[]; unmatched: string[] } {
    const lines = this.bank.filter((l) => this.onBank(l) && this.lineOpen(l)).map((l) => ({ id: l.id, amount: l.amount, day: aclDay(l.date), ref: `${l.ref} ${l.desc}`.trim(), kind: l.kind }));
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
    if (!ls.length || !es.length || (ls.length > 1 && es.length > 1) || ls.some((l) => !l || !this.lineOpen(l) || !this.onBank(l)) || es.some((e) => !e) || new Set(lineIds).size !== lineIds.length || new Set(entryIds).size !== entryIds.length) return aclNo("acl_why_state");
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
    l.matched = []; delete l.partial;
    this.step("acl_t_unmatched", { amount: l.amount }, true, null);
    return aclYes(lineId);
  }
  /** The tolerance this business allows between a line and its entry, in whole minor units (never above the register's maximum). */
  bankTolerance = 0;
  setTolerance(n: number): Result { if (!aclWhole(n) || n < 0 || n > GL_TOLERANCE_MAX) return aclNo("gl_why_tolerance"); this.bankTolerance = n; return aclYes(String(n)); }
  /** A line that pays part of one entry (BNK-003 partial): same direction and smaller than what is still open; the rest stays open. */
  matchPartial(lineId: string, entryId: string): Result {
    const l = this.bank.find((x) => x.id === lineId), e = this.bankItems().find((i) => i.id === entryId);
    if (!l || !e || !this.lineOpen(l) || !this.onBank(l)) return aclNo("acl_why_state");
    if (Math.sign(l.amount) !== Math.sign(e.amount) || Math.abs(l.amount) >= Math.abs(e.amount)) return aclNo("gl_why_partial");
    l.matched = [entryId]; l.partial = true;
    this.step("gl_t_partial", { amount: l.amount }, true, entryId);
    return aclYes(lineId);
  }
  /** A line that differs from its entry by no more than the tolerance (BNK-003 tolerance): the difference is posted to the bank
   *  charges account with the match, waiting for a second person, who approves it only once the line carries its evidence. */
  matchWithTolerance(lineId: string, entryId: string, by: string): Result {
    const l = this.bank.find((x) => x.id === lineId), e = this.bankItems().find((i) => i.id === entryId);
    if (!l || !e || !this.lineOpen(l) || !this.onBank(l)) return aclNo("acl_why_state");
    if (this.bankCurrency() !== this.gl.entity.currency) return aclNo("gl_why_bank_foreign");
    const diff = l.amount - e.amount;
    if (!diff || Math.sign(l.amount) !== Math.sign(e.amount) || Math.abs(diff) > this.bankTolerance) return aclNo("gl_why_tolerance_over");
    if (!mayPost(l.date, this.lock)) return this.fail("gl_t_tolerance", "acl_why_locked");
    const n = Math.abs(diff), code = this.bankCode, lines: Line[] = diff > 0 ? [[code, n, 0], [GL_DIFFERENCE_ACCOUNT, 0, n]] : [[GL_DIFFERENCE_ACCOUNT, n, 0], [code, 0, n]];
    const id = this.id("p");
    this.pending.push({ id, kind: "manual_journal", date: l.date, lines, ref: l.ref || l.desc, by, bankLine: l.id, src: "bank", alsoMatch: [entryId], evidence: true });
    this.step("gl_t_tolerance", { amount: diff }, true, null);
    return aclYes(id);
  }
  /** Two open lines of one account that the bank itself reversed (same amount, opposite signs): they cancel and need no entry. */
  reverseLines(a: string, b: string): Result {
    const x = this.bank.find((l) => l.id === a), y = this.bank.find((l) => l.id === b);
    if (!x || !y || a === b || !this.lineOpen(x) || !this.lineOpen(y) || !this.onBank(x) || !this.onBank(y) || x.amount !== -y.amount) return aclNo("gl_why_reversal");
    x.reversedWith = b; y.reversedWith = a;
    this.step("gl_t_reversal", { amount: Math.abs(x.amount) }, true, null);
    return aclYes(a);
  }
  /** Undoes a pair of reversed lines while their month is not reconciled. */
  unreverse(a: string): Result {
    const x = this.bank.find((l) => l.id === a), y = x?.reversedWith ? this.bank.find((l) => l.id === x.reversedWith) : undefined;
    if (!x || !y || this.recs.some((r) => r.approvedBy && (r.lines.includes(x.id) || r.lines.includes(y.id)))) return aclNo("acl_why_state");
    delete x.reversedWith; delete y.reversedWith;
    this.step("gl_t_unreversed", { amount: Math.abs(x.amount) }, true, null);
    return aclYes(a);
  }
  /** Rules a person saved that fit open lines: line id and the account each suggests (a person still records it). */
  ruleSuggestions(): { line: string; rule: string; account: string }[] {
    return this.bank.filter((l) => this.onBank(l) && this.lineOpen(l)).flatMap((l) => { const r = this.banks.ruleFor(this.bankCode, l); return r ? [{ line: l.id, rule: r.id, account: r.account }] : []; });
  }
  /** Adds a bank account: a new ledger account under the bank account in the chart, with its bank's name and its currency. */
  addBankAccount(o: { name: string; bank: string; currency: string; by: string; currencies: readonly string[] }): Result {
    if (!o.name.trim() || !o.bank.trim()) return aclNo("gl_why_bank_account");
    if (!o.currencies.includes(o.currency)) return aclNo("gl_why_currency");
    const a = this.addAccount(o.name, GL_BANK_PARENT);
    if (!a.ok) return a;
    const r = this.banks.describe({ code: a.id!, name: o.name, bank: o.bank, currency: o.currency, by: o.by, currencies: o.currencies });
    if (!r.ok) { this.own = this.own.filter((x) => x.code !== a.id); return aclNo(r.why!); }
    this.step("gl_t_bank_account", { name: o.name.trim() }, true, null);
    return aclYes(a.id!);
  }
  /** Reads a statement's rows for the bank account being worked on without saving anything (the dry run): rows that would join,
   *  rows already in (kept out unless the person says they are second lines), and rows with a problem, each with its reason. */
  statementDryRun(raw: readonly { date: string; amount: number | null; ref: string; desc?: string; kind?: string }[]) {
    const rows = this.turned(raw);
    const mine = this.bank.filter(this.onBank), last = this.lastRec(), seen: { date: string; amount: number; ref: string }[] = [];
    const good: number[] = [], already: number[] = [], errors: { row: number; why: string }[] = [];
    rows.forEach((r, i) => {
      const why = !aclDateOk(r.date) ? "acl_why_date" : r.amount === null || !aclWhole(r.amount) || r.amount === 0 ? "acl_why_amount" : last && r.date <= last.to ? "gl_why_rec_locked" : null;
      if (why) { errors.push({ row: i + 1, why }); return; }
      const line = { date: r.date, amount: r.amount!, ref: r.ref.trim() };
      if (isDuplicateLine(line, mine) || isDuplicateLine(line, seen)) already.push(i + 1); else good.push(i + 1);
      seen.push(line);
    });
    return { good, already, errors };
  }
  /** Imports a whole statement file for the bank account being worked on, once: nothing joins while a row has a problem, a file
   *  already imported is refused by its fingerprint, rows already in are kept out, and the file becomes one batch to undo. */
  importStatement(o: { name: string; format: string; hash: string; rows: readonly { date: string; amount: number | null; ref: string; desc?: string; kind?: string }[]; by: string }): Result & { added?: number; kept?: number } {
    if (this.banks.seen(this.bankCode, o.hash)) return this.fail("gl_t_statement", "gl_why_same_file");
    const dry = this.statementDryRun(o.rows);
    if (dry.errors.length) return this.fail("gl_t_statement", "gl_why_rows");
    const batch = this.banks.record({ acct: this.bankCode, name: o.name, format: o.format, hash: o.hash, lines: [], by: o.by });
    if (!batch.ok) return aclNo(batch.why!);
    const ids: string[] = [];
    for (const i of dry.good) { const r = this.turned(o.rows)[i - 1]!; const a = this.addBankLine({ date: r.date, amount: r.amount!, ref: r.ref, ...(r.desc ? { desc: r.desc } : {}), ...(r.kind ? { kind: r.kind } : {}), batch: batch.id! }); if (a.ok) ids.push(a.id!); }
    const b = this.banks.batches.find((x) => x.id === batch.id); if (b) b.lines = ids;
    this.step("gl_t_statement", { n: ids.length, name: o.name.trim() }, true, null);
    return { ...aclYes(batch.id!), added: ids.length, kept: dry.already.length };
  }
  /** Undoes a whole statement file while none of its lines is matched, reversed, waiting for approval or reconciled. */
  undoStatement(batchId: string, by: string, today: string): Result {
    const used = (id: string): boolean => { const l = this.bank.find((x) => x.id === id); return !l || !!l.matched.length || !!l.reversedWith || this.pending.some((p) => p.bankLine === id) || this.recs.some((r) => r.lines.includes(id)); };
    const why = this.banks.mayUndo(batchId, today, used);
    if (why) return this.fail("gl_t_statement_undone", why);
    const b = this.banks.batches.find((x) => x.id === batchId)!;
    this.bank = this.bank.filter((l) => !b.lines.includes(l.id));
    this.banks.markUndone(batchId, by);
    this.step("gl_t_statement_undone", { n: b.lines.length, name: b.name }, true, null);
    return aclYes(batchId);
  }
  // ---- bulk actions and imports (UX-001, MDM-004) -------------------------------------------------------------------------------
  /** Confirms many suggested one-to-one matches at once after the person saw them all (the preview is suggestions().pairs). It runs
   *  once; every pair that no longer fits is left out and said; the whole action can be undone as one step. */
  bulkMatch(pairs: readonly [string, string][], by: string): Result & { done?: number; skipped?: number } {
    const done: string[] = []; let skipped = 0;
    for (const [l, e] of pairs) { const r = this.matchGroup([l], [e]); if (r.ok) done.push(l); else skipped++; }
    if (!done.length) return this.fail("gl_t_bulk", "gl_why_bulk_empty");
    const log = this.reps.logBulk("bank_match", done, by);
    if (!log.ok) { for (const l of done) this.unmatch(l); return aclNo(log.why!); }
    this.step("gl_t_bulk", { n: done.length }, true, null);
    return { ...aclYes(log.id!), done: done.length, skipped };
  }
  /** Undoes a bulk action as one step: every record goes back, or none does (a reconciled line stops it). */
  undoBulk(id: string, by: string, today: string): Result {
    const why = this.reps.mayUndoBulk(id, today); if (why) return this.fail("gl_t_bulk_undone", why);
    const b = this.reps.bulk.find((x) => x.id === id)!;
    if (b.items.some((l) => this.recs.some((r) => r.approvedBy && r.lines.includes(l)) || !this.bank.find((x) => x.id === l)?.matched.length)) return this.fail("gl_t_bulk_undone", "gl_why_undo_used");
    for (const l of b.items) this.unmatch(l);
    this.reps.markBulkUndone(id, by);
    this.step("gl_t_bulk_undone", { n: b.items.length }, true, null);
    return aclYes(id);
  }
  /** Checks a list of new accounts without saving anything (the dry run): each row's problem, or none. */
  accountsDryRun(rows: readonly { name: string; parent: string }[]): { row: number; why: string }[] {
    const errors: { row: number; why: string }[] = [], seen = new Set<string>(), base = CHART as Record<string, Account>;
    rows.forEach((r, i) => {
      const n = r.name.trim(), k = `${r.parent}:${n.toLowerCase()}`;
      const why = !n ? "acl_why_name" : !(r.parent in base) ? "acl_why_account" : this.own.some((a) => a.parent === r.parent && a.name.toLowerCase() === n.toLowerCase()) || seen.has(k) ? "acl_why_duplicate" : null;
      if (why) errors.push({ row: i + 1, why }); seen.add(k);
    });
    return errors;
  }
  /** Imports a list of new accounts once: nothing joins while a row has a problem, the same rows never join twice, undone as one. */
  importAccounts(rows: readonly { name: string; parent: string }[], by: string): Result & { errors?: { row: number; why: string }[] } {
    const key = GlReports.key("accounts", rows.map((r) => [r.name.trim(), r.parent]));
    if (this.reps.seenImport(key)) return aclNo("gl_why_same_rows");
    const errors = this.accountsDryRun(rows); if (errors.length) return { ...aclNo("gl_why_rows"), errors };
    const ids: string[] = []; for (const r of rows) { const a = this.addAccount(r.name, r.parent); if (a.ok) ids.push(a.id!); }
    const log = this.reps.logImport("accounts", key, ids, by);
    return log.ok ? aclYes(log.id!) : aclNo(log.why!);
  }
  /** Undoes an import of accounts while none of them has been used in an entry, a draft, a bill or a rule. */
  undoImport(id: string, by: string, today: string): Result {
    const imp = this.reps.imports.find((x) => x.id === id);
    if (!imp || imp.kind !== "accounts") return aclNo("acl_why_state");
    const used = (code: string): boolean => this.entries.some((e) => e.lines.some(([a]) => a === code)) || this.drafts.some((d) => d.lines.some(([a]) => a === code)) || this.pending.some((p) => p.lines.some(([a]) => a === code)) || this.bills.some((b) => b.account === code) || this.banks.rules.some((r) => r.account === code) || this.banks.accounts.some((a) => a.code === code);
    const why = this.reps.mayUndoImport(id, today, used); if (why) return this.fail("gl_t_import_undone", why);
    this.own = this.own.filter((a) => !imp.ids.includes(a.code));
    this.reps.markImportUndone(id, by);
    this.step("gl_t_import_undone", { n: imp.ids.length }, true, null);
    return aclYes(id);
  }
  /** A bank line with nothing in the books (a fee, interest, a deposit): recorded from the line itself, then matched. It waits for a
   *  second person unless the owner lets lines from the bank post at once. */
  recordFromBank(lineId: string, o: { account: string; by: string; party?: string; evidence?: boolean }): Result {
    const l = this.bank.find((x) => x.id === lineId);
    if (!l || !this.lineOpen(l)) return aclNo("acl_why_state");
    const code = this.acctOf(l);
    if (!this.isAccount(o.account) || o.account === code || this.banks.all().includes(o.account)) return aclNo("acl_why_account");
    if (this.bankCurrency(code) !== this.gl.entity.currency) return aclNo("gl_why_bank_foreign");
    const n = Math.abs(l.amount), lines: Line[] = l.amount > 0 ? [[code, n, 0], [o.account, 0, n]] : [[o.account, n, 0], [code, 0, n]];
    const party = (o.party ?? "").trim(), bad = this.partyProblem(lines, [], party) ?? (mayPost(l.date, this.lock) ? null : "acl_why_locked");
    if (bad) return this.fail("acl_t_from_bank", bad);
    if (!this.recordDirect || o.evidence) {
      const id = this.id("p");
      this.pending.push({ id, kind: "manual_journal", date: l.date, lines, ref: l.ref || l.desc, by: o.by, bankLine: l.id, src: "bank", ...(party ? { party } : {}), ...(o.evidence ? { evidence: true } : {}) });
      this.step("acl_t_from_bank_waits", { amount: l.amount }, true, null);
      return aclYes(id);
    }
    const r = this.post("bank", l.date, l.ref || l.desc, lines, o.by, null, null, party);
    if (r.ok) l.matched = [r.id!];
    this.step(r.ok ? "acl_t_from_bank" : "acl_t_refused", { amount: l.amount, why: r.why ?? "" }, r.ok, r.id);
    return r;
  }
  /** One statement line shared over several accounts; the shares are the line to the last coin. */
  splitFromBank(lineId: string, parts: readonly { account: string; amount: number; party?: string }[], by: string): Result {
    const l = this.bank.find((x) => x.id === lineId); if (!l || !this.lineOpen(l)) return aclNo("acl_why_state"); const code = this.acctOf(l), n = Math.abs(l.amount); if (parts.length < 2) return aclNo("ad_why_two_parts");
    if (this.bankCurrency(code) !== this.gl.entity.currency) return aclNo("gl_why_bank_foreign"); if (parts.some((p) => !this.isAccount(p.account) || this.closedAccts.includes(p.account) || this.banks.codes().includes(p.account))) return aclNo("acl_why_account");
    if (parts.some((p) => !aclWhole(p.amount) || p.amount <= 0)) return aclNo("acl_why_amount"); if (parts.reduce((s, p) => s + p.amount, 0) !== n) return aclNo("ad_why_parts");
    const lines: Line[] = [[code, l.amount > 0 ? n : 0, l.amount > 0 ? 0 : n], ...parts.map((p): Line => l.amount > 0 ? [p.account, 0, p.amount] : [p.account, p.amount, 0])], lp = ["", ...parts.map((p) => (p.party ?? "").trim())];
    const bad = this.partyProblem(lines, lp) ?? (mayPost(l.date, this.lock) ? null : "acl_why_locked"); if (bad) return this.fail("acl_t_from_bank", bad);
    if (!this.recordDirect) { const id = this.id("p"); this.pending.push({ id, kind: "manual_journal", date: l.date, lines, ref: l.ref || l.desc, by, bankLine: l.id, src: "bank", ...(lp.some(Boolean) ? { lp } : {}) }); this.step("acl_t_from_bank_waits", { amount: l.amount }, true, null); return aclYes(id); }
    const r = this.post("bank", l.date, l.ref || l.desc, lines, by, null, null, "", "", lp); if (r.ok) l.matched = [r.id!]; this.step(r.ok ? "acl_t_from_bank" : "acl_t_refused", { amount: l.amount, why: r.why ?? "" }, r.ok, r.id); return r;
  }
  /** Left out because it is there twice. It is kept with who did it, and comes back with one press while its month is open. */
  leaveOut(lineId: string, why: string, by: string): Result { const l = this.bank.find((x) => x.id === lineId); if (!l || !this.lineOpen(l)) return aclNo("acl_why_state"); if (!why.trim()) return aclNo("gl_why_reason"); l.out = { why: why.trim().slice(0, 120), by, at: this.now() }; this.step("ad_t_left_out", { amount: l.amount }, true, null); return aclYes(lineId); }
  putBack(lineId: string): Result { const l = this.bank.find((x) => x.id === lineId); if (!l?.out) return aclNo("acl_why_state"); if (this.recs.some((r) => r.approvedBy && (r.acct ?? GL_BANK_PARENT) === this.acctOf(l) && l.date <= r.to)) return aclNo("gl_why_rec_locked"); delete l.out; this.step("ad_t_put_back", { amount: l.amount }, true, null); return aclYes(lineId); }
  /** A line that looks as if it is there twice: the same amount and words within two days, on the same account. */
  twins(): [string, string][] { const L = this.bank.filter((l) => this.onBank(l) && !l.out && !l.reversedWith), out: [string, string][] = []; L.forEach((a, i) => { for (const b of L.slice(i + 1)) if (a.amount === b.amount && Math.abs(aclDay(a.date) - aclDay(b.date)) <= 2 && `${a.ref} ${a.desc}`.trim().toLowerCase() === `${b.ref} ${b.desc}`.trim().toLowerCase() && this.lineOpen(b)) out.push([a.id, b.id]); }); return out; }
  /** Money that left one own bank and reached another: the two lines, suggested only when each has a single partner. */
  ownMoves(): { out: string; in: string; amount: number }[] {
    const P = this.moneyPlaces(), L = this.bank.filter((l) => this.lineOpen(l) && P.includes(this.acctOf(l))), fits = (a: BankLine, b: BankLine): boolean => a.amount === -b.amount && this.acctOf(a) !== this.acctOf(b) && Math.abs(aclDay(a.date) - aclDay(b.date)) <= 5;
    return L.filter((l) => l.amount < 0).flatMap((o) => { const m = L.filter((x) => fits(o, x)); return m.length === 1 && L.filter((x) => fits(m[0]!, x)).length === 1 ? [{ out: o.id, in: m[0]!.id, amount: m[0]!.amount }] : []; });
  }
  confirmMove(outId: string, inId: string, by: string): Result {
    const m = this.ownMoves().find((x) => x.out === outId && x.in === inId); if (!m) return aclNo("acl_why_state"); const a = this.bank.find((l) => l.id === outId)!, b = this.bank.find((l) => l.id === inId)!, day = a.date < b.date ? a.date : b.date;
    if (this.entries.some((e) => !e.reversedBy && e.lines.some(([x, , c]) => x === this.acctOf(a) && c === m.amount) && e.lines.some(([x, d]) => x === this.acctOf(b) && d === m.amount) && Math.abs(aclDay(e.date) - aclDay(day)) <= 5)) return aclNo("ad_why_in_books");
    const r = this.moveMoney({ date: day, from: this.acctOf(a), to: this.acctOf(b), amount: m.amount, ref: a.ref || b.ref, by }); if (r.ok) { a.matched = [r.id!]; b.matched = [r.id!]; } return r;
  }
  /** Receipts a returned cheque on this line can belong to: money paid into the bank from a customer, not already returned. */
  /** What a receipt brought to the bank account being worked on: by itself, or as a cheque inside a deposit. */
  private came(e: Posted): number { const n = this.bankMove(e); return n > 0 ? n : this.deposits.some((d) => d.acct === this.bankCode && d.cheques.includes(e.id) && this.stands(d.entry)) ? this.chequeOf(e) : 0; }
  returnable(lineId: string): Posted[] {
    const l = this.bank.find((x) => x.id === lineId);
    if (!l || l.amount >= 0) return [];
    // The same amount, or a cheque line that also carries the bank's fee.
    return this.entries.filter((e) => e.party && !e.returned && !e.reversedBy && this.came(e) > 0 && (this.came(e) === -l.amount || (l.kind === "cheque" && this.came(e) < -l.amount)) && e.lines.some(([a, , c]) => (a === "1100" || a === "2510") && c > 0));
  }
  /** A cheque that came back unpaid: puts the amount back on the customer, records the bank's fee on the same line if any, and
   *  marks the receipt returned so it is chased again. Waits for a second person unless the owner lets bank lines post at once. */
  returnedCheque(lineId: string, o: { receipt: string; by: string }): Result {
    const l = this.bank.find((x) => x.id === lineId), e = this.returnable(lineId).find((x) => x.id === o.receipt);
    if (!l || !this.lineOpen(l) || !e) return aclNo("acl_why_state");
    const back = this.came(e), fee = -l.amount - back;
    const lines: Line[] = [["1100", back, 0], ...(fee ? [["6110", fee, 0] as Line] : []), [this.acctOf(l), 0, -l.amount]], lp = [e.party];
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
  /** The reconciliations of the bank account being worked on. */
  recsHere(): Rec[] { return this.recs.filter((r) => (r.acct ?? GL_BANK_PARENT) === this.bankCode); }
  lastRec(): Rec | null { return [...this.recsHere()].filter((r) => r.approvedBy).sort((a, b) => a.to.localeCompare(b.to)).pop() ?? null; }
  /** The day after a date. */
  static nextDay(d: string): string { return new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10); }
  /** Where the next reconciliation starts: the day after the last approved one, at its closing balance. */
  nextRec(): { from: string; opening: number } | null { const r = this.lastRec(); return r ? { from: LiveBooks.nextDay(r.to), opening: r.closing } : null; }
  /** The bank reconciliation for one statement period, worked out from the statement's own opening and closing balances. */
  recFigures(o: { from: string; to: string; opening: number; closing: number }) {
    const prev = this.lastRec(), start = this.recsHere()[0]?.from ?? o.from;
    const why = !aclDateOk(o.from) || !aclDateOk(o.to) || o.to < o.from ? "acl_why_date" : !aclWhole(o.opening) || !aclWhole(o.closing) ? "acl_why_amount"
      : prev && o.from !== LiveBooks.nextDay(prev.to) ? "acl_why_rec_from" : prev && o.opening !== prev.closing ? "acl_why_rec_opening" : null;
    const lines = this.bank.filter((l) => this.onBank(l) && !l.out && l.date >= o.from && l.date <= o.to).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const dateOf = (id: string): string => this.entries.find((e) => e.id === id)?.date ?? "9999-12-31";
    const { full, part } = this.coverage(o.to);
    const open = this.entries.filter((e) => e.date >= start && e.date <= o.to && e.kind !== "opening" && this.bankMove(e) && !full.has(e.id) && this.bankMove(e) !== (part.get(e.id) ?? 0))
      .sort((a, b) => a.date.localeCompare(b.date) || a.no - b.no).map((e) => ({ id: e.id, no: e.no, date: e.date, ref: e.ref, amount: this.bankMove(e) - (part.get(e.id) ?? 0) }));
    const notInBooks = lines.filter((l) => !l.reversedWith && (!l.matched.length || l.matched.every((id) => dateOf(id) > o.to)));
    const books = this.entries.filter((e) => e.date <= o.to).reduce((s, e) => s + this.bankMove(e), 0);
    void part;
    const f = reconcile(o.opening, o.closing, lines.map((l) => l.amount), books, open.map((x) => x.amount), notInBooks.map((l) => l.amount));
    return { ...f, why, lines, open, notInBooks, from: o.from, to: o.to, opening: o.opening, closing: o.closing };
  }
  /** Saves this period's reconciliation for a second person's approval: only when the lines add up and nothing is unexplained. */
  prepareRec(o: { from: string; to: string; opening: number; closing: number; by: string }): Result {
    const f = this.recFigures(o);
    const why = f.why ?? (this.recsHere().some((r) => !r.approvedBy) ? "acl_why_waiting_already" : !f.lines_agree ? "acl_why_rec_lines" : f.difference ? "acl_why_rec_difference" : null);
    if (why) return this.fail("acl_t_rec", why);
    const id = this.id("r");
    this.recs.push({ id, from: o.from, to: o.to, opening: o.opening, closing: o.closing, lines: f.lines.map((l) => l.id), by: o.by, approvedBy: null, ...(this.bankCode !== GL_BANK_PARENT ? { acct: this.bankCode } : {}) });
    this.step("acl_t_rec", { date: o.to }, true, null);
    return aclYes(id);
  }
  /** Runs a step on a given bank account, then goes back to the one being worked on. */
  private onAcct<T>(code: string, fn: () => T): T { const here = this.bankCode; this.bankCode = code; try { return fn(); } finally { this.bankCode = here; } }
  approveRec(id: string, who: string): Result {
    const r0 = this.recs.find((x) => x.id === id);
    return r0 ? this.onAcct(r0.acct ?? GL_BANK_PARENT, () => this.approveRecHere(id, who)) : aclNo("acl_why_state");
  }
  private approveRecHere(id: string, who: string): Result {
    const r = this.recs.find((x) => x.id === id);
    if (!r || r.approvedBy) return aclNo("acl_why_state");
    if (!twoPerson(ACL_B, "bank_reconciliation", r.by, who).ok) return this.fail("acl_t_rec_approved", "acl_why_own");
    const f = this.recFigures(r);
    if (!f.agrees) return this.fail("acl_t_rec_approved", "acl_why_rec_changed");
    r.approvedBy = who;
    this.step("acl_t_rec_approved", { date: r.to }, true, null);
    return aclYes(id);
  }
  /** Reopens the latest approved reconciliation of a bank account (BNK-005): a reason, and a manager or the owner who did not prepare
   *  it. It waits for approval again; who, when and why are kept. */
  reopenRec(id: string, who: string, reason: string): Result {
    const r = this.recs.find((x) => x.id === id);
    if (!r || !r.approvedBy) return aclNo("acl_why_state");
    const last = this.onAcct(r.acct ?? GL_BANK_PARENT, () => this.lastRec());
    if (!last || last.id !== id) return this.fail("gl_t_rec_reopened", "gl_why_rec_not_last");
    if (!reason.trim()) return this.fail("gl_t_rec_reopened", "gl_why_reopen_reason");
    if (!GL_REOPEN_ROLES.includes(this.role(who)) || who === r.by) return this.fail("gl_t_rec_reopened", "gl_why_reopen_role");
    r.approvedBy = null;
    this.banks.reopens.push({ rec: id, by: who, at: this.now(), reason: reason.trim() });
    this.step("gl_t_rec_reopened", { date: r.to }, true, null);
    return aclYes(id);
  }
  rejectRec(id: string, who: string): Result {
    const r = this.recs.find((x) => x.id === id);
    if (!r || r.approvedBy || r.by === who) return aclNo("acl_why_own");
    this.recs = this.recs.filter((x) => x.id !== id);
    this.step("acl_t_rec_rejected", { date: r.to }, true, null);
    return aclYes(id);
  }

  // ---- supporting documents and assigned work ---------------------------------------------------------------------------------
  /** Attaches a document to an entry or a bank line; programs and archives are refused (the type comes from the bytes). */
  attach(target: string, d: { name: string; type: string; size: number }, by: string): Result {
    const known = this.entries.some((e) => e.id === target) || this.bank.some((l) => l.id === target) || this.recs.some((r) => r.id === target);
    if (!known) return aclNo("acl_why_state");
    if (["program", "archive", "unknown"].includes(d.type)) return this.fail("acl_t_doc", "acl_why_doc_type");
    (this.docs[target] ??= []).push({ name: d.name.trim() || "document", type: d.type, size: d.size, by, at: this.now() });
    this.step("acl_t_doc", { name: d.name }, true, this.entries.some((e) => e.id === target) ? target : null);
    return aclYes(target);
  }
  /** Assigns a piece of work to a person: only an owner or manager assigns, never to themselves to approve. */
  assign(o: { what: string; to: string; due: string; by: string }): Result {
    const what = o.what.trim();
    if (!what) return this.fail("acl_t_work", "acl_why_what");
    if (!["owner", "manager"].includes(this.role(o.by))) return this.fail("acl_t_work", "acl_why_role");
    if (!this.people.some((p) => p.id === o.to)) return this.fail("acl_t_work", "acl_why_state");
    if (o.due && !aclDateOk(o.due)) return this.fail("acl_t_work", "acl_why_date");
    const id = this.id("w");
    this.work.push({ id, what, to: o.to, by: o.by, due: o.due, state: "sent", step: "to_do", approvedBy: null });
    this.step("acl_t_work", { what }, true, null);
    return aclYes(id);
  }
  /** Moves a piece of work: the person it is assigned to starts and hands it in; someone else approves it or sends it back. */
  moveWork(id: string, to: "start" | "submit" | "approve" | "send_back", who: string): Result {
    const w = this.work.find((x) => x.id === id);
    if (!w) return aclNo("acl_why_state");
    if (to === "start" || to === "submit") {
      if (who !== w.to) return this.fail("acl_t_work_moved", "acl_why_not_yours");
      if (to === "start" && (w.step === "to_do" || w.step === "sent_back")) { w.step = "in_progress"; w.state = "accepted"; }
      else if (to === "submit" && w.step === "in_progress") { w.step = "task_waiting"; w.state = "accepted"; }
      else return aclNo("acl_why_state");
    } else {
      if (w.step !== "task_waiting") return aclNo("acl_why_state");
      if (who === w.to) return this.fail("acl_t_work_moved", "acl_why_own");
      if (!["owner", "manager"].includes(this.role(who))) return this.fail("acl_t_work_moved", "acl_why_role");
      if (to === "approve") { w.step = "task_done"; w.state = "confirmed"; w.approvedBy = who; } else { w.step = "sent_back"; w.state = "failed"; }
    }
    this.step("acl_t_work_moved", { what: w.what, step: `acl_ws_${w.step}` }, true, null);
    return aclYes(id);
  }

  /** Empty books start in the business's country (its currency and time zone); books that hold anything never change currency here. */
  startIn(country: string): boolean {
    if (!country || this.entries.length || this.pending.length || this.bills.length || this.bank.length) return false;
    return this.gl.startIn(country);
  }

  // ---- kept for good: the books as one versioned record --------------------------------------------------------------------
  /** Everything these books hold, as plain data (amounts stay whole minor units). */
  snapshot(): string {
    const { entries, pending, bills, claims, bank, own, assets, trail, lock, seq, windows, links, recordDirect, recs, docs, work, suppliers, orders, goodsIn, runs, toleranceBp, standardTerms, disputes, risks, eclAdj, eclRatesBp, drafts, closedAccts, notes } = this as unknown as Record<string, unknown>;
    return JSON.stringify({ v: 1, desk: { cheques: this.cheques, deposits: this.deposits, spots: this.spots, usual: this.usual, helpers: this.helpers }, gl: this.gl.toJSON(), ctl: this.ctl.toJSON(), banks: this.banks.toJSON(), reps: this.reps.toJSON(), drafts, entries, pending, bills, claims, bank, own, assets, trail, lock, seq, windows, links, recordDirect, recs, docs, work, suppliers, orders, goodsIn, runs, toleranceBp, standardTerms, disputes, risks, eclAdj, eclRatesBp, closedAccts, notes });
  }
  /** Books restored from a snapshot; anything that is not one gives empty books (never half of one). */
  static restore(people: readonly Person[], text: string | null): LiveBooks {
    const L = new LiveBooks(people);
    try {
      const d = text ? JSON.parse(text) as Record<string, unknown> : null;
      if (!d || d["v"] !== 1 || !Array.isArray(d["entries"])) return L;
      for (const k of ["entries", "pending", "bills", "claims", "bank", "own", "assets", "trail", "recs", "links", "work", "suppliers", "orders", "goodsIn", "runs", "disputes", "eclAdj", "drafts", "closedAccts"]) if (Array.isArray(d[k])) (L as unknown as Record<string, unknown>)[k] = d[k];
      if (d["gl"] && typeof d["gl"] === "object") L.gl.load(d["gl"] as Record<string, unknown>);
      if (d["ctl"] && typeof d["ctl"] === "object") L.ctl.load(d["ctl"] as Record<string, unknown>);
      if (d["banks"] && typeof d["banks"] === "object") L.banks.load(d["banks"] as Record<string, unknown>);
      if (d["reps"] && typeof d["reps"] === "object") L.reps.load(d["reps"] as Record<string, unknown>);
      if (d["risks"] && typeof d["risks"] === "object") L.risks = d["risks"] as Record<string, Risk>;
      if (Array.isArray(d["eclRatesBp"]) && (d["eclRatesBp"] as unknown[]).length === L.eclRatesBp.length && (d["eclRatesBp"] as unknown[]).every(aclWhole)) L.eclRatesBp = d["eclRatesBp"] as number[];
      // assets kept before the register had IDs and schedules get them now, from what they hold
      for (const a of L.assets as (Asset & { years_done?: number })[]) if (!a.anchor) Object.assign(a, { code: a.code ?? a.name, category: "", supplier: "", invoice: "", location: "", condition: "in_use", notes: "", useFrom: a.date, imp: 0, depTo: "", tests: [], reviews: [],
        anchor: { from: a.date, base: a.cost, residual: a.residual, months: a.years * 12, method: a.method, rate_bp: a.rateBp, done: a.so_far } });
      if (d["windows"] && typeof d["windows"] === "object") L.windows = { ...L.windows, ...(d["windows"] as Record<string, number>) };
      if (d["docs"] && typeof d["docs"] === "object") L.docs = d["docs"] as Record<string, Doc[]>;
      if (d["desk"] && typeof d["desk"] === "object") { const k = d["desk"] as Record<string, unknown>; for (const x of ["cheques", "deposits", "helpers"] as const) if (Array.isArray(k[x])) (L as unknown as Record<string, unknown>)[x] = k[x]; for (const x of ["spots", "usual"] as const) if (k[x] && typeof k[x] === "object") (L as unknown as Record<string, unknown>)[x] = k[x]; }
      if (d["notes"] && typeof d["notes"] === "object") L.notes = d["notes"] as LiveBooks["notes"];
      if (Number.isInteger(d["toleranceBp"])) L.toleranceBp = d["toleranceBp"] as number;
      if (Number.isInteger(d["standardTerms"])) L.standardTerms = d["standardTerms"] as number;
      L.lock = typeof d["lock"] === "string" ? d["lock"] : null; L.recordDirect = d["recordDirect"] === true; (L as unknown as { seq: number }).seq = Number(d["seq"]) || 0;
      for (const l of L.bank) if (!Array.isArray(l.matched)) l.matched = l.matched ? [String(l.matched)] : [];
    } catch { return new LiveBooks(people); }
    return L;
  }

  // ---- results ------------------------------------------------------------------------------------------------------------
  /** The ledger reports read (GL-001): null is the leading view, where a journal for another principle only is left out. */
  readLedger: string | null = null;
  inLedger = (e: Posted): boolean => { const l = this.readLedger ?? this.gl.ledgers.find((x) => x.leading)?.id ?? "L1"; return !e.ledgers?.length || e.ledgers.includes(l); };
  private typeOf(code: string): string { return this.chart()[code]?.type ?? ""; }
  /** Balance of an account as the reader expects it: assets and costs debit side, the rest credit side. */
  balance(code: string): number {
    const t = this.typeOf(code), debitSide = t === "asset" || t === "expense";
    return this.entries.filter(this.inLedger).reduce((s, e) => s + e.lines.filter(([a]) => a === code).reduce((x, [, d, c]) => x + (debitSide ? d - c : c - d), 0), 0);
  }
  /** Trial balance of the chart's accounts (own accounts add into their parent). */
  tb(upTo?: string): Record<string, number> {
    const parentOf = (a: string): string => this.own.find((o) => o.code === a)?.parent ?? a;
    const es = this.entries.filter((e) => (!upTo || e.date <= upTo) && this.inLedger(e)).map((e) => ({ lines: e.lines.map(([a, d, c]) => [parentOf(a), d, c] as Line) }));
    return trialBalance(CHART as Record<string, Account>, es);
  }
  report(upTo?: string) { return statements(CHART as Record<string, Account>, this.tb(upTo)); }
  /** Trial balance of every account as entered (own accounts kept apart), optionally only some entries. */
  rawTb(upTo?: string, keep: (e: Posted) => boolean = () => true): Record<string, number> {
    return trialBalance(this.chart(), this.entries.filter((e) => (!upTo || e.date <= upTo) && keep(e) && this.inLedger(e)));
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
      cash: this.balance("1000"), bank: this.banks.codes().reduce((x, c) => x + this.balance(c), 0), mobile: this.balance("1030"), waiting_provider: this.balance("1010"),
      owed_by_customers: this.balance("1100"), owed_to_suppliers: this.balance("2000"), owed_to_staff: this.balance("2800"),
      tax_due: this.balance("2100") - this.balance("1400"),
      to_approve: this.bills.filter((b) => b.state === "awaiting_approval").length + this.claims.filter((c) => c.state === "submitted").length + this.pending.length,
      bank_unmatched: this.bank.filter((l) => !l.matched.length && !l.reversedWith).length, suspense: this.balance("1900"),
    };
  }
  /** Bills still owed, oldest due first, with the days past due on a given day. */
  payables(today: string): { bill: Bill; late: number }[] {
    return this.bills.filter((b) => ["approved", "part_approved", "scheduled"].includes(b.state)).map((b) => ({ bill: b, late: Math.max(0, aclDay(today) - aclDay(b.due)) })).sort((a, b) => a.bill.due.localeCompare(b.bill.due));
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
  L.buyAsset({ date: "2026-11-02", code: "A-1", name: "Laptop", category: "Computers", cost: 240000, residual: 0, years: 3, method: "straight_line", rateBp: 0, way: "bank", by: owner });
  L.sale({ date: "2026-11-06", net: 80000, taxBp, way: "card", ref: "", by: staff });
  const rent = L.addAccount("Rent", "6000").id ?? "6000";
  L.expense({ date: "2026-11-02", account: rent, net: 150000, taxBp: 0, way: "bank", ref: "", by: owner });
  const b = L.enterBill({ date: "2026-11-04", due: "2026-11-30", supplier: "Sample supplier", number: "INV-1", account: "6000", net: 40000, taxBp, by: staff }).id;
  if (b) L.approveBill(b, manager);
  L.addBankLine({ date: "2026-11-01", amount: 500000, ref: "" });
  L.addBankLine({ date: "2026-11-02", amount: -150000, ref: "" });
  L.addBankLine({ date: "2026-11-07", amount: -2500, ref: "" });
  return L;
}
