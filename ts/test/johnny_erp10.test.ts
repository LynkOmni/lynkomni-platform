/** Johnny's task ERP-10 (catalog/requirements.v1.json): "Group consolidation", with Microsoft as the parent and invented subsidiaries,
 *  rates and figures. A USD parent with EUR (80%), INR (100%) and JPY (60%) companies; a royalty, goods, a service and a loan between
 *  them; translation, eliminations, goodwill and the non-controlling interest; and one trial balance that does not balance. Passes when
 *  the unbalanced one is held and never forced, and the statements match the working written beside each figure (TST-001). Proves
 *  GRP-001, GRP-002 and GRP-003. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGroup } from "../src/grouplive.js";
import { BOOKS } from "../src/books.generated.js";
import { CHART } from "../src/books.generated.js";
import { consolidateGroup } from "../src/books.js";
import type { Account, BooksRegister } from "../src/books.js";

const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "accountant" }, { id: "raj", role: "staff" }];
const ACCOUNTS = CHART as Record<string, Account>, END = "2027-12-31", START = "2027-01-01";
/** Debits above zero, credits below, in whole units with cents where given; `d` is the number of minor units in one. */
const lines = (m: Record<string, number>, d = 100): [string, number, number][] => Object.entries(m).map(([a, v]) => { const x = Math.round(v * d); return [a, x > 0 ? x : 0, x < 0 ? -x : 0]; });
const usd = (v: number): number => Math.round(v * 100);

