/** LynkSchool's fees (build section 9B; blueprint 69.5, 80.8; rules in catalog/school.v1.json fees), on LiveSchool: what each class pays,
 *  help with it, one statement for a family, parts, cash and links, and what is owed. Whole minor units only. LynkInv's invoices are a door
 *  handed in; used alone, the school keeps its own bills here. Nothing here ever stops a learner from anything. */
import { sdAdded } from "./saverdoor.js";
import type { SaverDoor } from "./saverdoor.js";
import { SCHOOL } from "./school.generated.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";

const SFE = SCHOOL.fees;
export type SfHelpKind = (typeof SFE.help_kinds)[number];
export interface SfItem { name: string; amount: number }
export interface SfPlan { cls: string; term: string; items: SfItem[]; due: string }
export interface SfHelp { id: string; learner: string; term: string; kind: SfHelpKind; from: string; bp: number | null; amount: number | null; by: string; ok: string | null }
export interface SfBill { id: string; learner: string; family: string; term: string; lines: { name: string; amount: number; help: string | null }[]; total: number; parts: { due: string; amount: number }[]; made: string; invoice: string | null; full: number }
export interface SfPay { id: string; family: string; amount: number; way: "cash" | "link"; state: "sent" | "confirmed" | "failed"; day: string; by: string; put: { bill: string; amount: number }[] }
/** LynkInv, when the school uses it: makes the invoice and gives back its number. */
export type SfInvoicer = (b: { bill: string; family: string; learner: string; lines: { name: string; amount: number }[]; total: number; currency: string }) => string | null;
const sfNo = (why: string): ScRes => ({ ok: false, why });
const sfWhole = (n: number): boolean => Number.isSafeInteger(n) && n > 0;

/** Splits an amount into parts that add up exactly; the first ones carry what does not divide. */
export function sfSplit(total: number, n: number): number[] { const base = Math.floor(total / n), more = total - base * n; return Array.from({ length: n }, (_, i) => base + (i < more ? 1 : 0)); }

export class LiveFees {
  plans: SfPlan[] = []; help: SfHelp[] = []; bills: SfBill[] = []; pays: SfPay[] = [];
  private n = 0;
  /** The school's own LynkSaver rule for the children of one family, as a door (ts/src/saverdoor.ts, area lynkschool.children). */
  saver: SaverDoor | null = null;
  constructor(public school: LiveSchool, public currency: string, public invoicer: SfInvoicer = () => null) {}
  /** Who pays for a learner: the household of their first guardian the school may write to, or a grown learner themself. */
  family(learner: string): string | null {
    const l = this.school.learner(learner);
    return this.school.guardians.find((g) => g.learner === learner && g.limit !== "no_contact")?.household ?? (l?.adult ? l.id : null);
  }

  setPlan(by: string, d: SfPlan): ScRes {
    if (!this.school.can(by, SFE.set)) return sfNo("not_allowed");
    if (!this.school.cls(d.cls) || !this.school.term(d.term)) return sfNo("class");
    if (!d.items.length || d.items.some((i) => !i.name.trim() || !sfWhole(i.amount))) return sfNo("amount");
    if (!scDayOk(d.due)) return sfNo("days");
    if (this.bills.some((b) => b.term === d.term && this.school.learner(b.learner)?.cls === d.cls)) return sfNo("already_billed");
    this.plans = [...this.plans.filter((p) => !(p.cls === d.cls && p.term === d.term)), structuredClone(d)]; return { ok: true };
  }
  /** Help with a learner's fees, as a share or an amount. It counts once someone who did not ask for it approves it. */
  addHelp(by: string, d: { learner: string; term: string; kind: SfHelpKind; from: string; bp?: number; amount?: number }): ScRes {
    if (!this.school.can(by, SFE.set)) return sfNo("not_allowed");
    if (!this.school.learner(d.learner) || !this.school.term(d.term)) return sfNo("no_learner");
    if (!(SFE.help_kinds as readonly string[]).includes(d.kind) || !d.from.trim()) return sfNo("from");
    if ((d.bp === undefined) === (d.amount === undefined) || (d.bp !== undefined && (!Number.isSafeInteger(d.bp) || d.bp < 1 || d.bp > 10_000)) || (d.amount !== undefined && !sfWhole(d.amount))) return sfNo("amount");
    const id = `h${++this.n}`; this.help.push({ id, learner: d.learner, term: d.term, kind: d.kind, from: d.from.trim(), bp: d.bp ?? null, amount: d.amount ?? null, by, ok: null }); return { ok: true, id };
  }
  approveHelp(id: string, by: string): ScRes {
    const h = this.help.find((x) => x.id === id);
    if (!this.school.can(by, SFE.approve)) return sfNo("not_allowed");
    if (!h || h.ok) return sfNo("nothing_waiting");
    if (h.by === by) return sfNo("own_work");
    h.ok = by; return { ok: true };
  }

