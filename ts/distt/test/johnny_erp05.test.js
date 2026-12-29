/** Johnny's task ERP-05 (catalog/requirements.v1.json): "Inventory and warehouse", at Microsoft with invented sample items and figures.
 *  Items in other units and as variants, receipts with lots (and expiry) and serials into two warehouses with bins, a transfer received
 *  in part and one that never arrives, FIFO, moving average and specific identification, first expiry first out, an expired lot
 *  written off by a second person, a counter sale below nothing that is flagged and settled when stock arrives, a blind count with
 *  differences approved by a second person, and tracing. Passes when quantity, value and the books agree. Every expected figure is
 *  worked out by hand beside it (TST-001). Proves WH-001 and WH-002. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];
test("ERP-05: lots, serials, two warehouses, a transfer, a count, FIFO and moving average, and stock agrees with the books", () => {
    const books = new LiveBooks(PEOPLE), st = new LiveStock();
    st.people = PEOPLE;
    const inBooks = (day, ref, amount) => assert.ok(books.stockIn({ date: day, ref, amount, way: "bank", by: "ana" }).ok);
    // 1. Places (WH-001): Seattle with zone A (bins A-01 and A-02) and Redmond.
    assert.ok(st.addWarehouse("SEA", "Seattle").ok);
    assert.ok(st.addWarehouse("RED", "Redmond", "store").ok);
    assert.ok(st.addBin("SEA", "A", "A-01").ok);
    assert.ok(st.addBin("SEA", "A", "A-02").ok);
    assert.equal(st.addWarehouse("SEA", "Again").why, "wh_why_twice");
    // 2. Items: docks (FIFO, also sold in boxes of 10), wipes (lots with expiry, moving average), laptops (serials, specific), and
    //    cables as variants of one parent that holds no stock itself.
    assert.ok(st.addItem("DOCK-1", "Docking station", { costing: "fifo" }).ok);
    assert.ok(st.addUnit("DOCK-1", "box", 10).ok);
    assert.ok(st.addItem("MED-1", "Cleaning wipes", { tracking: "lot", expiry: true }).ok);
    assert.ok(st.addItem("LAP-15", "Laptop 15", { tracking: "serial", costing: "specific" }).ok);
    assert.equal(st.addItem("BAD-1", "Bad", { costing: "specific" }).why, "wh_why_specific", "specific identification needs lots or serials");
    assert.ok(st.addItem("CABLE", "USB-C cable").ok);
    assert.ok(st.addItem("CABLE-1M", "USB-C cable 1 m", { parent: "CABLE", attrs: { length: "1 m" } }).ok);
    assert.ok(st.addItem("CABLE-2M", "USB-C cable 2 m", { parent: "CABLE", attrs: { length: "2 m" } }).ok);
    assert.equal(st.addItem("CABLE-X", "Same", { parent: "CABLE", attrs: { length: "1 m" } }).why, "wh_why_variant_twice");
    assert.equal(st.receive({ sku: "CABLE", wh: "SEA", qty: 1_000, unitCost: 500, ref: "GRN-0", day: "2026-12-01" }).why, "wh_why_parent_stock");
    assert.equal(st.variants("CABLE").length, 2);
    // 3. Receipts (1 to 3 December), each posted to the books once:
    //    docks 2 boxes at 1,200.00 a box = 20 docks, 2,400.00 (bin A-01); 10 docks at 130.00 = 1,300.00; FIFO: 20 at 120.00 then 10 at 130.00
    //    wipes lot L1 (expires 20 December) 100 at 2.00 = 200.00 and lot L2 (31 March) 100 at 2.60 = 260.00; average 460.00 / 200 = 2.30
    //    laptops S1 and S2 at 900.00 = 1,800.00 and S3 at 950.00; total 2,750.00
    //    total 2,400.00 + 1,300.00 + 200.00 + 260.00 + 1,800.00 + 950.00 = 6,910.00
    assert.equal(st.receive({ sku: "DOCK-1", wh: "SEA", qty: 2_000, unit: "box", unitCost: 120_000, ref: "GRN-1", day: "2026-12-01", bin: "A-01" }).cost, 240_000);
    inBooks("2026-12-01", "GRN-1", 240_000);
    assert.equal(st.onHand("DOCK-1", "SEA"), 20_000, "2 boxes of 10");
    assert.ok(st.receive({ sku: "DOCK-1", wh: "SEA", qty: 10_000, unitCost: 13_000, ref: "GRN-2", day: "2026-12-03", bin: "A-02" }).ok);
    inBooks("2026-12-03", "GRN-2", 130_000);
    assert.equal(st.receive({ sku: "MED-1", wh: "SEA", qty: 100_000, unitCost: 200, ref: "GRN-3", day: "2026-12-01" }).why, "wh_why_lot");
    assert.equal(st.receive({ sku: "MED-1", wh: "SEA", qty: 100_000, unitCost: 200, ref: "GRN-3", day: "2026-12-01", lot: "L1" }).why, "wh_why_expiry");
    assert.ok(st.receive({ sku: "MED-1", wh: "SEA", qty: 100_000, unitCost: 200, ref: "GRN-3", day: "2026-12-01", lot: "L1", expiry: "2026-12-20" }).ok);
    inBooks("2026-12-01", "GRN-3", 20_000);
    assert.ok(st.receive({ sku: "MED-1", wh: "SEA", qty: 100_000, unitCost: 260, ref: "GRN-4", day: "2026-12-02", lot: "L2", expiry: "2027-03-31" }).ok);
    inBooks("2026-12-02", "GRN-4", 26_000);
    assert.equal(st.avgCost("MED-1", "SEA"), 230, "460.00 / 200 = 2.30");
    assert.equal(st.receive({ sku: "LAP-15", wh: "SEA", qty: 2_000, unitCost: 90_000, ref: "GRN-5", day: "2026-12-02", serials: ["S1"] }).why, "wh_why_serials", "one serial per laptop");
    assert.ok(st.receive({ sku: "LAP-15", wh: "SEA", qty: 2_000, unitCost: 90_000, ref: "GRN-5", day: "2026-12-02", serials: ["S1", "S2"] }).ok);
    inBooks("2026-12-02", "GRN-5", 180_000);
    assert.equal(st.receive({ sku: "LAP-15", wh: "SEA", qty: 1_000, unitCost: 95_000, ref: "GRN-6", day: "2026-12-03", serials: ["S1"] }).why, "wh_why_serial_twice");
    assert.ok(st.receive({ sku: "LAP-15", wh: "SEA", qty: 1_000, unitCost: 95_000, ref: "GRN-6", day: "2026-12-03", serials: ["S3"] }).ok);
    inBooks("2026-12-03", "GRN-6", 95_000);
    assert.equal(st.totalValue(), 691_000);
    assert.equal(books.balance("1200"), 691_000);
    assert.equal(st.setCosting("DOCK-1", "average").why, "wh_why_method_stock", "the method changes only with nothing on hand");
    // 4. Transfer TRF-1001 on 5 December, Seattle to Redmond, by Ana: 25 docks by FIFO (20 at 120.00 + 5 at 130.00 = 3,050.00) and
    //    laptop S3 (950.00): 4,000.00 into transit (1210); stock 6,910.00 - 4,000.00 = 2,910.00.
    const trf = st.ship({ from: "SEA", to: "RED", day: "2026-12-05", lines: [{ sku: "DOCK-1", qty: 25_000 }, { sku: "LAP-15", qty: 1_000, serials: ["S3"] }] }, "ana");
    assert.equal(trf.id, "TRF-1001");
    assert.equal(trf.value, 400_000);
    assert.ok(books.stockTransfer({ date: "2026-12-05", ref: trf.id, amount: trf.value, dir: "out", by: "ana" }).ok);
    assert.equal(books.stockTransfer({ date: "2026-12-05", ref: trf.id, amount: trf.value, dir: "out", by: "ana" }).why, "acl_why_twice");
    assert.equal(books.balance("1210"), 400_000);
    assert.equal(books.balance("1200"), 291_000);
    //    On 6 December the docks arrive (3,050.00, the same cost that left); the laptop does not: 950.00 stays in transit.
    const rc = st.receiveTransfer("TRF-1001", [{ line: 0, qty: 25_000 }], "2026-12-06");
    assert.equal(rc.id, "TRF-1001/1");
    assert.equal(rc.value, 305_000);
    assert.equal(st.transfer("TRF-1001").state, "part_received");
    assert.ok(books.stockTransfer({ date: "2026-12-06", ref: rc.id, amount: rc.value, dir: "in", by: "ana" }).ok);
    assert.equal(st.inTransit(), 95_000);
    assert.equal(books.balance("1210"), 95_000);
    //    The laptop is not found: Ana cannot close her own transfer; Johnny closes it and 950.00 goes from transit to 5010.
    assert.equal(st.closeTransfer("TRF-1001", "ana").why, "so_why_own");
    const lost = st.closeTransfer("TRF-1001", "johnny");
    assert.equal(lost.value, 95_000);
    assert.ok(books.stockDifference({ date: "2026-12-08", ref: "TRF-1001", amount: -lost.value, by: "ana", approvedBy: "johnny", transit: true }).ok);
    assert.equal(books.balance("1210"), 0);
    assert.equal(st.inTransit(), 0);
    // 5. Sales by each method (WH-002):
    //    10 Dec, 30 wipes at Seattle: first expiry first out takes lot L1; moving average 460.00 x 30 / 200 = 69.00; left 170 worth 391.00
    const s1 = st.sell({ sku: "MED-1", wh: "SEA", qty: 30_000, ref: "POS-1", day: "2026-12-10" });
    assert.equal(s1.cost, 6_900);
    assert.ok(books.stockCost({ date: "2026-12-10", ref: "POS-1", amount: s1.cost, by: "ana" }).ok);
    assert.equal(st.trace("L1").map((m) => m.kind).join(), "receive,sale");
    //    12 Dec, 22 docks at Redmond by FIFO: 20 at 120.00 + 2 at 130.00 = 2,660.00; 3 left at 130.00
    const s2 = st.sell({ sku: "DOCK-1", wh: "RED", qty: 22_000, ref: "POS-2", day: "2026-12-12" });
    assert.equal(s2.cost, 266_000);
    assert.ok(books.stockCost({ date: "2026-12-12", ref: "POS-2", amount: s2.cost, by: "ana" }).ok);
    //    12 Dec, laptop S2 at Seattle by specific identification: its own 900.00
    const s3 = st.sell({ sku: "LAP-15", wh: "SEA", qty: 1_000, serials: ["S2"], ref: "POS-3", day: "2026-12-12" });
    assert.equal(s3.cost, 90_000);
    assert.ok(books.stockCost({ date: "2026-12-12", ref: "POS-3", amount: s3.cost, by: "ana" }).ok);
    // 6. Expiry: on 21 December lot L1 (70 left) has expired. A sale of 10 wipes takes lot L2 (an expired lot is never issued):
    //    391.00 x 10 / 170 = 23.00; left 160 worth 368.00. The 70 expired wipes are written off: asked by Ana, approved by Johnny,
    //    at average 368.00 x 70 / 160 = 161.00; left 90 (lot L2) worth 207.00, still 2.30 each.
    assert.equal(st.expired("2026-12-21").map((x) => x.lot).join(), "L1");
    const s4 = st.sell({ sku: "MED-1", wh: "SEA", qty: 10_000, ref: "POS-4", day: "2026-12-21" });
    assert.equal(s4.cost, 2_300);
    assert.ok(books.stockCost({ date: "2026-12-21", ref: "POS-4", amount: s4.cost, by: "ana" }).ok);
    const wo = st.askWriteOff({ sku: "MED-1", wh: "SEA", qty: 70_000, reason: "expired", lot: "L1", day: "2026-12-21" }, "ana");
    assert.equal(wo.id, "WO-1001");
    assert.equal(st.approveWriteOff("WO-1001", "ana").why, "so_why_own");
    const woOk = st.approveWriteOff("WO-1001", "johnny");
    assert.equal(woOk.value, 16_100);
    assert.ok(books.stockDifference({ date: "2026-12-21", ref: "WO-1001", amount: -woOk.value, by: "ana", approvedBy: "johnny" }).ok);
    assert.equal(st.onHand("MED-1", "SEA"), 90_000);
    assert.equal(st.value("MED-1", "SEA"), 20_700);
    assert.equal(st.trace("L1").map((m) => m.kind).join(), "receive,sale,write_off");
    // 7. A counter sale below nothing is never blocked: 5 docks at Redmond with 3 there; cost 3 at 130.00 + 2 at the last cost 130.00
    //    = 650.00; flagged. 10 docks arrive at 140.00 (1,400.00): the 2 are settled at 140.00, so 20.00 more cost of goods; 8 left at 140.00.
    const s5 = st.sell({ sku: "DOCK-1", wh: "RED", qty: 5_000, ref: "POS-5", day: "2026-12-22" });
    assert.equal(s5.cost, 65_000);
    assert.equal(s5.flagged, true);
    assert.equal(st.flags.filter((f) => f.open).length, 1);
    assert.ok(books.stockCost({ date: "2026-12-22", ref: "POS-5", amount: s5.cost, by: "ana" }).ok);
    //    While below nothing, Redmond's book value is the 2 docks already charged: 0 - 2 x 130.00 = -260.00, and stock still agrees.
    assert.equal(st.value("DOCK-1", "RED"), -26_000);
    assert.equal(st.totalValue(), books.balance("1200"));
    const r7 = st.receive({ sku: "DOCK-1", wh: "RED", qty: 10_000, unitCost: 14_000, ref: "GRN-7", day: "2026-12-23" });
    inBooks("2026-12-23", "GRN-7", 140_000);
    assert.equal(r7.costDiff, 2_000, "2 x 140.00 - 2 x 130.00");
    assert.ok(books.stockCost({ date: "2026-12-23", ref: "GRN-7:diff", amount: r7.costDiff, by: "ana" }).ok);
    assert.equal(st.flags.filter((f) => f.open).length, 0);
    assert.equal(st.value("DOCK-1", "RED"), 112_000);
    // 8. A blind count at Seattle on 31 December by Ana: docks 4 (books 5: one missing, at FIFO 130.00), laptop S1 there, wipes 92
    //    (books 90: two more, at 2.30). Ana cannot approve her own count; Johnny approves: -130.00 + 4.60 = -125.40 to 5010.
    const cnt = st.startCount({ wh: "SEA", blind: true, day: "2026-12-31" }, "ana");
    assert.equal(cnt.id, "CNT-1001");
    const lines = st.count("CNT-1001").lines;
    lines.forEach((l, i) => assert.ok(st.enterCount("CNT-1001", i, l.sku === "DOCK-1" ? 4_000 : l.sku === "MED-1" ? 92_000 : l.expected, "ana").ok));
    assert.equal(st.enterCount("CNT-1001", 0, 1_000, "johnny").why, "wh_why_counter");
    assert.ok(st.submitCount("CNT-1001", "ana").ok);
    assert.equal(st.approveCount("CNT-1001", "ana").why, "so_why_own");
    const ok = st.approveCount("CNT-1001", "johnny");
    assert.equal(ok.value, -12_540);
    assert.ok(books.stockDifference({ date: "2026-12-31", ref: "CNT-1001", amount: ok.value, by: "ana", approvedBy: "johnny" }).ok);
    // 9. Quantity, value and the books agree (WH-002):
    //    Seattle: 4 docks at 130.00 = 520.00, laptop S1 900.00, 92 wipes 207.00 + 4.60 = 211.60; Redmond: 8 docks at 140.00 = 1,120.00
    //    stock 520.00 + 900.00 + 211.60 + 1,120.00 = 2,751.60
    //    books 1200: in 6,910.00 + 1,400.00 + 3,050.00 + 4.60 = 11,364.60; out 4,000.00 + 69.00 + 2,660.00 + 900.00 + 23.00 + 161.00
    //    + 130.00 + 650.00 + 20.00 = 8,613.00; 11,364.60 - 8,613.00 = 2,751.60
    //    5010: 950.00 + 161.00 + 130.00 - 4.60 = 1,236.40; 5000: 69.00 + 2,660.00 + 900.00 + 23.00 + 650.00 + 20.00 = 4,322.00
    assert.equal(st.value("DOCK-1", "SEA"), 52_000);
    assert.equal(st.value("LAP-15", "SEA"), 90_000);
    assert.equal(st.value("MED-1", "SEA"), 21_160);
    assert.equal(st.totalValue(), 275_160);
    assert.equal(books.balance("1200"), 275_160);
    assert.equal(books.balance("5010"), 123_640);
    assert.equal(books.balance("5000"), 432_200);
    assert.deepEqual(st.reconcile({ stock: books.balance("1200"), transit: books.balance("1210") }), { stock: 275_160, transit: 0, stockAgrees: true, transitAgrees: true, layersAgree: true });
    // 10. Tracing a serial: S3 was received and shipped, and never arrived.
    assert.equal(st.trace("S3").map((m) => m.kind).join(), "receive,transfer_out");
    //    Bins: 4 docks move from A-02 to A-01 with no change of value.
    assert.ok(st.moveBin({ sku: "DOCK-1", wh: "SEA", from: "A-02", to: "A-01", qty: 4_000, day: "2026-12-31" }).ok);
    assert.equal(st.value("DOCK-1", "SEA"), 52_000);
    assert.equal(st.reconcile({ stock: 275_160, transit: 0 }).layersAgree, true);
});