function group(): LiveGroup {
  const g = new LiveGroup(PEOPLE, ACCOUNTS, { code: "MSFT", name: "Microsoft", ccy: "USD" }, () => "2028-01-10");
  for (const [code, name, ccy, bp] of [["CONTOSO", "Contoso GmbH", "EUR", 8_000], ["FABRIKAM", "Fabrikam India", "INR", 10_000], ["NORTHWIND", "Northwind Japan", "JPY", 6_000]] as const) {
    assert.ok(g.addCompany({ code, name, ccy }, "ana").ok);
    const h = g.hold({ company: code, owner: "MSFT", bp, control: true, from: START }, "ana"); assert.ok(h.ok, h.why); assert.ok(g.approveHolding(h.id!, "johnny").ok);
  }
  return g;
}
const RATES = [["EUR", "110/100", "115/100", "120/100"], ["INR", "125/10000", "122/10000", "120/10000"], ["JPY", "70/10000", "69/10000", "68/10000"]] as const;
function setRates(g: LiveGroup, skip = ""): void {
  for (const [ccy, ...r] of RATES) (["day", "average", "closing"] as const).forEach((kind, i) => {
    if (`${ccy} ${kind}` === skip) return; const [num, den] = r[i]!.split("/").map(Number) as [number, number];
    assert.ok(g.setRate({ ccy, kind, day: kind === "day" ? START : END, num, den, source: "Central bank" }, "ana").ok);
  });
}
// The four trial balances. Parent: assets 5,857,000 = owed 400,000 + equity 5,000,000 + profit 457,000.
const MSFT = { "1020": 2_500_000, "1200": 300_000, "1500": 1_000_000, "1550": 1_880_000, "1600": 177_000, "2000": -400_000, "3000": -3_000_000, "3100": -2_000_000, "4000": -1_800_000, "4060": -82_000, "4510": -5_000, "5000": 900_000, "5050": 115_000, "6000": 415_000 };
// Contoso, EUR: the royalty of $72,000 cost 72,000 / 1.15 = 62,608.70 and is owed at 72,000 / 1.20 = 60,000.00, a gain of 2,608.70. Profit 140,000.
const CONTOSO = { "1020": 400_000, "1100": 200_000, "1200": 150_000, "1500": 500_000, "2000": -250_000, "2700": -60_000, "3000": -500_000, "3100": -300_000, "4000": -800_000, "4060": -100_000, "4400": -2_608.7, "5000": 600_000, "5050": 62_608.7, "6000": 100_000 };
// Fabrikam, INR: the $100,000 loan is 100,000 / 0.0120 = 8,333,333.33; interest of $5,000 cost 5,000 / 0.0122 = 409,836.07. Profit 4,256,830.60.
const FABRIKAM = { "1020": 10_590_163.93, "1100": 5_000_000, "1200": 10_000_000, "1500": 30_000_000, "2000": -3_000_000, "2700": -8_333_333.33, "3000": -40_000_000, "4000": -30_000_000, "5000": 20_000_000, "6000": 5_000_000, "6600": 409_836.07, "6700": 333_333.33 };
// Northwind, JPY (no decimals): the $10,000 service cost 10,000 / 0.0069 = 1,449,275. Profit 12,000,000.
const NORTHWIND = { "1020": 40_000_000, "1200": 30_000_000, "1500": 70_000_000, "2000": -28_000_000, "3000": -60_000_000, "3100": -40_000_000, "4000": -80_000_000, "5000": 50_000_000, "5050": 1_449_275, "6000": 16_550_725 };
function sendAll(g: LiveGroup, asOf = END): void {
  for (const [company, m, d] of [["MSFT", MSFT, 100], ["CONTOSO", CONTOSO, 100], ["FABRIKAM", FABRIKAM, 100], ["NORTHWIND", NORTHWIND, 1]] as const) { const r = g.send({ company, asOf, from: START, lines: lines(m, d) }, "ana"); assert.ok(r.ok, `${company} ${r.why} ${r.value}`); assert.ok(g.approvePack(r.id!, "johnny").ok); }
}
function takeovers(g: LiveGroup): void {
  assert.ok(g.takeover({ company: "CONTOSO", cost: usd(960_000), equity: { "3000": usd(500_000), "3100": usd(300_000) }, fva: usd(50_000) }, "ana").ok);
  assert.ok(g.takeover({ company: "FABRIKAM", cost: usd(500_000), equity: { "3000": usd(40_000_000) } }, "ana").ok);
  assert.ok(g.takeover({ company: "NORTHWIND", cost: usd(420_000), equity: { "3000": 60_000_000, "3100": 40_000_000 }, nciMethod: "fair_value", nciFair: 42_000_000 }, "ana").ok);
}
function between(g: LiveGroup): void {
  const both = (kind: "royalty" | "loan" | "goods", ref: string, earner: string, payer: string, ccy: string, amount: number, e: [number, number, number], p: [number, number, number]): void => {
    assert.ok(g.report({ kind, ref, earner, payer, ccy, side: "earner", amount, booked: e[0], open: e[1], openBooked: e[2] }, "ana").ok); assert.ok(g.report({ kind, ref, earner, payer, ccy, side: "payer", amount, booked: p[0], open: p[1], openBooked: p[2] }, "ana").ok); };
  both("royalty", "ROY-27", "MSFT", "CONTOSO", "USD", usd(72_000), [usd(72_000), usd(72_000), usd(72_000)], [usd(62_608.7), usd(72_000), usd(60_000)]);
  both("loan", "LOAN-1", "MSFT", "FABRIKAM", "USD", usd(100_000), [0, usd(100_000), usd(100_000)], [0, usd(100_000), usd(8_333_333.33)]);
  both("goods", "INV-88", "CONTOSO", "MSFT", "EUR", usd(100_000), [usd(100_000), 0, 0], [usd(115_000), 0, 0]);
}

