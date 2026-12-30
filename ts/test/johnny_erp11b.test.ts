/** Johnny's task ERP-11B (catalog/requirements.v1.json): "Cash forecast from the reconciled banks". On 2 December 2026, at
 *  Microsoft, Johnny works for the invented sample company Contoso US (US dollars) with the six bank accounts of ERP-11 reconciled
 *  for November: the cash position by account and currency, a 13-week cash forecast from open invoices, bills, payroll and recurring
 *  journals, and two liquidity scenarios. Passes when every forecast figure traces to a bank line, an open item or a recurring
 *  journal and scenarios never change the books. Proves BNK-006.
 *
 *  TST-001: every expected figure is a constant worked out by hand (the working is beside it), never computed by the code under test.
 *  Weeks run from Wednesday 2 December: week 1 is 2 to 8 December, week 2 9 to 15, week 3 16 to 22, week 4 23 to 29, week 5 30
 *  December to 5 January, week 7 13 to 19 January, week 9 27 January to 2 February, week 10 3 to 9 February, week 13 24 February to
 *  2 March. Money is whole minor units of each account's own currency. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { cfMoneyNow, LiveCash, cfPayrollFrom, cfHash } from "../src/cashlive.js";
import { readStatement } from "../src/statements.js";
import { statementRows } from "../src/accview.js";
import { fileHash } from "../src/glbank.js";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay, SandboxPayrollEngine } from "../src/paylive.js";

const PEOPLE = [{ id: "johnny", role: "accountant" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "lee", role: "staff" }];
const CURRENCIES = ["USD", "EUR", "GBP", "JPY"];
const DAY = "2026-12-02";

function approveLast(b: LiveBooks, who = "ana"): string { const p = b.pending[b.pending.length - 1]!; const r = b.approvePending(p.id, who); assert.ok(r.ok, String(r.why)); return r.id!; }
function fx(b: LiveBooks, date: string, lines: [string, number, number][], currency: string, num: number, den: number, ref: string): string {
  const d = b.draftJournal({ date, lines, ref, by: "johnny", currency, rate: { num, den, source: "central_bank", date } });
  assert.ok(d.ok, String(d.why)); assert.ok(b.submitDraft(d.id!, "johnny").ok); return approveLast(b);
}
/** Imports one statement line, matches it to its journal and reconciles November; returns nothing, asserts every step. */
function reconcile(b: LiveBooks, code: string, journal: string, csvLine: string, decimals: number, closing: number): void {
  assert.ok(b.useBank(code).ok);
  const text = `Date,Amount,Reference,Description\n${csvLine}\n`, read = readStatement(text), rows = statementRows(read.header, read.rows, decimals, DAY);
  const r = b.importStatement({ name: `${code}-nov.csv`, format: read.format, hash: fileHash(new TextEncoder().encode(text)), rows, by: "johnny" });
  assert.ok(r.ok, String(r.why));
  const line = b.bank.filter(b.onBank).at(-1)!;
  assert.ok(b.confirmMatch(line.id, journal).ok);
  const rec = b.prepareRec({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing, by: "johnny" });
  assert.ok(rec.ok, String(rec.why)); assert.ok(b.approveRec(rec.id!, "ana").ok);
}

