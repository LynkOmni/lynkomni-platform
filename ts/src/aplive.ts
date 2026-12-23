/** LynkAcc's supplier bills and payments (enterprise step 4a; catalog/requirements.v1.json AP-002 to AP-007; rules in
 *  catalog/p2p.v1.json duplicates, notes, prepayment, retention, recurring, payment_run and cash_needs; Johnny's task ERP-02).
 *  Bills are entered and approved through LiveBooks (three-way match and holds there); here they are first checked for duplicates
 *  (the same number in any spelling or the same file is refused, the same amount within days is held), held back in part
 *  (retention), set against money paid in advance, corrected by supplier notes, made again on their dates (repeating bills), and paid
 *  in approved runs whose bank file (ISO 20022 pain.001) goes only through the licensed payment partner. A payment counts only when
 *  the partner confirms it; a failed one goes back with its reason. Each supplier paid gets a remittance advice. Money is whole minor
 *  units; amounts reach the bank file as exact decimal text, never floats. */
import { P2P } from "./p2p.generated.js";
import { approvers, mulDiv } from "./books.js";
import { BOOKS } from "./books.generated.js";
import { GL } from "./gl.generated.js";
import type { LiveBooks, Bill, BillLine } from "./acclive.js";
import type { LiveSuppliers } from "./suplive.js";

export interface ApRes { ok: boolean; why?: string | null; id?: string | null }
export interface ApPerson { id: string; role: string }
export interface BillMeta { id: string; supplier: string; number: string; norm: string; currency: string; file: string; retentionBp: number; retained: number; released: number; heldBy: string }
export interface ApNote { id: string; kind: "credit" | "debit"; supplier: string; number: string; bill: string; account: string; net: number; taxBp: number; date: string; by: string; state: "waiting" | "posted" | "refused"; why: string }
export interface Prepay { id: string; supplier: string; amount: number; ref: string; by: string; approvedBy: string | null; state: "waiting" | "approved" | "in_run" | "paid" | "failed" }
export interface Repeat { id: string; supplier: string; account: string; net: number; taxBp: number; every: "month" | "quarter" | "year"; next: string; prefix: string; made: string[]; by: string }
export type PayState = "prepared" | "sent" | "accepted" | "confirmed" | "failed";
export interface PayItem { kind: "bill" | "prepay"; supplier: string; bills: string[]; prepay: string | null; amount: number; state: PayState; why: string; e2e: string }
export interface PayRunX { id: string; dueBy: string; items: PayItem[]; left: { supplier: string; bill: string; why: string }[]; total: number; by: string; approvedBy: string | null; state: typeof P2P.payment_run.states[number]; file: string; ref: string; withdrawn?: { by: string; why: string } }
export interface Remittance { id: string; run: string; supplier: string; amount: number; bills: string[]; day: string }
/** The licensed payment partner (provider ledger bank_transfer). The sandbox keeps the file and answers nothing by itself: the cloud
 *  writes each payment's answer (accepted, confirmed or failed) through answer(). */
export interface BankRail { submit(file: string, runId: string): { ok: boolean; ref?: string; why?: string } }
export class SandboxBankRail implements BankRail { files: { run: string; file: string }[] = []; submit(file: string, runId: string) { this.files.push({ run: runId, file }); return { ok: true, ref: `SBX-${this.files.length}` }; } }

/** The account a run pays from: the business's own, by IBAN or, where a country has none, by account number and bank code. */
export interface ApDebtor { name: string; iban?: string; account?: string; bankCode?: string; currency: string }

