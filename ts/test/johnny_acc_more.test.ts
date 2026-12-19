/** Johnny's LynkAcc catch-up tasks ACC-01 to ACC-07 (catalog/requirements.v1.json, step 10; catalog/leaders.v1.json lynkacc gaps
 *  reciprocal, plan_allocation, product_costing, fair_value_investments and finance_agents). At Microsoft, Johnny runs the invented
 *  sample company Contoso US (US dollars): two support centres (facilities and IT) that serve each other, shared out exactly by a
 *  reciprocal cycle; the same cycle run on the plan budget beside the actuals; product costing with activity prices, a released
 *  standard cost and a lot's variances; debt investments at fair value through other comprehensive income and through profit or
 *  loss, remeasured and sold; and LynkAssist's finance agent reading centres and variances and drafting only.
 *
 *  TST-001: every expected figure is a constant worked out by hand beside it. Money is whole cents; quantities are whole thousandths.
 *  Rounding is half away from zero, once per line. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveControlling } from "../src/colive.js";
import type { CoSim } from "../src/colive.js";
import { LiveTreasury } from "../src/trslive.js";
import { LiveAgents, agControllingDoor } from "../src/agentlive.js";

const PEOPLE = [{ id: "johnny", role: "accountant" }, { id: "fin", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];
type L = [string, number, number];
const MONTH = "2027-01";

function controlling() {
  const books = new LiveBooks(PEOPLE as never); books.now = () => "2027-01-31 10:00";
  const co = new LiveControlling(books, () => "2027-01-31");
  co.users = [{ id: "johnny", role: "accountant" }, { id: "fin", role: "finance" }, { id: "owner", role: "owner" }, { id: "mgr", role: "manager" }, { id: "ana", role: "staff" }];
  const post = (lines: L[], dims: Record<string, string>[], ref: string): void => {
    const s = books.sendKeyed({ date: "2027-01-15", lines, dims, ref, by: "johnny" }); assert.ok(s.ok, s.why ?? "");
    assert.ok(books.approvePending(s.id!, "fin").ok);
  };
  for (const [code, name, kind, parent] of [["MS", "Contoso (sample)", "responsibility", null], ["FAC", "Facilities (sample)", "cost", "MS"], ["IT", "IT (sample)", "cost", "MS"],
    ["S1", "Sales north (sample)", "cost", "MS"], ["S2", "Sales south (sample)", "cost", "MS"]] as const)
    assert.ok(co.addCentre({ code, name, kind, parent, owner: "owner", from: "2027-01-01" }, "johnny").ok, code);
  return { books, co, post };
}
/** Facilities sends 25% to IT, 25% to S1 and 50% to S2; IT sends 20% back to facilities, 40% to S1 and 40% to S2. */
const RECIPROCAL = (fac: [number, number, number], it: [number, number, number]) => ({ text: "Support centres (sample)", kind: "reciprocal" as const, segments: [
  { name: "FAC", sender: "FAC", accounts: ["6000"], basis: "shares" as const, shares: [...fac], dim: "cost_centre" as const, receivers: ["IT", "S1", "S2"] },
  { name: "IT", sender: "IT", accounts: ["6300"], basis: "shares" as const, shares: [...it], dim: "cost_centre" as const, receivers: ["FAC", "S1", "S2"] }] });
/** What each centre holds on the allocation account 6950 after the run (debits less credits). */
const on6950 = (books: LiveBooks): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const e of books.entries) e.lines.forEach(([a, d, c], i) => { if (a !== "6950") return; const k = e.dims?.[i]?.["cost_centre"] ?? "-"; out[k] = (out[k] ?? 0) + d - c; });
  return out;
};