test("ERP-10: a USD parent with EUR, INR and JPY companies; the unbalanced trial balance is held and the statements match the working", () => {
  const g = group();
  // 1. Structure: staff cannot, nobody approves their own row, a circle and an unexplained method are refused, control under 50% is possible.
  assert.equal(g.hold({ company: "CONTOSO", owner: "MSFT", bp: 5_000, control: true, from: "2028-01-01" }, "raj").why, "fa_why_role");
  assert.equal(g.hold({ company: "CONTOSO", owner: "MSFT", bp: 9_000, control: true, from: "2028-01-15" }, "ana").why, "fa_why_start");
  assert.equal(g.hold({ company: "CONTOSO", owner: "MSFT", bp: 9_000, control: true, from: "2028-01-01", method: "equity" }, "ana").why, "so_why_reason");
  assert.equal(g.hold({ company: "CONTOSO", owner: "CONTOSO", bp: 9_000, control: true, from: "2028-01-01" }, "ana").why, "gc_why_company");
  const later = g.hold({ company: "CONTOSO", owner: "MSFT", bp: 9_000, control: true, from: "2028-01-01" }, "johnny");
  assert.equal(g.approveHolding(later.id!, "johnny").why, "acl_why_own"); assert.ok(g.approveHolding(later.id!, "owner").ok);
  const share = (day: string): number => g.structure(day).find((s) => s.company.code === "CONTOSO")!.bp;
  assert.deepEqual([share(END), share("2028-01-01")], [8_000, 9_000], "a later purchase never changes how 2027 looked");
  assert.equal(g.structure("2026-12-31").length, 1, "before the takeover the group is the parent alone");

  // 2. Northwind's first trial balance leaves out 500,000 yen of costs: held with the exact difference, never forced.
  takeovers(g); setRates(g, "JPY average");
  const short = { ...NORTHWIND, "6000": NORTHWIND["6000"] - 500_000 };
  const bad = g.send({ company: "NORTHWIND", asOf: END, from: START, lines: lines(short, 1) }, "ana");
  assert.deepEqual([bad.ok, bad.why, bad.value], [false, "gc_why_held", -500_000]);
  assert.equal(g.approvePack(bad.id!, "owner").why, "gc_why_held");
  for (const [company, m] of [["MSFT", MSFT], ["CONTOSO", CONTOSO], ["FABRIKAM", FABRIKAM]] as const) assert.ok(g.approvePack(g.send({ company, asOf: END, from: START, lines: lines(m) }, "ana").id!, "johnny").ok);
  assert.deepEqual(g.consolidate(END, "ana"), { ok: false, why: "gc_why_held", names: ["NORTHWIND"] }); assert.equal(g.runs.length, 0);
  assert.equal(Object.values(g.pack("NORTHWIND", END)!.tb).reduce((n, v) => n + v, 0), -500_000, "nothing was added to make it balance");
  const good = g.send({ company: "NORTHWIND", asOf: END, from: START, lines: lines(NORTHWIND, 1) }, "ana"); assert.equal(g.approvePack(good.id!, "ana").why, "so_why_role"); assert.ok(g.approvePack(good.id!, "johnny").ok);
  assert.deepEqual(g.consolidate(END, "ana"), { ok: false, why: "gc_why_rates", names: [`JPY average ${END}`] }, "a missing rate is named, never guessed"); setRates(g);

  // 3. Between companies. The $5,000 interest left Fabrikam on 30 December and has not reached the parent. Northwind reported 9,000 of a 10,000 service.
  between(g);
  const interest = (evidence: string): void => { assert.ok(g.report({ kind: "interest", ref: "INT-27", earner: "MSFT", payer: "FABRIKAM", ccy: "USD", side: "earner", amount: usd(5_000), booked: usd(5_000), open: usd(5_000), openBooked: usd(5_000) }, "ana").ok);
    assert.ok(g.report({ kind: "interest", ref: "INT-27", earner: "MSFT", payer: "FABRIKAM", ccy: "USD", side: "payer", amount: usd(5_000), booked: usd(409_836.07), open: 0, openBooked: 0, transit: usd(5_000), evidence }, "ana").ok); };
  interest("");
  const service = (side: "earner" | "payer", amount: number, booked: number) => g.report({ kind: "service", ref: "SVC-9", earner: "MSFT", payer: "NORTHWIND", ccy: "USD", side, amount, booked, open: 0, openBooked: 0 }, "ana");
  const svc = service("earner", usd(10_000), usd(10_000)); assert.equal(g.stateOf(g.items.at(-1)!), "missing"); service("payer", usd(9_000), 1_304_348);
  assert.deepEqual(g.items.map((i) => [i.ref, g.stateOf(i)]), [["ROY-27", "matched"], ["LOAN-1", "matched"], ["INV-88", "matched"], ["INT-27", "transit"], ["SVC-9", "different"]]);
  assert.equal(g.dispute(g.items[0]!.id, { reason: "x", owner: "ana" }, "ana").why, "fa_why_state", "what matches cannot be disputed");
  assert.ok(g.dispute(svc.id!, { reason: "Northwind booked last year's price", owner: "ana" }, "johnny").ok); assert.equal(g.stateOf(g.items.at(-1)!), "disputed");
  assert.ok(g.setStockProfit({ seller: "CONTOSO", holder: "MSFT", stock: usd(23_000), marginBp: 2_500 }, "ana").ok);
  const first = g.run(g.consolidate(END, "ana").id!)!;
  assert.equal(first.state, "provisional"); assert.equal(g.approveRun(first.id, "owner").why, "gc_why_findings");
  assert.deepEqual(first.findings.map((f) => [f.kind, f.company, f.ref]), [["unmatched", "FABRIKAM", "INT-27"], ["unmatched", "NORTHWIND", "SVC-9"], ["between", "NORTHWIND", "5050"]]);
  interest("Bank advice 30 December"); assert.ok(service("payer", usd(10_000), 1_449_275).ok); assert.equal(g.stateOf(g.items.at(-1)!), "matched");

  // 4. The final run.
  const r = g.run(g.consolidate(END, "ana").id!)!; assert.deepEqual(r.findings, []); assert.equal(r.state, "waiting"); assert.equal(first.state, "replaced");
  //    Translation differences, each worked twice:
  //    Contoso: 940,000 x 1.20 - 800,000 x 1.10 - 140,000 x 1.15 = 1,128,000 - 880,000 - 161,000 = 87,000.
  //    Fabrikam: 531,081.97 - 40,000,000 x 0.0125 - 51,933.33 = -20,851.36.
  //    Northwind: 112,000,000 x 0.0068 - 700,000 - 12,000,000 x 0.0069 = 761,600 - 700,000 - 82,800 = -21,200.
  assert.deepEqual(r.columns.map((c) => [c.company, c.profit, c.translation]), [["MSFT", usd(457_000), 0], ["CONTOSO", usd(161_000), usd(87_000)], ["FABRIKAM", usd(51_933.33), usd(-20_851.36)], ["NORTHWIND", usd(82_800), usd(-21_200)]]);
  for (const c of r.columns) assert.ok(Math.abs(c.translation - c.proof) <= 2, `${c.company}: ${c.translation} against ${c.proof}`);
  //    Goodwill. Contoso: 960,000 + 20% of (880,000 + 55,000) = 187,000, less 935,000 = 212,000 = EUR 192,727.27, now x 1.20 = 231,272.72.
  //    Fabrikam: 500,000 - 500,000 = 0. Northwind: 420,000 + 42,000,000 x 0.0070 = 294,000, less 700,000 = 14,000 = JPY 2,000,000, now 13,600.
  assert.deepEqual(r.goodwill, [{ company: "CONTOSO", local: 19_272_727, atStart: usd(212_000), closing: usd(231_272.72) }, { company: "FABRIKAM", local: 0, atStart: 0, closing: 0 }, { company: "NORTHWIND", local: 2_000_000, atStart: usd(14_000), closing: usd(13_600) }]);
  //    Unrealised profit: 23,000 x 25% = 5,750, made by Contoso.
  //    The others. Contoso: 187,000 + 20% of (87,000 + fair value moved 5,000) = 18,400 + 20% of (161,000 - 5,750) = 31,050: 236,450.
  //    Northwind: 294,000 + 40% of (-21,200 - goodwill moved 400) = -8,640 + 40% of 82,800 = 33,120: 318,480.
  assert.deepEqual(r.minority, [{ company: "CONTOSO", bp: 2_000, start: usd(187_000), since: usd(18_400), profit: usd(31_050), closing: usd(236_450) }, { company: "NORTHWIND", bp: 4_000, start: usd(294_000), since: usd(-8_640), profit: usd(33_120), closing: usd(318_480) }]);
  //    Profit: 457,000 + 161,000 + 51,933.33 + 82,800 - 5,750 = 746,983.33; others 64,170; owners 682,813.33.
  assert.deepEqual([r.profit, r.profitMinority, r.profitOwners], [usd(746_983.33), usd(64_170), usd(682_813.33)]);
  //    Translation reserve of the owners: 87,000 - 20,851.36 - 21,200 + 5,000 + 19,272.72 - 400 = 68,821.36, less the others' 18,400 - 8,640: 59,061.36.
  assert.equal(r.translation, usd(59_061.36));
  //    Assets: parent 3,800,000 - 5,750 + 5,000 on its way; Contoso 1,560,000; Fabrikam 667,081.97; Northwind 952,000; goodwill 244,872.72 = 7,223,204.69.
  //    Owed: 400,000 + 300,000 + 36,000 + 190,400 = 926,400. Equity 6,296,804.69 = owners 5,741,874.69 + others 554,930.
  assert.deepEqual([r.assets, r.equityOwners, r.minorityTotal], [usd(7_223_204.69), usd(5_741_874.69), usd(554_930)]);
  assert.equal(r.assets - usd(926_400), r.equityOwners + r.minorityTotal); assert.equal(Object.values(r.tb).reduce((n, v) => n + v, 0), 0);
  for (const j of r.journals) assert.equal(j.lines.reduce((n, [, v]) => n + v, 0), 0, `${j.key} balances`);
  for (const a of ["1550", "1600", "2700", "4060", "5050"]) assert.equal(r.tb[a] ?? 0, 0, `${a} is gone from the group`);
  assert.deepEqual([r.tb["1050"], r.tb["1200"]], [usd(5_000), usd(300_000 - 5_750 + 180_000 + 120_000 + 204_000)]);

  // 5. Approved by someone else, then nothing it was built from can change.
  assert.equal(g.approveRun(r.id, "ana").why, "so_why_role"); assert.ok(g.approveRun(r.id, "owner").ok);
  assert.equal(g.consolidate(END, "ana").why, "gc_why_used"); assert.equal(g.send({ company: "CONTOSO", asOf: END, from: START, lines: lines(CONTOSO) }, "ana").why, "gc_why_used");
  assert.equal(g.setRate({ ccy: "EUR", kind: "closing", day: END, num: 2, den: 1, source: "Mine" }, "ana").why, "gc_why_used"); assert.match(r.fingerprint, /^[0-9a-f]{64}$/);
  // The parent's and the companies' own trial balances are exactly as they were sent.
  assert.equal(g.pack("MSFT", END)!.tb["1550"], usd(1_880_000));
});

