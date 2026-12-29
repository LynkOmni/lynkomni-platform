/** Johnny's task ERP-13 (catalog/requirements.v1.json): "Treasury". At Microsoft, Johnny runs the treasury of the invented sample
 *  company Contoso US (US dollars) through 2027: a syndicated loan with covenants, a bond investment at effective interest with its
 *  expected credit loss, currency forwards against euro payables with hedge accounting only under a validated policy, the currency
 *  exposure, a maturity ladder and its liquidity scenario. Passes when interest and amortised cost match the independent schedule, a
 *  covenant breach is warned, and a hedge exists only under a validated policy. Proves TRS-001, TRS-002 and TRS-003.
 *
 *  TST-001: every expected figure is a constant worked out independently, beside it. The effective rates and schedules were worked
 *  outside LynkOmni with 60-digit decimal arithmetic (the rate found by halving the interval 300 times, interest rounded half up to
 *  the cent, the last year taking what is left). Money is whole cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveTreasury, tsClassify, tsRatePct, tsForecastFrom } from "../src/trslive.js";
import { LiveCash } from "../src/cashlive.js";
const PEOPLE = [{ id: "johnny", role: "accountant" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "lee", role: "staff" }];
const EUR = (num) => ({ num, den: 10000, source: "Bank forward quote (sample)" });
function world() {
    const b = new LiveBooks(PEOPLE);
    b.now = () => "2027-01-01 09:00";
    assert.ok(b.gl.setEntity({ id: "CON-US", name: "Contoso US (sample)", kind: "legal_entity", jurisdiction: "US", currency: "USD", fiscal_start: "01-01", time_zone: "America/Los_Angeles" }, "omar").ok);
    assert.ok(b.ownerIn({ date: "2026-12-31", amount: 200_000_000, way: "bank", by: "omar" }).ok); // 2,000,000.00
    const t = new LiveTreasury(b, PEOPLE, () => "2027-01-01T09:00:00Z");
    /** Every posting waits for a second person: Ana approves what Johnny sent. */
    const approve = (r) => { assert.ok(r.ok, String(r.why)); const a = b.approvePending(r.id, "ana"); assert.ok(a.ok, String(a.why)); };
    return { b, t, approve };
}
test("ERP-13: a syndicated loan at its effective rate, lenders' shares and covenants warned and breached", () => {
    const { b, t, approve } = world();
    // 10,000,000.00 from three banks (50%, 30%, 20%), 6.00% a year (30/360) paid yearly, bullet in three years, 150,000.00 fees.
    const loan = { name: "Syndicated loan (sample)", kind: "syndicated_loan", lenders: [{ name: "Bank A (sample)", bp: 5000 }, { name: "Bank B (sample)", bp: 3000 }, { name: "Bank C (sample)", bp: 2000 }],
        principal: 1_000_000_000, fees: 15_000_000, rateBp: 600, dayCount: "30_360", every: 12, start: "2027-01-01", maturity: "2030-01-01", repayment: "bullet",
        covenants: [{ kind: "net_debt_to_ebitda", limit: 30000 }, { kind: "interest_cover", limit: 40000 }] };
    assert.equal(t.addBorrowing(loan, "lee").why, "ts_why_role", "staff never set up a borrowing");
    assert.equal(t.addBorrowing({ ...loan, lenders: [{ name: "Bank A (sample)", bp: 5000 }, { name: "Bank B (sample)", bp: 3000 }] }, "johnny").why, "ts_why_lenders", "shares add up to exactly 100%");
    const id = t.addBorrowing(loan, "johnny").id;
    assert.equal(t.approveBorrowing(id, "johnny").why, "ts_why_role");
    assert.equal(t.draw(id, "johnny").why, "ts_why_state", "nothing is drawn before approval");
    assert.ok(t.approveBorrowing(id, "ana").ok);
    assert.deepEqual(t.shares(id).map((s) => s.amount), [500_000_000, 300_000_000, 200_000_000]);
    // The independent schedule: carrying 9,850,000.00 at the start; effective rate 6.5671% a year;
    //   2027: interest 646,855.61, coupon 600,000.00, carrying 9,896,855.61
    //   2028: interest 649,932.64, coupon 600,000.00, carrying 9,946,788.25
    //   2029: interest 653,211.75 (what is left: 10,600,000.00 - 9,946,788.25), coupon and principal 10,600,000.00, carrying 0
    const s = t.schedule(t.borrowings[0]);
    assert.equal(tsRatePct(s.rate), "6.5671");
    assert.deepEqual(s.rows.map((r) => [r.to, r.opening, r.interest, r.coupon, r.principal, r.closing]), [
        ["2028-01-01", 985_000_000, 64_685_561, 60_000_000, 0, 989_685_561],
        ["2029-01-01", 989_685_561, 64_993_264, 60_000_000, 0, 994_678_825],
        ["2030-01-01", 994_678_825, 65_321_175, 60_000_000, 1_000_000_000, 0]
    ]);
    assert.equal(s.rows.reduce((x, r) => x + r.interest, 0), 195_000_000, "total interest = coupons 1,800,000.00 + fees 150,000.00");
    approve(t.draw(id, "johnny"));
    assert.equal(t.draw(id, "johnny").why, "ts_why_state", "drawn once");
    assert.equal(t.postBorrowingPeriod(id, 2, "johnny").why, "ts_why_state", "periods post in order");
    // The year's trading (sales 4,000,000.00, costs 1,200,000.00) and a plant bought for 11,000,000.00 from the bank.
    assert.ok(b.sale({ date: "2027-06-30", net: 400_000_000, taxBp: 0, way: "bank", ref: "S-2027", by: "lee" }).ok);
    assert.ok(b.expense({ date: "2027-06-30", account: "6000", net: 120_000_000, taxBp: 0, way: "bank", ref: "Costs 2027", by: "johnny" }).ok);
    approve(b.sendKeyed({ date: "2027-07-01", lines: [["1500", 1_100_000_000, 0], ["1020", 0, 1_100_000_000]], ref: "Plant", by: "johnny" }));
    approve(t.postBorrowingPeriod(id, 1, "johnny"));
    assert.equal(t.postBorrowingPeriod(id, 1, "johnny").why, "ts_why_state", "a period posts once");
    const j = b.entries.at(-1);
    assert.deepEqual(j.lines, [["6720", 64_685_561, 0], ["1020", 0, 60_000_000], ["2600", 0, 4_685_561]], "interest at the effective rate, the coupon from the bank, the rest to the loan");
    // Covenants on 1 January 2028 from the books: cash 2,000,000 + 9,850,000 + 4,000,000 - 1,200,000 - 11,000,000 - 600,000 = 3,050,000.00;
    // loan 9,896,855.61; net debt 6,846,855.61; EBITDA 4,000,000 - 1,200,000 = 2,800,000.00; interest 646,855.61.
    //   net debt / EBITDA = 2.4453x (limit 3.00x, warning from 2.70x): pass; interest cover = 4.3286x (at least 4.00x, warning below 4.40x): warn.
    assert.ok(t.testCovenants(id, "2028-01-01", "johnny").ok);
    let ct = t.lastTest(id);
    assert.deepEqual([ct.cash, ct.netDebt, ct.ebitda, ct.interest], [305_000_000, 684_685_561, 280_000_000, 64_685_561]);
    assert.deepEqual(ct.rows.map((r) => [r.kind, r.value, r.state]), [["net_debt_to_ebitda", 24453, "pass"], ["interest_cover", 43286, "warn"]]);
    // The restated management accounts give EBITDA 2,500,000.00, typed with their evidence:
    //   6,846,855.61 / 2,500,000.00 = 2.7387x: warn; 2,500,000.00 / 646,855.61 = 3.8649x: breach, shown, never hidden.
    assert.equal(t.testCovenants(id, "2028-01-01", "johnny", { ebitda: 250_000_000, evidence: " " }).why, "ts_why_evidence");
    assert.ok(t.testCovenants(id, "2028-01-01", "johnny", { ebitda: 250_000_000, evidence: "Restated management accounts Q4 2027 (sample)" }).ok);
    ct = t.lastTest(id);
    assert.deepEqual(ct.rows.map((r) => [r.kind, r.value, r.state]), [["net_debt_to_ebitda", 27387, "warn"], ["interest_cover", 38649, "breach"]]);
    assert.ok(t.log.some((l) => l.what === "breach" && l.ref === id), "the breach is logged");
    // Year 2 and 3: the loan ends at nothing, interest 1,950,000.00 in all.
    approve(t.postBorrowingPeriod(id, 2, "johnny"));
    approve(t.postBorrowingPeriod(id, 3, "johnny"));
    const loanBal = b.entries.reduce((x, e) => x + e.lines.filter(([a]) => a === "2600").reduce((y, [, d, c]) => y + c - d, 0), 0);
    const interest = b.entries.reduce((x, e) => x + e.lines.filter(([a]) => a === "6720").reduce((y, [, d, c]) => y + d - c, 0), 0);
    assert.deepEqual([loanBal, interest], [0, 195_000_000]);
});
test("ERP-13: a bond at amortised cost by the effective rate, classified by the framework, with its expected credit loss", () => {
    const { b, t, approve } = world();
    const bond = { name: "Fabrikam 4% 2030 (sample)", issuer: "Fabrikam (sample)", face: 100_000_000, price: 97_300_000, couponBp: 400, dayCount: "30_360", every: 12, start: "2027-01-01", maturity: "2030-01-01", model: "hold_to_collect", sppi: true, framework: "ifrs9" };
    // Classification: IFRS 9 by business model and the cash flow test; US GAAP by the intent recorded.
    assert.deepEqual([tsClassify("ifrs9", "hold_to_collect", true, ""), tsClassify("ifrs9", "hold_to_collect_and_sell", true, ""), tsClassify("ifrs9", "hold_to_collect", false, ""), tsClassify("us_gaap", "other", true, "held_to_maturity"), tsClassify("us_gaap", "other", true, "")], ["amortised_cost", "fvoci", "fvtpl", "held_to_maturity", null]);
    const id = t.addInvestment(bond, "johnny").id;
    const fv = t.addInvestment({ ...bond, name: "Litware note (sample)", model: "hold_to_collect_and_sell" }, "johnny").id;
    for (const x of [id, fv])
        assert.ok(t.approveInvestment(x, "omar").ok);
    // the fair value note is bought into the books and remeasured in catch-up 7 (ts/test/johnny_acc_more.test.ts); here it waits
    assert.equal(t.investments.find((v) => v.id === fv).cls, "fvoci");
    approve(t.buy(id, "johnny"));
    // The independent schedule: 973,000.00 paid for 1,000,000.00 at 4%; effective rate 4.9913%;
    //   2027: interest 48,565.36, coupon 40,000.00, carrying 981,565.36
    //   2028: interest 48,992.89, carrying 990,558.25
    //   2029: interest 49,441.75 (what is left), carrying 1,000,000.00 then repaid
    const s = t.invSchedule(t.investments[0]);
    assert.equal(tsRatePct(s.rate), "4.9913");
    assert.deepEqual(s.rows.map((r) => [r.interest, r.closing]), [[4_856_536, 0 + 98_156_536], [4_899_289, 99_055_825], [4_944_175, 0]]);
    // Credit risk recorded with its source: stage 1, 12-month default 0.50%, lifetime 3.00%, loss if default 45%.
    assert.equal(t.setRisk(id, { stage: 1, pd12Bp: 50, pdLifeBp: 300, lgdBp: 4500, source: " " }, "johnny").why, "ts_why_evidence", "never an invented probability");
    assert.ok(t.setRisk(id, { stage: 1, pd12Bp: 50, pdLifeBp: 300, lgdBp: 4500, source: "Rating agency BBB table (sample)" }, "johnny").ok);
    //   973,000.00 x 0.50% x 45% = 2,189.25
    assert.equal(t.expectedLoss(id), 218_925);
    approve(t.postCreditLoss(id, "2027-01-01", "johnny"));
    approve(t.postInvestmentPeriod(id, 1, "johnny"));
    assert.deepEqual(b.entries.at(-1).lines, [["1020", 4_000_000, 0], ["1700", 856_536, 0], ["4510", 0, 4_856_536]]);
    //   A significant increase in credit risk: stage 2, lifetime. 981,565.36 x 3.00% x 45% = 13,251.13 (13,251.1324 rounded);
    //   the change 13,251.13 - 2,189.25 = 11,061.88 is charged.
    assert.ok(t.setRisk(id, { stage: 2, pd12Bp: 50, pdLifeBp: 300, lgdBp: 4500, source: "Rating downgrade to BB (sample)" }, "johnny").ok);
    assert.equal(t.expectedLoss(id), 1_325_113);
    const r = t.postCreditLoss(id, "2028-01-01", "johnny");
    approve(r);
    assert.equal(r.value, 1_106_188);
    // Under US GAAP the allowance is lifetime from the first day: 973,000.00 x 3.00% x 45% = 13,135.50.
    const us = t.addInvestment({ ...bond, name: "Tailspin bond (sample)", framework: "us_gaap", model: "other", intent: "held_to_maturity" }, "johnny").id;
    assert.equal(t.setRisk(us, { stage: 1, pd12Bp: 50, pdLifeBp: 300, lgdBp: 4500, source: "Rating agency (sample)" }, "johnny").why, "ts_why_stage");
    assert.ok(t.setRisk(us, { stage: "lifetime", pd12Bp: 50, pdLifeBp: 300, lgdBp: 4500, source: "Rating agency (sample)" }, "johnny").ok);
    assert.equal(t.expectedLoss(us), 1_313_550);
    // To maturity: the investment ends at nothing, interest 147,000.00 = coupons 120,000.00 + discount 27,000.00.
    approve(t.postInvestmentPeriod(id, 2, "johnny"));
    approve(t.postInvestmentPeriod(id, 3, "johnny"));
    const inv = b.entries.reduce((x, e) => x + e.lines.filter(([a]) => a === "1700").reduce((y, [, d, c]) => y + d - c, 0), 0);
    const income = b.entries.reduce((x, e) => x + e.lines.filter(([a]) => a === "4510").reduce((y, [, d, c]) => y + c - d, 0), 0);
    assert.deepEqual([inv, income], [0, 14_700_000]);
});
test("ERP-13: forwards against euro payables, hedge accounting only under a validated policy, exposure, ladder and liquidity scenario", () => {
    const { b, t, approve } = world();
    // The loan and the bond again, so the ladder holds them.
    const L = t.addBorrowing({ name: "Syndicated loan (sample)", kind: "syndicated_loan", lenders: [{ name: "Bank A (sample)", bp: 10000 }], principal: 1_000_000_000, fees: 15_000_000, rateBp: 600, dayCount: "30_360", every: 12, start: "2027-01-01", maturity: "2030-01-01", repayment: "bullet" }, "johnny").id;
    const V = t.addInvestment({ name: "Fabrikam 4% 2030 (sample)", issuer: "Fabrikam (sample)", face: 100_000_000, price: 97_300_000, couponBp: 400, dayCount: "30_360", every: 12, start: "2027-01-01", maturity: "2030-01-01", model: "hold_to_collect", sppi: true, framework: "ifrs9" }, "johnny").id;
    t.approveBorrowing(L, "ana");
    t.approveInvestment(V, "ana");
    approve(t.draw(L, "johnny"));
    approve(t.buy(V, "johnny"));
    // Two euro payables due 30 June 2027 and two forwards buying 500,000.00 euros at 1.1000.
    const p1 = t.addExposure({ kind: "payable", currency: "EUR", amount: 49_000_000, due: "2027-06-30", ref: "Fabrikam GmbH INV-4410 (sample)" }, "johnny").id;
    const p2 = t.addExposure({ kind: "payable", currency: "EUR", amount: 30_000_000, due: "2027-06-30", ref: "Fabrikam GmbH INV-4411 (sample)" }, "johnny").id;
    const f1 = t.addForward({ name: "Forward EUR 1 (sample)", buy: "EUR", notional: 50_000_000, rate: EUR(11000), trade: "2027-04-01", maturity: "2027-06-30" }, "johnny").id;
    const f2 = t.addForward({ name: "Forward EUR 2 (sample)", buy: "EUR", notional: 50_000_000, rate: EUR(11000), trade: "2027-04-01", maturity: "2027-06-30" }, "johnny").id;
    for (const f of [f1, f2])
        assert.ok(t.approveForward(f, "ana").ok);
    assert.equal(t.sellAmount(t.forwards[0]), 55_000_000, "500,000.00 euros at 1.1000 = 550,000.00 dollars");
    // Hedge accounting only under a validated policy: written by Johnny, validated by the owner (never by its writer, never by staff).
    const pol = t.addPolicy({ objective: "Fix the dollar cost of euro supplier payments (sample)", strategy: "Forwards for 80 to 125% of confirmed payables", hedged_risk: "EUR/USD spot and forward", instrument: "fx_forward", ratio_bp: 10000, method: "dollar_offset" }, "johnny").id;
    assert.equal(t.designate(f1, { policy: pol, exposure: p1, from: "2027-04-01" }, "johnny").why, "ts_why_policy", "not validated yet");
    assert.equal(t.validatePolicy(pol, "johnny").why, "ts_why_role");
    assert.ok(t.validatePolicy(pol, "omar").ok);
    assert.ok(t.designate(f1, { policy: pol, exposure: p1, from: "2027-04-01" }, "johnny").ok);
    assert.ok(t.designate(f2, { policy: pol, exposure: p2, from: "2027-04-01" }, "johnny").ok);
    // 30 April, forward rate 1.1200: forward 1 worth (1.1200 - 1.1000) x 500,000.00 = 10,000.00; hedged 490,000.00 x 0.02 = 9,800.00;
    //   offset 102.04% (in the band): 9,800.00 to the reserve, 200.00 gain. Forward 2 against 300,000.00 (6,000.00): offset 166.67%,
    //   outside the band: the hedge ends and its 10,000.00 is a gain.
    approve(t.mark(f1, { date: "2027-04-30", rate: EUR(11200) }, "johnny"));
    assert.deepEqual(b.entries.at(-1).lines, [["1170", 1_000_000, 0], ["3060", 0, 980_000], ["4520", 0, 20_000]]);
    approve(t.mark(f2, { date: "2027-04-30", rate: EUR(11200) }, "johnny"));
    assert.deepEqual([t.forwards[1].hedge.ended, t.forwards[1].marks[0].offsetBp, b.entries.at(-1).lines], ["2027-04-30", 16667, [["1170", 1_000_000, 0], ["4520", 0, 1_000_000]]]);
    // Currency exposure on 30 April: euros payable 790,000.00, forwards 1,000,000.00, net 210,000.00 over-hedged.
    assert.deepEqual(t.exposure("2027-04-30"), [{ currency: "EUR", bank: 0, items: -79_000_000, forwards: 100_000_000, net: 21_000_000 }]);
    // The maturity ladder on 30 April (buckets to 30, 90, 180, 365, 730, 1825 days and later). Dollars open on 2,000,000 + 9,850,000
    //   - 973,000 = 10,877,000.00. 30 June (61 days): the forwards pay 1,100,000.00; 1 January 2028 (246 days): loan -600,000, bond
    //   +40,000; 2029 (612 days): the same; 2030 (977 days): loan -10,600,000, bond +1,040,000.
    //   Running: 10,877,000 / 9,777,000 / 9,777,000 / 9,217,000 / 8,657,000 / -903,000 / -903,000; lowest -903,000.00.
    const lad = t.ladder("2027-04-30"), usd = lad.currencies.find((c) => c.currency === "USD"), eur = lad.currencies.find((c) => c.currency === "EUR");
    assert.deepEqual([usd.opening, usd.cells, usd.running, usd.lowest], [1_087_700_000, [0, -110_000_000, 0, -56_000_000, -56_000_000, -956_000_000, 0], [1_087_700_000, 977_700_000, 977_700_000, 921_700_000, 865_700_000, -90_300_000, -90_300_000], -90_300_000]);
    assert.deepEqual(eur.cells, [0, 21_000_000, 0, 0, 0, 0, 0], "euros in 1,000,000.00, out 790,000.00");
    // Liquidity scenario: the lenders call the loan (10,000,000.00 now) and the bond is sold at a 5% haircut (973,000 x 95% = 924,350.00).
    //   First bucket 924,350 - 10,000,000 = -9,075,650; running 1,801,350 then 701,350; nothing is written to the books.
    const before = JSON.stringify([b.entries, b.pending]);
    const st = t.ladder("2027-04-30", { accelerate: [L], sell: [{ id: V, haircutBp: 500 }] }).currencies.find((c) => c.currency === "USD");
    assert.deepEqual([st.cells, st.lowest], [[-907_565_000, -110_000_000, 0, 0, 0, 0, 0], 70_135_000]);
    assert.equal(JSON.stringify([b.entries, b.pending]), before);
    // The treasury's flows join the 13-week cash forecast with their instrument as the source: 30 June is week 9.
    const cash = new LiveCash(b, PEOPLE);
    cash.treasury = tsForecastFrom(t);
    const tl = cash.forecast("2027-04-30").lines.filter((l) => l.kind === "treasury");
    assert.deepEqual(tl.map((l) => [l.currency, l.week, l.amount, l.trace.type]), [["EUR", 9, -49_000_000, "instrument"], ["EUR", 9, -30_000_000, "instrument"], ["EUR", 9, 50_000_000, "instrument"], ["USD", 9, -55_000_000, "instrument"], ["EUR", 9, 50_000_000, "instrument"], ["USD", 9, -55_000_000, "instrument"]]);
    // 31 May at 1.0950: forward 1 worth -2,500.00, hedged -2,450.00 (offset 102.04%): reserve -2,450.00, so 12,250.00 out of the
    //   reserve and a 250.00 loss; the asset of 10,000.00 becomes a liability of 2,500.00.
    approve(t.mark(f1, { date: "2027-05-31", rate: EUR(10950) }, "johnny"));
    assert.deepEqual(b.entries.at(-1).lines, [["1170", 0, 1_000_000], ["2630", 0, 250_000], ["3060", 1_225_000, 0], ["6730", 25_000, 0]]);
    // 30 June at 1.1300 (maturity): worth 15,000.00, hedged 14,700.00: reserve 14,700.00 (17,150.00 in), gain 350.00.
    approve(t.mark(f1, { date: "2027-06-30", rate: EUR(11300) }, "johnny"));
    assert.deepEqual(b.entries.at(-1).lines, [["1170", 1_500_000, 0], ["2630", 250_000, 0], ["3060", 0, 1_715_000], ["4520", 0, 35_000]]);
    // Settled net on the bank's confirmation; the payable is paid and the reserve of 14,700.00 goes to exchange gains.
    assert.equal(t.settle(f1, { date: "2027-06-30", bankRef: " " }, "johnny").why, "ts_why_bank");
    approve(t.settle(f1, { date: "2027-06-30", bankRef: "BNK-FX-778 (sample)" }, "johnny"));
    const paid = t.paid(p1, "2027-06-30", "johnny");
    approve(paid);
    assert.equal(paid.value, 1_470_000);
    const bal = (code) => b.entries.reduce((x, e) => x + e.lines.filter(([a]) => a === code).reduce((y, [, d, c]) => y + d - c, 0), 0);
    //   Forward 1 earned 15,000.00 in all: 14,700.00 against the payment (4400) and 300.00 not effective (4520: 200 - 250 + 350).
    assert.deepEqual([bal("1170"), bal("2630"), bal("3060"), bal("4400"), bal("4520") + bal("6730")], [1_000_000, 0, 0, -1_470_000, -1_030_000], "forward 2's 10,000.00 still open; 10,300.00 of gains in all");
    // Access: staff never read the treasury, and the refusal is logged.
    assert.equal(t.view("lee"), false);
    assert.ok(t.log.some((l) => l.who === "lee" && !l.ok));
});