const DEC = (GL as unknown as { decimals: Record<string, number> }).decimals;
/** Minor units as the exact decimal text a bank file needs (never a float). */
export function apMajorText(minor: number, currency: string): string {
  const d = DEC[currency] ?? 2, neg = minor < 0, a = Math.abs(minor), s = String(a).padStart(d + 1, "0");
  return `${neg ? "-" : ""}${d ? `${s.slice(0, s.length - d)}.${s.slice(s.length - d)}` : s}`;
}
/** An invoice number compared without spaces, dashes, dots, slashes, underscores and leading zeros, in any letter case. */
export const normNo = (n: string): string => n.toUpperCase().replace(/[\s\-./_]/g, "").replace(/(^|[A-Z])0+(?=\d)/g, "$1");
const apX = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const apDay = (d: string): number => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
const apAddMonths = (d: string, n: number): string => {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  const t = (m - 1) + n, ny = y + Math.floor(t / 12), nm = (t % 12 + 12) % 12 + 1, last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
};

export class LiveAP {
  meta: BillMeta[] = []; notes: ApNote[] = []; prepays: Prepay[] = []; repeats: Repeat[] = []; runs: PayRunX[] = []; remittances: Remittance[] = [];
  rail: BankRail = new SandboxBankRail();
  /** The company's short code in a group (ts/src/grouppaylive.ts): it goes into run numbers, so two companies' payments never share a
   *  reference at the payment partner. Empty for a business on its own. */
  code = "";
  /** What only the group knows: a bill it holds out of every run with the reason, and an account that is not this company's own. */
  holdOut: (billId: string) => string | null = () => null; notOurs: (debtor: ApDebtor) => string | null = () => null;
  /** The company's approved account in its group (null: none, or a business on its own, which types it on the page). */
  own: () => ApDebtor | null = () => null;
  /** The same company's books opened again (after another company was open). */
  use(b: LiveBooks): void { this.books = b; }
  private n = 0;
  constructor(public people: readonly ApPerson[], private books: LiveBooks, public sups: LiveSuppliers, private today: () => string) {}
  private role = (who: string): string => this.people.find((p) => p.id === who)?.role ?? "";
  private id(p: string): string { this.n++; return `${p}-${this.code ? `${this.code}-` : ""}${1000 + this.n}`; }
  bill = (id: string): Bill | undefined => this.books.bills.find((b) => b.id === id);
  metaOf = (id: string): BillMeta | undefined => this.meta.find((m) => m.id === id);
  /** What is still to pay on a bill now: what is open on its line in the suppliers account (retention held back is not). */
  payable(b: Bill): number { return this.books.findItem("2000", b.supplier, b.number)?.open ?? 0; }

  // ---- duplicates (AP-004) --------------------------------------------------------------------------------------------------------
  /** "duplicate" (refused) for the same supplier and number in any spelling, or the same file; "likely" (held for a person) for the
   *  same supplier, currency and amount within the window's days, or the same number and amount from a supplier with the same bank. */
  duplicate(o: { supplier: string; number: string; currency: string; total: number; date: string; file?: string }): { kind: "duplicate" | "likely"; of: string } | null {
    const sup = this.sups.find(o.supplier), name = sup?.name ?? o.supplier.trim(), n = normNo(o.number);
    for (const m of this.meta) {
      const b = this.bill(m.id); if (!b || ["void", "rejected"].includes(b.state)) continue;
      if (m.supplier === name && m.norm === n) return { kind: "duplicate", of: b.number };
      if (o.file && m.file && m.file === o.file) return { kind: "duplicate", of: b.number };
    }
    const win = P2P.duplicates.window_days;
    for (const m of this.meta) {
      const b = this.bill(m.id); if (!b || ["void", "rejected"].includes(b.state)) continue;
      const total = b.net + b.tax;
      if (m.supplier === name && m.currency === o.currency && total === o.total && Math.abs(apDay(b.date) - apDay(o.date)) <= win) return { kind: "likely", of: b.number };
      const other = this.sups.find(m.supplier);
      if (m.supplier !== name && m.norm === n && total === o.total && sup && other && sup.bank && other.bank && JSON.stringify(sup.bank) === JSON.stringify(other.bank)) return { kind: "likely", of: b.number };
    }
    return null;
  }

