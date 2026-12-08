/** Johnny's task ERP-03 (catalog/requirements.v1.json): "Order to cash". Johnny runs order to cash at Microsoft with invented
 *  sample customers and figures: a quote, a sales order with discounts, a credit hold, stock held with a backorder, deliveries,
 *  invoices, a part payment, a return with a credit note, and the expected credit loss. Passes when there is one trail from quote
 *  to ledger and the customer list agrees with the receivables account. Proves SD-001 to SD-004 (SD-004's portal is partial),
 *  AR-001, AR-003, AR-005, AR-006, TAX-001 and TAX-002. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
import { TaxBook } from "../src/taxlive.js";
import { LiveSales, combinedBp, approvalsFor } from "../src/saleslive.js";
import { mulDiv } from "../src/books.js";

const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];

function setUp() {
  const clock = { day: "2026-12-01" };
  const books = new LiveBooks(PEOPLE as never), stock = new LiveStock(), tax = new TaxBook();
  const sales = new LiveSales(PEOPLE, books, stock, tax, () => clock.day);
  sales.seller = { country: "US", business: true };
  assert.ok(tax.setCode({ code: "STD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1800 }, { from: "2026-12-15", rate_bp: 2000 }], compound: false, account: "2100", box: "1" }).ok);
  assert.ok(tax.setCode({ code: "ZERO", kind: "zero", rates: [], compound: false, account: "2100", box: "2" }).ok);
  assert.ok(tax.setCode({ code: "RC", kind: "reverse_charge", rates: [], compound: false, account: "2100", box: "3" }).ok);
  assert.ok(tax.setCode({ code: "EX", kind: "exempt", rates: [], compound: false, account: "2100", box: "4" }).ok);
  stock.addItem("SURF-15", "Laptop 15"); stock.addItem("DOCK-1", "Docking station"); stock.addItem("SUPPORT", "Support plan");
  stock.receive({ sku: "SURF-15", wh: "SEA", qty: 100_000, unitCost: 90_000, ref: "GRN-1", day: clock.day });
  books.stockIn({ date: clock.day, ref: "GRN-1", amount: 9_000_000, way: "bank", by: "johnny" });
  stock.receive({ sku: "DOCK-1", wh: "SEA", qty: 10_000, unitCost: 12_000, ref: "GRN-2", day: clock.day });
  books.stockIn({ date: clock.day, ref: "GRN-2", amount: 120_000, way: "bank", by: "johnny" });
  sales.setPrice({ sku: "SURF-15", price: 120_000, taxCode: "STD", goods: true, wh: "SEA" });
  sales.setPrice({ sku: "DOCK-1", price: 18_000, taxCode: "STD", goods: true, wh: "SEA" });
  sales.setPrice({ sku: "SUPPORT", price: 50_000, taxCode: "STD", goods: false, wh: "SEA" });
  sales.setProfile({ name: "Northwind Global", limit: 5_000_000, terms: 30, shipTo: "Northwind Seattle", billTo: "Northwind Global", payer: "Northwind Global", country: "US" });
  return { clock, books, stock, tax, sales };
}

test("ERP-03: one trail from quote to ledger, and the customer list agrees with the books", () => {
  const { clock, books, stock, sales } = setUp();

  // 1. Quote with a 5% line discount and a 3% order discount: 7.85% in all, under the 10% that needs nobody's approval.
  const q = sales.quote({ customer: "Northwind Global", lines: [{ sku: "SURF-15", qty: 50_000, discBp: 500 }, { sku: "DOCK-1", qty: 15_000 }], orderDiscBp: 300, by: "johnny" });
  assert.ok(q.ok);
  assert.equal(combinedBp(500, 300), 785); assert.equal(approvalsFor(785), 0);
  assert.ok(sales.submit(q.id!).ok); assert.equal(sales.q(q.id!)!.state, "issued");
  assert.ok(sales.respond(q.id!, "accepted").ok);

  // 2. The order: over the 50,000.00 limit, so it goes on credit hold; stock is held with 5 docks on backorder.
  const so = sales.convert(q.id!, "johnny"); assert.ok(so.ok);
  assert.deepEqual(sales.convert(q.id!, "johnny"), { ok: false, why: "so_why_twice" }, "one accepted quote makes one order");
  const o = sales.so(so.id!)!;
  assert.equal(o.state, "credit_hold"); assert.deepEqual(o.holdWhy, ["limit"]);
  assert.equal(stock.held("SURF-15", "SEA"), 50_000); assert.equal(sales.backorders(o), 5_000);
  assert.equal(sales.deliver(o.no, "johnny").why, "so_why_on_hold", "nothing leaves while on hold");
  assert.equal(sales.releaseHold(o.no, "ana", "known customer").why, "so_why_role");
  assert.equal(sales.releaseHold(o.no, "johnny", "known customer").why, "so_why_own");
  assert.ok(sales.releaseHold(o.no, "owner", "Board approved a higher limit until 31 December").ok);

  // 3. Delivery of what is held: cost leaves stock at the average cost and posts once.
  const dn1 = sales.deliver(o.no, "johnny"); assert.ok(dn1.ok);
  assert.equal(books.balance("5000"), 50 * 90_000 + 10 * 12_000);
  assert.equal(stock.onHand("SURF-15", "SEA"), 50_000);
  assert.equal(books.stockCost({ date: clock.day, ref: dn1.id!, amount: 1, by: "johnny" }).why, "acl_why_twice", "a delivery's cost posts once");

  // 4. Invoice for what was delivered, at 18% on 1 December.
  const inv1 = sales.invoice(o.no, "johnny"); assert.ok(inv1.ok);
  const i1 = sales.inv(inv1.id!)!;
  const laptopNet = sales.lineNet({ sku: "SURF-15", qty: 50_000, price: 120_000, discBp: 500 }, 300), dockNet = sales.lineNet({ sku: "DOCK-1", qty: 10_000, price: 18_000, discBp: 0 }, 300);
  assert.equal(i1.net, laptopNet + dockNet);
  assert.equal(i1.tax, mulDiv(laptopNet, 1800, 10000) + mulDiv(dockNet, 1800, 10000));
  assert.equal(books.owedBy("Northwind Global"), i1.total);
  assert.equal(o.state, "partly_invoiced");

  // 5. The 5 docks arrive later and fill the backorder; delivered and invoiced after the rate changed to 20% on 15 December.
  clock.day = "2026-12-16";
  stock.receive({ sku: "DOCK-1", wh: "SEA", qty: 5_000, unitCost: 12_600, ref: "GRN-3", day: clock.day });
  books.stockIn({ date: clock.day, ref: "GRN-3", amount: 63_000, way: "bank", by: "johnny" });
  assert.equal(sales.backorders(o), 0);
  assert.ok(sales.deliver(o.no, "johnny").ok);
  const inv2 = sales.invoice(o.no, "johnny"); assert.ok(inv2.ok);
  const i2 = sales.inv(inv2.id!)!;
  assert.equal(i2.lines[0]!.parts[0]!.rate_bp, 2000, "the rate in force on the invoice date");
  assert.equal(o.state, "invoiced");
  assert.equal(sales.invoice(o.no, "johnny").why, "so_why_nothing_delivered", "nothing is invoiced twice");

  // 6. Part payment on the first invoice.
  assert.ok(books.received({ date: "2026-12-20", amount: 3_000_000, way: "bank", ref: "BANK-7781", by: "johnny", customer: "Northwind Global", invoices: [i1.no] }).ok);

  // 7. Two laptops come back on the first invoice: one fine, one damaged. Credit note at the invoice's prices and tax.
  const before = stock.onHand("SURF-15", "SEA"), cogsBefore = books.balance("5000");
  assert.equal(sales.returnGoods(i1.no, [{ line: 0, qty: 51_000, condition: "good", reason: "not_needed" }], "johnny").why, "so_why_more_than_invoiced");
  const cn = sales.returnGoods(i1.no, [{ line: 0, qty: 1_000, condition: "good", reason: "not_needed" }, { line: 0, qty: 1_000, condition: "damaged", reason: "damaged" }], "johnny");
  assert.ok(cn.ok, cn.why);
  const ret = sales.returns[0]!;
  assert.equal(ret.net, mulDiv(laptopNet, 2_000, 50_000));
  assert.equal(stock.onHand("SURF-15", "SEA"), before + 1_000, "only the good one goes back on the shelf");
  assert.equal(books.balance("5000"), cogsBefore - 90_000, "the good one's cost comes back; the damaged one's stays an expense");

  // 8. One trail from the quote to the ledger, every step naming the one before.
  const chain = sales.chain(q.id!).map((s) => s.kind);
  assert.deepEqual(chain, ["quote", "order", "delivery", "invoice", "delivery", "invoice", "return", "credit_note"]);
  for (const s of sales.chain(q.id!).slice(1)) assert.ok(s.from, `${s.no} names what it came from`);

  // 9. Receivables: the customer list agrees with the control account, and the balance is invoices less receipt and credit note.
  const owed = i1.total + i2.total - 3_000_000 - (ret.net + ret.tax);
  assert.equal(books.owedBy("Northwind Global"), owed);
  const c = books.controls();
  assert.ok(c.receivables_agree); assert.equal(c.receivables_control, owed);
  assert.equal(books.balance("1200"), stock.totalValue(), "stock in the books agrees with LynkStock");

  // 10. Ageing, days sales outstanding and the expected credit loss, 95 days on.
  const aged = books.aged("customers", "2027-03-01").find((r) => r.party === "Northwind Global")!;
  assert.equal(aged.total, owed);
  assert.equal(aged.buckets[0], 0, "nothing is still within terms"); assert.equal(aged.buckets[2], owed, "45 and 60 days late: the 31 to 60 day group");
  assert.ok((books.dso("2026-12-01", "2026-12-31") ?? 0) > 0);
  const loss = books.ecl("2027-03-01");
  assert.ok(loss.total > 0 && loss.gross === owed);

  // 11. A new order is held for being overdue.
  clock.day = "2027-03-01";
  const late = sales.order({ customer: "Northwind Global", lines: [{ sku: "SURF-15", qty: 1_000, price: 120_000, discBp: 0 }], by: "johnny" });
  assert.ok(sales.so(late.id!)!.holdWhy.includes("overdue"));
});

test("ERP-03: tax by date, place of supply, prices with tax, tax on tax, and return boxes", () => {
  const { sales, tax } = setUp();
  sales.setProfile({ name: "Contoso Retail GmbH", country: "DE", business: true, taxNumber: "DE123456789", terms: 14, limit: 0 });
  sales.setProfile({ name: "A person abroad", country: "FR", business: false, terms: 0, limit: 0 });
  assert.equal(tax.determine("STD", sales.seller, { country: "US", business: true }, true), "STD");
  assert.equal(tax.determine("STD", sales.seller, { country: "DE", business: true, taxNumber: "DE1" }, true), "ZERO", "goods leaving the country");
  assert.equal(tax.determine("STD", sales.seller, { country: "DE", business: true, taxNumber: "DE1" }, false), "RC", "services to a business abroad");
  assert.equal(tax.determine("STD", sales.seller, { country: "FR", business: false }, false), "STD", "services to a person abroad");
  assert.equal(tax.rateOn("STD", "2026-12-14"), 1800); assert.equal(tax.rateOn("STD", "2026-12-15"), 2000); assert.equal(tax.rateOn("STD", "2025-12-31"), null);
  // a price with tax inside: net plus tax is exactly what was paid
  const inc = tax.line(11_800, ["STD"], "2026-12-01", "inclusive");
  assert.equal(inc.net, 10_000); assert.equal(inc.parts[0]!.tax, 1_800);
  const odd = tax.line(999, ["STD"], "2026-12-01", "inclusive");
  assert.equal(odd.net + odd.parts[0]!.tax, 999);
  // tax on tax: a second code worked on the net plus the first
  assert.ok(tax.setCode({ code: "LEVY", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1000 }], compound: true, account: "2100", box: "5" }).ok);
  const comp = tax.line(10_000, ["STD", "LEVY"], "2026-12-01");
  assert.deepEqual(comp.parts.map((p) => p.tax), [1_800, 1_180]);
  // exempt and reverse charge charge nothing; reverse charge marks the buyer's duty
  const rc = tax.line(10_000, ["RC"], "2026-12-01");
  assert.equal(rc.parts[0]!.tax, 0); assert.equal(rc.parts[0]!.buyer_accounts, true);
  assert.equal(tax.line(10_000, ["EX"], "2026-12-01").parts[0]!.tax, 0);
  // a support plan sold to a business abroad is invoiced with no tax and the reverse charge
  const so = sales.order({ customer: "Contoso Retail GmbH", lines: [{ sku: "SUPPORT", qty: 1_000, price: 50_000, discBp: 0 }], by: "johnny" });
  assert.ok(so.ok);
  // services are not stock: nothing is held, and the plan is delivered when it is performed, with no stock cost (fixed in 3b)
  const svc = sales.deliver(so.id!, "johnny"); assert.ok(svc.ok);
  assert.equal(sales.so(so.id!)!.state, "delivered");
  assert.equal(sales.deliver(so.id!, "johnny").why, "so_why_nothing_held", "performed once");
  // return boxes add each document's lines by box
  const lines = [{ day: "2026-12-01", parts: inc.parts, sign: 1 as const }, { day: "2026-12-02", parts: rc.parts, sign: 1 as const }];
  const boxes = tax.boxes(lines, "2026-12-01", "2026-12-31");
  assert.deepEqual(boxes["1"], { net: 10_000, tax: 1_800 }); assert.deepEqual(boxes["3"], { net: 10_000, tax: 0 });
  assert.equal(tax.setCode({ code: "BAD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1800 }], compound: false, account: "", box: "" }).why, "tx_why_mapping");
});

test("ERP-03: discounts above 10% need different approvers who are not the asker", () => {
  const { sales } = setUp();
  const q = sales.quote({ customer: "Northwind Global", lines: [{ sku: "SURF-15", qty: 10_000, discBp: 2800 }], by: "ana" });
  assert.equal(approvalsFor(2800), 2);
  assert.ok(sales.submit(q.id!).ok); assert.equal(sales.q(q.id!)!.state, "in_review");
  assert.equal(sales.issue(q.id!).why, "so_why_not_approved", "approval cannot be skipped");
  assert.equal(sales.approve(q.id!, "ana").why, "so_why_own");
  assert.ok(sales.approve(q.id!, "johnny").ok);
  assert.equal(sales.approve(q.id!, "johnny").why, "so_why_twice");
  assert.equal(sales.q(q.id!)!.state, "in_review");
  assert.ok(sales.approve(q.id!, "owner").ok);
  assert.equal(sales.q(q.id!)!.state, "approved");
  assert.ok(sales.issue(q.id!).ok);
  const v2 = sales.revise(q.id!, { lines: [{ sku: "SURF-15", qty: 10_000, price: 120_000, discBp: 1500 }] }, "ana");
  assert.ok(v2.ok); assert.equal(sales.q(q.id!)!.state, "revised", "the old version is kept");
  assert.equal(sales.q(v2.id!)!.version, 2); assert.equal(sales.q(v2.id!)!.prev, q.id);
  assert.equal(sales.needs(sales.q(v2.id!)!), 1, "approval starts again for the new version");
});