test("ACC-01: support centres that serve each other are shared out exactly by a reciprocal cycle, posted once for a second person", () => {
  const { books, co, post } = controlling();
  // Own costs: facilities 920.00 on 6000, IT 150.00 on 6300.
  post([["6000", 92_000, 0], ["6300", 15_000, 0], ["1020", 0, 107_000]], [{ cost_centre: "FAC" }, { cost_centre: "IT" }, {}], "Costs (sample)");
  //   T_FAC = 92,000 + 20% × T_IT and T_IT = 15,000 + 25% × T_FAC.
  //   T_FAC = 92,000 + 0.2 × (15,000 + 0.25 T_FAC) = 95,000 + 0.05 T_FAC → T_FAC = 95,000 / 0.95 = 100,000; T_IT = 15,000 + 25,000 = 40,000.
  //   Facilities sends 25,000 / 25,000 / 50,000; IT sends 8,000 / 16,000 / 16,000.
  //   S1 = 25,000 + 16,000 = 41,000; S2 = 50,000 + 16,000 = 66,000; together 107,000 = every own cost.
  const id = co.addCycle(RECIPROCAL([2500, 2500, 5000], [2000, 4000, 4000]), "johnny").id!;
  assert.equal(co.approveCycle(id, "johnny").why, "acl_why_own", "the preparer never approves");
  assert.ok(co.approveCycle(id, "fin").ok);
  const s = co.simulate(id, MONTH, "johnny") as CoSim;
  assert.deepEqual(s.moves.map((m) => [m.sender, m.receiver, m.amount]), [["FAC", "IT", 25_000], ["FAC", "S1", 25_000], ["FAC", "S2", 50_000], ["IT", "FAC", 8_000], ["IT", "S1", 16_000], ["IT", "S2", 16_000]]);
  assert.equal(s.total, 107_000, "only what reaches the final receivers counts");
  assert.equal(books.entries.length, 1, "a simulation writes nothing");
  const r = co.run(id, MONTH, s.fingerprint, "johnny"); assert.ok(r.ok, r.why);
  assert.equal(co.run(id, MONTH, s.fingerprint, "johnny").why !== undefined, true, "a month runs once");
  const run = co.runs.find((x) => x.id === r.id)!;
  assert.equal(books.approvePending(run.pending, "johnny").ok, false, "the preparer never approves the journal");
  assert.ok(books.approvePending(run.pending, "fin").ok);
  //   On 6950: S1 +41,000, S2 +66,000; facilities received 8,000 and cleared 100,000 → −92,000; IT received 25,000 and cleared 40,000 → −15,000.
  assert.deepEqual(on6950(books), { IT: -15_000, S1: 41_000, S2: 66_000, FAC: -92_000 });
  assert.equal(Object.values(on6950(books)).reduce((a, n) => a + n, 0), 0, "the journal balances");
});

test("ACC-02: a reciprocal cycle whose totals do not divide evenly is rounded once and every sender still clears exactly", () => {
  const { books, co, post } = controlling();
  post([["6000", 100_000, 0], ["6300", 50_000, 0], ["1020", 0, 150_000]], [{ cost_centre: "FAC" }, { cost_centre: "IT" }, {}], "Costs (sample)");
  //   Facilities sends 20% to IT, 30% to S1, 50% to S2; IT sends 10% to facilities, 40% to S1, 50% to S2.
  //   T_FAC = 100,000 + 0.1 T_IT; T_IT = 50,000 + 0.2 T_FAC → 0.98 T_FAC = 105,000 → T_FAC = 107,142.857… → 107,143;
  //   T_IT = 50,000 + 21,428.571… = 71,428.571… → 71,429.
  //   Facilities: 107,143 × 20% = 21,428.6 → 21,429; × 30% = 32,142.9 → 32,143; the last takes 107,143 − 21,429 − 32,143 = 53,571.
  //   IT: 71,429 × 10% = 7,142.9 → 7,143; × 40% = 28,571.6 → 28,572; the last 71,429 − 7,143 − 28,572 = 35,714.
  //   Facilities clears 100,000 + 7,143 − 107,143 = 0 left; IT 50,000 + 21,429 − 71,429 = 0 left.
  //   S1 = 32,143 + 28,572 = 60,715; S2 = 53,571 + 35,714 = 89,285; together 150,000.
  const id = co.addCycle(RECIPROCAL([2000, 3000, 5000], [1000, 4000, 5000]), "johnny").id!;
  assert.ok(co.approveCycle(id, "fin").ok);
  const s = co.simulate(id, MONTH, "johnny") as CoSim;
  assert.deepEqual(s.moves.map((m) => m.amount), [21_429, 32_143, 53_571, 7_143, 28_572, 35_714]);
  assert.equal(s.total, 150_000);
  const r = co.run(id, MONTH, s.fingerprint, "johnny"); assert.ok(r.ok, r.why);
  assert.ok(books.approvePending(co.runs.find((x) => x.id === r.id)!.pending, "fin").ok);
  assert.deepEqual(on6950(books), { IT: -50_000, S1: 60_715, S2: 89_285, FAC: -100_000 });
  // A step-down cycle still refuses a circle; only the reciprocal kind solves one.
  const bad = co.addCycle({ ...RECIPROCAL([2000, 3000, 5000], [1000, 4000, 5000]), kind: "assessment" }, "johnny");
  assert.equal(bad.ok, false);
});