  /** Bills everyone in a class for a term, once each. A learner with nobody to bill is named, never skipped in silence. */
  billClass(by: string, cls: string, term: string): ScRes & { made: string[]; nobody: string[]; waiting: string[] } {
    const out = { made: [] as string[], nobody: [] as string[], waiting: [] as string[] }, p = this.plans.find((x) => x.cls === cls && x.term === term);
    if (!this.school.can(by, SFE.set)) return { ...sfNo("not_allowed"), ...out };
    if (!p) return { ...sfNo("no_plan"), ...out };
    for (const l of this.school.roll(cls)) {
      if (this.bills.some((b) => b.learner === l.id && b.term === term)) continue;
      const family = this.family(l.id);
      if (!family) { out.nobody.push(l.id); continue; }
      if (this.help.some((h) => h.learner === l.id && h.term === term && !h.ok)) { out.waiting.push(l.id); continue; }   // help still to be decided: billed after it
      const lines: SfBill["lines"] = p.items.map((i) => ({ name: i.name, amount: i.amount, help: null }));
      const full = p.items.reduce((a, i) => a + i.amount, 0); let left = full;
      const given = this.help.filter((x) => x.learner === l.id && x.term === term), worth = (h: SfHelp): number => h.amount ?? Math.floor((full * h.bp!) / 10_000);
      // the children of one family billed for the same term count together; a sibling discount given by hand and LynkSaver never add up: the bigger one counts
      const x = sdAdded(this.saver, this.school.today(), this.bills.filter((b) => b.family === family && b.term === term).map((b) => ({ id: b.learner, price: b.full })), full), won = !!x && x.off > given.filter((h) => h.kind === "sibling").reduce((a, h) => a + worth(h), 0);
      if (won) { lines.push({ name: `LynkSaver ${x!.count}`, amount: -x!.off, help: null }); left -= x!.off; }
      for (const h of given.filter((y) => !won || y.kind !== "sibling")) {
        const off = Math.min(left, worth(h));
        if (off > 0) { lines.push({ name: h.kind, amount: -off, help: h.id }); left -= off; }
      }
      const id = `b${++this.n}`;
      const b: SfBill = { id, learner: l.id, family, term, lines, total: left, parts: [{ due: p.due, amount: left }], made: this.school.today(), invoice: null, full };
      if (left > 0) b.invoice = this.invoicer({ bill: id, family, learner: l.id, lines: lines.map(({ name, amount }) => ({ name, amount })), total: left, currency: this.currency });
      this.bills.push(b); out.made.push(id);
    }
    return { ok: true, ...out };
  }
  /** Splits what is still owed on a bill into parts on the days agreed. They add up exactly. */
  inParts(by: string, bill: string, days: readonly string[]): ScRes {
    const b = this.bills.find((x) => x.id === bill);
    if (!this.school.can(by, SFE.take)) return sfNo("not_allowed");
    if (!b) return sfNo("no_bill");
    if (days.length < SFE.plan_parts[0] || days.length > SFE.plan_parts[1]) return sfNo("parts");
    if (days.some((d, i) => !scDayOk(d) || d < this.school.today() || (i > 0 && d <= days[i - 1]!))) return sfNo("days");
    const owed = this.owed(bill); if (owed < days.length) return sfNo("nothing_owed");
    const paid = b.total - owed, split = sfSplit(owed, days.length);
    b.parts = [...(paid ? [{ due: b.made, amount: paid }] : []), ...days.map((due, i) => ({ due, amount: split[i]! }))]; return { ok: true };
  }

