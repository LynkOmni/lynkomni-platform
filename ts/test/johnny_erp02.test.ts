/** Johnny's task ERP-02 (catalog/requirements.v1.json): "Procure to pay", at Microsoft with invented sample suppliers and figures.
 *  Requisition with a budget check, purchase order, partial receipts and a return, a service entry, a bill with a price variance (held)
 *  and its corrected bill, a duplicate in another spelling (refused) and a likely duplicate (held), a supplier's credit note, money
 *  paid in advance, retention, a supplier bank change that waits for a second person, payment runs with a pain.001 file through the
 *  payment partner, remittance advices, repeating bills, cash needs and supplier ageing. Passes when the variance is held, the
 *  duplicate stopped, the bank change needs a second person and what is owed to suppliers agrees with the books. Every expected figure
 *  is worked out by hand beside it (TST-001). Proves PRC-004, AP-001 to AP-007 and MDM-002. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
import { LiveSuppliers, ibanOk } from "../src/suplive.js";
import { LiveProcure } from "../src/p2plive.js";
import { LiveAP, SandboxBankRail, apMajorText, normNo } from "../src/aplive.js";

const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];
const ME = { name: "Microsoft Sample Ltd", iban: "GB33 BUKB 2020 1555 5555 55", currency: "USD" };

test("ERP-02: procure to pay, from request to a confirmed payment, and what is owed agrees with the books", () => {
  const clock = { day: "2026-12-01" };
  const books = new LiveBooks(PEOPLE as never), stock = new LiveStock(), sups = new LiveSuppliers(PEOPLE, books, () => clock.day);
  const proc = new LiveProcure(PEOPLE, books, stock, sups, () => clock.day), ap = new LiveAP(PEOPLE, books, sups, () => clock.day);
  books.toleranceBp = 200;   // the owner allows a 2% price difference on a bill
  stock.addItem("DOCK-1", "Docking station");
  assert.ok(books.reps.setBudget("2026", "1200", 1_000_000).ok);   // stock bought this year: 10,000.00
  assert.ok(books.reps.setBudget("2026", "6000", 200_000).ok);     // services this year: 2,000.00

  // 1. Suppliers are checked and approved by someone other than the person who added them (AP-001).
  assert.equal(ibanOk("GB82 WEST 1234 5698 7654 32"), true); assert.equal(ibanOk("GB82 WEST 1234 5698 7654 33"), false, "one wrong digit fails mod 97");
  assert.equal(sups.add({ name: "Contoso Hardware", legal_name: "Contoso Hardware Ltd", tax_id: "GB123456789", country: "GB", currency: "USD", terms: 30, bank: { iban: "GB82 WEST 1234 5698 7654 33", holder: "Contoso Hardware Ltd" } }, "ana").why, "sp_why_iban");
  const c = sups.add({ name: "Contoso Hardware", legal_name: "Contoso Hardware Ltd", tax_id: "GB123456789", country: "GB", currency: "USD", terms: 30, bank: { iban: "GB82 WEST 1234 5698 7654 32", holder: "Contoso Hardware Ltd" } }, "ana");
  const f = sups.add({ name: "Fabrikam Services", legal_name: "Fabrikam Services Inc", tax_id: "US987654321", country: "US", currency: "USD", terms: 15, bank: { account: "000123456789", bankCode: "021000021", holder: "Fabrikam Services Inc" } }, "ana");
  const l = sups.add({ name: "Litware Estates", legal_name: "Litware Estates LLC", tax_id: "US555000111", country: "US", currency: "USD", terms: 0, bank: { account: "9988776655", bankCode: "026009593", holder: "Litware Estates LLC" } }, "ana");
  assert.ok(sups.add({ name: "Northwind Parts", legal_name: "Northwind Parts Ltd", tax_id: "GB111222333", country: "GB", currency: "USD", terms: 30, bank: null }, "ana").ok);
  assert.equal(sups.approve(c.id!, "ana").why, "so_why_own");
  for (const s of [c, f, l]) assert.ok(sups.approve(s.id!, "johnny").ok);
  assert.deepEqual(sups.flags("Contoso Hardware"), ["new_supplier"]);
  assert.equal(sups.mayOrder("Northwind Parts"), "sp_why_not_approved", "nothing is ordered from a supplier not yet approved");

  // 2. A request (PRC-004): 40 docks at 120.00 = 4,800.00 on stock (1200) and installation at 2,500.00 on services (6000); total
  //    7,300.00, so one approval by an owner. Services: budget 2,000.00, nothing spent, 2,500.00 asked: 500.00 over, so it cannot be
  //    approved until an owner allows it with a reason.
  const pr = proc.request({ supplier: "Contoso Hardware", lines: [{ sku: "DOCK-1", text: "Docking station", account: "1200", qty: 40_000, price: 12_000, wh: "SEA" }, { text: "Installation", kind: "service", account: "6000", qty: 1_000, price: 250_000 }] }, "ana");
  assert.ok(pr.ok); assert.ok(proc.submit(pr.id!).ok);
  assert.equal(proc.total(proc.req(pr.id!)!), 730_000);
  assert.deepEqual(proc.budget(pr.id!).map((b) => [b.account, b.budget, b.asked, b.left, b.over]), [["1200", 1_000_000, 480_000, 520_000, false], ["6000", 200_000, 250_000, -50_000, true]]);
  assert.equal(proc.approve(pr.id!, "johnny").why, "pr_why_role", "7,300.00 needs an owner");
  assert.equal(proc.approve(pr.id!, "owner").why, "pr_why_over_budget", "nothing bypasses the budget");
  assert.equal(proc.allowOver(pr.id!, "johnny", "Install is urgent").why, "pr_why_role");
  assert.ok(proc.allowOver(pr.id!, "owner", "Installation moved from next year's budget"));
  assert.ok(proc.approve(pr.id!, "owner").ok);
  const bad = proc.request({ supplier: "Northwind Parts", lines: [{ sku: "DOCK-1", text: "Docking station", account: "1200", qty: 1_000, price: 12_000 }] }, "ana");
  proc.submit(bad.id!); proc.approve(bad.id!, "johnny");
  assert.equal(proc.order(bad.id!, "ana").why, "sp_why_not_approved");

  // 3. One order, once; goods in parts; more than ordered refused; two damaged docks sent back; the installation accepted.
  //    Owed until the bill (2010): 25 x 120.00 + 15 x 120.00 - 2 x 120.00 + 2,500.00 = 3,000.00 + 1,800.00 - 240.00 + 2,500.00 = 7,060.00.
  const po = proc.order(pr.id!, "ana"); assert.equal(po.id, "PO-1001");
  assert.equal(proc.order(pr.id!, "ana").why, "acl_why_twice", "an ordered request makes no second order");
  assert.ok(proc.confirm("PO-1001").ok);
  assert.equal(proc.receive("PO-1001", [{ line: 0, qty: 25_000 }], "ana").id, "GRN-1001");
  assert.equal(proc.receive("PO-1001", [{ line: 0, qty: 16_000 }], "ana").why, "pr_why_more_than_ordered", "15 are left to come");
  assert.equal(proc.receive("PO-1001", [{ line: 0, qty: 15_000 }], "ana").id, "GRN-1002");
  assert.equal(proc.sendBack("PO-1001", 0, 2_000, "Damaged in transit", "ana").id, "RTS-1001");
  assert.equal(proc.receive("PO-1001", [{ line: 1, qty: 1_000 }], "ana").id, "SES-1001");
  assert.equal(books.balance("2010"), 706_000);
  assert.equal(stock.onHand("DOCK-1", "SEA"), 38_000); assert.equal(stock.totalValue(), 456_000); assert.equal(books.balance("1200"), 456_000);
  assert.deepEqual(proc.trail(pr.id!).map((x) => x.kind), ["request", "order", "received", "received", "sent_back", "received"]);

  // 4. The bill INV-7781 on 10 December: 38 docks at 123.00 (2.5% over the order's 120.00, more than the 2% allowed) and the
  //    installation at 2,500.00; 10% tax. Only the installation matches: 2,500.00 + 250.00 tax = 2,750.00 is approved; the docks
  //    (4,674.00) are held for the price. 10% retention on the approved part: 275.00 held back in 2020, so 2,475.00 is owed now.
  clock.day = "2026-12-10";
  const b1 = ap.enterBill({ supplier: "Contoso Hardware", number: "INV-7781", date: "2026-12-10", account: "6000", taxBp: 1000, retentionBp: 1000,
    lines: [{ item: "DOCK-1", po: "PO-1001", qty: 38_000, price: 12_300, account: "1200" }, { item: "L2", po: "PO-1001", qty: 1_000, price: 250_000, account: "6000" }] }, "ana");
  assert.ok(b1.ok);
  assert.equal(ap.enterBill({ supplier: "Contoso Hardware", number: "inv 07781", date: "2026-12-11", account: "6000", net: 1, taxBp: 0 }, "ana").why, "ap_why_duplicate", "the same number in another spelling");
  assert.equal(normNo("inv 07781"), normNo("INV-7781"));
  assert.equal(ap.approveBill(b1.id!, "ana").why, "acl_why_own");
  assert.ok(ap.approveBill(b1.id!, "johnny").ok);
  const B1 = ap.bill(b1.id!)!;
  assert.deepEqual([B1.state, B1.approved, B1.hold?.reason, B1.hold?.amount], ["part_approved", 250_000, "price_over", 467_400]);
  assert.equal(books.balance("2020"), 27_500); assert.equal(ap.payable(B1), 247_500);
  // the supplier agrees the order's price: the held docks part is voided and a corrected bill comes for them
  assert.ok(books.holdBill(b1.id!, "void", "price_over", "Corrected bill INV-7781A at the order's price", "owner").ok);

  // 5. INV-7781A on 12 December: 38 docks at 120.00 = 4,560.00 + 456.00 tax = 5,016.00, matched in full; what was owed until the
  //    bill (2010) is cleared to nothing. A likely duplicate (INV-7790, same supplier, same 2,750.00 within 7 days) is held.
  clock.day = "2026-12-12";
  const b2 = ap.enterBill({ supplier: "Contoso Hardware", number: "INV-7781A", date: "2026-12-12", account: "1200", taxBp: 1000, lines: [{ item: "DOCK-1", po: "PO-1001", qty: 38_000, price: 12_000, account: "1200" }] }, "ana");
  assert.ok(b2.ok); assert.ok(ap.approveBill(b2.id!, "johnny").ok);
  assert.equal(ap.payable(ap.bill(b2.id!)!), 501_600); assert.equal(books.balance("2010"), 0);
  const b3 = ap.enterBill({ supplier: "Contoso Hardware", number: "INV-7790", date: "2026-12-14", account: "6000", net: 250_000, taxBp: 1000 }, "ana");
  assert.equal(b3.held, true); assert.equal(ap.bill(b3.id!)!.hold?.reason, "duplicate");

  // 6. Contoso's credit note CN-55 for an early-delivery discount on INV-7781A: 50.00 + 5.00 tax = 55.00, approved by someone else.
  const cn = ap.note({ kind: "credit", supplier: "Contoso Hardware", number: "CN-55", bill: "INV-7781A", account: "4200", net: 5_000, taxBp: 1000, date: "2026-12-12" }, "ana");
  assert.equal(ap.approveNote(cn.id!, "ana").why, "acl_why_own"); assert.ok(ap.approveNote(cn.id!, "johnny").ok);
  assert.equal(ap.payable(ap.bill(b2.id!)!), 496_100);

  // 7. 1,000.00 paid to Fabrikam in advance (run PAY-1001, confirmed by the partner), then used by its bill FAB-1 of 1,500.00:
  //    500.00 is left to pay.
  clock.day = "2026-12-05";
  const pp = ap.prepay({ supplier: "Fabrikam Services", amount: 100_000, ref: "Advance for December support" }, "ana");
  assert.ok(ap.approvePrepay(pp.id!, "johnny").ok);
  const r1 = ap.propose("2026-12-05", "johnny"); assert.ok(r1.ok);
  assert.ok(ap.approveRun(r1.id!, "owner").ok); assert.ok(ap.send(r1.id!, ME).ok);
  assert.ok(ap.answer(r1.id!, ap.run(r1.id!)!.items[0]!.e2e, "confirmed").ok);
  assert.equal(books.prepaidTo("Fabrikam Services"), 100_000); assert.equal(books.balance("1320"), 100_000);
  clock.day = "2026-12-12";
  const fab = ap.enterBill({ supplier: "Fabrikam Services", number: "FAB-1", date: "2026-12-12", account: "6000", net: 150_000, taxBp: 0 }, "ana");
  assert.ok(ap.approveBill(fab.id!, "johnny").ok); assert.ok(ap.usePrepay(fab.id!, "johnny").ok);
  assert.equal(ap.payable(ap.bill(fab.id!)!), 50_000); assert.equal(books.prepaidTo("Fabrikam Services"), 0);

  // 8. A bank change for Contoso waits for a second person (MDM-002); nothing is paid to Contoso meanwhile.
  clock.day = "2026-12-20";
  const ch = sups.change("Contoso Hardware", "bank", { iban: "DE89 3704 0044 0532 0130 00", holder: "Contoso Hardware Ltd" }, "ana");
  assert.ok(ch.ok); assert.equal(sups.mayPay("Contoso Hardware"), "sp_why_bank_waiting");
  const r2 = ap.propose("2027-01-15", "ana"); assert.ok(r2.ok);
  const R2 = ap.run(r2.id!)!;
  assert.deepEqual(R2.items.map((x) => [x.supplier, x.amount]), [["Fabrikam Services", 50_000]]);
  assert.deepEqual(R2.left.filter((x) => x.supplier === "Contoso Hardware").map((x) => [x.bill, x.why]), [["INV-7781", "sp_why_bank_waiting"], ["INV-7781A", "sp_why_bank_waiting"], ["INV-7790", "acl_hold_duplicate"]]);
  // a run up to 500.00 is approved by a manager (LynkAcc's approval steps), never by the person who prepared it
  assert.equal(ap.approveRun(r2.id!, "ana").why, "acl_why_own"); assert.equal(ap.approveRun(r2.id!, "owner").why, "acl_why_role");
  assert.ok(ap.approveRun(r2.id!, "johnny").ok); assert.ok(ap.send(r2.id!, ME).ok);
  assert.ok(ap.answer(r2.id!, R2.items[0]!.e2e, "failed", "Account closed").ok);
  assert.equal(R2.state, "failed"); assert.equal(ap.payable(ap.bill(fab.id!)!), 50_000, "a failed payment pays nothing");
  assert.equal(sups.decide(ch.id!, true, "ana").why, "so_why_own");
  assert.ok(sups.decide(ch.id!, true, "johnny").ok);
  assert.deepEqual(sups.flags("Contoso Hardware"), ["bank_changed_recently", "new_supplier"]);

  // 9. Run PAY-1003 on 21 December: Contoso 2,475.00 + 4,961.00 = 7,436.00 and Fabrikam 500.00, total 7,936.00, one payment each.
  //    The pain.001 file carries both with the new IBAN; both are confirmed; Contoso's remittance names both bills.
  clock.day = "2026-12-21";
  const r3 = ap.propose("2027-01-15", "johnny"); assert.ok(r3.ok);
  const R3 = ap.run(r3.id!)!;
  assert.deepEqual(R3.items.map((x) => [x.supplier, x.amount, x.bills]), [["Contoso Hardware", 743_600, ["INV-7781", "INV-7781A"]], ["Fabrikam Services", 50_000, ["FAB-1"]]]);
  assert.equal(R3.total, 793_600);
  assert.ok(ap.approveRun(r3.id!, "owner").ok); assert.ok(ap.send(r3.id!, ME).ok);
  assert.ok(R3.file.includes("<NbOfTxs>2</NbOfTxs><CtrlSum>7936.00</CtrlSum>"));
  assert.ok(R3.file.includes("<IBAN>DE89370400440532013000</IBAN>") && R3.file.includes(">7436.00<") && R3.file.includes(">500.00<"));
  assert.equal(apMajorText(793_600, "USD"), "7936.00"); assert.equal(apMajorText(5, "JPY"), "5");
  for (const x of R3.items) assert.ok(ap.answer(r3.id!, x.e2e, "confirmed").ok);
  assert.ok(ap.answer(r3.id!, R3.items[0]!.e2e, "confirmed").ok, "the same answer again changes nothing");
  assert.equal(R3.state, "confirmed");
  assert.deepEqual(ap.remittances.filter((x) => x.run === r3.id).map((x) => [x.supplier, x.amount, x.bills]), [["Contoso Hardware", 743_600, ["INV-7781", "INV-7781A"]], ["Fabrikam Services", 50_000, ["FAB-1"]]]);
  assert.equal((ap.rail as SandboxBankRail).files.length, 3, "every file went through the payment partner");

  // 10. The installation is accepted: the 275.00 retention is released by someone other than the person who held it back.
  clock.day = "2026-12-28";
  assert.equal(ap.releaseRetention(b1.id!, "johnny").why, "acl_why_own");
  assert.ok(ap.releaseRetention(b1.id!, "owner").ok);
  assert.equal(books.balance("2020"), 0); assert.equal(books.owedTo("Contoso Hardware"), 27_500);

  // 11. Rent from Litware repeats monthly from 1 December at 3,000.00: up to 15 February three bills are made, each once.
  assert.ok(ap.repeat({ supplier: "Litware Estates", account: "6000", net: 300_000, taxBp: 0, every: "month", start: "2026-12-01", prefix: "RENT" }, "ana").ok);
  assert.equal(ap.runRepeats("2027-02-15").length, 3); assert.equal(ap.runRepeats("2027-02-15").length, 0);

  // 12. What is owed agrees with the books (AP-007): 275.00 to Contoso, nothing to Fabrikam or Litware.
  const ctl = books.controls();
  assert.ok(ctl.payables_agree); assert.deepEqual([ctl.payables_list, ctl.payables_control], [27_500, 27_500]);
  // cash needs on 28 December: 275.00 due now; held 2,750.00 (INV-7790); waiting for approval 3 x 3,000.00 = 9,000.00
  const cash = ap.cashNeeds("2026-12-28");
  assert.deepEqual([cash.weeks[0], cash.held, cash.waiting, cash.later], [27_500, 275_000, 900_000, 0]);
  assert.deepEqual(ap.heldBills().map((h) => [h.bill.number, h.why]), [["INV-7790", "duplicate"]]);
  // LynkAssist's own reading of the same bills: what is open is the suppliers account to the cent, and what waits or is held is only counted.
  const read = books.openBills(), free = read.filter((x) => !x.held);
  assert.deepEqual(free.map((x) => [x.supplier, x.left]), [["Contoso Hardware", 27_500]]); assert.equal(read.filter((x) => x.held).reduce((s, x) => s + x.left, 0), 1_175_000);   // 2,750.00 held and 9,000.00 waiting
  // supplier ageing on 31 January 2027: the 275.00 was due on 28 December, 34 days late: the 31 to 60 day group
  const aged = books.aged("suppliers", "2027-01-31").find((r) => r.party === "Contoso Hardware")!;
  assert.deepEqual([aged.total, aged.buckets[2]], [27_500, 27_500]);
});