test("ACC-03: the same approved cycle runs on the plan budget, never posts, and stands beside the actual allocation", () => {
  const { books, co, post } = controlling();
  // Plan: facilities premises 920.00 (6000 is premises), IT staff 150.00 (6300 is staff) — the exact case of ACC-01.
  assert.ok(co.setBudget({ version: "plan", centre: "FAC", group: "premises", month: MONTH, amount: 92_000 }, "johnny").ok);
  assert.ok(co.setBudget({ version: "plan", centre: "IT", group: "staff", month: MONTH, amount: 15_000 }, "johnny").ok);
  // Actual: facilities 1,000.00 and IT 500.00 — the rounding case of ACC-02.
  post([["6000", 100_000, 0], ["6300", 50_000, 0], ["1020", 0, 150_000]], [{ cost_centre: "FAC" }, { cost_centre: "IT" }, {}], "Costs (sample)");
  const id = co.addCycle(RECIPROCAL([2500, 2500, 5000], [2000, 4000, 4000]), "johnny").id!;
  assert.equal(("why" in co.planRun(id, "plan", MONTH, "johnny")) && (co.planRun(id, "plan", MONTH, "johnny") as { why?: string }).why, "co_why_not_approved", "only an approved cycle runs on a plan");
  assert.ok(co.approveCycle(id, "fin").ok);
  assert.equal((co.planRun(id, "plan", MONTH, "ana") as { why?: string }).why, "co_why_role", "staff never run allocations");
  const before = books.entries.length + books.pending.length;
  const p = co.planRun(id, "plan", MONTH, "johnny");
  assert.ok("fingerprint" in p);
  //   Plan finals (ACC-01): S1 41,000, S2 66,000; total 107,000.
  assert.equal(p.total, 107_000);
  assert.equal(books.entries.length + books.pending.length, before, "a plan run never posts");
  assert.equal((co.planRun(id, "plan", MONTH, "johnny") as { fingerprint?: string }).fingerprint, p.fingerprint, "the same plan gives the same fingerprint");
  //   Actual with the shares 25/25/50 and 20/40/40: T_FAC = 100,000 + 0.2 T_IT, T_IT = 50,000 + 0.25 T_FAC
  //   → 0.95 T_FAC = 110,000 → T_FAC = 115,789.47… → 115,789; T_IT = 50,000 + 28,947.37… = 78,947.37… → 78,947.
  //   Facilities: 115,789 × 25% = 28,947.25 → 28,947; × 25% → 28,947; last 115,789 − 57,894 = 57,895.
  //   IT: 78,947 × 20% = 15,789.4 → 15,789; × 40% = 31,578.8 → 31,579; last 78,947 − 15,789 − 31,579 = 31,579.
  //   Facilities clears 100,000 + 15,789 − 115,789 = 0; IT 50,000 + 28,947 − 78,947 = 0.
  //   S1 = 28,947 + 31,579 = 60,526; S2 = 57,895 + 31,579 = 89,474; together 150,000.
  const s = co.simulate(id, MONTH, "johnny") as CoSim;
  const r = co.run(id, MONTH, s.fingerprint, "johnny"); assert.ok(r.ok, r.why);
  assert.ok(books.approvePending(co.runs.find((x) => x.id === r.id)!.pending, "fin").ok);
  //   Plan beside actual: S1 41,000 → 60,526 (+19,526); S2 66,000 → 89,474 (+23,474).
  assert.deepEqual(co.planVsActual(id, "plan", MONTH), [
    { receiver: "S1", plan: 41_000, actual: 60_526, difference: 19_526 }, { receiver: "S2", plan: 66_000, actual: 89_474, difference: 23_474 }]);
});

