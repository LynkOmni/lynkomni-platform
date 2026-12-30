/** Johnny's task INV-01 (catalog/requirements.v1.json): "Invoicing at enterprise scale". Johnny runs billing at Microsoft on LynkInv
 *  alone, with no LynkAcc: 10,000 invoices in 12 currencies, then the invented sample customers Fabrikam Inc. (USD) and Contoso SA
 *  (EUR) through one-off, approved, subscription, usage, milestone and deposit invoices, electronic and cash receipts, unapplied cash,
 *  a refund through the provider, a credit note, reminders paused by a promise and a dispute, a two-person write-off, a payment plan,
 *  statements, ageing and the collection queue. Then the same run once linked to LynkAcc. Passes when every total is exact, the
 *  numbering has no gap, ageing is right, and it works standalone and the same once linked. Proves AR-002, AR-003 and AR-004.
 *
 *  TST-001: every expected figure is a constant worked out by hand (the working is beside it), never computed by the code under
 *  test. Money is whole minor units of each currency; quantities are whole thousandths (1,000 is one unit). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInvoices } from "../src/invlive.js";
import type { Rate } from "../src/invlive.js";
import { LiveBooks } from "../src/acclive.js";

const PEOPLE = [{ id: "johnny", role: "staff" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }];

test("INV-01: 10,000 invoices in 12 currencies on LynkInv alone: exact totals, no gap in the numbers, ageing right", () => {
  const clock = { day: "2027-01-04" }, L = new LiveInvoices(PEOPLE, () => clock.day);
  // Currency, unit price (one unit, 10% tax, so tax is a tenth), the rate to US dollars as a fraction of minor units.
  const CUR: [string, number, Rate | null][] = [["USD", 12_500, null], ["EUR", 9_900, { num: 108, den: 100, source: "sample" }], ["GBP", 8_000, { num: 127, den: 100, source: "sample" }],
    ["JPY", 15_000, { num: 67, den: 100, source: "sample" }], ["KWD", 40_000, { num: 325, den: 1000, source: "sample" }], ["RWF", 100_000, { num: 100, den: 1410, source: "sample" }],
    ["KES", 250_000, { num: 1, den: 129, source: "sample" }], ["NGN", 1_500_000, { num: 1, den: 1500, source: "sample" }], ["INR", 70_000, { num: 1, den: 83, source: "sample" }],
    ["BRL", 45_000, { num: 1, den: 5, source: "sample" }], ["CAD", 16_000, { num: 73, den: 100, source: "sample" }], ["AUD", 18_000, { num: 66, den: 100, source: "sample" }]];
  const cust = CUR.map(([cur]) => L.addCustomer({ name: `Sample buyer ${cur}`, currency: cur, terms: "net_30" }).id!);
  const make = (k: number): string => {              // invoice k (1 to 10,000) is in currency (k - 1) mod 12
    const c = (k - 1) % 12, [, unit, rate] = CUR[c]!;
    return L.draft({ customer: cust[c]!, lines: [{ text: "Item", qty: 1000, unit, tax_bp: 1000 }], ...(rate ? { rate } : {}) }, "johnny").id!;
  };
  // Odd k are issued on 4 January 2027 (due 3 February), even k on 15 February (due 17 March). Fifty drafts are dropped on the way.
  for (let k = 1; k <= 10_000; k += 2) { const id = make(k); assert.ok(L.issue(id, "johnny").ok); if (k % 200 === 1) assert.ok(L.dropDraft(make(k)).ok); }
  clock.day = "2027-02-15";
  for (let k = 2; k <= 10_000; k += 2) assert.ok(L.issue(make(k), "johnny").ok);
  // Numbers: INV-1001 to INV-11000, in order, none missing and none twice, though 50 drafts were dropped.
  const nos = L.numbers("INV");
  assert.equal(nos.length, 10_000);
  assert.equal(nos[0], "INV-1001"); assert.equal(nos[9_999], "INV-11000");
  assert.ok(nos.every((n, i) => n === `INV-${1001 + i}`));

  // Invoices per currency: k = c + 1 + 12j up to 10,000: c = 0 to 3 have 834 (9,999, 9,998, 9,997, 9,996 / 12 rounded down, + 1), c = 4 to 11 have 833.
  // Totals (unit + a tenth): USD 834 x 13,750 = 11,467,500; EUR 834 x 10,890 = 9,082,260; GBP 834 x 8,800 = 7,339,200; JPY 834 x 16,500 = 13,761,000;
  // KWD 833 x 44,000 = 36,652,000; RWF 833 x 110,000 = 91,630,000; KES 833 x 275,000 = 229,075,000; NGN 833 x 1,650,000 = 1,374,450,000;
  // INR 833 x 77,000 = 64,141,000; BRL 833 x 49,500 = 41,233,500; CAD 833 x 17,600 = 14,660,800; AUD 833 x 19,800 = 16,493,400.
  const INVOICED: Record<string, [number, number]> = { USD: [834, 11_467_500], EUR: [834, 9_082_260], GBP: [834, 7_339_200], JPY: [834, 13_761_000], KWD: [833, 36_652_000], RWF: [833, 91_630_000],
    KES: [833, 229_075_000], NGN: [833, 1_374_450_000], INR: [833, 64_141_000], BRL: [833, 41_233_500], CAD: [833, 14_660_800], AUD: [833, 19_800 * 833] };
  assert.equal(INVOICED["AUD"]![1], 16_493_400);
  for (const [cur, [n, total]] of Object.entries(INVOICED)) {
    const mine = L.invoices.filter((i) => i.currency === cur);
    assert.equal(mine.length, n, cur);
    assert.equal(mine.reduce((s, i) => s + i.total, 0), total, cur);
  }
  // Every invoice whose k is a multiple of 4 is paid in cash on 20 February. k mod 4 = (c + 1) mod 4 (12 is a multiple of 4), so the
  // paid ones are exactly the currencies with c + 1 = 4, 8, 12: JPY, NGN and AUD, every one of their invoices (834 + 833 + 833 = 2,500).
  clock.day = "2027-02-20";
  for (const i of L.invoices.filter((x) => ["JPY", "NGN", "AUD"].includes(x.currency))) assert.ok(L.receive({ customer: i.customer, currency: i.currency, amount: i.total, way: "cash", ref: `R ${i.no}`, invoices: [i.no!] }, "johnny").ok);
  assert.equal(L.receipts.length, 2_500);
  // Ageing on 1 March: c even (odd k: USD, GBP, KWD, KES, INR, CAD) were due 3 February, 26 days late (1 to 30 days); c odd and unpaid
  // (even k: EUR, RWF, BRL) are due 17 March (not yet due); JPY, NGN and AUD owe nothing.
  clock.day = "2027-03-01";
  const zero = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, over_90: 0 };
  for (const cur of ["USD", "GBP", "KWD", "KES", "INR", "CAD"]) assert.deepEqual(L.ageing(cur), { ...zero, d1_30: INVOICED[cur]![1] }, cur);
  for (const cur of ["EUR", "RWF", "BRL"]) assert.deepEqual(L.ageing(cur), { ...zero, current: INVOICED[cur]![1] }, cur);
  for (const cur of ["JPY", "NGN", "AUD"]) assert.deepEqual(L.ageing(cur), zero, cur);
  assert.equal(L.invoices.filter((i) => i.state === "paid").length, 2_500);
});

/** The billing run of Johnny's two sample customers; returns the engine so the same run can be checked standalone and linked. */
function run(books: LiveBooks | null) {
  const clock = { day: "2027-01-04" }, L = new LiveInvoices(PEOPLE, () => clock.day);
  if (books) { books.now = () => `${clock.day} 10:00`; L.link(books); }
  const fab = L.addCustomer({ name: "Fabrikam Inc.", currency: "USD", terms: "net_30", channels: ["email"], owner: "johnny" }).id!;
  const con = L.addCustomer({ name: "Contoso SA", currency: "EUR", terms: "net_30", channels: ["email"], owner: "ana" }).id!;
  const EUR: Rate = { num: 108, den: 100, source: "Sample rate, 4 January 2027" };
  const out: Record<string, unknown> = {};

  // 4 January. One-off: 3 laptops at 1,200.00 = 360,000 + 10% 36,000 = 396,000 -> INV-1001 (below the 500,000 approval amount).
  const d1 = L.draft({ customer: fab, lines: [{ text: "Laptop", qty: 3000, unit: 120_000, tax_bp: 1000 }] }, "johnny");
  out["one_off"] = L.issue(d1.id!, "johnny").id;
  // A draft dropped: no number is used.
  assert.ok(L.dropDraft(L.draft({ customer: fab, lines: [{ text: "Mistake", qty: 1000, unit: 100, tax_bp: 0 }] }, "johnny").id!).ok);
  // 10 laptops: 1,200,000 + 120,000 = 1,320,000 is above 500,000, so it waits; Johnny prepared it and cannot approve it; Ana does -> INV-1002.
  const d2 = L.draft({ customer: fab, lines: [{ text: "Laptop", qty: 10_000, unit: 120_000, tax_bp: 1000 }] }, "johnny");
  out["big_wait"] = L.issue(d2.id!, "johnny").id;
  out["big_own"] = L.approve(d2.id!, "johnny").why;
  out["big"] = L.approve(d2.id!, "ana").id;
  // Subscription Microsoft 365 at 50,000 a month from 4 January: 50,000 + 5,000 = 55,000 -> INV-1003; a second run the same day adds nothing.
  const sub = L.addSubscription({ customer: fab, text: "Microsoft 365", price: 50_000, tax_bp: 1000, start: "2027-01-04" }).id!;
  out["sub1"] = L.runSubscriptions("johnny");
  out["sub1_again"] = L.runSubscriptions("johnny");
  // 19 January: upgrade to 80,000. Period 4 Jan to 4 Feb = 31 days, 16 left (19 Jan to 4 Feb): 30,000 x 16 / 31 = 15,483.87 -> 15,484;
  // tax 1,548.4 -> 1,548; 17,032 -> INV-1004.
  clock.day = "2027-01-19";
  out["upgrade"] = L.changePlan(sub, 80_000, "johnny").id;
  // Use: 700 units on 10 Jan and 500 on 25 Jan (1,200 in January), 300 on 2 Feb. Graduated: the first 1,000 at 1.00 = 100,000, the next
  // 200 at 0.80 = 16,000; 116,000 + 11,600 = 127,600 -> INV-1005 on 1 February.
  L.meter(fab, 700_000, "2027-01-10"); L.meter(fab, 500_000, "2027-01-25"); L.meter(fab, 300_000, "2027-02-02");
  clock.day = "2027-02-01";
  const BANDS = [{ up_to: 1_000_000, unit_minor: 100 }, { up_to: null, unit_minor: 80 }];
  out["usage"] = L.billUsage(fab, "2027-01-01", "2027-01-31", BANDS, "graduated", 1000, "johnny").id;
  out["usage_again"] = L.billUsage(fab, "2027-01-01", "2027-01-31", BANDS, "graduated", 1000, "johnny").why;
  // 4 February: the subscription at 80,000 + 8,000 = 88,000 -> INV-1006. Contoso's rollout of 1,000,000 EUR cents in 30%, 50%, 20%
  // = 300,000, 500,000, 200,000: stage 1 (no tax) -> INV-1007; a deposit of 100,000 -> INV-1008.
  clock.day = "2027-02-04";
  out["sub2"] = L.runSubscriptions("johnny");
  L.milestones(con, "Rollout", 1_000_000, [3000, 5000, 2000]);
  out["stage1"] = L.billStage(con, "Rollout", 1, 0, "johnny", EUR).id;
  out["stage1_again"] = L.billStage(con, "Rollout", 1, 0, "johnny", EUR).why;
  out["deposit"] = L.issue(L.draft({ customer: con, lines: [{ text: "Deposit", qty: 1000, unit: 100_000, tax_bp: 0 }], source: "deposit", ref: "Rollout", rate: EUR }, "johnny").id!, "johnny").id;
  // 10 February: 500,000 by bank. Nothing moves until the provider confirms; then oldest first (all three due 3 Feb, by number):
  // INV-1001 396,000 in full, INV-1002 104,000 of 1,320,000.
  clock.day = "2027-02-10";
  const r1 = L.receive({ customer: fab, currency: "USD", amount: 500_000, way: "bank", ref: "Bank 0210" }, "johnny").id!;
  out["owed_before_confirm"] = L.owed(fab, "USD");
  L.confirmReceipt(r1, true, "johnny");
  out["owed_after_bank"] = L.owed(fab, "USD");
  // 12 February: 2,000,000 in cash. Open: 1,216,000 + 55,000 + 17,032 + 127,600 + 88,000 = 1,503,632; 496,368 is left as credit.
  clock.day = "2027-02-12";
  L.receive({ customer: fab, currency: "USD", amount: 2_000_000, way: "cash", ref: "Cash 0212" }, "johnny");
  out["credit_after_cash"] = L.creditOf(fab, "USD");
  // 13 February: 200,000 back by bank; 300,000 more is refused while it waits (496,368 - 200,000 = 296,368); confirmed -> 296,368.
  clock.day = "2027-02-13";
  const rf = L.refund(fab, "USD", 200_000, "bank").id!;
  out["refund_too_much"] = L.refund(fab, "USD", 300_000, "bank").why;
  out["credit_waiting"] = L.creditOf(fab, "USD");
  L.confirmRefund(rf, true, "johnny");
  out["credit_after_refund"] = L.creditOf(fab, "USD");
  // 3 March: Contoso's two invoices are due 6 March: 3 days before, one "before" reminder each.
  clock.day = "2027-03-03"; out["tick_0303"] = L.tick();
  // 4 March: the subscription bills 88,000 -> INV-1009, paid at once from the credit: 296,368 - 88,000 = 208,368 left.
  clock.day = "2027-03-04"; out["sub3"] = L.runSubscriptions("johnny"); out["credit_after_sub3"] = L.creditOf(fab, "USD");
  // 5 March: a credit note of 30,000 on INV-1007 (late delivery) -> CN-1001; INV-1007 now has 270,000 open; more than that is refused.
  clock.day = "2027-03-05";
  out["cn"] = L.creditNote("INV-1007", 30_000, "Late delivery", "johnny").id;
  out["cn_too_much"] = L.creditNote("INV-1007", 270_001, "Too much", "johnny").why;
  // 7 March: both overdue (1 day): friendly reminders. 10 March: Contoso promises INV-1008 for 25 March.
  clock.day = "2027-03-07"; out["tick_0307"] = L.tick();
  clock.day = "2027-03-10"; L.promise("INV-1008", "2027-03-25");
  // 20 March: INV-1007 is 14 days late (firm); INV-1008 waits for the promise.
  clock.day = "2027-03-20"; out["tick_0320"] = L.tick();
  clock.day = "2027-03-21"; L.dispute("INV-1007", true);
  // 5 April: both 30 days late (6 March to 5 April). INV-1007 is disputed (no reminder); INV-1008's promise has passed: final.
  // Ageing: 270,000 + 100,000 = 370,000 in 1 to 30 days. Queue: 30 days each, the larger first.
  clock.day = "2027-04-05"; out["tick_0405"] = L.tick();
  out["ageing_0405"] = L.ageing("EUR"); out["rian_0405"] = L.openAndPaid().map((q) => ({ ...q, owes: L.owed(q.customer, q.currency) })); out["queue_0405"] = L.queue().map((q) => [q.no, q.owner, q.open, q.days, q.disputed]);
  // Write-off of INV-1007's 270,000: Johnny prepares, cannot approve his own; Ana approves.
  const wo = L.prepareWriteOff("INV-1007", "johnny").id!;
  out["wo_own"] = L.approveWriteOff(wo, "johnny").why;
  out["wo"] = L.approveWriteOff(wo, "ana").ok;
  // 6 April: a plan for INV-1008's 100,000 in 3 monthly parts from 10 April: 33,334, 33,333, 33,333 (the extra cent first).
  clock.day = "2027-04-06"; L.plan("INV-1008", 3, "2027-04-10");
  // 12 April: the first part is 2 days late: a friendly reminder for that part. 15 April: 33,334 in cash; next part due 10 May.
  clock.day = "2027-04-12"; out["tick_0412"] = L.tick(); out["ageing_0412"] = L.ageing("EUR");
  clock.day = "2027-04-15"; L.receive({ customer: con, currency: "EUR", amount: 33_334, way: "cash", ref: "Cash 0415", invoices: ["INV-1008"] }, "johnny");
  out["ageing_0415"] = L.ageing("EUR");
  clock.day = "2027-05-09"; out["tick_0509"] = L.tick();
  // 10 May: Contoso's contract (LynkFiles contract 1) bills its monthly fee of 50,000 EUR cents (no tax) -> INV-1010.
  clock.day = "2027-05-10";
  out["contract"] = L.issue(L.draft({ customer: con, lines: [{ text: "Support, May", qty: 1000, unit: 50_000, tax_bp: 0 }], source: "contract", ref: "Contract 1", rate: EUR }, "johnny").id!, "johnny").id;
  return { L, fab, con, out };
}

