/** Company cards on credit (LynkVCard, VCC-20): the card company's own terms, what is owed and still free, statements worked out beside the
 *  card company's, money back on what was really kept, paying it, and what an amount a month would come to. The card company gives the
 *  credit and its statement counts; only the payment partner says a payment arrived. LynkOmni lends nothing. */
import { LiveCards, cdStatement, type CdRes } from "./cardlive.js";
import { tpHalf } from "./tillprice.js";

export interface CcTerms { line: number; apr_bp: number; least_bp: number; least: number; year_days: 360 | 365; due_days: number; back_bp: number; back_not: readonly string[] }
export interface CcStatement { id: string; from: number; to: number; opening: number; spent: number; paid: number; interest: number; back: number; closing: number; least: number; due: number; said?: { closing: number; differs: number } }
export interface CcPay { id: string; amount: number; by: string; yes?: string; at: number; state: "asked" | "sent" | "paid" | "failed"; done?: number }
const CC_DAY = 86_400, CC_MONTHS = 600, kccNo = (why: string): CdRes => ({ ok: false, why }), kccAmt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;

export class LiveCredit {
  terms: CcTerms | null = null; statements: CcStatement[] = []; pays: CcPay[] = []; private start = 0; private carry = 0; private n = 0;
  constructor(readonly cards: LiveCards, readonly currency: string, private readonly now: () => number) {}
  private role(id: string): string { return this.cards.shop.people.find((p) => p.id === id)?.role ?? ""; }
  /** The card company's answer: from this day the cards spend its credit. New terms count from the next statement on. */
  offered(t: CcTerms, from = this.now()): CdRes {
    if (!kccAmt(t.line) || ![t.apr_bp, t.least_bp, t.least, t.back_bp].every((x) => Number.isSafeInteger(x) && x >= 0) || t.least_bp > 10_000 || t.back_bp > 10_000 || !kccAmt(t.due_days)) return kccNo("amount");
    if (!this.terms) this.start = from; this.terms = t; this.free(); return { ok: true };
  }
  /** Spending and payments that moved what is owed, from one moment to another. */
  private moves(from: number, to: number): { at: number; amount: number }[] { return [...this.cards.took.filter((x) => x.at >= from && x.at < to).map((x) => ({ at: x.at, amount: x.amount + x.fee })), ...this.pays.filter((p) => p.state === "paid" && p.done! >= from && p.done! < to).map((p) => ({ at: p.done!, amount: -p.amount }))]; }
  private get last(): CcStatement | undefined { return this.statements[this.statements.length - 1]; }
  private get since(): number { return this.last?.to ?? this.start; }
  /** What is owed now: the last statement less its money back, and everything since. */
  owed(): number { return (this.last ? this.last.closing - this.last.back : 0) + this.moves(this.since, Infinity).reduce((a, m) => a + m.amount, 0); }
  /** What the cards may still spend: the line less what is owed and held. The cards themselves decide with the same figure. */
  free(): number { const C = this.cards; if (!this.terms) return C.free(this.currency); const left = this.terms.line - this.owed() - C.holds.filter((h) => h.state === "held").reduce((n, h) => n + h.held, 0); C.money[this.currency] = (C.money[this.currency] ?? 0) + left - C.free(this.currency); return left; }
  /** Paid towards a statement: what came in after it closed, up to a moment. */
  paidOn(s: CcStatement, until = Infinity): number { return this.pays.filter((p) => p.state === "paid" && p.done! >= s.to && p.done! < until).reduce((a, p) => a + p.amount, 0); }
  /** In full, the least of it, still open or late: from the payments that really arrived by the due day. */
  stateOf(s: CcStatement): "full" | "least" | "open" | "late" { const by = this.paidOn(s, s.due + CC_DAY), all = s.closing - s.back; return by >= all ? "full" : by >= s.least ? "least" : this.now() < s.due + CC_DAY ? "open" : "late"; }
  /** The statement up to a day. Interest only when the one before was not paid in full by its day; money back comes off the next one. */
  close(to: number): CdRes {
    const T = this.terms, from = this.since, days = (to - from) / CC_DAY; if (!T) return kccNo("issuer"); if (!Number.isInteger(days) || days < 1 || to > this.now()) return kccNo("state");
    const was = this.last, opening = was ? was.closing - was.back : 0, M = this.moves(from, to), full = !was || this.stateOf(was) === "full", s = cdStatement({ opening, paid_in_full: full, days, moves: M.map((m) => ({ day: Math.floor((m.at - from) / CC_DAY) + 1, amount: m.amount })), terms: T })!;
    const base = this.cards.took.filter((x) => x.at >= from && x.at < to && !T.back_not.includes(x.mcc)).reduce((a, x) => a + x.amount, this.carry), back = base > 0 ? Math.floor((base * T.back_bp) / 10_000) : 0; this.carry = Math.min(0, base);
    const sum = (f: (n: number) => boolean): number => M.filter((m) => f(m.amount)).reduce((a, m) => a + m.amount, 0), paid = this.pays.filter((p) => p.state === "paid" && p.done! >= from && p.done! < to).reduce((a, p) => a + p.amount, 0), id = `s${++this.n}`;
    this.statements.push({ id, from, to, opening, spent: sum(() => true) + paid, paid, interest: s.interest, back, closing: s.closing, least: s.least, due: to + T.due_days * CC_DAY }); this.free(); return { ok: true, id };
  }
  /** What the card company's own statement says; the difference is named, never hidden. */
  said(id: string, closing: number): CdRes { const s = this.statements.find((x) => x.id === id); if (!s) return kccNo("state"); if (!Number.isSafeInteger(closing)) return kccNo("amount"); s.said = { closing, differs: closing - s.closing }; return { ok: true }; }

  // ------------------------------------------------------------------ paying it
  pay(amount: number, by: string): CdRes { if (!["finance", "manager", "owner"].includes(this.role(by))) return kccNo("role"); if (!kccAmt(amount) || amount + this.pays.filter((p) => p.state === "asked" || p.state === "sent").reduce((a, p) => a + p.amount, 0) > this.owed()) return kccNo("amount"); const p: CcPay = { id: `p${++this.n}`, amount, by, at: this.now(), state: "asked" }; this.pays.push(p); return { ok: true, id: p.id }; }
  approve(id: string, by: string): CdRes { const p = this.pays.find((x) => x.id === id); if (p?.state !== "asked") return kccNo("state"); if (!["manager", "owner"].includes(this.role(by))) return kccNo("role"); if (p.by === by) return kccNo("own"); p.yes = by; p.state = "sent"; return { ok: true }; }
  /** Only the payment partner says whether it arrived; the same answer twice changes nothing. */
  partner(id: string, paid: boolean): CdRes { const p = this.pays.find((x) => x.id === id); if (!p || p.state === "asked") return kccNo("state"); if (p.state !== "sent") return { ok: true }; p.state = paid ? "paid" : "failed"; if (paid) p.done = this.now(); this.free(); return { ok: true }; }

  /** What is owed today paid off with one amount a month and nothing new bought: how long it takes and what the interest comes to. Never when the interest eats the payment. */
  plan(month: number, owe = this.owed()): { months: number; interest: number } | null {
    const T = this.terms; if (!T || !kccAmt(month)) return null; let b = Math.max(0, owe), interest = 0, months = 0;
    while (b > 0) { if (++months > CC_MONTHS) return null; const i = tpHalf(b * 30, T.apr_bp, 10_000 * T.year_days); if (months > 1 || b > month) { b += i; interest += i; } if (b <= month) { b = 0; break; } if (i >= month) return null; b -= month; }
    return { months, interest };
  }
}