test("ACC-04: activity prices, a cost estimate released by someone else as the standard, and a lot's variances adding up exactly", () => {
  const { co } = controlling();
  // Machine hours on facilities: 2,000 hours planned at 40,000.00 → 20.00 an hour.
  assert.equal(co.setActivity({ id: "MACH", centre: "FAC", unit: "machine_hour", year: "2027", qty: 2_000_000, cost: 4_000_000 }, "ana").why, "co_why_role");
  assert.equal(co.setActivity({ id: "MACH", centre: "FAC", unit: "litre", year: "2027", qty: 2_000_000, cost: 4_000_000 }, "johnny").why, "co_why_unit");
  assert.ok(co.setActivity({ id: "MACH", centre: "FAC", unit: "machine_hour", year: "2027", qty: 2_000_000, cost: 4_000_000 }, "johnny").ok);
  assert.equal(co.activityAmount("MACH", "2027", 1_000), 2_000, "one hour is 20.00");
  // An office chair, lot of 100: 50 tubes at 4.00 = 200.00; 100 foams at 2.50 = 250.00; 30 machine hours = 600.00;
  // overhead 10% of materials 450.00 = 45.00; total 1,095.00; per chair 10.95.
  const est = { product: "Office chair (sample)", year: "2027", lot: 100_000, overheadBp: 1000,
    materials: [{ item: "Steel tube", qty: 50_000, price: 400, source: "Supplier price list (sample)" }, { item: "Seat foam", qty: 100_000, price: 250, source: "Supplier price list (sample)" }],
    activities: [{ activity: "MACH", qty: 30_000 }] };
  assert.equal(co.addEstimate({ ...est, overheadBp: 30_001 }, "johnny").why, "co_why_rate", "overhead above 300% is refused");
  assert.equal(co.addEstimate({ ...est, activities: [{ activity: "PAINT", qty: 1_000 }] }, "johnny").why, "co_why_activity");
  assert.equal(co.addEstimate({ ...est, materials: [{ ...est.materials[0]!, source: " " }] }, "johnny").why, "co_why_lines", "a price needs its source");
  const e1 = co.addEstimate(est, "johnny"); assert.ok(e1.ok);
  const e = co.estimates[0]!;
  assert.deepEqual([e.materials.map((m) => m.amount), e.activities.map((a) => a.amount), e.overhead, e.total, e.unit], [[20_000, 25_000], [60_000], 4_500, 109_500, 1_095]);
  assert.equal(co.releaseEstimate(e1.id!, "johnny", "2027-01-01").why, "acl_why_own", "the preparer never releases");
  assert.equal(co.releaseEstimate(e1.id!, "ana", "2027-01-01").why, "co_why_role");
  assert.ok(co.releaseEstimate(e1.id!, "fin", "2027-01-01").ok);
  assert.equal(co.standard("Office chair (sample)")!.id, e1.id);
  // A lot of 120 chairs actually used 66 tubes for 277.20, 118 foams for 289.10, 38 machine hours for 798.00 and overhead 60.00.
  //   Standard for 120: tubes 60 × 4.00 = 240.00; foams 120 × 2.50 = 300.00; hours 36 × 20.00 = 720.00; overhead 10% × 540.00 = 54.00 → 1,314.00.
  //   Tubes: at standard price 66 × 4.00 = 264.00 → price 277.20 − 264.00 = +13.20, quantity 264.00 − 240.00 = +24.00.
  //   Foams: 118 × 2.50 = 295.00 → price 289.10 − 295.00 = −5.90, quantity 295.00 − 300.00 = −5.00.
  //   Hours: 38 × 20.00 = 760.00 → price 798.00 − 760.00 = +38.00, quantity 760.00 − 720.00 = +40.00.
  //   Overhead: 60.00 − 54.00 = +6.00. Actual 1,424.30 − standard 1,314.00 = 110.30 = 13.20 + 24.00 − 5.90 − 5.00 + 38.00 + 40.00 + 6.00.
  const v = co.variances("Office chair (sample)", { lot: 120_000, overhead: 6_000,
    materials: [{ item: "Steel tube", qty: 66_000, amount: 27_720 }, { item: "Seat foam", qty: 118_000, amount: 28_910 }], activities: [{ activity: "MACH", qty: 38_000, amount: 79_800 }] })!;
  assert.deepEqual(v.rows.map((r) => [r.line, r.standard, r.actual, r.price, r.quantity]), [
    ["Steel tube", 24_000, 27_720, 1_320, 2_400], ["Seat foam", 30_000, 28_910, -590, -500], ["MACH", 72_000, 79_800, 3_800, 4_000], ["overhead", 5_400, 6_000, 600, 0]]);
  assert.deepEqual([v.standard, v.actual, v.total], [131_400, 142_430, 11_030]);
  assert.equal(v.rows.reduce((a, r) => a + r.price + r.quantity, 0), v.total, "the variances add up exactly");
  // A new estimate released later replaces the old standard from its day.
  const e2 = co.addEstimate({ ...est, overheadBp: 1200 }, "johnny"); assert.ok(co.releaseEstimate(e2.id!, "owner", "2027-07-01").ok);
  assert.deepEqual(co.estimates.map((x) => x.state), ["replaced", "released"]);
  assert.equal(co.variances("Desk (sample)", { lot: 1_000, overhead: 0, materials: [], activities: [] }), null, "no standard, no variances");
});

