/** The reports of a health place (MED, section 121): whole counts and amounts of one month, worked out from the record on the tablet. They hold
 *  no name, and a count of a test or a medicine under the smallest group is not told, so nobody can be found in it. */
import { HEALTH_REG } from "./health.generated.js";
import { medBills } from "./medbill.js";
import type { LiveMed, MedOp } from "./medcare.js";

const RP = HEALTH_REG.chart.reports;
export interface MedCount { what: string; n: number | null }
export interface MedReport { counts: MedCount[]; tests: MedCount[]; medicines: MedCount[]; staff: MedCount[]; money: { what: "billed" | "insurer" | "cash" | "electronic" | "unpaid"; cents: number }[] }
/** null: too few to say. Nothing at all is said as 0. */
export const medFew = (n: number): number | null => (n > 0 && n < RP.smallest_group ? null : n);
export function medReport(M: LiveMed, from: number, until: number): MedReport {
  const by = new Map<string, MedOp[]>(); for (const o of M.all()) if (o.at >= from && o.at < until) { const l = by.get(o.kind); if (l) l.push(o); else by.set(o.kind, [o]); }
  const of = (k: string): MedOp[] => by.get(k) ?? [], n = (what: string, k: string): MedCount => ({ what, n: medFew(of(k).length) }), whole = (what: string, l: number): MedCount => ({ what, n: l });
  // one small part beside a total could be worked out by taking away; the next smallest is then not told either
  const group = (l: MedOp[], key: (o: MedOp) => string): MedCount[] => { const m = new Map<string, number>(); for (const o of l) { const k = key(o); if (k) m.set(k, (m.get(k) ?? 0) + 1); } const r = [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), out = r.map(([what, c]) => ({ what, n: medFew(c) })); if (out.length > 1 && out.filter((x) => x.n === null).length === 1) out.filter((x) => x.n !== null).at(-1)!.n = null; return out.slice(0, RP.most_rows); };
  const bills = medBills(M), made = bills.filter((b) => b.at >= from && b.at < until && b.off === null), sum = (l: number[]): number => l.reduce((a, b) => a + b, 0), paid = (how: "cash" | "electronic"): number => sum(bills.flatMap((b) => b.paid.filter((x) => x.how === how && x.at >= from && x.at < until).map((x) => x.cents)));
  return {
    counts: [whole("visits", of("arrived").length), whole("new", of("patient").length), whole("missed", of("appt_off").filter((o) => o.d["why"] === "missed").length), { what: "red", n: medFew(of("signs").filter((o) => o.d["colour"] === "red").length) }, n("tests", "order"), n("medicines", "rx"), n("vaccines", "vaccine"), n("referrals", "referral")],
    tests: group(of("order"), (o) => String(o.d["test"] ?? "")), medicines: group(of("rx"), (o) => String(o.d["item"] ?? "")), staff: [...of("seen").reduce((m, o) => m.set(o.by, (m.get(o.by) ?? 0) + 1), new Map<string, number>())].map(([what, c]) => ({ what, n: c })).sort((a, b) => b.n - a.n || (a.what < b.what ? -1 : 1)),
    money: [{ what: "billed", cents: sum(made.map((b) => b.cents)) }, { what: "insurer", cents: sum(made.map((b) => b.covered)) }, { what: "cash", cents: paid("cash") }, { what: "electronic", cents: paid("electronic") }, { what: "unpaid", cents: sum(made.map((b) => Math.max(0, b.left))) }],
  };
}