  // ---- paying ----
  paidOn(bill: string): number { return this.pays.filter((p) => p.state === "confirmed").reduce((a, p) => a + p.put.filter((x) => x.bill === bill).reduce((c, x) => c + x.amount, 0), 0); }
  owed(bill: string): number { const b = this.bills.find((x) => x.id === bill); return b ? b.total - this.paidOn(bill) : 0; }
  /** Money a family paid beyond its bills, kept for the next one. */
  credit(family: string): number { return this.pays.filter((p) => p.family === family && p.state === "confirmed").reduce((a, p) => a + p.amount - p.put.reduce((c, x) => c + x.amount, 0), 0); }
  /** Cash is taken by a person and counts at once, with or without internet; a link waits for the provider. */
  pay(by: string, family: string, amount: number, way: "cash" | "link"): ScRes {
    if (way === "cash" && !this.school.can(by, SFE.take)) return sfNo("not_allowed");
    if (!sfWhole(amount)) return sfNo("amount");
    if (!this.bills.some((b) => b.family === family)) return sfNo("no_bill");
    const p: SfPay = { id: `p${++this.n}`, family, amount, way, state: "sent", day: this.school.today(), by, put: [] };
    this.pays.push(p); if (way === "cash") this.settle(p);
    return { ok: true, id: p.id };
  }
  /** Only the provider's answer, written by the cloud. The same answer twice changes nothing. */
  providerAnswer(id: string, ok: boolean): ScRes {
    const p = this.pays.find((x) => x.id === id && x.way === "link");
    if (!p) return sfNo("no_payment");
    if (p.state !== "sent") return { ok: true };
    if (ok) this.settle(p); else p.state = "failed";
    return { ok: true };
  }
  /** Goes to the oldest part due first, over all the family's learners. */
  private settle(p: SfPay): void { p.state = "confirmed"; p.put = []; this.spread(p.family); }
  private told = new Set<string>();
  /** A bill counts for LynkOmni's share once it is paid in full, beside the family's other paid bills of the same term. */
  private tellSaver(family: string): void {
    for (const b of this.saver?.tell ? this.bills.filter((x) => x.family === family && x.total > 0 && !this.told.has(x.id) && this.owed(x.id) <= 0) : []) {
      const sv = b.lines.find((l) => l.name.startsWith("LynkSaver ")), ways = this.pays.filter((p) => p.state === "confirmed" && p.put.some((x) => x.bill === b.id)); this.told.add(b.id);
      this.saver!.tell!({ what: "paid", ref: b.id, rest: this.bills.filter((x) => x !== b && x.family === family && x.term === b.term && this.told.has(x.id)).map((x) => x.id), things: [{ id: b.learner, price: b.full }], pays: b.full + (sv?.amount ?? 0), saver: !!sv, day: this.school.today(), cash: ways.every((p) => p.way === "cash") });
    }
  }
  private spread(family: string): void {
    for (const p of this.pays.filter((x) => x.family === family && x.state === "confirmed")) {
      let left = p.amount - p.put.reduce((a, x) => a + x.amount, 0);
      for (const d of left > 0 ? this.dues(family) : []) { if (!left) break; const a = Math.min(left, d.amount); p.put.push({ bill: d.bill, amount: a }); left -= a; }
    }
    this.tellSaver(family);
  }
  /** Uses a family's credit on what it owes. */
  useCredit(family: string): void { this.spread(family); }
  /** Every part not yet paid, the oldest first. */
  dues(family: string): { bill: string; learner: string; due: string; amount: number }[] {
    return this.bills.filter((b) => b.family === family).flatMap((b) => { let paid = this.paidOn(b.id);
      return b.parts.flatMap((x) => { const used = Math.min(paid, x.amount); paid -= used; return x.amount > used ? [{ bill: b.id, learner: b.learner, due: x.due, amount: x.amount - used }] : []; }); })
      .sort((a, b) => (a.due === b.due ? (a.bill < b.bill ? -1 : 1) : a.due < b.due ? -1 : 1));
  }
  /** One statement for a family: each learner's bill, what was paid, what is owed and what is late. Who helped is not on it. */
  statement(who: string): { currency: string; bills: { learner: string; term: string; lines: { name: string; amount: number }[]; total: number; owed: number }[]; paid: number; owed: number; late: number; credit: number } | null {
    const mine = this.school.guardians.filter((g) => g.person === who && g.limit === "none").map((g) => g.household), family = mine[0] ?? (this.school.learner(who)?.adult ? who : undefined);
    if (family === undefined) return null;
    const bills = this.bills.filter((b) => b.family === family), dues = this.dues(family), day = this.school.today();
    return { currency: this.currency, bills: bills.map((b) => ({ learner: b.learner, term: b.term, lines: b.lines.map(({ name, amount }) => ({ name, amount })), total: b.total, owed: this.owed(b.id) })),
      paid: this.pays.filter((p) => p.family === family && p.state === "confirmed").reduce((a, p) => a + p.amount, 0), owed: dues.reduce((a, d) => a + d.amount, 0), late: dues.filter((d) => d.due < day).reduce((a, d) => a + d.amount, 0), credit: this.credit(family) };
  }
  /** What the school expects each day from now on, and what is late, for the bursar. */
  forecast(): { late: number; days: { due: string; amount: number }[] } {
    const day = this.school.today(), all = [...new Set(this.bills.map((b) => b.family))].flatMap((f) => this.dues(f)), days = new Map<string, number>();
    for (const d of all) if (d.due >= day) days.set(d.due, (days.get(d.due) ?? 0) + d.amount);
    return { late: all.filter((d) => d.due < day).reduce((a, d) => a + d.amount, 0), days: [...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([due, amount]) => ({ due, amount })) };
  }
}