function treasury() {
  const b = new LiveBooks(PEOPLE as never); b.now = () => "2027-01-01 09:00";
  assert.ok(b.ownerIn({ date: "2026-12-31", amount: 500_000_000, way: "bank", by: "owner" }).ok);
  const t = new LiveTreasury(b, PEOPLE as never, () => "2027-01-01T09:00:00Z");
  const approve = (r: { ok: boolean; id?: string | null; why?: string | null }) => { assert.ok(r.ok, String(r.why)); const a = b.approvePending(r.id!, "fin"); assert.ok(a.ok, String(a.why)); };
  // Bonds of 1,000,000.00 bought at par, 5% a year paid yearly (30/360), three years: the effective rate is the coupon and the
  // amortised cost stays at 1,000,000.00.
  const bond = { name: "Fabrikam 5% 2030 (sample)", issuer: "Fabrikam (sample)", face: 100_000_000, price: 100_000_000, couponBp: 500, dayCount: "30_360" as const, every: 12, start: "2027-01-01", maturity: "2030-01-01", sppi: true, framework: "ifrs9" as const };
  return { b, t, approve, bond };
}
const bal = (b: LiveBooks, acc: string): number => b.entries.reduce((a, e) => a + e.lines.filter(([x]) => x === acc).reduce((s, [, d, c]) => s + d - c, 0), 0);

