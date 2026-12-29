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
import { LiveSales, approvalsFor } from "../src/saleslive.js";
import { LiveInvoices } from "../src/invlive.js";
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];
function setUp() {
    const clock = { day: "2026-12-01" };
    const books = new LiveBooks(PEOPLE), stock = new LiveStock(), tax = new TaxBook();
    const sales = new LiveSales(PEOPLE, books, stock, tax, () => clock.day);
    sales.seller = { country: "US", business: true };
    assert.ok(tax.setCode({ code: "STD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1800 }, { from: "2026-12-15", rate_bp: 2000 }], compound: false, account: "2100", box: "1" }).ok);
    assert.ok(tax.setCode({ code: "ZERO", kind: "zero", rates: [], compound: false, account: "2100", box: "2" }).ok);
    assert.ok(tax.setCode({ code: "RC", kind: "reverse_charge", rates: [], compound: false, account: "2100", box: "3" }).ok);
    assert.ok(tax.setCode({ code: "EX", kind: "exempt", rates: [], compound: false, account: "2100", box: "4" }).ok);
    stock.addItem("SURF-15", "Laptop 15");
    stock.addItem("DOCK-1", "Docking station");
    stock.addItem("SUPPORT", "Support plan");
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
    // LynkInv's own invoice list is linked, as in the app: one numbering, and an order's invoice is chased and paid there.
    const L = new LiveInvoices(PEOPLE, () => clock.day);
    L.link(books);
    sales.numbers = L;
    sales.ledger = L;
    // 0. A promotion the owner sets: 10% off docks from 10 units in December. Only an owner or a manager may set one.
    assert.equal(sales.setPromotion({ name: "Year-end docks", sku: "DOCK-1", minQty: 10_000, offBp: 1000, from: "2026-12-01", to: "2026-12-31" }, "ana").why, "so_why_role");
    assert.equal(sales.setPromotion({ name: "Bad", sku: "DOCK-1", minQty: 0, offBp: 1000, from: "2026-12-31", to: "2026-12-01" }, "owner").why, "so_why_dates");
    assert.ok(sales.setPromotion({ name: "Year-end docks", sku: "DOCK-1", minQty: 10_000, offBp: 1000, from: "2026-12-01", to: "2026-12-31" }, "owner").ok);
    // 1. Quote: 50 laptops at 1,200.00 less 5%, 15 docks at 180.00 (the promotion: 10% off), 3% off the whole order.
    //    Deepest discount: 5% then 3% = 10000 - 9500 x 9700 / 10000 = 785 bp (7.85%), under the 10% that needs nobody's approval.
    //    The promotion was approved when it was set, so it never counts towards approvals.
    const q = sales.quote({ customer: "Northwind Global", lines: [{ sku: "SURF-15", qty: 50_000, discBp: 500 }, { sku: "DOCK-1", qty: 15_000 }], orderDiscBp: 300, by: "johnny" });
    assert.ok(q.ok);
    const Q = sales.q(q.id);
    assert.equal(sales.deepest(Q), 785);
    assert.equal(approvalsFor(785), 0);
    assert.deepEqual(Q.lines[1].promo, { id: "PR-1", name: "Year-end docks", offBp: 1000 }, "the line keeps the promotion it was given, by name");
    assert.equal(Q.lines[0].promo, undefined, "no promotion on laptops");
    // Laptops: 50 x 1,200.00 = 60,000.00; less 5% = 57,000.00; less 3% = 55,290.00.
    // Docks:   15 x 180.00 = 2,700.00; promotion 10% = 2,430.00; less 3% (72.90) = 2,357.10.
    const LAPTOPS_NET = 5_529_000, DOCKS15_NET = 235_710;
    assert.equal(sales.quoteNet(Q), LAPTOPS_NET + DOCKS15_NET);
    assert.ok(sales.submit(q.id).ok);
    assert.equal(Q.state, "issued");
    assert.ok(sales.respond(q.id, "accepted").ok);
    // 2. The order. Exposure with it: 55,290.00 + 18% (9,952.20) + 2,357.10 + 18% (424.278, rounded 424.28) = 68,023.58, over the
    //    50,000.00 limit, so it goes on credit hold. 10 docks are on hand: 10 held, 5 on backorder.
    const so = sales.convert(q.id, "johnny");
    assert.ok(so.ok);
    assert.deepEqual(sales.convert(q.id, "johnny"), { ok: false, why: "so_why_twice" }, "one accepted quote makes one order");
    const o = sales.so(so.id);
    assert.equal(sales.exposure("Northwind Global"), 6_802_358);
    assert.equal(o.state, "credit_hold");
    assert.deepEqual(o.holdWhy, ["limit"]);
    assert.equal(stock.held("SURF-15", "SEA"), 50_000);
    assert.equal(stock.held("DOCK-1", "SEA"), 10_000);
    assert.equal(sales.backorders(o), 5_000);
    assert.equal(sales.deliver(o.no, "johnny").why, "so_why_on_hold", "nothing leaves while on hold");
    assert.equal(sales.releaseHold(o.no, "ana", "known customer").why, "so_why_role");
    assert.equal(sales.releaseHold(o.no, "johnny", "known customer").why, "so_why_own");
    assert.ok(sales.releaseHold(o.no, "owner", "Board approved a higher limit until 31 December").ok);
    // 3. Delivery of what is held. Cost: 50 x 900.00 + 10 x 120.00 = 46,200.00, posted once.
    const dn1 = sales.deliver(o.no, "johnny");
    assert.ok(dn1.ok);
    assert.equal(books.balance("5000"), 4_620_000);
    assert.equal(stock.onHand("SURF-15", "SEA"), 50_000);
    assert.equal(books.stockCost({ date: clock.day, ref: dn1.id, amount: 1, by: "johnny" }).why, "acl_why_twice", "a delivery's cost posts once");
    // 4. Invoice for what was delivered, on 1 December at 18%.
    //    Laptops: 55,290.00, tax 9,952.20. Docks (10): 1,800.00 less 10% = 1,620.00 less 3% (48.60) = 1,571.40, tax 282.852 = 282.85.
    //    Net 56,861.40, tax 10,235.05, total 67,096.45; due 31 December (30 days).
    const inv1 = sales.invoice(o.no, "johnny");
    assert.ok(inv1.ok);
    const i1 = sales.inv(inv1.id);
    assert.equal(i1.no, "INV-1001", "LynkInv's numbering");
    assert.deepEqual([i1.net, i1.tax, i1.total, i1.due], [5_686_140, 1_023_505, 6_709_645, "2026-12-31"]);
    assert.equal(books.owedBy("Northwind Global"), 6_709_645);
    assert.equal(L.inv("INV-1001")?.total, 6_709_645, "the order's invoice is in LynkInv's list too");
    assert.equal(o.state, "partly_invoiced");
    // 5. 5 docks arrive on 16 December at 126.00 (630.00) and fill the backorder; delivered (cost 630.00) and invoiced after the rate
    //    changed to 20% on 15 December. The line keeps the promotion it was quoted with.
    //    Docks (5): 900.00 less 10% = 810.00 less 3% (24.30) = 785.70, tax 20% = 157.14, total 942.84; due 15 January.
    clock.day = "2026-12-16";
    stock.receive({ sku: "DOCK-1", wh: "SEA", qty: 5_000, unitCost: 12_600, ref: "GRN-3", day: clock.day });
    books.stockIn({ date: clock.day, ref: "GRN-3", amount: 63_000, way: "bank", by: "johnny" });
    assert.equal(sales.backorders(o), 0);
    assert.ok(sales.deliver(o.no, "johnny").ok);
    assert.equal(books.balance("5000"), 4_683_000);
    const inv2 = sales.invoice(o.no, "johnny");
    assert.ok(inv2.ok);
    const i2 = sales.inv(inv2.id);
    assert.equal(i2.no, "INV-1002");
    assert.equal(i2.lines[0].parts[0].rate_bp, 2000, "the rate in force on the invoice date");
    assert.deepEqual([i2.net, i2.tax, i2.total, i2.due], [78_570, 15_714, 94_284, "2027-01-15"]);
    assert.equal(o.state, "invoiced");
    assert.equal(sales.invoice(o.no, "johnny").why, "so_why_nothing_delivered", "nothing is invoiced twice");
    // 6. Two laptops come back on INV-1001, one fine and one damaged. Each line is 1/50 of the invoice line: 55,290.00 / 50 = 1,105.80,
    //    tax 9,952.20 / 50 = 199.044 = 199.04. Credit note CN-1001: net 2,211.60, tax 398.08, total 2,609.68. Only the good laptop goes
    //    back on the shelf; its cost (900.00) comes back, the damaged one's stays an expense.
    const before = stock.onHand("SURF-15", "SEA");
    assert.equal(sales.returnGoods(i1.no, [{ line: 0, qty: 51_000, condition: "good", reason: "not_needed" }], "johnny").why, "so_why_more_than_invoiced");
    const cn = sales.returnGoods(i1.no, [{ line: 0, qty: 1_000, condition: "good", reason: "not_needed" }, { line: 0, qty: 1_000, condition: "damaged", reason: "damaged" }], "johnny");
    assert.ok(cn.ok, cn.why);
    assert.equal(cn.id, "CN-1001");
    const ret = sales.returns[0];
    assert.deepEqual([ret.net, ret.tax], [221_160, 39_808]);
    assert.equal(stock.onHand("SURF-15", "SEA"), before + 1_000);
    assert.equal(books.balance("5000"), 4_593_000, "46,830.00 less the good laptop's 900.00");
    assert.equal(L.open(L.inv("INV-1001")), 6_448_677, "LynkInv sees the credit note: 67,096.45 - 2,609.68");
    // 7. Payment of 30,000.00 by bank on 20 December, named for INV-1001, taken in LynkInv. It counts only when the provider confirms.
    clock.day = "2026-12-20";
    const cust = L.customerFor("Northwind Global");
    const rc = L.receive({ customer: cust.id, currency: "USD", amount: 3_000_000, way: "bank", ref: "BANK-7781", invoices: ["INV-1001"] }, "johnny");
    assert.ok(rc.ok);
    assert.equal(books.owedBy("Northwind Global"), 6_709_645 + 94_284 - 260_968, "nothing counts before the bank confirms");
    assert.ok(L.confirmReceipt(rc.id, true, "johnny").ok);
    assert.equal(L.open(L.inv("INV-1001")), 3_448_677);
    // 7b. The customer asks to pay the rest of INV-1001 in three monthly parts from 15 January: 34,486.77 / 3 = 11,495.59 each, exactly.
    assert.ok(L.plan("INV-1001", 3, "2027-01-15").ok);
    assert.deepEqual(L.inv("INV-1001").plan.map((p) => p.amount), [1_149_559, 1_149_559, 1_149_559]);
    assert.deepEqual(L.inv("INV-1001").plan.map((p) => p.date), ["2027-01-15", "2027-02-15", "2027-03-15"]);
    // 8. One trail from the quote to the ledger, every step naming the one before.
    const chain = sales.chain(q.id).map((s) => s.kind);
    assert.deepEqual(chain, ["quote", "order", "delivery", "invoice", "delivery", "invoice", "return", "credit_note"]);
    for (const s of sales.chain(q.id).slice(1))
        assert.ok(s.from, `${s.no} names what it came from`);
    // 9. Receivables: 67,096.45 + 942.84 - 30,000.00 - 2,609.68 = 35,429.61, the same in the customer list, the control account and
    //    LynkInv. Stock: 51 laptops x 900.00 = 45,900.00 in LynkStock and in the books (91,830.00 in, 46,830.00 out, 900.00 back).
    const OWED = 3_542_961;
    assert.equal(books.owedBy("Northwind Global"), OWED);
    const c = books.controls();
    assert.ok(c.receivables_agree);
    assert.equal(c.receivables_control, OWED);
    assert.equal(L.open(L.inv("INV-1001")) + L.open(L.inv("INV-1002")), OWED, "LynkInv agrees with LynkAcc");
    assert.equal(stock.totalValue(), 4_590_000);
    assert.equal(books.balance("1200"), 4_590_000);
    // 10. Days sales outstanding for December: owed at 31 December x 31 days / December's credit sales
    //     = 35,429.61 x 31 / 68,039.29 = 16.14, so 16 days.
    assert.equal(books.dso("2026-12-01", "2026-12-31"), 16);
    // 11. The customer disputes INV-1002 in LynkInv: reminders stop and LynkAcc holds the 942.84 out of the matrix.
    assert.ok(L.dispute("INV-1002", true, "Docks arrived late", "johnny").ok);
    assert.equal(books.disputes.filter((d) => d.state === "open").length, 1);
    assert.equal(books.disputes[0].amount, 94_284);
    // 12. On 1 March 2027 both invoices are 31 to 60 days late (INV-1001 by 60 days, INV-1002 by 45).
    const aged = books.aged("customers", "2027-03-01").find((r) => r.party === "Northwind Global");
    assert.equal(aged.total, OWED);
    assert.equal(aged.buckets[0], 0);
    assert.equal(aged.buckets[2], OWED);
    // 13. Expected credit loss, 1 March 2027: the matrix rate for 31 to 60 days is 5%: 34,486.77 x 5% = 1,724.3385 = 1,724.34.
    //     A forward-looking overlay of +20% for a weaker outlook: 1,724.34 x 20% = 344.868 = 344.87. Total 2,069.21.
    assert.equal(books.setEclOverlay({ bp: 2000, reason: "Weaker retail outlook", source: "", by: "johnny" }).why, "acl_why_reason", "an overlay needs its source");
    assert.ok(books.setEclOverlay({ bp: 2000, reason: "Weaker retail outlook", source: "Central bank outlook, February 2027", by: "johnny" }).ok);
    const loss = books.ecl("2027-03-01");
    assert.deepEqual([loss.gross, loss.disputed, loss.matrix, loss.overlay, loss.total], [OWED, 94_284, 172_434, 34_487, 206_921]);
    // 14. A new order is held for being overdue (more than 30 days).
    clock.day = "2027-03-01";
    const late = sales.order({ customer: "Northwind Global", lines: [{ sku: "SURF-15", qty: 1_000, price: 120_000, discBp: 0 }], by: "johnny" });
    assert.ok(sales.so(late.id).holdWhy.includes("overdue"));
    // 15. A spring promotion is ended early by a manager: it stops at once; lines already given a promotion keep it.
    assert.ok(sales.setPromotion({ name: "Spring docks", sku: "*", minQty: 0, offBp: 500, from: "2027-03-01", to: "2027-04-30" }, "johnny").ok);
    assert.equal(sales.promoFor("DOCK-1", 1_000, "2027-03-01")?.id, "PR-2");
    assert.ok(sales.endPromotion("PR-2", "johnny").ok);
    assert.equal(sales.promoFor("DOCK-1", 1_000, "2027-03-02"), null, "an ended promotion stops at once");
    assert.equal(sales.promoFor("DOCK-1", 15_000, "2026-12-10")?.name, "Year-end docks", "the record is kept for the trail");
    assert.equal(Q.lines[1].promo?.name, "Year-end docks");
});
test("ERP-03: tax by date, place of supply, prices with tax, tax on tax, and return boxes", () => {
    const { sales, tax } = setUp();
    sales.setProfile({ name: "Contoso Retail GmbH", country: "DE", business: true, taxNumber: "DE123456789", terms: 14, limit: 0 });
    sales.setProfile({ name: "A person abroad", country: "FR", business: false, terms: 0, limit: 0 });
    assert.equal(tax.determine("STD", sales.seller, { country: "US", business: true }, true), "STD");
    assert.equal(tax.determine("STD", sales.seller, { country: "DE", business: true, taxNumber: "DE1" }, true), "ZERO", "goods leaving the country");
    assert.equal(tax.determine("STD", sales.seller, { country: "DE", business: true, taxNumber: "DE1" }, false), "RC", "services to a business abroad");
    assert.equal(tax.determine("STD", sales.seller, { country: "FR", business: false }, false), "STD", "services to a person abroad");
    assert.equal(tax.rateOn("STD", "2026-12-14"), 1800);
    assert.equal(tax.rateOn("STD", "2026-12-15"), 2000);
    assert.equal(tax.rateOn("STD", "2025-12-31"), null);
    // a price with tax inside: net plus tax is exactly what was paid
    const inc = tax.line(11_800, ["STD"], "2026-12-01", "inclusive");
    assert.equal(inc.net, 10_000);
    assert.equal(inc.parts[0].tax, 1_800);
    const odd = tax.line(999, ["STD"], "2026-12-01", "inclusive");
    assert.equal(odd.net + odd.parts[0].tax, 999);
    // tax on tax: a second code worked on the net plus the first
    assert.ok(tax.setCode({ code: "LEVY", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1000 }], compound: true, account: "2100", box: "5" }).ok);
    const comp = tax.line(10_000, ["STD", "LEVY"], "2026-12-01");
    assert.deepEqual(comp.parts.map((p) => p.tax), [1_800, 1_180]);
    // exempt and reverse charge charge nothing; reverse charge marks the buyer's duty
    const rc = tax.line(10_000, ["RC"], "2026-12-01");
    assert.equal(rc.parts[0].tax, 0);
    assert.equal(rc.parts[0].buyer_accounts, true);
    assert.equal(tax.line(10_000, ["EX"], "2026-12-01").parts[0].tax, 0);
    // a support plan sold to a business abroad is invoiced with no tax and the reverse charge
    const so = sales.order({ customer: "Contoso Retail GmbH", lines: [{ sku: "SUPPORT", qty: 1_000, price: 50_000, discBp: 0 }], by: "johnny" });
    assert.ok(so.ok);
    // services are not stock: nothing is held, and the plan is delivered when it is performed, with no stock cost (fixed in 3b)
    const svc = sales.deliver(so.id, "johnny");
    assert.ok(svc.ok);
    assert.equal(sales.so(so.id).state, "delivered");
    assert.equal(sales.deliver(so.id, "johnny").why, "so_why_nothing_held", "performed once");
    // return boxes add each document's lines by box
    const lines = [{ day: "2026-12-01", parts: inc.parts, sign: 1 }, { day: "2026-12-02", parts: rc.parts, sign: 1 }];
    const boxes = tax.boxes(lines, "2026-12-01", "2026-12-31");
    assert.deepEqual(boxes["1"], { net: 10_000, tax: 1_800 });
    assert.deepEqual(boxes["3"], { net: 10_000, tax: 0 });
    assert.equal(tax.setCode({ code: "BAD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1800 }], compound: false, account: "", box: "" }).why, "tx_why_mapping");
});
test("ERP-03: discounts above 10% need different approvers who are not the asker", () => {
    const { sales } = setUp();
    const q = sales.quote({ customer: "Northwind Global", lines: [{ sku: "SURF-15", qty: 10_000, discBp: 2800 }], by: "ana" });
    assert.equal(approvalsFor(2800), 2);
    assert.ok(sales.submit(q.id).ok);
    assert.equal(sales.q(q.id).state, "in_review");
    assert.equal(sales.issue(q.id).why, "so_why_not_approved", "approval cannot be skipped");
    assert.equal(sales.approve(q.id, "ana").why, "so_why_own");
    assert.ok(sales.approve(q.id, "johnny").ok);
    assert.equal(sales.approve(q.id, "johnny").why, "so_why_twice");
    assert.equal(sales.q(q.id).state, "in_review");
    assert.ok(sales.approve(q.id, "owner").ok);
    assert.equal(sales.q(q.id).state, "approved");
    assert.ok(sales.issue(q.id).ok);
    const v2 = sales.revise(q.id, { lines: [{ sku: "SURF-15", qty: 10_000, price: 120_000, discBp: 1500 }] }, "ana");
    assert.ok(v2.ok);
    assert.equal(sales.q(q.id).state, "revised", "the old version is kept");
    assert.equal(sales.q(v2.id).version, 2);
    assert.equal(sales.q(v2.id).prev, q.id);
    assert.equal(sales.needs(sales.q(v2.id)), 1, "approval starts again for the new version");
});