test("ERP-10: the next year opens on the last, with unrealised profit coming back", () => {
  const g = new LiveGroup(PEOPLE, ACCOUNTS, { code: "TOP", name: "Top", ccy: "USD" }, () => "2029-01-10");
  g.addCompany({ code: "SUB", name: "Sub", ccy: "EUR" }, "ana"); g.approveHolding(g.hold({ company: "SUB", owner: "TOP", bp: 7_500, control: true, from: START }, "ana").id!, "owner");
  g.takeover({ company: "SUB", cost: usd(82_500), equity: { "3000": usd(100_000) } }, "ana");
  const rate = (kind: "day" | "average" | "closing", day: string, num: number): void => { assert.ok(g.setRate({ ccy: "EUR", kind, day, num, den: 100, source: "Central bank" }, "ana").ok); };
  rate("day", START, 110); rate("average", END, 115); rate("closing", END, 120); rate("average", "2028-12-31", 125); rate("closing", "2028-12-31", 130);
  const year = (asOf: string, top: Record<string, number>, sub: Record<string, number>): string => {
    for (const [company, m] of [["TOP", top], ["SUB", sub]] as const) { const p = g.send({ company, asOf, from: `${asOf.slice(0, 4)}-01-01`, lines: lines(m) }, "ana"); assert.ok(p.ok, p.why); g.approvePack(p.id!, "owner"); }
    const r = g.consolidate(asOf, "ana"); assert.ok(r.ok, r.why); return r.id!;
  };
  // 2027: Sub earns EUR 20,000; 1,000.00 of profit it made on goods is still in Top's stock (10,000 x 10%).
  g.setStockProfit({ seller: "SUB", holder: "TOP", stock: usd(10_000), marginBp: 1_000 }, "ana");
  const a = g.run(year(END, { "1020": 107_500, "1200": 10_000, "1550": 82_500, "3000": -200_000 }, { "1020": 120_000, "3000": -100_000, "4000": -20_000 }))!;
  // Profit 20,000 x 1.15 = 23,000 - 1,000 = 22,000; others 25% = 5,500. Others start at 25% of 110,000 = 27,500; translation 144,000 - 110,000 - 23,000 = 11,000, 25% = 2,750.
  assert.deepEqual([a.findings, a.profit, a.minority[0]], [[], usd(22_000), { company: "SUB", bp: 2_500, start: usd(27_500), since: usd(2_750), profit: usd(5_500), closing: usd(35_750) }]);
  assert.equal(g.rollYear(a.id, "ana").why, "fa_why_state", "only an approved year is carried forward"); g.approveRun(a.id, "owner"); assert.ok(g.rollYear(a.id, "ana").ok); assert.equal(g.rollYear(a.id, "ana").why, "fa_why_state");
  // 2028: Top sold the goods, so the 1,000 comes back; Sub earns EUR 10,000 and the rate moves to 1.30.
  g.setStockProfit({ seller: "SUB", holder: "TOP", stock: 0, marginBp: 0 }, "ana");
  const b = g.run(year("2028-12-31", { "1020": 117_500, "1550": 82_500, "3000": -200_000 }, { "1020": 130_000, "3000": -100_000, "3100": -20_000, "4000": -10_000 }))!;
  // Profit 10,000 x 1.25 = 12,500 + 1,000 = 13,500; others 3,375. Translation 169,000 - 110,000 - 23,000 - 12,500 = 23,500, 25% = 5,875.
  // Others: 27,500 + 25% of (23,000 - 1,000) = 5,500 + 5,875 = 11,375 since + 3,375 = 42,250 = 25% of 169,000, as it must be with nothing left in stock.
  assert.deepEqual([b.findings, b.profit, b.minority[0]], [[], usd(13_500), { company: "SUB", bp: 2_500, start: usd(27_500), since: usd(11_375), profit: usd(3_375), closing: usd(42_250) }]);
  assert.equal(b.minorityTotal, usd(169_000) / 4); assert.equal(b.assets, b.equityOwners + b.minorityTotal);
});

