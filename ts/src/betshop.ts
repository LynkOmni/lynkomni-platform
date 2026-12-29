/** LynkBet's office engine (BETTING UPDATE 86; build section 9): a betting shop's, or a whole network's, bets, cash, warnings and statements
 *  side by side. The operator decides every bet and amount and the cloud writes its answers (services/betting.py is the reference); this part
 *  only counts what was recorded. Money is whole minor units. It brings in no other service. Every name starts with "bs". */
import { BETTING } from "./betting.generated.js";
import { betFlags, betSettlement, betSplitting } from "./betting.js";

export type BsState = "sent" | "open" | "paid" | "lost" | "failed" | "cancelled" | "referred";
export interface BsBet { id: string; shop: string; operator: string; kind: string; stake: number; at: number; by: string; ticket: string | null; state: BsState; paid: number; paid_at: number | null; slip: boolean }
export interface BsShop { id: string; name: string; max: number }
export interface BsOperator { id: string; name: string; licence: string; commission_bps: number; report_at: number | null }
export interface BsFigures { bets: number; stakes: number; payouts: number; kept: number; refused: number; cancelled: number }
export interface BsStatement { id: string; shop: string; operator: string; from: number; to: number; stakes: number; payouts: number; commission: number; net: number; ours: { stakes: number; payouts: number }; asked: boolean }
export type BsLook = { flag: "repeat_scans"; n: number; code: string } | { flag: "many_big_payouts" | "stake_splitting" | "cash_churn"; n: number };
export type BsRole = "owner" | "manager" | "cashier" | "accountant";
const BS_DAY = 86400, BS_MAY: readonly string[] = ["owner", "manager"];