test("ACC-05: a bond at fair value through other comprehensive income is remeasured into the reserve and recycled when sold", () => {
  const { b, t, approve, bond } = treasury();
  const id = t.addInvestment({ ...bond, model: "hold_to_collect_and_sell" }, "johnny").id!;
  assert.equal(t.investments[0]!.cls, "fvoci");
  assert.ok(t.approveInvestment(id, "fin").ok);
  approve(t.buy(id, "johnny"));
  assert.deepEqual(b.entries.at(-1)!.lines, [["1700", 100_000_000, 0], ["1020", 0, 100_000_000]], "bought at its price");
  assert.equal(t.remeasure(id, { day: "2027-06-30", value: 101_200_000, source: "rumour", level: 2 }, "johnny").why, "ts_why_evidence", "the source is named");
  assert.equal(t.remeasure(id, { day: "2027-06-30", value: 101_200_000, source: "dealer_quote", level: 2 }, "ana").why, "ts_why_role");
  //   30 June: 1,012,000.00 against 1,000,000.00 → +12,000.00 to the fair value reserve.
  approve(t.remeasure(id, { day: "2027-06-30", value: 101_200_000, source: "dealer_quote", level: 2 }, "johnny"));
  assert.deepEqual(b.entries.at(-1)!.lines, [["1706", 1_200_000, 0], ["3070", 0, 1_200_000]]);
  assert.equal(t.remeasure(id, { day: "2027-06-30", value: 101_000_000, source: "dealer_quote", level: 2 }, "johnny").why, "ts_why_day", "one value a day, in order");
  //   31 December: 995,000.00 against 1,012,000.00 → −17,000.00; the reserve now holds −5,000.00.
  approve(t.remeasure(id, { day: "2027-12-31", value: 99_500_000, source: "exchange_price", level: 1 }, "johnny"));
  assert.deepEqual(b.entries.at(-1)!.lines, [["3070", 1_700_000, 0], ["1706", 0, 1_700_000]]);
  assert.deepEqual([t.carrying(id), bal(b, "1706"), bal(b, "3070")], [99_500_000, -500_000, 500_000]);
  //   Sold on 31 March 2028 for 998,000.00: proceeds − amortised cost = −2,000.00 to profit or loss. The reserve's −5,000.00 and the
  //   adjustment clear each other: Dr bank 998,000.00, Cr investment 1,000,000.00, Dr adjustment 5,000.00, Cr reserve 5,000.00,
  //   Dr fair value loss 2,000.00 (debits 1,005,000.00 = credits 1,005,000.00).
  approve(t.sell(id, { day: "2028-03-31", proceeds: 99_800_000 }, "johnny"));
  assert.deepEqual(b.entries.at(-1)!.lines.filter(([, d, c]) => d || c), [["1020", 99_800_000, 0], ["1700", 0, 100_000_000], ["1706", 500_000, 0], ["3070", 0, 500_000], ["6740", 200_000, 0]]);
  assert.deepEqual([bal(b, "1700"), bal(b, "1706"), bal(b, "3070"), bal(b, "6740")], [0, 0, 0, 200_000], "nothing is left on the investment, the adjustment or the reserve");
  assert.equal(t.sell(id, { day: "2028-04-01", proceeds: 1 }, "johnny").why, "ts_why_state", "sold once");
});

test("ACC-06: a bond at fair value through profit or loss sends every change to profit or loss; one at amortised cost has none", () => {
  const { b, t, approve, bond } = treasury();
  const id = t.addInvestment({ ...bond, model: "other" }, "johnny").id!;
  assert.equal(t.investments[0]!.cls, "fvtpl");
  assert.ok(t.approveInvestment(id, "fin").ok); approve(t.buy(id, "johnny"));
  //   31 December: 980,000.00 → −20,000.00 straight to the fair value loss.
  approve(t.remeasure(id, { day: "2027-12-31", value: 98_000_000, source: "valuation_model", level: 3 }, "johnny"));
  assert.deepEqual(b.entries.at(-1)!.lines, [["6740", 2_000_000, 0], ["1706", 0, 2_000_000]]);
  //   Sold for 990,000.00: 990,000.00 − 1,000,000.00 + 20,000.00 already in profit or loss = +10,000.00 gain; overall −10,000.00.
  approve(t.sell(id, { day: "2028-02-29", proceeds: 99_000_000 }, "johnny"));
  assert.deepEqual(b.entries.at(-1)!.lines.filter(([, d, c]) => d || c), [["1020", 99_000_000, 0], ["1700", 0, 100_000_000], ["1706", 2_000_000, 0], ["4530", 0, 1_000_000]]);
  assert.equal(bal(b, "6740") + bal(b, "4530"), 1_000_000, "the loss over the bond's life is 10,000.00");
  // Amortised cost has no fair value to record.
  const ac = t.addInvestment({ ...bond, name: "Litware note (sample)", model: "hold_to_collect" }, "johnny").id!;
  assert.ok(t.approveInvestment(ac, "fin").ok); approve(t.buy(ac, "johnny"));
  assert.equal(t.remeasure(ac, { day: "2027-12-31", value: 99_000_000, source: "dealer_quote", level: 2 }, "johnny").why, "ts_why_amortised");
});