  // ---- bills (AP-002, AP-003) ----------------------------------------------------------------------------------------------------------
  /** A supplier's bill: the supplier must be approved and not blocked; a duplicate is refused, a likely duplicate is held for a person. */
  enterBill(o: { supplier: string; number: string; date: string; account: string; net?: number; taxBp: number; lines?: BillLine[]; currency?: string; file?: string; retentionBp?: number; due?: string }, by: string): ApRes & { held?: boolean } {
    const why = this.sups.mayOrder(o.supplier);
    if (why) return { ok: false, why };
    const sup = this.sups.find(o.supplier)!, cur = o.currency ?? sup.currency, retentionBp = o.retentionBp ?? 0;
    if (!Number.isInteger(retentionBp) || retentionBp < 0 || retentionBp > P2P.retention.max_bp) return { ok: false, why: "ap_why_retention" };
    const lineNet = (o.lines ?? []).reduce((s, l) => s + Math.round(l.qty * l.price / 1000), 0), net = o.net ?? lineNet, total = net + mulDiv(net, o.taxBp, 10000);
    const dup = this.duplicate({ supplier: sup.name, number: o.number, currency: cur, total, date: o.date, ...(o.file ? { file: o.file } : {}) });
    if (dup?.kind === "duplicate") return { ok: false, why: "ap_why_duplicate" };
    const r = this.books.enterBill({ date: o.date, supplier: sup.name, account: o.account, taxBp: o.taxBp, by, number: o.number, terms: sup.terms, ...(o.net !== undefined ? { net: o.net } : {}), ...(o.lines ? { lines: o.lines } : {}), ...(o.due ? { due: o.due } : {}) });
    if (!r.ok) return r;
    this.meta.push({ id: r.id!, supplier: sup.name, number: o.number.trim(), norm: normNo(o.number), currency: cur, file: o.file ?? "", retentionBp, retained: 0, released: 0, heldBy: "" });
    if (dup?.kind === "likely") { const b = this.bill(r.id!)!; if (b.state !== "held") this.books.holdBill(r.id!, "hold", "duplicate", `= ${dup.of}`, by); return { ok: true, id: r.id!, held: true }; }
    return { ok: true, id: r.id!, held: this.bill(r.id!)!.state === "held" };
  }
  /** Approves a bill through LiveBooks (match, roles, never the enterer); retention is then held back on the approved part. */
  approveBill(id: string, who: string): ApRes {
    const b = this.bill(id), m = this.metaOf(id);
    if (!b || !m) return { ok: false, why: "acl_why_state" };
    const before = b.approved, r = this.books.approveBill(id, who);
    if (!r.ok) return r;
    const part = b.approved - before, partTotal = part + mulDiv(part, b.taxBp, 10000), keep = mulDiv(partTotal, m.retentionBp, 10000);
    if (keep > 0) { const h = this.books.holdRetention({ supplier: b.supplier, bill: b.number, amount: keep, date: b.date, by: who }); if (h.ok) { m.retained += keep; m.heldBy = who; } }
    return r;
  }
  /** Releases retention once the work is accepted: a person other than the one who held it back. */
  releaseRetention(id: string, who: string): ApRes {
    const b = this.bill(id), m = this.metaOf(id);
    if (!b || !m || m.retained - m.released <= 0) return { ok: false, why: "acl_why_state" };
    const amount = m.retained - m.released, r = this.books.releaseRetention({ supplier: b.supplier, bill: b.number, amount, date: this.today(), by: m.heldBy, approvedBy: who });
    if (r.ok) m.released += amount;
    return r;
  }