test("INV-01: every kind of invoice, receipts, credit, refunds, reminders, write-off, plan and statements, on LynkInv alone", () => {
  const { L, fab, con, out } = run(null);
  assert.equal(L.linked, false);
  assert.equal(out["one_off"], "INV-1001");
  assert.equal(out["big_wait"], "awaiting_approval"); assert.equal(out["big_own"], "iv_why_own"); assert.equal(out["big"], "INV-1002");
  assert.deepEqual(out["sub1"], ["INV-1003"]); assert.deepEqual(out["sub1_again"], []);
  assert.equal(out["upgrade"], "INV-1004"); assert.equal(L.inv("INV-1004")!.total, 17_032);
  assert.equal(out["usage"], "INV-1005"); assert.equal(L.inv("INV-1005")!.total, 127_600); assert.equal(out["usage_again"], "iv_why_twice");
  assert.deepEqual(out["sub2"], ["INV-1006"]); assert.equal(L.inv("INV-1006")!.total, 88_000);
  assert.equal(out["stage1"], "INV-1007"); assert.equal(out["stage1_again"], "iv_why_twice"); assert.equal(out["deposit"], "INV-1008");
  assert.equal(L.inv("INV-1001")!.total, 396_000); assert.equal(L.inv("INV-1002")!.total, 1_320_000); assert.equal(L.inv("INV-1003")!.total, 55_000);
  assert.deepEqual(L.inv("INV-1007")!.base, { net: 324_000, tax: 0, total: 324_000 });          // 300,000 x 108 / 100
  // Receipts: nothing moved before the bank's confirmation (396,000 + 1,320,000 + 55,000 + 17,032 + 127,600 + 88,000 = 2,003,632 owed).
  assert.equal(out["owed_before_confirm"], 2_003_632);
  assert.equal(out["owed_after_bank"], 1_503_632);                                               // 2,003,632 - 500,000
  assert.equal(L.inv("INV-1001")!.state, "paid"); assert.equal(L.receipts[0]!.alloc[1]!.amount, 104_000);
  assert.equal(out["credit_after_cash"], 496_368);
  assert.equal(out["refund_too_much"], "iv_why_more_than_credit"); assert.equal(out["credit_waiting"], 496_368); assert.equal(out["credit_after_refund"], 296_368);
  assert.deepEqual(out["sub3"], ["INV-1009"]); assert.equal(L.inv("INV-1009")!.state, "paid"); assert.equal(out["credit_after_sub3"], 208_368);
  assert.equal(out["cn"], "CN-1001"); assert.equal(out["cn_too_much"], "of_credit_too_much"); assert.equal(L.inv("INV-1007")!.credited, 30_000); assert.equal(L.inv("INV-1007")!.writtenOff, 270_000);   // 300,000 - 30,000 credited = 270,000, later written off
  // Reminders: 3 Mar two "before"; 7 Mar two overdue, two friendly; 20 Mar one firm; 5 Apr one final; 12 Apr the first part; 9 May the next part before it is due.
  assert.deepEqual(out["tick_0303"], { overdue: 0, reminders: 2 }); assert.deepEqual(out["tick_0307"], { overdue: 2, reminders: 2 });
  assert.deepEqual(out["tick_0320"], { overdue: 0, reminders: 1 }); assert.deepEqual(out["tick_0405"], { overdue: 0, reminders: 1 });
  assert.deepEqual(out["tick_0412"], { overdue: 0, reminders: 1 }); assert.deepEqual(out["tick_0509"], { overdue: 0, reminders: 1 });
  assert.deepEqual(L.inv("INV-1007")!.reminders, ["before", "friendly", "firm"]);
  assert.deepEqual(L.inv("INV-1008")!.reminders, ["before", "friendly", "final", "friendly@2027-04-10", "before@2027-05-10"]);
  assert.deepEqual(out["ageing_0405"], { current: 0, d1_30: 370_000, d31_60: 0, d61_90: 0, over_90: 0 });
  // LynkAssist reads every open invoice, due or not, and the paid ones with their day: the open ones add up to what each customer owes.
  const read = out["rian_0405"] as { no: string; customer: string; currency: string; open: number; paid: string | null; due: string; owes: number }[], sums = new Map<string, number>(); for (const x of read) sums.set(`${x.customer} ${x.currency}`, (sums.get(`${x.customer} ${x.currency}`) ?? 0) + x.open);
  for (const x of read) { assert.equal(sums.get(`${x.customer} ${x.currency}`), x.owes, x.no); assert.equal(x.open === 0, x.paid !== null, x.no); }
  assert.deepEqual(read.map((x) => [x.no, x.open, x.paid]), [["INV-1001", 0, "2027-02-10"], ...[2, 3, 4, 5, 6].map((n) => [`INV-100${n}`, 0, "2027-02-12"]), ["INV-1007", 270_000, null], ["INV-1008", 100_000, null], ["INV-1009", 0, ""]]);   // INV-1009 was paid from the credit
  assert.deepEqual(out["queue_0405"], [["INV-1007", "ana", 270_000, 30, true], ["INV-1008", "ana", 100_000, 30, false]]);
  assert.equal(out["wo_own"], "iv_why_own"); assert.equal(out["wo"], true); assert.equal(L.inv("INV-1007")!.state, "written_off");
  assert.deepEqual(L.inv("INV-1008")!.plan, [{ date: "2027-04-10", amount: 33_334 }, { date: "2027-05-10", amount: 33_333 }, { date: "2027-06-10", amount: 33_333 }]);
  assert.deepEqual(out["ageing_0412"], { current: 0, d1_30: 100_000, d31_60: 0, d61_90: 0, over_90: 0 });   // the part due 10 April is 2 days late
  assert.deepEqual(out["ageing_0415"], { current: 66_666, d1_30: 0, d31_60: 0, d61_90: 0, over_90: 0 });   // 100,000 - 33,334, next part due 10 May
  // Statements. Contoso (EUR): +300,000, +100,000, -30,000 (credit note), -270,000 (write-off), -33,334 (cash) = 66,666.
  const sc = L.statement(con, "EUR", "2027-02-01", "2027-05-09");
  assert.deepEqual(sc.rows.map((r) => [r.day, r.what, r.amount, r.balance]), [["2027-02-04", "invoice", 300_000, 300_000], ["2027-02-04", "invoice", 100_000, 400_000],
    ["2027-03-05", "credit_note", -30_000, 370_000], ["2027-04-05", "write_off", -270_000, 100_000], ["2027-04-15", "receipt", -33_334, 66_666]]);
  // Fabrikam (USD): invoices 396,000 + 1,320,000 + 55,000 + 17,032 + 127,600 + 88,000 + 88,000 = 2,091,632; paid 2,500,000; refunded
  // 200,000: 2,091,632 - 2,500,000 + 200,000 = -208,368, the credit balance.
  assert.equal(L.statement(fab, "USD", "2027-01-01", "2027-03-31").closing, -208_368);
  // Communication history with Contoso, in order.
  assert.deepEqual(L.comms.filter((x) => x.customer === con).map((x) => x.kind), ["issued", "issued", "reminder_before", "reminder_before", "credit_note", "reminder_friendly", "reminder_friendly",
    "promise", "reminder_firm", "reminder_final", "plan", "reminder_friendly", "receipt", "reminder_before", "issued"]);
  assert.equal(out["contract"], "INV-1010"); assert.equal(L.inv("INV-1010")!.source, "contract");
  assert.deepEqual([...new Set(L.invoices.filter((i) => i.kind === "invoice").map((i) => i.source))].sort(), ["contract", "deposit", "milestone", "one_off", "subscription", "usage"]);
  // Numbers: INV-1001 to INV-1010 and CN-1001, no gap.
  assert.deepEqual(L.numbers("INV"), Array.from({ length: 10 }, (_, i) => `INV-${1001 + i}`)); assert.deepEqual(L.numbers("CN"), ["CN-1001"]);
  // The LynkCRM door: frozen copies.
  const copy = L.statusFor(con); assert.ok(Object.isFrozen(copy) && Object.isFrozen(copy[0])); assert.equal(copy.length, 3);
});