test("ERP-10: an associate is one line, a company under a subsidiary carries its share through, and anything unexplained keeps the run provisional", () => {
  const g = new LiveGroup(PEOPLE, ACCOUNTS, { code: "TOP", name: "Top", ccy: "USD" }, () => "2028-01-10");
  const own = (code: string, owner: string, bp: number, control: boolean): void => { g.addCompany({ code, name: code, ccy: "USD" }, "ana"); const h = g.hold({ company: code, owner, bp, control, from: START }, "ana"); assert.ok(h.ok, h.why); g.approveHolding(h.id!, "owner"); };
  own("MID", "TOP", 8_000, true); own("LOW", "MID", 5_000, true); own("SIDE", "TOP", 3_000, false);
  assert.deepEqual(g.structure(END).map((s) => [s.company.code, s.method, s.bp]), [["TOP", "full", 10_000], ["MID", "full", 8_000], ["LOW", "full", 4_000], ["SIDE", "equity", 3_000]], "80% of 50% is 40%, still controlled");
  assert.equal(g.hold({ company: "MID", owner: "LOW", bp: 1_000, control: false, from: "2028-01-01" }, "ana").why, "gc_why_circle");
  const put = (company: string, m: Record<string, number>): void => { const p = g.send({ company, asOf: END, from: START, lines: lines(m) }, "ana"); assert.ok(p.ok, p.why); g.approvePack(p.id!, "owner"); };
  put("TOP", { "1020": 890, "1550": 110, "3000": -1_000 }); put("MID", { "1020": 60, "1550": 50, "3000": -100, "4000": -10 }); put("LOW", { "1020": 130, "3000": -100, "4000": -30 }); put("SIDE", { "1020": 120, "3000": -100, "4000": -20 });
  const loose = g.run(g.consolidate(END, "ana").id!)!; assert.deepEqual([...new Set(loose.findings.map((f) => f.kind))], ["no_acquisition", "history", "investment"]); assert.equal(g.approveRun(loose.id, "owner").why, "gc_why_findings");
  g.takeover({ company: "MID", cost: usd(80), equity: { "3000": usd(100) } }, "ana"); g.takeover({ company: "LOW", cost: usd(50), equity: { "3000": usd(100) } }, "ana"); g.takeover({ company: "SIDE", cost: usd(30), equity: { "3000": usd(100) } }, "ana");
  const r = g.run(g.consolidate(END, "ana").id!)!; assert.deepEqual(r.findings, []);
  // SIDE: 30 + 30% of 20 = 36. Profit 10 + 30 + 6 = 46. Others: MID 20 + 20% of 10 = 22; LOW 50 + 60% of 30 = 68. Owners: 1,000 + 46 - 2 - 18 = 1,026.
  assert.deepEqual([r.tb["1570"], r.tb["4210"], r.profit, r.minority.map((m) => m.closing), r.equityOwners], [usd(36), usd(-6), usd(46), [usd(22), usd(68)], usd(1_026)]);
  assert.equal(r.assets, usd(890 + 60 + 130 + 36));
  // In one currency it agrees with LynkAcc's existing group page, which works a different way.
  const old = consolidateGroup(BOOKS as unknown as BooksRegister, ACCOUNTS, [{ id: "A", parent: true, tb: { "1020": 500, "1550": 900, "3000": 1_400 } }, { id: "B", own_bp: 8_000, tb: { "1020": 1_250, "3000": 1_000, "4000": 250 }, acq: { cost: 900, equity: { "3000": 1_000 } } }]);
  const h = new LiveGroup(PEOPLE, ACCOUNTS, { code: "AA", name: "A", ccy: "USD" }, () => END); h.addCompany({ code: "BB", name: "B", ccy: "USD" }, "ana"); h.approveHolding(h.hold({ company: "BB", owner: "AA", bp: 8_000, control: true, from: START }, "ana").id!, "owner"); h.takeover({ company: "BB", cost: 900, equity: { "3000": 1_000 } }, "ana");
  h.approvePack(h.send({ company: "AA", asOf: END, from: START, lines: [["1020", 500, 0], ["1550", 900, 0], ["3000", 0, 1_400]] }, "ana").id!, "owner"); h.approvePack(h.send({ company: "BB", asOf: END, from: START, lines: [["1020", 1_250, 0], ["3000", 0, 1_000], ["4000", 0, 250]] }, "ana").id!, "owner");
  const n = h.run(h.consolidate(END, "ana").id!)!; assert.deepEqual([n.goodwill[0]!.closing, n.minorityTotal, n.profitOwners, n.equityOwners], [old.goodwill, old.nci_total, old.profit_owners, old.equity_owners]);
});