  // ---- supplier notes (AP-005) ---------------------------------------------------------------------------------------------------------
  note(o: { kind: "credit" | "debit"; supplier: string; number: string; bill: string; account: string; net: number; taxBp: number; date: string }, by: string): ApRes {
    const why = this.sups.mayOrder(o.supplier);
    if (why) return { ok: false, why };
    if (!Number.isInteger(o.net) || o.net <= 0) return { ok: false, why: "acl_why_amount" };
    if (this.notes.some((x) => x.supplier === this.sups.find(o.supplier)!.name && normNo(x.number) === normNo(o.number) && x.state !== "refused")) return { ok: false, why: "ap_why_duplicate" };
    const id = this.id("SN");
    this.notes.push({ id, ...o, supplier: this.sups.find(o.supplier)!.name, by, state: "waiting", why: "" });
    return { ok: true, id };
  }
  approveNote(id: string, who: string): ApRes {
    const x = this.notes.find((n) => n.id === id && n.state === "waiting");
    if (!x) return { ok: false, why: "acl_why_state" };
    if (who === x.by) return { ok: false, why: "acl_why_own" };
    if (!approvers(BOOKS, x.net).includes(this.role(who))) return { ok: false, why: "acl_why_role" };
    const r = this.books.supplierNote({ kind: x.kind, supplier: x.supplier, number: x.number, bill: x.bill, account: x.account, net: x.net, taxBp: x.taxBp, date: x.date, by: x.by, approvedBy: who });
    if (r.ok) x.state = "posted"; else x.why = r.why ?? "";
    return r;
  }

  // ---- prepayments (AP-005) ----------------------------------------------------------------------------------------------------------
  prepay(o: { supplier: string; amount: number; ref: string }, by: string): ApRes {
    const why = this.sups.mayPay(o.supplier);
    if (why) return { ok: false, why };
    if (!Number.isInteger(o.amount) || o.amount <= 0 || !o.ref.trim()) return { ok: false, why: "acl_why_amount" };
    const id = this.id("PP");
    this.prepays.push({ id, supplier: this.sups.find(o.supplier)!.name, amount: o.amount, ref: o.ref.trim(), by, approvedBy: null, state: "waiting" });
    return { ok: true, id };
  }
  approvePrepay(id: string, who: string): ApRes {
    const p = this.prepays.find((x) => x.id === id && x.state === "waiting");
    if (!p) return { ok: false, why: "acl_why_state" };
    if (who === p.by) return { ok: false, why: "acl_why_own" };
    if (!approvers(BOOKS, p.amount).includes(this.role(who))) return { ok: false, why: "acl_why_role" };
    p.approvedBy = who; p.state = "approved";
    return { ok: true, id };
  }
  /** Uses what was paid in advance against a bill of the same supplier (as much as both allow). */
  usePrepay(billId: string, by: string): ApRes {
    const b = this.bill(billId);
    if (!b) return { ok: false, why: "acl_why_state" };
    const n = Math.min(this.payable(b), this.books.prepaidTo(b.supplier));
    if (n <= 0) return { ok: false, why: "ap_why_nothing_prepaid" };
    const r = this.books.usePrepayment({ supplier: b.supplier, bill: b.number, amount: n, date: this.today(), by });
    if (r.ok) b.paid += n;
    return r;
  }

  // ---- repeating bills (AP-005) --------------------------------------------------------------------------------------------------
  repeat(o: { supplier: string; account: string; net: number; taxBp: number; every: "month" | "quarter" | "year"; start: string; prefix: string }, by: string): ApRes {
    const why = this.sups.mayOrder(o.supplier);
    if (why) return { ok: false, why };
    if (!(P2P.recurring.every as readonly string[]).includes(o.every) || !Number.isInteger(o.net) || o.net <= 0 || !o.prefix.trim() || !this.books.isAccount(o.account)) return { ok: false, why: "acl_why_amount" };
    const id = this.id("RB");
    this.repeats.push({ id, supplier: this.sups.find(o.supplier)!.name, account: o.account, net: o.net, taxBp: o.taxBp, every: o.every, next: o.start, prefix: o.prefix.trim(), made: [], by });
    return { ok: true, id };
  }
  /** Makes each repeating bill due by the day, once per date, as a bill waiting for approval like any other. */
  runRepeats(day = this.today()): string[] {
    const out: string[] = [];
    for (const t of this.repeats) {
      while (t.next <= day) {
        if (!t.made.includes(t.next)) {
          const r = this.enterBill({ supplier: t.supplier, number: `${t.prefix}-${t.next}`, date: t.next, account: t.account, net: t.net, taxBp: t.taxBp }, t.by);
          if (r.ok) { t.made.push(t.next); out.push(r.id!); }
        }
        t.next = apAddMonths(t.next, t.every === "month" ? 1 : t.every === "quarter" ? 3 : 12);
      }
    }
    return out;
  }

