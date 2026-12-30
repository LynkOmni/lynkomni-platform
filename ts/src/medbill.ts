/** Bills of a health place (MED, section 121; catalog/health.v1.json chart.bills): the place's own price list, bills with several lines, what
 *  was paid and how, and what is still owed. The person pays the place, never LynkOmni. Cash counts at once; a card or a phone payment only
 *  when the payment partner confirmed it, and the insurer's part only when the insurer said yes: the cloud alone writes those two. Whole
 *  amounts in the place's own currency. */
import { HEALTH_REG } from "./health.generated.js";
import type { LiveMed, MedOp, MedR } from "./medcare.js";

const BL = HEALTH_REG.chart.bills;
/** The number of the claim that belongs to one line of a bill (core/health_cloud.py claim_of). */
export const medClaimId = (bill: string, line = 0): string => `K-${bill.replace(":", "-").toUpperCase()}${line ? `-${line + 1}` : ""}`;
export interface MedPrice { code: string; what: string; cents: number }
export interface MedBillLine { code: string; what: string; n: number; cents: number }
export interface MedBill { id: string; p: string; by: string; at: number; lines: MedBillLine[]; cents: number; covered: number; paid: { how: "cash" | "electronic"; cents: number; at: number; by: string }[]; left: number; off: string | null }
const blNo = (why: string): { ok: false; why: string } => ({ ok: false, why });
const blS = (o: MedOp, k: string): string => String(o.d[k] ?? "");
const blCode = (s: string): string => s.normalize("NFKC").trim().toUpperCase().replace(/\s+/g, "-").slice(0, 20);

/** The list as it stands: the last word on each code counts, and a code that was taken off is gone. Old bills keep their own prices. */
export function medPrices(M: LiveMed): MedPrice[] { const m = new Map<string, MedPrice>(); for (const o of M.of("", "price")) { const c = blS(o, "code"); m.delete(c); if (typeof o.d["cents"] === "number") m.set(c, { code: c, what: blS(o, "what"), cents: Number(o.d["cents"]) }); } return [...m.values()].sort((a, b) => a.what.localeCompare(b.what)); }
/** Several rows at once, typed or pasted; a row that is not right says why, and the good ones are kept. */
export function medPricesAdd(M: LiveMed, by: string, rows: readonly { code: string; what: string; cents: number | null }[]): { ok: boolean; why: string | null; added: number; problems: (string | null)[] } {
  if (!M.can(by, "prices")) return { ok: false, why: "role", added: 0, problems: [] };
  const have = new Set(medPrices(M).map((x) => x.code)); let added = 0;
  const problems = rows.map((r) => { const code = blCode(r.code), what = r.what.trim().slice(0, 80); if (!code || !what) return "empty"; if (r.cents === null || !Number.isSafeInteger(r.cents) || r.cents < 0) return "amount"; if (have.has(code)) return "double"; if (have.size >= BL.most_prices) return "full"; have.add(code); M.put(by, "", "price", { code, what, cents: r.cents }); added++; return null; });
  return { ok: problems.every((x) => x === null), why: null, added, problems };
}
export function medPriceSet(M: LiveMed, by: string, code: string, cents: number | null): MedR { if (!M.can(by, "prices")) return blNo("role"); const x = medPrices(M).find((y) => y.code === code); if (!x) return blNo("unknown"); if (cents !== null && (!Number.isSafeInteger(cents) || cents < 0)) return blNo("amount"); M.put(by, "", "price", { code, what: x.what, cents }); return { ok: true }; }

/** A bill from the place's own list; the prices of the day are written into it. */
export function medBillMake(M: LiveMed, by: string, p: string, want: readonly { code: string; n: number }[]): MedR<{ id: string; cents: number }> {
  if (!want.length || want.length > BL.most_lines) return blNo("empty"); const list = medPrices(M), lines: MedBillLine[] = [];
  for (const w of want) { const x = list.find((y) => y.code === w.code); if (!x) return blNo("not_on_list"); if (!Number.isSafeInteger(w.n) || w.n < 1 || w.n > BL.most_of_one) return blNo("whole_number"); const old = lines.find((y) => y.code === x.code); if (old) { old.n += w.n; old.cents = old.n * x.cents; } else lines.push({ code: x.code, what: x.what, n: w.n, cents: w.n * x.cents }); }
  return M.bill(by, p, lines);
}
export function medBills(M: LiveMed, p?: string): MedBill[] {
  const m = new Map<string, MedBill>(), part = new Map<string, number>(), ops = p === undefined ? M.log.all() : M.of(p);
  for (const o of ops) if (o.kind === "bill") m.set(o.id, { id: o.id, p: p === undefined ? M.id(o.p) : o.p, by: o.by, at: o.at, cents: Number(o.d["cents"]), covered: 0, paid: [], left: 0, off: null, lines: (o.d["lines"] as Partial<MedBillLine>[]).map((l) => ({ code: String(l.code), what: l.what ?? "", n: l.n ?? 1, cents: Number(l.cents) })) });
  for (const o of ops) { const b = m.get(blS(o, "bill")); if (!b) continue;
    if (o.kind === "cash" || o.kind === "paid") b.paid.push({ how: o.kind === "cash" ? "cash" : "electronic", cents: Number(o.d["cents"]), at: o.at, by: o.by });
    if (o.kind === "back") b.paid.push({ how: "cash", cents: -Number(o.d["cents"]), at: o.at, by: o.by });
    if (o.kind === "covered") part.set(`${b.id}|${blS(o, "line")}`, Number(o.d["cents"]));                                     // an appeal may change the insurer's word on the same line
    if (o.kind === "bill_off") b.off ??= blS(o, "why"); }
  for (const [k, v] of part) m.get(k.slice(0, k.lastIndexOf("|")))!.covered += v;
  for (const b of m.values()) b.left = b.off !== null ? 0 : b.cents - b.covered - b.paid.reduce((n, x) => n + x.cents, 0);
  return [...m.values()].sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
}
/** A bill that was wrong. Never one that somebody paid on, or that the insurer already has. */
export function medBillOff(M: LiveMed, by: string, id: string, why: string, sent: (claim: string) => boolean): MedR { if (!M.can(by, "bill")) return blNo("role"); const b = medBills(M).find((x) => x.id === id); if (!b || b.off !== null) return blNo("unknown"); if (!why.trim()) return blNo("reason"); if (b.paid.length) return blNo("paid"); if (b.lines.some((_, i) => sent(medClaimId(b.id, i)))) return blNo("sent"); M.put(by, b.p, "bill_off", { bill: id, why: why.trim() }); return { ok: true }; }
/** Too much was paid, because the insurer said yes afterwards: the money goes back by hand and is written down. Never more than that. */
export function medBillBack(M: LiveMed, by: string, id: string): MedR<{ cents: number }> { if (!M.can(by, "bill")) return blNo("role"); const b = medBills(M).find((x) => x.id === id); if (!b || b.left >= 0) return blNo("unknown"); M.put(by, b.p, "back", { bill: id, cents: -b.left }); return { ok: true, cents: -b.left }; }
/** The number on the paper: the tablet that wrote the bill and its own count, so no two are the same. */
export const medBillNo = (id: string): string => id.replace(":", "-").toUpperCase();
/** Who still owes something, the longest first. */
export const medOwing = (M: LiveMed): MedBill[] => medBills(M).filter((b) => b.left !== 0).reverse();