/** The ERP-11 world for 2 December: six reconciled accounts, open invoices and bills, recurring journals. */
function world(): { b: LiveBooks; cash: LiveCash; codes: string[]; tplRent: string; tplPay: string; tplLease: string } {
  const b = new LiveBooks(PEOPLE);
  b.now = () => "2026-12-02 09:00";
  assert.ok(b.gl.setEntity({ id: "CON-US", name: "Contoso US (sample)", kind: "legal_entity", jurisdiction: "US", currency: "USD", fiscal_start: "01-01", time_zone: "America/Los_Angeles" }, "omar").ok);
  const add = (name: string, currency: string) => { const r = b.addBankAccount({ name, bank: "Sample Bank", currency, by: "omar", currencies: CURRENCIES }); assert.ok(r.ok, String(r.why)); return r.id!; };
  const codes = ["1020", add("Payroll", "USD"), add("Euro operating", "EUR"), add("Euro collections", "EUR"), add("Sterling", "GBP"), add("Yen", "JPY")];

  // Customers' invoices on credit and suppliers' bills, all in dollars.
  const sale = (customer: string, date: string, net: number, ref: string, due: string) => assert.ok(b.sale({ date, net, taxBp: 0, way: "credit", ref, by: "lee", customer, due }).ok);
  sale("Northwind (sample)", "2026-11-10", 300_000, "NW-1", "2026-11-30");   // overdue: week 1
  sale("Litware (sample)", "2026-11-20", 500_000, "LW-1", "2026-12-20");     // week 3
  sale("Adatum (sample)", "2026-11-25", 200_000, "AD-1", "2027-01-05");      // week 5, 50,000 of it disputed
  sale("Tailspin (sample)", "2026-11-26", 100_000, "TS-1", "2027-03-10");    // beyond week 13
  assert.ok(b.dispute({ customer: "Adatum (sample)", invoice: "AD-1", amount: 50_000, reason: "Short delivery", note: "", by: "johnny" }).ok);
  const bill = (supplier: string, date: string, due: string, net: number, number: string) => { const r = b.enterBill({ date, due, supplier, account: "6000", net, taxBp: 0, by: "johnny", number }); assert.ok(r.ok, String(r.why)); assert.ok(b.approveBill(r.id!, "ana").ok); };
  bill("Fabrikam (sample)", "2026-11-20", "2026-12-10", 400_000, "F-77");   // week 2
  bill("Contoso Supplies (sample)", "2026-11-05", "2026-11-25", 150_000, "CS-5");   // overdue: week 1

  // November in the six accounts, each reconciled by Johnny and approved by Ana.
  const cap = b.ownerIn({ date: "2026-11-02", amount: 10_000_000, way: "bank", by: "omar" }).id!;
  reconcile(b, "1020", cap, "2026-11-02,100000.00,CAP-1,Owner capital", 2, 10_000_000);
  reconcile(b, codes[1]!, fx(b, "2026-11-03", [[codes[1]!, 2_000_000, 0], ["3000", 0, 2_000_000]], "USD", 1, 1, "FUND-11"), "2026-11-03,20000.00,FUND-11,Funding", 2, 2_000_000);
  reconcile(b, codes[2]!, fx(b, "2026-11-05", [[codes[2]!, 1_500_000, 0], ["4000", 0, 1_500_000]], "EUR", 108, 100, "INV-EU-9"), "2026-11-05,15000.00,INV-EU-9,Northwind Europe", 2, 1_500_000);
  reconcile(b, codes[3]!, fx(b, "2026-11-14", [[codes[3]!, 500_000, 0], ["4000", 0, 500_000]], "EUR", 108, 100, "COLL-A"), "2026-11-14,5000.00,COLL-A,Collections", 2, 500_000);
  reconcile(b, codes[4]!, fx(b, "2026-11-12", [[codes[4]!, 800_000, 0], ["4000", 0, 800_000]], "GBP", 127, 100, "UK-INV-2"), "2026-11-12,8000.00,UK-INV-2,Contoso UK", 2, 800_000);
  reconcile(b, codes[5]!, fx(b, "2026-11-15", [[codes[5]!, 1_500_000, 0], ["4000", 0, 1_500_000]], "JPY", 67, 10_000, "JP-INV-4"), "2026-11-15,1500000,JP-INV-4,Tanaka Trading", 0, 1_500_000);
  // Interest of 250.00 the bank paid on 1 December, not yet in the books.
  assert.ok(b.useBank("1020").ok); assert.ok(b.addBankLine({ date: "2026-12-01", amount: 25_000, ref: "INT-DEC" }).ok);

  // Recurring journals: rent of 2,000.00 on the 1st from January, salaries of 12,500.00 on the 28th from the payroll account,
  // and a euro lease that the template keeps in dollars.
  const tpl = (name: string, lines: [string, number, number][]) => { const r = b.ctl.saveTemplate(name, lines, "johnny"); assert.ok(r.ok, String(r.why)); return r.id!; };
  const tplRent = tpl("Rent", [["6000", 200_000, 0], ["1020", 0, 200_000]]);
  const tplPay = tpl("Salaries", [["6300", 1_250_000, 0], [codes[1]!, 0, 1_250_000]]);
  const tplLease = tpl("Euro office lease", [["6000", 300_000, 0], [codes[2]!, 0, 300_000]]);
  for (const [template, day, from] of [[tplRent, 1, "2027-01-01"], [tplPay, 28, "2026-12-01"], [tplLease, 15, "2026-12-01"]] as const) assert.ok(b.ctl.addRecurrence({ template, every: "month", day, from, owner: "johnny" }).ok);
  return { b, cash: new LiveCash(b, PEOPLE, () => "2026-12-02T09:00:00Z"), codes, tplRent, tplPay, tplLease };
}