  // ---- payment runs, the bank file and remittances (AP-006) -----------------------------------------------------------------------
  /** A run of every approved bill due by the day (one payment per supplier) and every approved prepayment; anything held, likely
   *  duplicate, blocked, without bank details or with a bank change waiting is left out with its reason. */
  propose(dueBy: string, by: string): ApRes {
    if (this.runs.some((r) => ["prepared", "approved", "sent", "accepted"].includes(r.state))) return { ok: false, why: "acl_why_waiting_already" };
    const left: PayRunX["left"] = [], bySup = new Map<string, PayItem>();
    for (const b of this.books.bills) {
      if (!this.metaOf(b.id)) continue;
      if (b.due > dueBy || ["void", "rejected", "paid"].includes(b.state)) continue;
      if (b.hold && b.state !== "part_approved") { left.push({ supplier: b.supplier, bill: b.number, why: `acl_hold_${b.hold.reason}` }); continue; }   // held: listed, never paid
      const owe = this.payable(b);
      if (owe <= 0) continue;
      if (!["approved", "part_approved"].includes(b.state)) { left.push({ supplier: b.supplier, bill: b.number, why: "ap_why_not_approved" }); continue; }
      const why = this.sups.mayPay(b.supplier) ?? this.holdOut(b.id);
      if (why) { left.push({ supplier: b.supplier, bill: b.number, why }); continue; }
      const it = bySup.get(b.supplier) ?? { kind: "bill", supplier: b.supplier, bills: [], prepay: null, amount: 0, state: "prepared", why: "", e2e: "" };
      it.bills.push(b.number); it.amount += owe; bySup.set(b.supplier, it);
    }
    const items = [...bySup.values()];
    for (const p of this.prepays.filter((x) => x.state === "approved")) { const why = this.sups.mayPay(p.supplier); if (why) { left.push({ supplier: p.supplier, bill: p.ref, why }); continue; } items.push({ kind: "prepay", supplier: p.supplier, bills: [], prepay: p.id, amount: p.amount, state: "prepared", why: "", e2e: "" }); }
    if (!items.length) return { ok: false, why: "acl_why_nothing_due" };
    const id = this.id("PAY");
    items.forEach((x, i) => { x.e2e = `${id}-${i + 1}`; if (x.prepay) this.prepays.find((p) => p.id === x.prepay)!.state = "in_run"; });
    this.runs.push({ id, dueBy, items, left, total: items.reduce((s, x) => s + x.amount, 0), by, approvedBy: null, state: "prepared", file: "", ref: "" });
    return { ok: true, id };
  }
  run = (id: string): PayRunX | undefined => this.runs.find((r) => r.id === id);
  approveRun(id: string, who: string): ApRes {
    const r = this.run(id);
    if (!r || r.state !== "prepared") return { ok: false, why: "acl_why_state" };
    if (who === r.by) return { ok: false, why: "acl_why_own" };
    if (!approvers(BOOKS, r.total).includes(this.role(who))) return { ok: false, why: "acl_why_role" };
    r.approvedBy = who; r.state = "approved";
    return { ok: true, id };
  }
  /** Takes back a run that has not been sent (any reason but silence): its bills and prepayments wait for the next run. */
  withdraw(id: string, who: string, reason: string): ApRes {
    const r = this.run(id);
    if (!r || !["prepared", "approved"].includes(r.state)) return { ok: false, why: "acl_why_state" };
    if (!["owner", "manager", "accountant"].includes(this.role(who)) && who !== r.by) return { ok: false, why: "acl_why_role" };
    if (!reason.trim()) return { ok: false, why: "so_why_reason" };
    r.state = "withdrawn"; r.withdrawn = { by: who, why: reason.trim() };
    for (const x of r.items) if (x.prepay) this.prepays.find((p) => p.id === x.prepay)!.state = "approved";
    return { ok: true, id };
  }
  /** The run's ISO 20022 pain.001 credit transfer file (the business's own account as the debtor; the supplier's approved bank). */
  bankFile(id: string, debtor: ApDebtor): string {
    const r = this.run(id);
    if (!r) return "";
    const items = r.items.filter((x) => x.state === "prepared"), sum = items.reduce((s, x) => s + x.amount, 0), cur = debtor.currency;
    const tx = items.map((x) => {
      const s = this.sups.find(x.supplier)!, b = s.bank!, acct = b.iban ? `<IBAN>${apX(b.iban.replace(/\s+/g, "").toUpperCase())}</IBAN>` : `<Othr><Id>${apX((b.account ?? "").replace(/\s+/g, ""))}</Id></Othr>`;
      const agent = !b.iban && b.bankCode ? `<CdtrAgt><FinInstnId><Othr><Id>${apX(b.bankCode)}</Id></Othr></FinInstnId></CdtrAgt>` : "";
      const what = x.kind === "prepay" ? (this.prepays.find((p) => p.id === x.prepay)?.ref ?? "") : x.bills.join(" ");
      return `<CdtTrfTxInf><PmtId><EndToEndId>${apX(x.e2e)}</EndToEndId></PmtId><Amt><InstdAmt Ccy="${apX(cur)}">${apMajorText(x.amount, cur)}</InstdAmt></Amt>${agent}<Cdtr><Nm>${apX(s.legal_name)}</Nm></Cdtr><CdtrAcct><Id>${acct}</Id></CdtrAcct><RmtInf><Ustrd>${apX(what.slice(0, 140))}</Ustrd></RmtInf></CdtTrfTxInf>`;
    }).join("");
    return `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.09"><CstmrCdtTrfInitn><GrpHdr><MsgId>${apX(r.id)}</MsgId><CreDtTm>${this.today()}T00:00:00</CreDtTm><NbOfTxs>${items.length}</NbOfTxs><CtrlSum>${apMajorText(sum, cur)}</CtrlSum><InitgPty><Nm>${apX(debtor.name)}</Nm></InitgPty></GrpHdr>`
      + `<PmtInf><PmtInfId>${apX(r.id)}</PmtInfId><PmtMtd>TRF</PmtMtd><NbOfTxs>${items.length}</NbOfTxs><CtrlSum>${apMajorText(sum, cur)}</CtrlSum><ReqdExctnDt><Dt>${this.today()}</Dt></ReqdExctnDt><Dbtr><Nm>${apX(debtor.name)}</Nm></Dbtr><DbtrAcct><Id>${debtor.iban ? `<IBAN>${apX(debtor.iban.replace(/\s+/g, "").toUpperCase())}</IBAN>` : `<Othr><Id>${apX((debtor.account ?? "").replace(/\s+/g, ""))}</Id></Othr>`}</Id></DbtrAcct><DbtrAgt>${!debtor.iban && debtor.bankCode ? `<FinInstnId><Othr><Id>${apX(debtor.bankCode)}</Id></Othr></FinInstnId>` : "<FinInstnId/>"}</DbtrAgt>${tx}</PmtInf></CstmrCdtTrfInitn></Document>`;
  }
  /** Sends the approved run's file through the payment partner; a supplier whose bank changed or was blocked since is taken out first. */
  send(id: string, debtor: ApDebtor): ApRes {
    const r = this.run(id);
    if (!r || r.state !== "approved") return { ok: false, why: "acl_why_state" };
    const wrong = this.notOurs(debtor);
    if (wrong) return { ok: false, why: wrong };
    for (const x of r.items) { const why = this.sups.mayPay(x.supplier); if (why) { x.state = "failed"; x.why = why; if (x.prepay) this.prepays.find((p) => p.id === x.prepay)!.state = "approved"; } }
    if (!r.items.some((x) => x.state === "prepared")) { r.state = "failed"; return { ok: false, why: "acl_why_nothing_due" }; }
    r.file = this.bankFile(id, debtor);
    const s = this.rail.submit(r.file, r.id);
    if (!s.ok) return { ok: false, why: s.why ?? "ap_why_partner" };
    r.ref = s.ref ?? ""; r.state = "sent";
    for (const x of r.items) if (x.state === "prepared") x.state = "sent";
    return { ok: true, id };
  }
  /** The payment partner's answer for one payment (written by the cloud): only "confirmed" pays; "failed" leaves the bills to pay. */
  answer(id: string, e2e: string, state: "accepted" | "confirmed" | "failed", reason = ""): ApRes {
    const r = this.run(id), x = r?.items.find((i) => i.e2e === e2e);
    if (!r || !x) return { ok: false, why: "acl_why_state" };
    if (x.state === state) return { ok: true, id: e2e };   // the same answer again changes nothing
    if (!["sent", "accepted"].includes(x.state)) return { ok: false, why: "acl_why_state" };
    const day = this.today();
    if (state === "confirmed") {
      const p = x.kind === "prepay" ? this.books.prepaySupplier({ supplier: x.supplier, amount: x.amount, date: day, ref: x.e2e, by: r.by, approvedBy: r.approvedBy! })
        : this.books.paySupplier({ supplier: x.supplier, amount: x.amount, date: day, ref: x.e2e, by: r.by, approvedBy: r.approvedBy!, bills: x.bills });
      if (!p.ok) return p;
      if (x.prepay) this.prepays.find((q) => q.id === x.prepay)!.state = "paid";
      this.remittances.push({ id: this.id("RA"), run: r.id, supplier: x.supplier, amount: x.amount, bills: x.kind === "prepay" ? [] : [...x.bills], day });
    }
    if (state === "failed") { x.why = reason.trim() || "ap_why_partner"; if (x.prepay) this.prepays.find((q) => q.id === x.prepay)!.state = "approved"; }
    x.state = state;
    if (r.items.every((i) => ["confirmed", "failed"].includes(i.state))) r.state = r.items.some((i) => i.state === "confirmed") ? "confirmed" : "failed";
    else if (r.items.every((i) => ["accepted", "confirmed", "failed"].includes(i.state))) r.state = "accepted";
    return { ok: true, id: e2e };
  }