test("ACC-07: LynkAssist's finance agent reads centres and variances, drafts a simulation and a budget move, and never runs a cycle", () => {
  const { books, co, post } = controlling();
  post([["6000", 92_000, 0], ["6300", 15_000, 0], ["1020", 0, 107_000]], [{ cost_centre: "FAC" }, { cost_centre: "IT" }, {}], "Costs (sample)");
  assert.ok(co.setBudget({ version: "plan", centre: "FAC", group: "premises", month: MONTH, amount: 90_000 }, "johnny").ok);
  assert.ok(co.approveBudget("plan", "2027", "fin").ok);
  const cy = co.addCycle(RECIPROCAL([2500, 2500, 5000], [2000, 4000, 4000]), "johnny").id!; assert.ok(co.approveCycle(cy, "fin").ok);
  const ag = new LiveAgents();
  for (const [id, role] of [["owner", "owner"], ["fin", "manager"], ["johnny", "accountant"], ["ana", "staff"]] as const) ag.addPerson({ id, name: id, role, business: "contoso" });
  const door = agControllingDoor("contoso", co); ag.addDoor(door);
  assert.equal(ag.create("fin", { name: "Finance helper", actsFor: "johnny", tools: ["acc_run_cycle"], records: ["journal"] }, "2027-01-31").why, "cannot_grant", "an agent is never given a tool that posts");
  const a = ag.create("fin", { name: "Finance helper", actsFor: "johnny", tools: ["acc_read_centre", "acc_explain_variance", "acc_simulate_cycle", "acc_draft_budget_move"], records: ["centre", "variance", "cycle", "budget"] }, "2027-01-31");
  assert.ok(a.ok, a.why);
  const run = ag.start("johnny", a.id!, "Why is facilities over budget in January?", "2027-01-31").id!;
  const p = (tool: string, args: Record<string, unknown>) => ({ tool, args, origin: "person" as const }) as never;
  //   Facilities' January actual: 920.00 on 6000.
  const c = ag.call(run, p("acc_read_centre", { id: "FAC|2027-01-01|2027-01-31" }), "2027-01-31");
  assert.deepEqual([c.ok, (c.result as { actual: number }).actual], [true, 92_000]);
  //   Plan 900.00 against actual 920.00: 20.00 over.
  const v = ag.call(run, p("acc_explain_variance", { id: "FAC|2027-01-01|2027-01-31" }), "2027-01-31");
  assert.ok(v.ok && Array.isArray((v.result as { rows: unknown[] }).rows) && (v.result as { rows: unknown[] }).rows.length > 0);
  //   A simulation and a budget move are only drafts: they run at once as Johnny, and nothing reaches the books.
  const before = books.entries.length + books.pending.length;
  const sim = ag.call(run, p("acc_simulate_cycle", { id: cy, month: MONTH }), "2027-01-31");
  assert.deepEqual([sim.ok, sim.value], [true, 107_000], "the simulation's total, as in ACC-01");
  assert.equal(books.entries.length + books.pending.length, before, "a simulation writes nothing");
  const mv = ag.call(run, p("acc_draft_budget_move", { from: null, to: "FAC", group: "premises", month: MONTH, amount: 2_000, reason: "Heating repair (sample)" }), "2027-01-31");
  assert.ok(mv.ok, mv.why);
  assert.equal(books.entries.length + books.pending.length, before, "a budget move never posts");
  assert.equal(co.moves.at(-1)!.by, "johnny", "done as Johnny, with Johnny's rights");
  assert.equal(co.decideMove(co.moves.at(-1)!.id, "johnny", true).ok, false, "and Johnny never approves his own move");
  //   Running the cycle is never an agent's step.
  assert.equal(ag.call(run, p("acc_run_cycle", { id: cy }), "2027-01-31").ok, false);
});