test("INV-01: the same run once linked to LynkAcc gives the same invoices, and the books agree to the cent", () => {
  const alone = run(null), books = new LiveBooks(PEOPLE as never), linked = run(books);
  const shape = (L: LiveInvoices) => L.invoices.map((i) => [i.no, i.kind, i.currency, i.total, i.paid, i.credited, i.writtenOff, i.state, i.base, i.reminders]);
  assert.deepEqual(shape(linked.L), shape(alone.L));
  assert.deepEqual(linked.out, alone.out);
  // Fabrikam owes nothing in LynkAcc and holds 208,368 of credit (2510); Contoso (EUR at 108/100): INV-1008's base 108,000 less the
  // cash 33,334 x 108 / 100 = 36,000.72 -> 36,001: 71,999 owed; INV-1007 is gone (32,400 credited + 291,600 written off = 324,000).
  assert.equal(books.owedBy("Fabrikam Inc. · USD"), 0);
  assert.equal(books.creditOf("Fabrikam Inc. · USD"), 208_368);
  // ... plus INV-1010's 50,000 x 108 / 100 = 54,000: 125,999.
  assert.equal(books.owedBy("Contoso SA · EUR"), 125_999);
  assert.equal(linked.L.owedBase(linked.con, "EUR"), 125_999);
  // Bad debts hold the write-off (6800), and each invoice number posted once.
  assert.equal(books.balance("6800"), 291_600);
  assert.equal(books.entries.filter((e) => e.kind === "sales_invoice").length, 10);
  assert.equal(books.entries.filter((e) => e.kind === "credit_note").length, 1);
  assert.equal(books.entries.filter((e) => e.kind === "refund").length, 1);
});
