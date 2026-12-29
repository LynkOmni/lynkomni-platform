/** Johnny's task ERP-06 (catalog/requirements.v1.json): "Manufacturing cost", at Microsoft with an invented docking station and invented
 *  figures. A two-level bill of materials, a rolled-up standard cost, two production orders with materials, time, overhead and scrap, a
 *  quality hold with failed units scrapped and reworked, and variances by kind. Passes when work in progress, finished goods and
 *  variances agree with the cost sheet worked by hand beside each figure (TST-001). Proves MFG-001, MFG-002 and CO-004. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
import { LiveMaking } from "../src/makinglive.js";
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "accountant" }, { id: "raj", role: "staff" }, { id: "mei", role: "staff" }];
const doorTo = (B) => ({ post: (o) => B.production(o), writeOff: (o) => B.stockDifference(o), late: (o) => B.stockCost(o) });
function setUp(books) {
    const clock = { day: "2027-02-01" }, stock = new LiveStock();
    stock.people = PEOPLE;
    const mk = new LiveMaking(PEOPLE, stock, books ? doorTo(books) : null, () => clock.day);
    for (const [s, n] of [["BOARD", "Bare board"], ["CHIP", "Controller chip"], ["CASE", "Aluminium case"], ["SCREW", "Screw"]])
        stock.addItem(s, n);
    stock.addItem("PCB-A", "Assembled board");
    stock.addItem("DOCK-1", "Docking station", { tracking: "lot" });
    // Bought in: 500 boards at 6.20 = 3,100.00; 1,000 chips at 3.40 = 3,400.00; 100 cases at 5.10 = 510.00; 1,000 screws at 0.05 = 50.00.
    for (const [sku, qty, unitCost] of [["BOARD", 500_000, 620], ["CHIP", 1_000_000, 340], ["CASE", 100_000, 510], ["SCREW", 1_000_000, 5]]) {
        const r = stock.receive({ sku, wh: "SEA", qty, unitCost, ref: `GRN-${sku}`, day: clock.day });
        assert.ok(r.ok);
        if (books)
            assert.ok(books.stockIn({ date: clock.day, ref: `GRN-${sku}`, amount: r.cost, way: "bank", by: "ana" }).ok);
    }
    for (const [code, name, rate] of [["SMT", "Board line", 6_000], ["ASM", "Assembly", 4_000], ["TEST", "Test bench", 3_000]])
        assert.ok(mk.setCentre({ code, name, rate }, "johnny").ok);
    for (const [sku, price] of [["BOARD", 600], ["CHIP", 350], ["CASE", 500], ["SCREW", 5]])
        assert.ok(mk.setPrice({ sku, price, source: "Quote Q-7" }, "raj").ok);
    return { clock, stock, mk };
}
function structure(mk) {
    // PCB-A, lot 100: 100 boards, 200 chips with 2% planned loss, 1 h set-up and 4 h running on SMT, overhead 10% of materials.
    const p = mk.addBom({ product: "PCB-A", lot: 100_000, comps: [{ sku: "BOARD", qty: 100_000, lossBp: 0 }, { sku: "CHIP", qty: 200_000, lossBp: 200 }], steps: [{ centre: "SMT", setup: 1_000, run: 4_000 }], overheadBp: 1_000 }, "raj");
    // DOCK-1, lot 50: 50 assembled boards, 50 cases, 200 screws, 0.5 h + 10 h assembly, 2 h test, overhead 8%; output voltage 19.0 to 20.0.
    const d = mk.addBom({ product: "DOCK-1", lot: 50_000, comps: [{ sku: "PCB-A", qty: 50_000, lossBp: 0 }, { sku: "CASE", qty: 50_000, lossBp: 0 }, { sku: "SCREW", qty: 200_000, lossBp: 0 }], steps: [{ centre: "ASM", setup: 500, run: 10_000 }, { centre: "TEST", setup: 0, run: 2_000 }], overheadBp: 800, checks: [{ name: "Output voltage", unit: "V", min: 19_000, max: 20_000 }] }, "raj");
    assert.ok(p.ok, p.why);
    assert.ok(d.ok, d.why);
    return { p: p.id, d: d.id };
}
test("ERP-06: from a two-level bill of materials to closed orders; work in progress, finished goods and variances match the cost sheet", () => {
    const books = new LiveBooks(PEOPLE), { clock, stock, mk } = setUp(books);
    assert.equal(books.balance("1200"), 706_000);
    // 1. Bills of materials: a circle is refused, the preparer never releases, staff never release.
    const b = structure(mk);
    assert.equal(mk.addBom({ product: "PCB-A", lot: 1_000, comps: [{ sku: "DOCK-1", qty: 1_000, lossBp: 0 }], steps: [] }, "raj").why, "mk_why_circle");
    assert.equal(mk.releaseBom(b.p, "raj").why, "acl_why_own");
    assert.equal(mk.releaseBom(b.p, "mei").why, "so_why_role");
    assert.ok(mk.releaseBom(b.p, "johnny").ok);
    assert.ok(mk.releaseBom(b.d, "johnny").ok);
    // 50 docks take, level by level: 50 PCB-A (50 boards, 102 chips with the 2% loss), 50 cases, 200 screws.
    assert.deepEqual(mk.explode("DOCK-1", 50_000).map((x) => [x.sku, x.depth, x.qty]), [["PCB-A", 1, 50_000], ["BOARD", 2, 50_000], ["CHIP", 2, 102_000], ["CASE", 1, 50_000], ["SCREW", 1, 200_000]]);
    // 2. The standard rolls up.
    //    PCB-A: boards 100 x 6.00 = 600.00; chips 204 x 3.50 = 714.00; SMT 5 h x 60.00 = 300.00; overhead 10% of 1,314.00 = 131.40.
    //           Total 1,745.40 for 100: 17.45 each (17.454 rounded).
    //    DOCK-1: PCB-A 50 x 17.45 = 872.50; cases 250.00; screws 200 x 0.05 = 10.00; assembly 10.5 h x 40.00 = 420.00; test 60.00;
    //           overhead 8% of 1,132.50 = 90.60. Total 1,703.10 for 50: 34.06 each (34.062 rounded).
    const roll = mk.rollUp("DOCK-1", "raj");
    assert.ok(roll.ok, roll.why);
    assert.equal(roll.value, 3_406);
    assert.equal(mk.plan({ product: "DOCK-1", qty: 50_000, wh: "SEA", due: "2027-02-12" }, "raj").why, "mk_why_no_cost", "no order before a second person releases the cost");
    assert.equal(mk.releaseCost(roll.id, "raj").why, "acl_why_own");
    assert.ok(mk.releaseCost(roll.id, "johnny").ok);
    assert.deepEqual([mk.standard("PCB-A").total, mk.standard("PCB-A").unit, mk.standard("DOCK-1").total, mk.standard("DOCK-1").unit], [174_540, 1_745, 170_310, 3_406]);
    // 3. Order MO-1001: 100 boards assembled. Issued: 102 boards at 6.20 = 632.40 (two were broken) and 204 chips at 3.40 = 693.60;
    //    overhead 63.24 + 69.36 = 132.60. SMT ran 5.5 h = 330.00. Work in progress: 1,326.00 + 132.60 + 330.00 = 1,788.60.
    const m1 = mk.plan({ product: "PCB-A", qty: 100_000, wh: "SEA", due: "2027-02-05" }, "raj");
    assert.equal(m1.id, "MO-1001");
    assert.equal(mk.issue("MO-1001", "BOARD", 1_000, "raj").why, "acl_why_state", "nothing is issued before the order is released");
    assert.equal(mk.release("MO-1001", "raj").why, "so_why_role");
    assert.ok(mk.release("MO-1001", "johnny").ok);
    assert.equal(mk.issue("MO-1001", "CASE", 1_000, "raj").why, "so_why_line");
    assert.equal(mk.issue("MO-1001", "BOARD", 102_000, "raj").value, 63_240);
    assert.equal(mk.issue("MO-1001", "CHIP", 204_000, "raj").value, 69_360);
    assert.equal(mk.time("MO-1001", "SMT", 5_500, "raj").value, 33_000);
    assert.equal(mk.wip(mk.order("MO-1001")), 178_860);
    assert.equal(books.balance("1220"), 178_860);
    //    98 good at 17.45 = 1,710.10 into stock, 2 scrapped with the reason; no more than the order.
    assert.equal(mk.output("MO-1001", 98_000, 2_000, "raj").why, "so_why_reason");
    assert.equal(mk.output("MO-1001", 98_000, 2_000, "raj", { why: "Cracked in reflow" }).value, 171_010);
    assert.equal(mk.output("MO-1001", 1_000, 0, "raj").why, "mk_why_more");
    //    Left: 1,788.60 - 1,710.10 = 78.50. Against the standard for the 100 started:
    //      boards: price 632.40 - 612.00 = 20.40, quantity 612.00 - 600.00 = 12.00; chips: price 693.60 - 714.00 = -20.40, quantity 0;
    //      time 330.00 - 300.00 = 30.00; overhead 132.60 - 131.40 = 1.20.
    //      Scrap: 1,745.40 less the standard for 98 (588.00 + 199.920 chips x 3.50 = 699.72 + 294.00 + 128.77 = 1,710.49) = 34.91.
    //      Rounding: 1,710.49 - 1,710.10 = 0.39.   20.40 + 12.00 - 20.40 + 30.00 + 1.20 + 34.91 + 0.39 = 78.50
    assert.ok(mk.finish("MO-1001", "raj").ok);
    assert.equal(mk.close("MO-1001", "raj").why, "fa_why_role");
    assert.equal(mk.close("MO-1001", "ana").value, 7_850);
    assert.deepEqual(mk.order("MO-1001").variance.rows.map((r) => [r.kind, r.ref, r.amount]), [["material_price", "BOARD", 2_040], ["material_quantity", "BOARD", 1_200], ["material_price", "CHIP", -2_040], ["time", "SMT", 3_000], ["overhead", "", 120], ["scrap", "", 3_491], ["rounding", "", 39]]);
    assert.equal(books.balance("1220"), 0);
    assert.equal(books.balance("5020"), 7_850);
    // 4. Order MO-1002: 50 docks. 50 PCB-A at 17.45 = 872.50; 50 cases at 5.10 = 255.00; 210 screws = 10.50; materials 1,138.00;
    //    overhead 8%: 69.80 + 20.40 + 0.84 = 91.04. Assembly 11 h = 440.00, test 2 h = 60.00. Work in progress 1,729.04.
    clock.day = "2027-02-08";
    assert.ok(mk.plan({ product: "DOCK-1", qty: 50_000, wh: "SEA", due: "2027-02-12" }, "raj").ok);
    assert.ok(mk.release("MO-1002", "johnny").ok);
    assert.deepEqual(mk.needs("MO-1002").map((x) => [x.sku, x.need, x.short]), [["PCB-A", 50_000, 0], ["CASE", 50_000, 0], ["SCREW", 200_000, 0]]);
    assert.equal(mk.issueAll("MO-1002", "raj").value, 113_750);
    assert.equal(mk.issue("MO-1002", "SCREW", 10_000, "raj").value, 50);
    assert.ok(mk.time("MO-1002", "ASM", 11_000, "raj").ok);
    assert.ok(mk.time("MO-1002", "TEST", 2_000, "raj").ok);
    assert.equal(books.balance("1220"), 172_904);
    //    50 good at 34.06 = 1,703.00, on hold until inspected: in the books and on hand, but nothing can take them.
    const out = mk.output("MO-1002", 50_000, 0, "raj");
    assert.deepEqual([out.id, out.value], ["MO-1002-1", 170_300]);
    assert.equal(stock.onHand("DOCK-1", "SEA"), 50_000);
    assert.equal(stock.available("DOCK-1", "SEA"), 0);
    const early = stock.hold({ ref: "SO-1", sku: "DOCK-1", wh: "SEA", qty: 10_000 });
    assert.deepEqual([early.held, early.backorder], [0, 10_000], "an order waits, it never takes held units");
    // 5. Mei inspects (never Raj, who made them). 19.6 V is within limits, but 6 units fail on their connector: they become their own lot.
    const qc = mk.inspections[0].id;
    assert.equal(mk.inspect(qc, { "Output voltage": 19_600 }, 0, "", "raj").why, "fa_why_own");
    assert.equal(mk.inspect(qc, {}, 0, "", "mei").why, "mk_why_readings");
    assert.equal(mk.inspect(qc, { "Output voltage": 20_400 }, 0, "", "mei").why, "mk_why_out_of_limits");
    const n1 = mk.inspect(qc, { "Output voltage": 19_600 }, 6_000, "Loose connector", "mei");
    assert.equal(n1.id, "NCR-1001");
    assert.deepEqual([stock.lotQty("DOCK-1", "SEA", "MO-1002-1"), stock.lotQty("DOCK-1", "SEA", "NCR-1001"), stock.blocked("DOCK-1", "SEA")], [44_000, 6_000, 6_000]);
    assert.equal(stock.held("DOCK-1", "SEA"), 10_000, "the waiting order now holds ten of the 44 that passed");
    //    They are reworked: half an hour on the test bench = 15.00, straight to variances; checked again, 4 still fail.
    assert.equal(mk.decide("NCR-1001", "rework", "Refit the connector", "mei").why, "so_why_role");
    assert.ok(mk.decide("NCR-1001", "rework", "Refit the connector", "johnny").ok);
    assert.equal(mk.reworkTime("NCR-1001", "TEST", 500, "raj").value, 1_500);
    const again = mk.inspections.at(-1);
    assert.equal(again.lot, "NCR-1001");
    assert.equal(mk.inspect(again.id, { "Output voltage": 19_500 }, 4_000, "Connector will not seat", "mei").id, "NCR-1002");
    assert.equal(stock.blocked("DOCK-1", "SEA"), 4_000);
    assert.equal(mk.ncr("NCR-1001").settled, true, "the two that passed are free, the four go on as their own record");
    //    The four are scrapped at 34.06 = 136.24, approved by someone other than the person who decided.
    assert.ok(mk.decide("NCR-1002", "scrap", "Not worth another try", "johnny").ok);
    assert.equal(mk.approveScrap("NCR-1002", "johnny").why, "acl_why_own");
    assert.equal(mk.approveScrap("NCR-1002", "owner").value, 13_624);
    assert.equal(books.balance("5010"), 13_624);
    assert.equal(stock.onHand("DOCK-1", "SEA"), 46_000);
    //    The nonconformance closes only once its corrective action is done and someone else has checked it.
    assert.equal(mk.closeNcr("NCR-1002", "owner").why, "mk_why_not_settled");
    assert.ok(mk.setAction("NCR-1002", { what: "Gauge every connector on arrival", owner: "raj", due: "2027-02-20" }, "johnny").ok);
    assert.equal(mk.actionDone("NCR-1002", "mei").why, "fa_why_role");
    assert.ok(mk.actionDone("NCR-1002", "raj").ok);
    assert.ok(mk.closeNcr("NCR-1002", "johnny").ok);
    assert.equal(mk.ncr("NCR-1002").state, "closed");
    // 6. Closing MO-1002: 1,729.04 - 1,703.00 = 26.04: cases' price 5.00, ten extra screws 0.50, assembly half an hour 20.00,
    //    overhead 91.04 - 90.60 = 0.44, rounding 1,703.10 - 1,703.00 = 0.10.
    assert.ok(mk.finish("MO-1002", "raj").ok);
    assert.equal(mk.close("MO-1002", "ana").value, 2_604);
    assert.deepEqual(mk.order("MO-1002").variance.rows.map((r) => [r.kind, r.ref, r.amount]), [["material_price", "CASE", 500], ["material_quantity", "SCREW", 50], ["time", "ASM", 2_000], ["overhead", "", 44], ["rounding", "", 10]]);
    // 7. The cost sheet against the books:
    //    stock 7,060.00 - 1,326.00 + 1,710.10 - 1,138.00 + 1,703.00 - 136.24 = 7,872.86; work in progress 0;
    //    variances 78.50 + 26.04 + 15.00 = 119.54; put into production 132.60 + 330.00 + 91.04 + 500.00 + 15.00 = 1,068.64 (a credit).
    assert.deepEqual(["1200", "1220", "5020", "6970"].map((a) => books.balance(a)), [787_286, 0, 11_954, -106_864]);
    const rec = stock.reconcile({ stock: books.balance("1200"), transit: 0 });
    assert.deepEqual([rec.stock, rec.stockAgrees, rec.layersAgree], [787_286, true, true]);
    assert.equal(stock.value("DOCK-1", "SEA"), 156_676, "46 docks at 34.06");
    assert.equal(books.balance("1900"), 0);
});
test("ERP-06: LynkStock makes things on its own, without LynkAcc, to the same figures; traces, prices and cancelling hold", () => {
    const { stock, mk } = setUp(null), b = structure(mk);
    mk.releaseBom(b.p, "johnny");
    mk.releaseBom(b.d, "johnny");
    mk.prices = mk.prices.filter((p) => p.sku !== "CASE");
    assert.deepEqual(mk.rollUp("DOCK-1", "raj").missing, ["CASE"], "a missing price is named, never guessed");
    mk.setPrice({ sku: "CASE", price: 500, source: "Quote Q-7" }, "raj");
    const r = mk.rollUp("DOCK-1", "raj");
    mk.releaseCost(r.id, "johnny");
    assert.ok(mk.plan({ product: "PCB-A", qty: 100_000, wh: "SEA", due: "2027-02-05" }, "raj").ok);
    mk.release("MO-1001", "johnny");
    mk.issueAll("MO-1001", "raj");
    mk.time("MO-1001", "SMT", 5_000, "raj");
    mk.output("MO-1001", 100_000, 0, "raj");
    mk.finish("MO-1001", "raj");
    // boards 100 x 6.20 = 620.00, chips 693.60, overhead 62.00 + 69.36 = 131.36, SMT 300.00: 1,744.96 less 1,745.00 = -0.04 left.
    assert.equal(mk.close("MO-1001", "ana").value, -4);
    assert.equal(stock.value("PCB-A", "SEA"), 174_500);
    // An order with something booked is never cancelled; an untouched one is.
    mk.plan({ product: "PCB-A", qty: 10_000, wh: "SEA", due: "2027-02-05" }, "raj");
    assert.ok(mk.cancel("MO-1002", "raj").ok);
    mk.plan({ product: "PCB-A", qty: 10_000, wh: "SEA", due: "2027-02-05" }, "raj");
    mk.release("MO-1003", "johnny");
    mk.time("MO-1003", "SMT", 100, "raj");
    assert.equal(mk.cancel("MO-1003", "johnny").why, "so_why_state");
    // A new version replaces the old only on release, and the old standard then no longer plans orders.
    const v2 = mk.addBom({ product: "PCB-A", lot: 100_000, comps: [{ sku: "BOARD", qty: 100_000, lossBp: 0 }, { sku: "CHIP", qty: 200_000, lossBp: 0 }], steps: [{ centre: "SMT", setup: 1_000, run: 4_000 }], overheadBp: 1_000 }, "raj");
    assert.equal(mk.bomOf("PCB-A").version, 1);
    assert.ok(mk.releaseBom(v2.id, "johnny").ok);
    assert.equal(mk.plan({ product: "PCB-A", qty: 1_000, wh: "SEA", due: "2027-02-05" }, "raj").why, "mk_why_no_cost");
    assert.equal(mk.order("MO-1003").bom.version, 1, "an order keeps the version it was planned with");
});