test("ERP-11B (standalone): the cash position by account and currency, a 13-week forecast where every figure traces to its source", () => {
  const { b, cash, codes, tplRent, tplPay, tplLease } = world();
  // Only an owner, manager or accountant reads; every look is logged, refusals included.
  assert.equal(cash.view("lee"), false); assert.equal(cash.view("johnny"), true);
  assert.deepEqual(cash.log.map((l) => [l.who, l.ok]), [["lee", false], ["johnny", true]]);

  // What LynkAssist reads: the same balances account by account, and what customers owe, which is the customers account to the cent.
  assert.deepEqual(cfMoneyNow(cash.books, DAY).map((a) => [a.code, a.currency, a.amount]), cash.position(DAY).map((a) => [a.code, a.currency, a.balance]));
  assert.ok(cash.books.openInvoices().length > 0); assert.equal(cash.books.openInvoices().reduce((s, x) => s + x.left, 0), cash.books.balance("1100"));

  // 1. The position: each account in its own currency, its last approved reconciliation, what the bank has that the books do not.
  const pos = cash.position(DAY);
  assert.deepEqual(pos.map((a) => [a.code, a.currency, a.balance, a.baseValue, a.rec?.closing, a.stale]), [
    ["1020", "USD", 10_000_000, 10_000_000, 10_000_000, false],
    [codes[1], "USD", 2_000_000, 2_000_000, 2_000_000, false],
    [codes[2], "EUR", 1_500_000, 1_620_000, 1_500_000, false],     // 15,000.00 euros x 1.08 = 16,200.00 dollars
    [codes[3], "EUR", 500_000, 540_000, 500_000, false],           // 5,000.00 x 1.08 = 5,400.00
    [codes[4], "GBP", 800_000, 1_016_000, 800_000, false],         // 8,000.00 x 1.27 = 10,160.00
    [codes[5], "JPY", 1_500_000, 1_005_000, 1_500_000, false],     // 1,500,000 yen x 0.0067 = 10,050.00 dollars
  ]);
  assert.deepEqual(pos[0]!.notInBooks.map((l) => [l.date, l.amount, l.ref]), [["2026-12-01", 25_000, "INT-DEC"]]);
  assert.equal(cash.position("2026-12-10")[0]!.stale, true, "ten days after the last reconciliation is more than the register's seven");

  // 2. The forecast. Dollars open on 10,000,000 + 2,000,000 = 12,000,000.
  const f = cash.forecast(DAY)!;
  const usd = f.currencies.find((c) => c.currency === "USD")!;
  assert.equal(usd.opening, 12_000_000);
  //    week 1: interest 25,000 + Northwind's overdue 300,000 in, Contoso Supplies' overdue 150,000 out: 12,175,000
  //    week 2: Fabrikam 400,000 out: 11,775,000; week 3: Litware 500,000 in: 12,275,000; week 4: salaries 1,250,000 out: 11,025,000
  //    week 5: Adatum 200,000 - 50,000 disputed = 150,000 in, rent 200,000 out: 10,975,000; weeks 6 to 8 unchanged
  //    week 9: salaries 1,250,000 + rent 200,000 out: 9,525,000; weeks 10 to 12 unchanged; week 13 the same 1,450,000 out: 8,075,000
  assert.deepEqual(usd.weeks.map((w) => w.closing), [12_175_000, 11_775_000, 12_275_000, 11_025_000, 10_975_000, 10_975_000, 10_975_000, 10_975_000, 9_525_000, 9_525_000, 9_525_000, 9_525_000, 8_075_000]);
  assert.deepEqual([usd.weeks[0]!.inflow, usd.weeks[0]!.outflow, usd.weeks[0]!.from, usd.weeks[0]!.to, usd.weeks[12]!.from, usd.weeks[12]!.to], [325_000, 150_000, "2026-12-02", "2026-12-08", "2027-02-24", "2027-03-02"]);
  assert.deepEqual([usd.lowest, usd.later], [8_075_000, 100_000], "Tailspin's 100,000 falls due after week 13 and is shown apart");
  assert.deepEqual(f.held.map((h) => [h.party, h.amount]), [["Adatum (sample)", 50_000]], "a disputed amount is held out and listed");
  //    Other currencies: euros 1,500,000 + 500,000 = 2,000,000; pounds 800,000; yen 1,500,000; nothing moves them yet.
  assert.deepEqual(f.currencies.map((c) => [c.currency, c.opening, c.weeks[12]!.closing]), [["USD", 12_000_000, 8_075_000], ["EUR", 2_000_000, 2_000_000], ["GBP", 800_000, 800_000], ["JPY", 1_500_000, 1_500_000]]);
  //    The euro lease is kept in dollars by its template, so it is listed (15 Dec, 15 Jan, 15 Feb), never converted by guess.
  assert.deepEqual(f.unpriced.map((u) => [u.day, u.amount, u.account]), [["2026-12-15", -300_000, codes[2]], ["2027-01-15", -300_000, codes[2]], ["2027-02-15", -300_000, codes[2]]]);
  assert.ok(f.unpriced.every((u) => u.ref.startsWith(`${tplLease}@`)));

  // 3. Every figure traces to a bank line, an open item, a recurring journal (or a typed manual line).
  const bankIds = new Set(b.bank.map((l) => l.id)), customerItems = b.openItems("customers", DAY).items, supplierItems = b.openItems("suppliers", DAY).items;
  const items = new Set([...customerItems, ...supplierItems].map((i) => i.item));
  for (const l of f.lines) {
    if (l.trace.type === "bank_line") assert.ok(bankIds.has(l.trace.ref), l.label);
    else if (l.trace.type === "open_item") assert.ok(items.has(l.trace.ref), l.label);
    else if (l.trace.type === "journal_template") assert.ok([tplRent, tplPay].includes(l.trace.ref.split("@")[0]!), l.label);
    else assert.fail(`untraced line ${l.label}`);
  }
  assert.deepEqual(f.lines.filter((l) => l.kind === "payroll").map((l) => [l.day, l.week, l.amount]), [["2026-12-28", 4, -1_250_000], ["2027-01-28", 9, -1_250_000], ["2027-02-28", 13, -1_250_000]]);
  assert.deepEqual(f.lines.filter((l) => l.overdue).map((l) => [l.label.startsWith("Northwind") || l.label.startsWith("Contoso Supplies"), l.week, l.day, l.amount]), [[true, 1, DAY, 300_000], [true, 1, DAY, -150_000]], "overdue items fall in week 1");
  // The total of the week's lines is the week's movement, so nothing is added that has no line.
  for (const w of usd.weeks) assert.equal(w.inflow - w.outflow, f.lines.filter((l) => l.currency === "USD" && l.week === w.week).reduce((t, l) => t + l.amount, 0));

  // 4. A manual line: typed with a reason by an owner, manager or accountant; never by staff.
  assert.equal(cash.addManual({ currency: "EUR", week: 3, amount: 400_000, reason: "Grant instalment" }, "lee").why, "cf_why_role");
  assert.equal(cash.addManual({ currency: "EUR", week: 14, amount: 400_000, reason: "Grant instalment" }, "johnny").why, "cf_why_week");
  assert.equal(cash.addManual({ currency: "EUR", week: 3, amount: 400_000, reason: " " }, "johnny").why, "cf_why_reason");
  assert.ok(cash.addManual({ currency: "EUR", week: 3, amount: 400_000, reason: "Grant instalment from the EU programme" }, "johnny").ok);
  const eur = cash.forecast(DAY)!.currencies.find((c) => c.currency === "EUR")!;
  assert.deepEqual(eur.weeks.map((w) => w.closing).slice(0, 4), [2_000_000, 2_000_000, 2_400_000, 2_400_000], "2,000,000 + 400,000 from week 3");
  assert.equal(eur.lowest, 2_000_000);

  // 5. The minimum: set only by the owner or a manager; weeks below it are marked with the shortfall.
  assert.equal(cash.setMinimum("USD", 10_000_000, "johnny").why, "cf_why_role");
  assert.ok(cash.setMinimum("USD", 10_000_000, "ana").ok);
  const m = cash.forecast(DAY)!.currencies.find((c) => c.currency === "USD")!;
  assert.deepEqual(m.below, [9, 10, 11, 12, 13]);
  assert.deepEqual([m.weeks[8]!.shortfall, m.weeks[12]!.shortfall, m.weeks[7]!.shortfall], [475_000, 1_925_000, null], "10,000,000 - 9,525,000 and 10,000,000 - 8,075,000");
});