export class LiveBets {
  readonly bets: BsBet[] = []; readonly statements: BsStatement[] = []; readonly scans = new Map<string, number>(); inspector: { code: string; until: number; looks: number } | null = null; private n = 0;
  constructor(readonly shops: readonly BsShop[], readonly operators: readonly BsOperator[], public second: number, private readonly now: () => number, private readonly random: () => string = () => Math.random().toString(36).slice(2, 10).toUpperCase()) {}
  add(b: Omit<BsBet, "id">): BsBet {
    if (!Number.isSafeInteger(b.stake) || b.stake <= 0 || !Number.isSafeInteger(b.paid) || b.paid < 0) throw new Error("amount");
    if (!this.shops.some((s) => s.id === b.shop) || !this.operators.some((o) => o.id === b.operator)) throw new Error("unknown"); const x = { ...b, id: `bs${++this.n}` }; this.bets.push(x); return x;
  }
  /** What was taken and paid between two moments. A bet the operator did not take was given back, so it is never in the stakes. */
  figures(from: number, to: number, shop = "", operator = ""): BsFigures {
    const mine = this.bets.filter((b) => (!shop || b.shop === shop) && (!operator || b.operator === operator)), taken = mine.filter((b) => b.at >= from && b.at < to), good = taken.filter((b) => !["failed", "cancelled", "sent"].includes(b.state));
    const stakes = good.reduce((a, b) => a + b.stake, 0), payouts = mine.filter((b) => b.paid_at !== null && b.paid_at >= from && b.paid_at < to).reduce((a, b) => a + b.paid, 0);
    return { bets: good.length, stakes, payouts, kept: stakes - payouts, refused: taken.filter((b) => b.state === "failed").length, cancelled: taken.filter((b) => b.state === "cancelled").length };
  }
  /** Please check, for one shop on one day: only what is worth a look, never an accusation, and nothing is stopped by it. */
  look(shop: string, from: number): BsLook[] {
    const to = from + BS_DAY, day = this.bets.filter((b) => b.shop === shop && b.at >= from && b.at < to), max = this.shops.find((s) => s.id === shop)!.max, paid = this.bets.filter((b) => b.shop === shop && b.paid_at !== null && b.paid_at >= from && b.paid_at < to).map((b) => b.paid);
    const out: BsLook[] = [...this.scans].filter(([k, n]) => k.startsWith(`${shop}|`) && n >= BETTING.flags.repeat_scans).map(([k, n]) => ({ flag: "repeat_scans", n, code: k.slice(shop.length + 1) }));
    if (betFlags({}, paid, max).includes("many_big_payouts")) out.push({ flag: "many_big_payouts", n: paid.filter((p) => p * 10_000 >= max * BETTING.flags.big_payout_share_bps).length });
    for (const o of this.operators) {
      const st = day.filter((b) => b.operator === o.id && b.state !== "failed").map((b) => b.stake); if (o.report_at && betSplitting(st, o.report_at)) out.push({ flag: "stake_splitting", n: st.filter((s) => s < o.report_at! && s * 10_000 >= o.report_at! * BETTING.flags.split_band_bps).length });
    }
    const gone = day.filter((b) => b.state === "cancelled").length; if (gone >= BETTING.flags.repeat_scans) out.push({ flag: "cash_churn", n: gone }); return out;
  }
  scanned(shop: string, code: string): void { const k = `${shop}|${code}`; this.scans.set(k, (this.scans.get(k) ?? 0) + 1); }
  /** The operator's statement as the cloud wrote it, beside the shop's own records of the same days. The same one comes in once. */
  statement(shop: string, operator: string, from: number, to: number, stakes: number, payouts: number, commission: number): BsStatement {
    const had = this.statements.find((s) => s.shop === shop && s.operator === operator && s.from === from); if (had) return had;
    const f = this.figures(from, to, shop, operator), s: BsStatement = { id: `st${this.statements.length + 1}`, shop, operator, from, to, stakes, payouts, commission, net: betSettlement(stakes, payouts, commission), ours: { stakes: f.stakes, payouts: f.payouts }, asked: false }; this.statements.unshift(s); return s;
  }
  differs(s: BsStatement): { stakes: number; payouts: number } | null { const d = { stakes: s.stakes - s.ours.stakes, payouts: s.payouts - s.ours.payouts }; return d.stakes || d.payouts ? d : null; }
  ask(id: string): void { const s = this.statements.find((x) => x.id === id); if (s && this.differs(s)) s.asked = true; }
  /** From this amount up a payout needs a second person. Only the owner or a manager sets it. */
  setSecond(role: string, amount: number): void { if (!BS_MAY.includes(role)) throw new Error("role"); if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("amount"); this.second = amount; }
  /** A read-only look for an inspector, 1 to 24 hours; a new code ends the one before. */
  letIn(role: string, hours: number): string { if (!BS_MAY.includes(role)) throw new Error("role"); if (!Number.isInteger(hours) || hours < 1 || hours > 24) throw new Error("hours"); this.inspector = { code: this.random(), until: this.now() + hours * 3600, looks: 0 }; return this.inspector.code; }
  get inside(): boolean { return !!this.inspector && this.now() < this.inspector.until; }
  endInspector(): void { this.inspector = null; }
}
/** Sample shops, operators and a day of bets: the names say Sample and every figure is invented. */
export function bsSample(now: () => number, unit: number): LiveBets {
  const day = Math.floor(now() / BS_DAY) * BS_DAY, k = new LiveBets([{ id: "s1", name: "Sample Shop North", max: 200 * unit }, { id: "s2", name: "Sample Shop South", max: 200 * unit }, { id: "s3", name: "Sample Shop East", max: 100 * unit }],
    [{ id: "o1", name: "Sample Operator 1", licence: "SAMPLE-0001", commission_bps: 500, report_at: 100 * unit }, { id: "o2", name: "Sample Operator 2", licence: "SAMPLE-0002", commission_bps: 700, report_at: null }], 100 * unit, now, () => "SAMPLE24");
  for (let i = 0; i < 48; i++) {
    const shop = `s${(i % 3) + 1}`, stake = [2, 5, 10, 20][i % 4]! * unit, at = day - (i >= 24 ? 7 * BS_DAY : 0) + 28_800 + (i % 24) * 900, st: BsState = i % 11 === 5 ? "failed" : i % 13 === 7 ? "cancelled" : i % 5 === 0 ? "paid" : i >= 24 ? "lost" : "open";
    k.add({ shop, operator: i % 4 === 3 ? "o2" : "o1", kind: i % 6 === 0 ? "lottery" : "sports", stake, at, by: i % 2 ? "Aline" : "Eric", ticket: st === "failed" ? null : `SAMPLE${48210001 + i}`, state: st, paid: st === "paid" ? stake * 3 : 0, paid_at: st === "paid" ? at + 5400 : null, slip: i % 9 === 4 });
  }
  for (const n of [95, 92, 98]) k.add({ shop: "s1", operator: "o1", kind: "sports", stake: n * unit, at: day + 36_000 + n, by: "Aline", ticket: `SAMPLE482200${n}`, state: "open", paid: 0, paid_at: null, slip: false });
  for (let i = 0; i < 3; i++) k.scanned("s1", "SAMPLE48210001");
  const from = day - 7 * BS_DAY; for (const s of ["s1", "s2"]) for (const o of k.operators) { const f = k.figures(from, day, s, o.id), stakes = f.stakes + (s === "s2" && o.id === "o1" ? 10 * unit : 0); k.statement(s, o.id, from, day, stakes, f.payouts, Math.floor(stakes * o.commission_bps / 10_000)); }
  return k;
}