  // ---- what is owed and when (AP-007) ---------------------------------------------------------------------------------------------
  /** What is owed to suppliers, week by week from the day by due date (overdue in the first week), from the suppliers account itself
   *  (so released retention and debit notes count); bills held and bills waiting for approval are shown apart. */
  cashNeeds(day = this.today(), weeks: number = P2P.cash_needs.weeks): { weeks: number[]; later: number; held: number; waiting: number } {
    const out = Array.from({ length: weeks }, () => 0); let later = 0;
    for (const it of this.books.openItems("suppliers").items) { const w = Math.max(0, Math.floor((apDay(it.due) - apDay(day)) / 7)); if (w < weeks) out[w]! += it.open; else later += it.open; }
    const live = this.books.bills.filter((b) => !["void", "rejected", "paid"].includes(b.state));
    const held = live.filter((b) => b.hold).reduce((s, b) => s + b.hold!.amount + mulDiv(b.hold!.amount, b.taxBp, 10000), 0);
    const waiting = live.filter((b) => b.state === "awaiting_approval" && !b.hold).reduce((s, b) => s + b.net + b.tax, 0);
    return { weeks: out, later, held, waiting };
  }
  /** The held bills with why, who and since when (the exception queue). */
  heldBills(): { bill: Bill; why: string; by: string; at: string }[] {
    return this.books.bills.filter((b) => b.hold && !["void", "rejected", "paid"].includes(b.state)).map((b) => ({ bill: b, why: b.hold!.reason, by: b.hold!.by, at: b.hold!.at }));
  }
}