test("ERP-11B: two liquidity scenarios change only their own copy; snapshots keep their fingerprint and measure accuracy", () => {
  const { b, cash } = world();
  assert.ok(cash.setMinimum("USD", 10_000_000, "omar").ok);
  const before = JSON.stringify([b.entries, b.pending, b.drafts, b.tb("9999-12-31")]);

  // Scenario 1, slow customers: every receipt 30 days later and only 80% of it.
  //   Northwind 2 Dec -> 1 Jan (week 5) 240,000; Litware 20 Dec -> 19 Jan (week 7) 400,000; Adatum 5 Jan -> 4 Feb (week 10) 120,000;
  //   Tailspin beyond week 13 (80,000). The interest already in the bank is not a receipt and stays.
  //   Weeks: 12,000,000 + 25,000 - 150,000 = 11,875,000; -400,000 = 11,475,000; 11,475,000; -1,250,000 = 10,225,000;
  //   +240,000 - 200,000 = 10,265,000; 10,265,000; +400,000 = 10,665,000; 10,665,000; -1,450,000 = 9,215,000; +120,000 = 9,335,000;
  //   9,335,000; 9,335,000; -1,450,000 = 7,885,000.
  assert.equal(cash.addScenario({ name: "Slow customers", receipts_delay_days: 30, receipts_bp: 8000 }, "lee").why, "cf_why_role");
  assert.equal(cash.addScenario({ name: "Slow customers", receipts_delay_days: 181 }, "johnny").why, "cf_why_delay");
  const s1 = cash.addScenario({ name: "Slow customers", receipts_delay_days: 30, receipts_bp: 8000 }, "johnny");
  assert.ok(s1.ok);
  assert.equal(cash.addScenario({ name: "Slow customers" }, "johnny").why, "cf_why_name", "one name per scenario");
  const f1 = cash.forecast(DAY, s1.id)!.currencies.find((c) => c.currency === "USD")!;
  assert.deepEqual(f1.weeks.map((w) => w.closing), [11_875_000, 11_475_000, 11_475_000, 10_225_000, 10_265_000, 10_265_000, 10_665_000, 10_665_000, 9_215_000, 9_335_000, 9_335_000, 9_335_000, 7_885_000]);
  assert.deepEqual([f1.lowest, f1.later, f1.below], [7_885_000, 80_000, [9, 10, 11, 12, 13]]);

  // Scenario 2, a supplier squeeze: a new supplier demands a deposit of 10,000.00 in week 2. Every week from 2 is 1,000,000 lower
  // than the base: week 4 10,025,000; week 5 9,975,000 (below 10,000,000 from here); week 13 7,075,000.
  assert.equal(cash.addScenario({ name: "Supplier squeeze", extra: [{ currency: "USD", week: 2, amount: -1_000_000, reason: "" }] }, "johnny").why, "cf_why_extra");
  const s2 = cash.addScenario({ name: "Supplier squeeze", extra: [{ currency: "USD", week: 2, amount: -1_000_000, reason: "Deposit demanded by a new supplier" }] }, "ana");
  assert.ok(s2.ok);
  const f2 = cash.forecast(DAY, s2.id)!.currencies.find((c) => c.currency === "USD")!;
  assert.deepEqual([f2.weeks[0]!.closing, f2.weeks[3]!.closing, f2.weeks[4]!.closing, f2.weeks[12]!.closing, f2.lowest], [12_175_000, 10_025_000, 9_975_000, 7_075_000, 7_075_000]);
  assert.deepEqual(f2.below, [5, 6, 7, 8, 9, 10, 11, 12, 13]);

  // Scenarios never change the books, and the base forecast is unchanged by them.
  assert.equal(JSON.stringify([b.entries, b.pending, b.drafts, b.tb("9999-12-31")]), before);
  assert.equal(cash.forecast(DAY)!.currencies[0]!.weeks[12]!.closing, 8_075_000);

  // A snapshot keeps its lines and fingerprint and never changes.
  assert.equal(cash.keep(DAY, "lee").why, "cf_why_role");
  const k = cash.keep(DAY, "johnny"); assert.ok(k.ok);
  const snap = cash.snapshots.find((s) => s.id === k.id)!;
  assert.equal(snap.hash, cfHash(cash.forecast(DAY)!));
  assert.match(snap.hash, /^[0-9a-f]{64}$/);
  assert.ok(Object.isFrozen(snap.forecast.lines[0]));
  // The week that follows: the owner puts in 5,000.00 on 3 December; nothing else moves a bank account.
  assert.ok(b.ownerIn({ date: "2026-12-03", amount: 500_000, way: "bank", by: "omar" }).ok);
  //    Week 1 forecast for dollars: 325,000 - 150,000 = 175,000; actual 500,000; difference 325,000. Week 2 has not ended on 9 Dec.
  const acc = cash.accuracy(k.id!, "2026-12-09");
  assert.deepEqual(acc.map((a) => [a.currency, a.week, a.forecast, a.actual, a.difference]), [["USD", 1, 175_000, 500_000, 325_000], ["EUR", 1, 0, 0, 0], ["GBP", 1, 0, 0, 0], ["JPY", 1, 0, 0, 0]]);
  assert.notEqual(cfHash(cash.forecast("2026-12-09")!), snap.hash, "a later forecast is a new fingerprint; the kept one stays as it was");
});

test("ERP-11B (joined with LynkHR): payroll comes from the runs not yet paid instead of the recurring salary journal", () => {
  const { cash, tplPay } = world();
  const clock = { day: "2026-11-20" };
  const w = new LiveWorkforce(() => clock.day);
  w.users = [{ id: "omar", role: "owner" }, { id: "johnny", role: "hr" }];
  w.addUnit({ id: "CON", name: "Contoso US (sample)", kind: "company", parent: null }, "omar");
  w.addPosition({ id: "ENG-1", title: "Engineer", unit: "CON", reportsTo: null, budget: 12_000_000, currency: "USD" }, "omar");
  const hired = w.hire({ ref: "E-1", name: "Ava (sample)", kind: "permanent", day: "2026-12-01", position: "ENG-1", country: "US", reason: "" }, "johnny");
  assert.ok(hired.ok, String(hired.why));
  const pay = new LivePay(w); pay.engine = new SandboxPayrollEngine();
  assert.ok(pay.setPay({ person: hired.id!, from: "2026-12-01", yearly: 12_000_000, currency: "USD" }, "johnny").ok);
  clock.day = DAY;
  const run = pay.calculate("2026-12", "johnny"); assert.ok(run.ok, String(run.why));
  // December: 12,000,000 / 12 = 1,000,000 gross; sandbox tax 10% 100,000, employee social 5% 50,000, employer 8% 80,000;
  // net 1,000,000 - 100,000 - 50,000 = 850,000 on 31 December (week 5); tax and both social parts 100,000 + 50,000 + 80,000 =
  // 230,000 on 15 January (week 7). The run is only calculated, so both are marked estimates.
  cash.payroll = cfPayrollFrom(pay, "USD");
  const f = cash.forecast(DAY)!;
  const payroll = f.lines.filter((l) => l.kind === "payroll");
  assert.deepEqual(payroll.map((l) => [l.day, l.week, l.amount, l.trace.type, l.trace.ref, l.estimate]), [["2026-12-31", 5, -850_000, "payroll_run", run.id, true], ["2027-01-15", 7, -230_000, "payroll_run", run.id, true]]);
  assert.ok(!f.lines.some((l) => l.trace.ref.startsWith(`${tplPay}@`)), "the recurring salary journal is not counted twice");
  // Week 5: 12,175,000 - 400,000 + 500,000 = 12,275,000 after week 3; week 4 has no salary now: 12,275,000;
  // week 5 +150,000 - 200,000 - 850,000 = 11,375,000; week 7 - 230,000 = 11,145,000; week 9 rent - 200,000 = 10,945,000; week 13 10,745,000.
  const usd = f.currencies[0]!;
  assert.deepEqual([usd.weeks[3]!.closing, usd.weeks[4]!.closing, usd.weeks[6]!.closing, usd.weeks[8]!.closing, usd.weeks[12]!.closing], [12_275_000, 11_375_000, 11_145_000, 10_945_000, 10_745_000]);
});
