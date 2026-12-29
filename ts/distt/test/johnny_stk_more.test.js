/** Johnny's tasks STK-04 to STK-14 (catalog/requirements.v1.json): eleven hard days for LynkStock at Microsoft, with invented sample
 *  items, suppliers and figures. Every expected figure is worked out by hand beside it (TST-001); money is in cents, quantities in
 *  thousandths (K is one whole unit). LynkStock runs on its own; where LynkAcc's books are joined, stock and the books must agree to
 *  the cent at the end. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
import { LiveSales } from "../src/saleslive.js";
import { TaxBook } from "../src/taxlive.js";
import { LiveSourcing, SandboxScreening } from "../src/sourcelive.js";
import { LiveSuppliers } from "../src/suplive.js";
import { LiveProcure } from "../src/p2plive.js";
import { LiveMaking } from "../src/makinglive.js";
const K = 1_000;
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }, { id: "li", role: "staff" }, { id: "mia", role: "manager" }];
function shop(books = null) {
    const st = new LiveStock();
    st.people = PEOPLE;
    for (const [c, n] of [["SEA", "Seattle"], ["RED", "Redmond"]])
        assert.ok(st.addWarehouse(c, n).ok);
    const buy = (o) => {
        const r = st.receive(o);
        assert.ok(r.ok, r.why);
        if (books) {
            assert.ok(books.stockIn({ date: o.day, ref: o.ref, amount: r.cost, way: "bank", by: "ana" }).ok);
            if (r.costDiff)
                assert.ok(books.stockCost({ date: o.day, ref: `${o.ref}:diff`, amount: r.costDiff, by: "ana" }).ok);
        }
        return r;
    };
    const sell = (o) => { const r = st.sell(o); assert.ok(r.ok, r.why); if (books && r.cost)
        assert.ok(books.stockCost({ date: o.day, ref: o.ref, amount: r.cost, by: "ana" }).ok); return r; };
    const move = (from, to, sku, qty, day) => { const r = st.ship({ from, to, day, lines: [{ sku, qty }] }, "ana"); assert.ok(r.ok, r.why); if (books)
        assert.ok(books.stockTransfer({ date: day, ref: r.id, amount: r.value, dir: "out", by: "ana" }).ok); return r; };
    const arrive = (no, qty, day) => {
        const r = st.receiveTransfer(no, [{ line: 0, qty }], day);
        assert.ok(r.ok, r.why);
        if (books) {
            assert.ok(books.stockTransfer({ date: day, ref: r.id, amount: r.value, dir: "in", by: "ana" }).ok);
            if (r.costDiff)
                assert.ok(books.stockCost({ date: day, ref: `${r.id}:diff`, amount: r.costDiff, by: "ana" }).ok);
        }
        return r;
    };
    const agrees = () => { const r = st.reconcile({ stock: books ? books.balance("1200") : st.totalValue(), transit: books ? books.balance("1210") : st.inTransit() }); assert.deepEqual([r.stockAgrees, r.transitAgrees, r.layersAgree], [true, true, true], JSON.stringify(r)); };
    return { st, buy, sell, move, arrive, agrees };
}
test("STK-04: a supplier recalls a lot: held everywhere at once, on the road and when it comes back, and every unit is accounted for", () => {
    const books = new LiveBooks(PEOPLE), { st, buy, sell, move, arrive, agrees } = shop(books), D = "2026-12-01";
    st.addItem("WIPE", "Cleaning wipes", { tracking: "lot", expiry: true, costing: "fifo" });
    // Seattle takes 1,000 of lot R1 at 2.00 (2,000.00, expires 30 June) and 600 of lot R2 at 2.50 (1,500.00, expires 30 September).
    buy({ sku: "WIPE", wh: "SEA", qty: 1_000 * K, unitCost: 200, ref: "GRN-1", day: D, lot: "R1", expiry: "2027-06-30" });
    buy({ sku: "WIPE", wh: "SEA", qty: 600 * K, unitCost: 250, ref: "GRN-2", day: D, lot: "R2", expiry: "2027-09-30" });
    // First to expire leaves first, so all of this is R1: 400 to Redmond (300 arrive, 100 are still on the road), 300 to a customer, and
    // 50 over the counter in Redmond.
    const t = move("SEA", "RED", "WIPE", 400 * K, "2026-12-02");
    assert.equal(t.value, 80_000);
    arrive(t.id, 300 * K, "2026-12-03");
    const h1 = st.hold({ ref: "SO-1", sku: "WIPE", wh: "SEA", qty: 300 * K, day: "2026-12-03" });
    const d = st.deliver({ holdId: h1.id, qty: 300 * K, ref: "DN-1", day: "2026-12-03" });
    assert.equal(d.cost, 60_000);
    assert.ok(books.stockCost({ date: "2026-12-03", ref: "DN-1", amount: d.cost, by: "ana" }).ok);
    assert.equal(sell({ sku: "WIPE", wh: "RED", qty: 50 * K, ref: "POS-1", day: "2026-12-04" }).cost, 10_000);
    // A second order holds 700 at Seattle: 300 of R1 are left there and 600 of R2, 900 in all.
    const h2 = st.hold({ ref: "SO-2", sku: "WIPE", wh: "SEA", qty: 700 * K, day: "2026-12-04" });
    assert.equal(h2.held, 700 * K);
    // 5 December: the recall. Staff cannot; a reason is needed; an unknown lot is refused; twice is refused.
    assert.equal(st.recallLot({ sku: "WIPE", lot: "R1", why: "Wrong label", day: "2026-12-05" }, "ana").why, "so_why_role");
    assert.equal(st.recallLot({ sku: "WIPE", lot: "R1", why: " ", day: "2026-12-05" }, "johnny").why, "so_why_reason");
    assert.equal(st.recallLot({ sku: "WIPE", lot: "R9", why: "Wrong label", day: "2026-12-05" }, "johnny").why, "wh_why_lot_short");
    assert.ok(st.recallLot({ sku: "WIPE", lot: "R1", why: "Wrong label", day: "2026-12-05" }, "johnny").ok);
    assert.equal(st.recallLot({ sku: "WIPE", lot: "R1", why: "Again", day: "2026-12-05" }, "mia").why, "st_why_twice");
    // The order now holds only the 600 of R2; 100 wait. Nothing of R1 is free anywhere.
    assert.equal(st.held("WIPE", "SEA"), 600 * K);
    assert.equal(st.available("WIPE", "SEA"), 0);
    assert.equal(st.available("WIPE", "RED"), 0);
    assert.equal(st.ship({ from: "RED", to: "SEA", day: "2026-12-05", lines: [{ sku: "WIPE", qty: 1 * K }] }, "ana").why, "st_why_short");
    // The 100 on the road arrive, and stay held. The customer sends 40 of R1 back: held too, with the lot's own expiry date.
    arrive(t.id, 100 * K, "2026-12-06");
    assert.equal(st.available("WIPE", "RED"), 0);
    const back = st.returnIn({ sku: "WIPE", wh: "SEA", qty: 40 * K, unitCost: 200, condition: "good", ref: "RMA-1", day: "2026-12-06", lot: "R1", of: h1.id });
    assert.equal(back.cost, 8_000);
    assert.ok(books.stockCost({ date: "2026-12-06", ref: "RMA-1", amount: -8_000, by: "ana" }).ok);
    assert.ok(st.layers.filter((y) => y.lot === "R1").every((y) => y.expiry === "2027-06-30"));
    assert.equal(st.available("WIPE", "SEA"), 0);
    // A counter sale in Redmond of 20 is never blocked: cost at the last 2.00 = 40.00, flagged; R1 itself does not move.
    const s2 = sell({ sku: "WIPE", wh: "RED", qty: 20 * K, ref: "POS-2", day: "2026-12-07" });
    assert.equal(s2.cost, 4_000);
    assert.equal(s2.flagged, true);
    assert.equal(st.lotQty("WIPE", "RED", "R1"), 350 * K);
    assert.equal(st.onHand("WIPE", "RED"), 330 * K);
    agrees();
    // Every unit of R1: 1,000 came. Here: Seattle 300 + 40 = 340, Redmond 300 - 50 + 100 = 350. Out: 300 - 40 = 260 with the customer
    // and 50 over the counter. 340 + 350 + 260 + 50 = 1,000.
    assert.deepEqual(st.whereLot("WIPE", "R1"), { came: 1_000 * K, here: [{ wh: "RED", qty: 350 * K }, { wh: "SEA", qty: 340 * K }], road: 0, out: [{ kind: "deliver", qty: 260 * K }, { kind: "sale", qty: 50 * K }], balance: 0 });
    // Destroyed: 350 x 2.00 = 700.00 and 340 x 2.00 = 680.00, asked by Ana, approved by Mia.
    for (const [wh, qty, value] of [["RED", 350, 70_000], ["SEA", 340, 68_000]]) {
        const w = st.askWriteOff({ sku: "WIPE", wh, qty: qty * K, reason: "other", lot: "R1", day: "2026-12-08" }, "ana");
        assert.equal(st.approveWriteOff(w.id, "ana").why, "so_why_own");
        const ok = st.approveWriteOff(w.id, "mia");
        assert.equal(ok.value, value);
        assert.ok(books.stockDifference({ date: "2026-12-08", ref: w.id, amount: -value, by: "ana", approvedBy: "mia" }).ok);
    }
    assert.equal(st.whereLot("WIPE", "R1").balance, 0);
    assert.equal(st.onHand("WIPE", "RED"), -20 * K);
    agrees();
    // New stock for Redmond: 100 of R3 at 3.00. The 20 sold settle at 60.00 against 40.00 charged: 20.00 more cost. 80 are left.
    assert.equal(buy({ sku: "WIPE", wh: "RED", qty: 100 * K, unitCost: 300, ref: "GRN-3", day: "2026-12-09", lot: "R3", expiry: "2027-12-31" }).costDiff, 2_000);
    assert.equal(st.onHand("WIPE", "RED"), 80 * K);
    assert.equal(st.flags.filter((f) => f.open).length, 0);
    // The person who called the recall never ends it; someone else does, with a reason.
    assert.equal(st.endRecall({ sku: "WIPE", lot: "R1", why: "Done", day: "2026-12-10" }, "johnny").why, "so_why_own");
    assert.ok(st.endRecall({ sku: "WIPE", lot: "R1", why: "All destroyed", day: "2026-12-10" }, "mia").ok);
    assert.equal(st.recalled("WIPE", "R1"), undefined);
    // Books: 2,000 + 1,500 + 300 bought = 3,800.00; cost of goods 600 + 100 - 80 + 40 + 20 = 680.00; destroyed 1,380.00; left 1,740.00
    //   = 600 x 2.50 + 80 x 3.00.
    assert.equal(st.totalValue(), 174_000);
    assert.equal(books.balance("5000"), 68_000);
    agrees();
});
test("STK-05: a weekend without the network: sales below nothing in a store, then a transfer, a return and a count put it right to the cent", () => {
    const books = new LiveBooks(PEOPLE), { st, buy, sell, move, arrive, agrees } = shop(books);
    st.addItem("CUP", "Travel cup");
    buy({ sku: "CUP", wh: "SEA", qty: 50 * K, unitCost: 460, ref: "GRN-1", day: "2026-12-04" }); // 230.00
    buy({ sku: "CUP", wh: "RED", qty: 10 * K, unitCost: 400, ref: "GRN-2", day: "2026-12-04" }); // 40.00
    // Redmond sells 16 with 10 there: 10 cost 40.00 and 6 more at the last 4.00 = 24.00; 64.00, and it is 6 short.
    assert.equal(sell({ sku: "CUP", wh: "RED", qty: 16 * K, ref: "POS-1", day: "2026-12-05" }).cost, 6_400);
    assert.equal(st.flags[0].qty, 6 * K);
    agrees();
    // 4 cups come from Seattle at 4.60 = 18.40. They settle 4 of the 6: charged 24.00 x 4 / 6 = 16.00, so 2.40 more; 2 are still short.
    const t = move("SEA", "RED", "CUP", 4 * K, "2026-12-06"), a = arrive(t.id, 4 * K, "2026-12-06");
    assert.deepEqual([a.value, a.costDiff], [1_840, 240]);
    assert.equal(st.onHand("CUP", "RED"), -2 * K);
    assert.equal(st.flags[0].qty, 2 * K);
    agrees();
    // A customer brings 3 back at the 4.00 they cost: 2 settle the shortage (8.00 for 8.00), 1 is on the shelf.
    const back = st.returnIn({ sku: "CUP", wh: "RED", qty: 3 * K, unitCost: 400, condition: "good", ref: "RMA-1", day: "2026-12-06" });
    assert.deepEqual([back.cost, back.costDiff ?? 0], [1_200, 0]);
    assert.ok(books.stockCost({ date: "2026-12-06", ref: "RMA-1", amount: -1_200, by: "ana" }).ok);
    assert.equal(st.onHand("CUP", "RED"), 1 * K);
    assert.equal(st.flags[0].open, false);
    agrees();
    // Sunday: 5 more are sold with 1 there: 4.00 + 4 x 4.00 = 20.00; 4 short. A box nobody had booked in is found: 9 on the shelf.
    assert.equal(sell({ sku: "CUP", wh: "RED", qty: 5 * K, ref: "POS-2", day: "2026-12-07" }).cost, 2_000);
    const c = st.startCount({ wh: "RED", skus: ["CUP"], day: "2026-12-07" }, "ana");
    assert.ok(st.enterCount(c.id, 0, 9 * K, "ana").ok);
    assert.ok(st.submitCount(c.id, "ana").ok);
    // The count is the truth: the 4 were never missing, so their 16.00 comes back, and the 9 come in at the last cost to arrive, 4.60:
    //   41.40 + 16.00 = 57.40. Exactly 9 cups are on hand, worth 41.40.
    const ok = st.approveCount(c.id, "johnny");
    assert.equal(ok.value, 5_740);
    assert.ok(books.stockDifference({ date: "2026-12-07", ref: c.id, amount: 5_740, by: "ana", approvedBy: "johnny" }).ok);
    assert.equal(st.onHand("CUP", "RED"), 9 * K);
    assert.equal(st.value("CUP", "RED"), 4_140);
    assert.equal(st.short("CUP", "RED"), 0);
    assert.equal(st.flags.filter((f) => f.open).length, 0);
    agrees();
    // Seattle: 46 x 4.60 = 211.60. Total 253.00.
    assert.equal(books.balance("1200"), 25_300);
});
test("STK-06: the year-end count goes on while the warehouse sells: moves during the count, a stale line, and promises cut to what is there", () => {
    const { st, buy, agrees } = shop();
    for (const b of ["A1", "B1", "C1"])
        assert.ok(st.addBin("SEA", b[0], b).ok);
    st.addItem("BOLT", "Bolt", { costing: "fifo" });
    st.addItem("NUT", "Nut");
    buy({ sku: "BOLT", wh: "SEA", qty: 100 * K, unitCost: 100, ref: "G1", day: "2026-12-01", bin: "A1" });
    buy({ sku: "BOLT", wh: "SEA", qty: 100 * K, unitCost: 110, ref: "G2", day: "2026-12-02", bin: "B1" });
    buy({ sku: "NUT", wh: "SEA", qty: 5 * K, unitCost: 50, ref: "G3", day: "2026-12-02", bin: "C1" });
    // The count starts. Ana counts 98 in A1 (2 missing) and 101 in B1 (1 more). Before it is approved, 30 leave A1 for an order.
    const c = st.startCount({ wh: "SEA", skus: ["BOLT"], blind: true, day: "2026-12-31" }, "ana").id;
    assert.equal(st.startCount({ wh: "SEA", day: "2026-12-31" }, "li").why, "wh_why_count_open");
    st.enterCount(c, 0, 98 * K, "ana");
    st.enterCount(c, 1, 101 * K, "ana");
    const o1 = st.hold({ ref: "SO-1", sku: "BOLT", wh: "SEA", qty: 30 * K });
    assert.equal(st.deliver({ holdId: o1.id, qty: 30 * K, ref: "DN-1", day: "2026-12-31" }).cost, 3_000);
    st.submitCount(c, "ana");
    // The differences, not the figures, are booked: -2 at 1.00 = -2.00; +1 at the average of what is there, (70.00 + 110.00) / 170 =
    //   1.0588, 1.06 a unit; -0.94 in all. 170 - 2 + 1 = 169 on hand, worth 180.00 - 0.94 = 179.06.
    assert.equal(st.approveCount(c, "ana").why, "so_why_own");
    assert.equal(st.approveCount(c, "li").why, "so_why_role");
    assert.equal(st.approveCount(c, "johnny").value, -94);
    assert.equal(st.onHand("BOLT", "SEA"), 169 * K);
    assert.equal(st.value("BOLT", "SEA"), 17_906);
    agrees();
    // A stale count: 5 nuts expected, 2 counted (3 missing), but 4 are sold before the approval, so only 1 is left to take 3 from. It is
    // not forced: it is rejected and counted again (1 there, no difference).
    const n = st.startCount({ wh: "SEA", skus: ["NUT"], day: "2026-12-31" }, "ana").id;
    st.enterCount(n, 0, 2 * K, "ana");
    st.submitCount(n, "ana");
    st.sell({ sku: "NUT", wh: "SEA", qty: 4 * K, ref: "POS-1", day: "2026-12-31" });
    assert.equal(st.approveCount(n, "johnny").why, "wh_why_count_again");
    assert.equal(st.onHand("NUT", "SEA"), 1 * K, "nothing moved");
    assert.ok(st.rejectCount(n, "johnny", "Sold during the count").ok);
    const n2 = st.startCount({ wh: "SEA", skus: ["NUT"], day: "2026-12-31" }, "ana").id;
    st.enterCount(n2, 0, 1 * K, "ana");
    st.submitCount(n2, "ana");
    assert.equal(st.approveCount(n2, "johnny").value, 0);
    // Two orders hold 120 and 40 of the 169 (9 free). The next count misses 20 in A1: 149 are left, so the newer order gives way: it
    // holds 29 and 11 wait. When 50 arrive it holds its 40 again.
    const h1 = st.hold({ ref: "SO-2", sku: "BOLT", wh: "SEA", qty: 120 * K }), h2 = st.hold({ ref: "SO-3", sku: "BOLT", wh: "SEA", qty: 40 * K });
    const k = st.startCount({ wh: "SEA", skus: ["BOLT"], day: "2027-01-02" }, "ana").id;
    st.count(k).lines.forEach((l, i) => st.enterCount(k, i, l.bin === "A1" ? l.expected - 20 * K : l.expected, "ana"));
    st.submitCount(k, "ana");
    assert.equal(st.approveCount(k, "johnny").value, -2_000);
    const held = (id) => st.holds.find((h) => h.id === id).held;
    assert.deepEqual([held(h1.id), held(h2.id), st.available("BOLT", "SEA")], [120 * K, 29 * K, 0]);
    buy({ sku: "BOLT", wh: "SEA", qty: 50 * K, unitCost: 120, ref: "G4", day: "2027-01-03", bin: "A1" });
    assert.equal(held(h2.id), 40 * K);
    agrees();
});
test("STK-07: three costing methods through a year of rising prices: each to the cent, and no cent left behind when the last unit goes", () => {
    const { st, buy, sell, agrees } = shop();
    // Boxes of 3 at 10.00 (January), 11.00 (February) and 13.00 (March): 34.00 for 9 units, none of which costs whole cents.
    for (const [sku, o] of [["F", { costing: "fifo" }], ["A", { costing: "average" }], ["S", { costing: "specific", tracking: "lot" }]]) {
        st.addItem(sku, sku, o);
        st.addUnit(sku, "box", 3);
        for (const [m, price] of [["01", 1_000], ["02", 1_100], ["03", 1_300]])
            assert.equal(buy({ sku, wh: "SEA", qty: 1 * K, unit: "box", unitCost: price, ref: `G-${sku}-${m}`, day: `2026-${m}-01`, ...(sku === "S" ? { lot: m } : {}) }).cost, price);
        assert.equal(st.setCosting(sku, "average").why, "wh_why_method_stock");
    }
    // 5 are sold in April. First in, first out: 10.00 + 11.00 x 2 / 3 (7.33) = 17.33. Moving average: 34.00 x 5 / 9 = 18.89 (18.888).
    // Specific: the 3 of March (13.00) and 2 of February (7.33) = 20.33. Specific identification never guesses the lot.
    assert.equal(sell({ sku: "F", wh: "SEA", qty: 5 * K, ref: "P1", day: "2026-04-01" }).cost, 1_733);
    assert.equal(sell({ sku: "A", wh: "SEA", qty: 5 * K, ref: "P1", day: "2026-04-01" }).cost, 1_889);
    const h = st.hold({ ref: "SO", sku: "S", wh: "SEA", qty: 5 * K });
    assert.equal(st.deliver({ holdId: h.id, qty: 5 * K, ref: "D0", day: "2026-04-01" }).why, "wh_why_name_lot");
    assert.equal(st.deliver({ holdId: h.id, qty: 5 * K, ref: "D0", day: "2026-04-01", lot: "03" }).why, "wh_why_lot_short", "only 3 of March");
    assert.equal(st.deliver({ holdId: h.id, qty: 3 * K, ref: "D1", day: "2026-04-01", lot: "03" }).cost, 1_300);
    assert.equal(st.deliver({ holdId: h.id, qty: 2 * K, ref: "D2", day: "2026-04-01", lot: "02" }).cost, 733);
    // What is left: 16.67, 15.11 and 13.67: each with its sales is exactly 34.00.
    assert.deepEqual(["F", "A", "S"].map((s) => st.value(s, "SEA")), [1_667, 1_511, 1_367]);
    agrees();
    // Then one at a time until nothing is left: every cent has gone with them.
    const rest = { F: 0, A: 0 };
    for (let i = 0; i < 4; i++)
        for (const s of ["F", "A"])
            rest[s] += sell({ sku: s, wh: "SEA", qty: 1 * K, ref: `Q${i}`, day: "2026-05-01" }).cost;
    assert.deepEqual(rest, { F: 1_667, A: 1_511 });
    assert.deepEqual(["F", "A"].map((s) => [st.onHand(s, "SEA"), st.value(s, "SEA")]), [[0, 0], [0, 0]]);
    agrees();
    // With nothing on hand the method may change. A delivery of 3 for 10.00 that comes back one by one gives back exactly 10.00
    // (3.33, 3.34 and 3.33), never 9.99.
    assert.ok(st.setCosting("A", "fifo").ok);
    buy({ sku: "A", wh: "SEA", qty: 1 * K, unit: "box", unitCost: 1_000, ref: "G9", day: "2026-06-01" });
    const o = st.hold({ ref: "SO", sku: "A", wh: "SEA", qty: 3 * K }).id;
    assert.equal(st.deliver({ holdId: o, qty: 3 * K, ref: "D9", day: "2026-06-02" }).cost, 1_000);
    const backs = [1, 2, 3].map((i) => { const cost = st.costBack(o, 1 * K); assert.ok(st.returnIn({ sku: "A", wh: "SEA", qty: 1 * K, unitCost: 333, cost, condition: "good", ref: `R${i}`, day: "2026-06-03", of: o }).ok); return cost; });
    assert.deepEqual(backs, [333, 334, 333]);
    assert.equal(st.costBack(o, 1 * K), null, "nothing more can come back");
    assert.equal(st.value("A", "SEA"), 1_000);
    agrees();
});
test("STK-08: 500 laptops by serial number: the right ones leave, whole deliveries or none, and each comes back at its own cost", () => {
    const clock = { day: "2026-12-01" }, books = new LiveBooks(PEOPLE), { st, buy, agrees } = shop(books), tax = new TaxBook();
    const sales = new LiveSales(PEOPLE, books, st, tax, () => clock.day);
    sales.seller = { country: "US", business: true };
    assert.ok(tax.setCode({ code: "ZERO", kind: "zero", rates: [], compound: false, account: "2100", box: "2" }).ok);
    st.addItem("LAP", "Laptop", { tracking: "serial", costing: "specific" });
    const S = (n) => `S${String(n).padStart(4, "0")}`, run = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => S(a + i));
    // 400 at 900.00 = 360,000.00 and 100 at 950.00 = 95,000.00: 455,000.00.
    buy({ sku: "LAP", wh: "SEA", qty: 400 * K, unitCost: 90_000, ref: "GRN-1", day: clock.day, serials: run(1, 400) });
    buy({ sku: "LAP", wh: "SEA", qty: 100 * K, unitCost: 95_000, ref: "GRN-2", day: clock.day, serials: run(401, 500) });
    assert.equal(st.totalValue(), 45_500_000);
    sales.setPrice({ sku: "LAP", price: 120_000, taxCode: "ZERO", goods: true, wh: "SEA" });
    sales.setProfile({ name: "Contoso", limit: 100_000_000, terms: 30, shipTo: "Contoso Paris", billTo: "Contoso", payer: "Contoso", country: "US" });
    // One order with the same laptop on two lines (two offices): 2 and 1.
    const q = sales.quote({ customer: "Contoso", lines: [{ sku: "LAP", qty: 2 * K }, { sku: "LAP", qty: 1 * K }], by: "johnny" });
    sales.submit(q.id);
    sales.respond(q.id, "accepted");
    const so = sales.convert(q.id, "johnny").id;
    // Which ones leave is never guessed, one serial never goes twice, and a delivery with one wrong line does not leave at all.
    assert.equal(sales.deliver(so, "ana").why, "wh_why_name_lot");
    assert.equal(sales.deliver(so, "ana", [{ line: 0, qty: 2 * K, serials: [S(1), S(2)] }, { line: 1, qty: 1 * K, serials: [S(2)] }]).why, "wh_why_serials");
    assert.equal(sales.deliver(so, "ana", [{ line: 0, qty: 2 * K, serials: [S(1), S(2)] }, { line: 1, qty: 1 * K, serials: ["S9999"] }]).why, "wh_why_serial_missing");
    assert.equal(st.onHand("LAP", "SEA"), 500 * K);
    assert.equal(books.balance("5000"), 0);
    agrees();
    //   2 x 900.00 + 950.00 = 2,750.00
    const dn = sales.deliver(so, "ana", [{ line: 0, qty: 2 * K, serials: [S(1), S(2)] }, { line: 1, qty: 1 * K, serials: [S(401)] }]);
    assert.ok(dn.ok, dn.why);
    assert.equal(books.balance("5000"), 275_000);
    clock.day = "2026-12-05";
    const inv = sales.invoice(so, "ana").id;
    assert.equal(sales.inv(inv).total, 360_000);
    // Returns: one of two must be named; a laptop that was never sent is refused; S0401 comes back at its own 950.00, S0002 at 900.00.
    const ret = (line, serials) => sales.returnGoods(inv, [{ line, qty: 1 * K, condition: "good", reason: "not_needed", ...(serials ? { serials } : {}) }], "ana");
    assert.equal(ret(0).why, "wh_why_serials");
    assert.equal(ret(0, [S(3)]).why, "so_why_not_sent");
    assert.equal(ret(0, [S(401)]).why, "so_why_not_sent", "that one went on the other line");
    assert.ok(ret(1).ok, "only one can have come back on this line");
    assert.equal(books.balance("5000"), 180_000);
    assert.ok(ret(0, [S(2)]).ok);
    assert.equal(books.balance("5000"), 90_000);
    assert.equal(ret(0, [S(2)]).why, "so_why_not_sent", "it is already back");
    assert.equal(st.layers.find((y) => y.serial === S(401) && y.qty).value, 95_000);
    // The warranty trail of S0002, and a serial already in stock is never received again.
    assert.deepEqual(st.trace(S(2)).map((m) => m.kind), ["receive", "deliver", "return_good"]);
    assert.equal(st.receive({ sku: "LAP", wh: "RED", qty: 1 * K, unitCost: 90_000, ref: "X", day: clock.day, serials: [S(2)] }).why, "wh_why_serial_twice");
    assert.equal(st.onHand("LAP", "SEA"), 499 * K);
    assert.equal(st.totalValue(), 45_410_000);
    agrees();
});
const sample = (name, n) => ({ name, legal_name: `${name} Sample Ltd`, tax_id: `TX${n}0001`, country: "GB", currency: "USD", terms: 30, bank: { iban: "GB33 BUKB 2020 1555 5555 55", holder: `${name} Sample Ltd` }, categories: ["hardware"] });
function sourcing(day, names) {
    const clock = { day }, s = new LiveSourcing(() => clock.day);
    s.people = PEOPLE;
    s.screening = new SandboxScreening();
    names.forEach((n, i) => { assert.ok(s.register(sample(n, i + 1), "ana").ok); s.tick(n, "tax_registration", "LODOC-t", "ana"); s.tick(n, "bank_letter", "LODOC-b", "ana"); s.screen(n); s.screeningAnswer(s.reg(n).screeningTicket, "clear"); assert.ok(s.approve(n, "johnny").ok); });
    return { clock, s, id: (n) => s.reg(n).id };
}
test("STK-09: a contested award: a conflict said late takes its scores with it, nobody conflicted decides, and a tie goes to the lower price", () => {
    const { clock, s, id } = sourcing("2026-12-01", ["Contoso", "Fabrikam", "Northwind"]);
    const ev = s.createEvent({ title: "Racks", kind: "rfq", lines: [{ sku: "RACK", qty: 100 * K, unit: "each" }], closes: "2026-12-10", priceWeight: 5_000, criteria: [{ key: "quality", weight: 5_000 }] }, "ana").id;
    for (const n of ["Contoso", "Fabrikam", "Northwind"])
        s.invite(ev, n);
    s.publish(ev, "ana");
    // Totals: Contoso 100 x 100.00 = 10,000.00; Fabrikam 12,500.00; Northwind 16,000.00.
    for (const [n, p] of [["Contoso", 10_000], ["Fabrikam", 12_500], ["Northwind", 16_000]])
        assert.ok(s.bid(ev, n, [{ price: p }]).ok);
    clock.day = "2026-12-11";
    assert.ok(s.open(ev, "ana", "li").ok);
    for (const w of ["li", "mia", "johnny"])
        assert.ok(s.declare(ev, w, []).ok);
    // Price points: Contoso 5,000; Fabrikam 5,000 x 10,000 / 12,500 = 4,000; Northwind 5,000 x 10,000 / 16,000 = 3,125.
    // Li gives Fabrikam 10 and the others 8; Mia gives Fabrikam 10 and the others 8. Johnny gives Fabrikam 1.
    const score = (who, c, f, n) => { for (const [k, v] of [["Contoso", c], ["Fabrikam", f], ["Northwind", n]])
        assert.ok(s.score(ev, who, k, "quality", v).ok); };
    score("li", 8, 10, 8);
    score("mia", 8, 10, 8);
    score("johnny", 8, 1, 8);
    // With Johnny: Fabrikam 5,000 x (10 + 10 + 1) / 30 = 3,500: 7,500. Contoso 5,000 + 5,000 x 24 / 30 = 9,000.
    assert.deepEqual(s.rank(ev).map((r) => [r.reg, r.points]), [[id("Contoso"), 9_000], [id("Fabrikam"), 7_500], [id("Northwind"), 7_125]]);
    // Johnny then says his brother works at Fabrikam. His 1 no longer counts: Fabrikam 4,000 + 5,000 = 9,000, level with Contoso. The tie
    // goes to the lower price, Contoso. He cannot take the conflict back, score Fabrikam, recommend it, or approve it.
    assert.ok(s.declare(ev, "johnny", ["Fabrikam"]).ok);
    assert.ok(s.declare(ev, "johnny", []).ok);
    assert.deepEqual(s.rank(ev).map((r) => [r.reg, r.points]), [[id("Contoso"), 9_000], [id("Fabrikam"), 9_000], [id("Northwind"), 7_125]]);
    assert.equal(s.score(ev, "johnny", "Fabrikam", "quality", 10).why, "sr_why_conflict");
    assert.equal(s.recommend(ev, "Fabrikam", "johnny", "Fastest").why, "sr_why_conflict_award");
    assert.equal(s.recommend(ev, "Fabrikam", "li").why, "sr_why_reason_not_best");
    assert.ok(s.recommend(ev, "Fabrikam", "li", "Same points, delivers two weeks sooner").ok);
    const term = { kind: "framework", from: "2027-01-01", to: "2027-12-31", cap: 1_250_000 };
    assert.equal(s.award(ev, "li", term).why, "so_why_own");
    assert.equal(s.award(ev, "johnny", term).why, "sr_why_conflict_award");
    const a = s.award(ev, "mia", term);
    assert.ok(a.ok, a.why);
    assert.equal(s.agreement(a.id).lines[0].price, 12_500);
});
test("STK-10: a framework agreement lived through: price and cap changes, a cap asked too late, a lapsed certificate, renewals and the scorecard", () => {
    const { clock, s, id } = sourcing("2026-12-01", ["Contoso", "Fabrikam"]);
    assert.ok(s.addCertificate("Contoso", { kind: "quality", number: "Q-1", expires: "2027-06-30" }).ok);
    const ag = s.directAgreement({ kind: "framework", reg: "Contoso", lines: [{ sku: "DOCK", price: 4_000, unit: "each" }], from: "2027-01-01", to: "2027-12-31", cap: 6_000_000 }, "ana", "johnny").id;
    assert.equal(s.release(ag, [{ sku: "DOCK", qty: 1 * K }], "2026-12-20", "ana").why, "sr_why_not_in_force");
    // January: 600 at 40.00 = 24,000.00.
    clock.day = "2027-01-10";
    const r1 = s.release(ag, [{ sku: "DOCK", qty: 600 * K }], "2027-02-10", "ana");
    assert.equal(r1.value, 2_400_000);
    // February: the price goes to 42.00 with a reason and a second person; what was ordered keeps its price. 500 x 42.00 = 21,000.00.
    const c1 = s.askChange(ag, "price", 4_200, "ana", "Aluminium went up", "DOCK").id;
    assert.equal(s.decideChange(c1, true, "ana").why, "so_why_own");
    assert.ok(s.decideChange(c1, true, "johnny").ok);
    clock.day = "2027-02-15";
    const r2 = s.release(ag, [{ sku: "DOCK", qty: 500 * K }], "2027-03-15", "ana");
    assert.equal(r2.value, 2_100_000);
    assert.deepEqual([s.agreement(ag).used, s.agreement(ag).version, s.releases[0].lines[0].price], [4_500_000, 2, 4_000]);
    // A cap of 50,000.00 is asked (45,000.00 used). Before anyone decides, 200 x 42.00 = 8,400.00 more is ordered: 53,400.00. The cap can
    // no longer be approved, since more than that is already ordered. It is rejected.
    const c2 = s.askChange(ag, "cap", 5_000_000, "ana", "Spend less").id;
    clock.day = "2027-03-01";
    const r3 = s.release(ag, [{ sku: "DOCK", qty: 200 * K }], "2027-04-01", "ana");
    assert.equal(r3.value, 840_000);
    assert.equal(s.decideChange(c2, true, "johnny").why, "sr_why_cap");
    assert.equal(s.agreement(ag).cap, 6_000_000);
    assert.ok(s.decideChange(c2, false, "johnny").ok);
    // 6,600.00 is left under 60,000.00: 158 x 42.00 = 6,636.00 is too much, 157 x 42.00 = 6,594.00 fits: 59,994.00 used.
    assert.equal(s.release(ag, [{ sku: "DOCK", qty: 158 * K }], "2027-05-01", "ana").why, "sr_why_over_cap");
    assert.equal(s.release(ag, [{ sku: "DOCK", qty: 157 * K }], "2027-05-01", "ana").value, 659_400);
    // Deliveries: 600 good on time; 480 good and 20 bad, on time; 200 good two days late; the last 157 on time.
    //   On time 3 of 4 = 7,500. Good 1,437 of 1,457 = 9,863 (0.98627). No bids were asked, so response is 0.
    //   Overall 7,500 x 40% + 9,863 x 40% + 0 = 3,000 + 3,945 (3,945.2) = 6,945.
    s.receiveRelease(r1.id, "2027-02-09", 600 * K, 0);
    s.receiveRelease(r2.id, "2027-03-15", 480 * K, 20 * K);
    s.receiveRelease(r3.id, "2027-04-03", 200 * K, 0);
    s.receiveRelease("REL-1004", "2027-05-01", 157 * K, 0);
    assert.equal(s.receiveRelease(r1.id, "2027-02-10", 1 * K, 0).why, "sr_why_more_in");
    assert.deepEqual(s.scorecard("Contoso"), { on_time: 7_500, quality: 9_863, response: 0, overall: 6_945, deliveries: 4 });
    // 1 July: the quality certificate lapsed yesterday. Nothing more is ordered and the item leaves the catalogue until it is renewed.
    clock.day = "2027-07-01";
    assert.equal(s.standing(s.reg("Contoso")), "certificate_expired");
    assert.deepEqual(s.catalogue(), []);
    const cap = s.askChange(ag, "cap", 8_000_000, "ana", "Second half").id;
    assert.ok(s.decideChange(cap, true, "johnny").ok);
    assert.equal(s.release(ag, [{ sku: "DOCK", qty: 10 * K }], "2027-08-01", "ana").why, "sr_why_not_eligible");
    s.addCertificate("Contoso", { kind: "quality", number: "Q-1", expires: "2028-06-30" });
    assert.equal(s.release(ag, [{ sku: "DOCK", qty: 10 * K }], "2027-08-01", "ana").value, 42_000);
    // A second supplier at 41.00 makes the item no longer single source. Spend for the year: Contoso 60,414.00 and Fabrikam 100 x 41.00 =
    // 4,100.00: 64,514.00. Contoso has 9,364 of 10,000 (0.93645), over 40%: flagged. The cheaper one is offered first.
    const b = s.directAgreement({ kind: "framework", reg: "Fabrikam", lines: [{ sku: "DOCK", price: 4_100, unit: "each" }], from: "2027-07-01", to: "2028-06-30", cap: 1_000_000 }, "ana", "johnny").id;
    s.release(b, [{ sku: "DOCK", qty: 100 * K }], "2027-08-01", "ana");
    const sp = s.spend("2027-01-01", "2027-12-31");
    assert.equal(sp.total, 6_451_400);
    assert.deepEqual(sp.bySupplier.map((x) => [x.reg, x.value, x.share, x.flagged]), [[id("Contoso"), 6_041_400, 9_364, true], [id("Fabrikam"), 410_000, 636, false]]);
    assert.equal(sp.byItem[0].singleSource, false);
    assert.equal(s.priceFor("DOCK").reg, id("Fabrikam"));
    clock.day = "2027-12-15";
    assert.deepEqual(s.renewals().map((x) => x.id), [ag]);
});
test("STK-11: one purchase order into two warehouses, in lots and serial numbers: taken whole or not at all, and never more than was ordered", () => {
    const clock = { day: "2026-12-01" }, books = new LiveBooks(PEOPLE), { st, agrees } = shop(books), sups = new LiveSuppliers(PEOPLE, books, () => clock.day), P = new LiveProcure(PEOPLE, books, st, sups, () => clock.day);
    st.addItem("VIAL", "Test vials", { tracking: "lot", expiry: true, costing: "fifo" });
    st.addItem("PUMP", "Pump", { tracking: "serial", costing: "fifo" });
    assert.ok(books.reps.setBudget("2026", "1200", 200_000).ok);
    const sup = sups.add({ name: "Contoso", legal_name: "Contoso Sample Ltd", tax_id: "GB123456789", country: "GB", currency: "USD", terms: 30, bank: { iban: "GB33 BUKB 2020 1555 5555 55", holder: "Contoso Sample Ltd" } }, "ana");
    assert.ok(sups.approve(sup.id, "johnny").ok);
    // 100 vials for Seattle and 50 for Redmond at 3.00, and 2 pumps at 400.00: 300.00 + 150.00 + 800.00 = 1,250.00.
    const pr = P.request({ supplier: "Contoso", lines: [{ sku: "VIAL", text: "Vials", account: "1200", qty: 100 * K, price: 300, wh: "SEA" }, { sku: "VIAL", text: "Vials", account: "1200", qty: 50 * K, price: 300, wh: "RED" }, { sku: "PUMP", text: "Pumps", account: "1200", qty: 2 * K, price: 40_000, wh: "SEA" }] }, "ana").id;
    P.submit(pr);
    assert.equal(P.total(P.req(pr)), 125_000);
    assert.ok(P.approve(pr, "owner").ok);
    const o = P.order(pr, "ana");
    assert.ok(o.ok, o.why);
    const po = o.id;
    P.confirm(po);
    const X = { expiry: "2027-12-31" };
    // The first line comes in two lots. 60 + 50 is more than the 100 ordered, however it is split.
    assert.equal(P.receive(po, [{ line: 0, qty: 60 * K, lot: "A", ...X }, { line: 0, qty: 50 * K, lot: "B", ...X }], "li").why, "pr_why_more_than_ordered");
    // One wrong line (the same pump number twice, or a lot without its expiry) and nothing of the delivery is taken.
    assert.equal(P.receive(po, [{ line: 0, qty: 60 * K, lot: "A", ...X }, { line: 2, qty: 2 * K, serials: ["P1", "P1"] }], "li").why, "wh_why_serial_twice");
    assert.equal(P.receive(po, [{ line: 2, qty: 2 * K, serials: ["P1", "P2"] }, { line: 0, qty: 60 * K, lot: "A" }], "li").why, "wh_why_expiry");
    assert.deepEqual([st.onHand("VIAL", "SEA"), st.onHand("PUMP", "SEA"), books.balance("1200"), P.receipts.length], [0, 0, 0, 0]);
    // Right: 60 of lot A, 40 of lot B and both pumps on one paper: 1,100.00. Then 50 for Redmond: 150.00.
    assert.equal(P.receive(po, [{ line: 0, qty: 60 * K, lot: "A", expiry: "2027-06-30" }, { line: 0, qty: 40 * K, lot: "B", ...X }, { line: 2, qty: 2 * K, serials: ["P1", "P2"] }], "li").id, P.receipts[0].no);
    assert.equal(books.balance("1200"), 110_000);
    assert.equal(P.po(po).state, "part_received");
    assert.ok(P.receive(po, [{ line: 1, qty: 50 * K, lot: "C", ...X }], "li").ok);
    assert.equal(P.po(po).state, "received");
    assert.deepEqual([st.onHand("VIAL", "SEA"), st.onHand("VIAL", "RED"), books.balance("2010")], [100 * K, 50 * K, 125_000]);
    agrees();
    // Back to the supplier: 10 of lot B (not the older A), and pump P2: which one is named, never guessed. 30.00 + 400.00 less is owed.
    assert.ok(P.sendBack(po, 0, 10 * K, "Cracked", "ana", { lot: "B" }).ok);
    assert.equal(P.sendBack(po, 2, 1 * K, "Noisy", "ana").why, "wh_why_serials");
    assert.ok(P.sendBack(po, 2, 1 * K, "Noisy", "ana", { serials: ["P2"] }).ok);
    assert.deepEqual([st.lotQty("VIAL", "SEA", "A"), st.lotQty("VIAL", "SEA", "B"), st.trace("P2").map((m) => m.kind).join()], [60 * K, 30 * K, "receive,adjust"]);
    assert.equal(books.balance("2010"), 82_000);
    assert.equal(books.balance("1200"), 82_000);
    agrees();
    // The replacement pump completes the order; one more is refused.
    assert.ok(P.receive(po, [{ line: 2, qty: 1 * K, serials: ["P3"] }], "li").ok);
    assert.equal(P.receive(po, [{ line: 2, qty: 1 * K, serials: ["P4"] }], "li").ok, false);
    assert.equal(books.balance("1200"), 122_000);
});
test("STK-12: a part is recalled in the middle of a production run: the run goes on without it, and the finished lot is traced and held", () => {
    const clock = { day: "2027-02-01" }, books = new LiveBooks(PEOPLE), { st, buy, agrees } = shop(books);
    const mk = new LiveMaking([...PEOPLE, { id: "raj", role: "staff" }], st, { post: (o) => books.production(o), writeOff: (o) => books.stockDifference(o), late: (o) => books.stockCost(o) }, () => clock.day);
    st.addItem("CELL", "Battery cell", { tracking: "lot", costing: "fifo" });
    st.addItem("CASE", "Case");
    st.addItem("PACK", "Battery pack", { tracking: "lot", costing: "fifo" });
    buy({ sku: "CELL", wh: "SEA", qty: 100 * K, unitCost: 400, ref: "G1", day: clock.day, lot: "C1" });
    buy({ sku: "CELL", wh: "SEA", qty: 100 * K, unitCost: 440, ref: "G2", day: clock.day, lot: "C2" });
    buy({ sku: "CASE", wh: "SEA", qty: 50 * K, unitCost: 510, ref: "G3", day: clock.day });
    assert.ok(mk.setCentre({ code: "ASM", name: "Assembly", rate: 4_000 }, "johnny").ok);
    mk.setPrice({ sku: "CELL", price: 400, source: "Quote" }, "ana");
    mk.setPrice({ sku: "CASE", price: 500, source: "Quote" }, "ana");
    // 10 packs: 40 cells 160.00, 10 cases 50.00, 2 h at 40.00 = 80.00, overhead 10% of 210.00 = 21.00: 311.00, 31.10 each.
    const b = mk.addBom({ product: "PACK", lot: 10 * K, comps: [{ sku: "CELL", qty: 40 * K, lossBp: 0 }, { sku: "CASE", qty: 10 * K, lossBp: 0 }], steps: [{ centre: "ASM", setup: 0, run: 2 * K }], overheadBp: 1_000, checks: [{ name: "Volts", unit: "V", min: 11_800, max: 12_600 }] }, "ana");
    assert.ok(b.ok, b.why);
    assert.ok(mk.releaseBom(b.id, "johnny").ok);
    const roll = mk.rollUp("PACK", "ana");
    assert.equal(roll.value, 3_110);
    assert.ok(mk.releaseCost(roll.id, "johnny").ok);
    const mo = mk.plan({ product: "PACK", qty: 20 * K, wh: "SEA", due: "2027-02-10" }, "ana").id;
    assert.ok(mk.release(mo, "johnny").ok);
    // Half the cells go in: 40 of C1 = 160.00. Then the maker recalls C1. The other 60 are held, and the run takes 40 of C2 = 176.00.
    assert.equal(mk.issue(mo, "CELL", 40 * K, "raj").value, 16_000);
    assert.ok(st.recallLot({ sku: "CELL", lot: "C1", why: "Overheats", day: clock.day }, "johnny").ok);
    assert.equal(mk.issue(mo, "CELL", 40 * K, "raj", { lot: "C1" }).why, "wh_why_lot_short");
    assert.equal(mk.issue(mo, "CELL", 101 * K, "raj").why, "st_why_short");
    assert.equal(mk.issue(mo, "CELL", 40 * K, "raj").value, 17_600);
    assert.equal(mk.issue(mo, "CASE", 20 * K, "raj").value, 10_200);
    assert.equal(mk.time(mo, "ASM", 4_500, "raj").value, 18_000);
    // Work in progress: 160.00 + 176.00 + 102.00 = 438.00, overhead 43.80, time 180.00: 661.80. 20 packs at 31.10 = 622.00 come in, on hold.
    assert.equal(mk.wip(mk.order(mo)), 66_180);
    const out = mk.output(mo, 20 * K, 0, "raj", { lot: "P1" });
    assert.equal(out.value, 62_200);
    assert.equal(st.available("PACK", "SEA"), 0);
    // 39.80 is left: cells' price 336.00 - 320.00 = 16.00; cases' price 102.00 - 100.00 = 2.00; time 20.00; overhead 43.80 - 42.00 = 1.80.
    mk.finish(mo, "raj");
    const v = mk.close(mo, "owner");
    assert.equal(v.value, 3_980);
    assert.deepEqual(mk.order(mo).variance.rows.map((r) => [r.kind, r.ref, r.amount]), [["material_price", "CELL", 1_600], ["material_price", "CASE", 200], ["time", "ASM", 2_000], ["overhead", "", 180]]);
    // Forward: where did C1 go? Into this order, and from it into pack lot P1. Back: P1 was made from C1 and C2.
    const used = st.trace("C1").filter((m) => m.kind === "to_production").map((m) => m.ref.split("/")[0]);
    assert.deepEqual(used, [mo]);
    assert.deepEqual(mk.order(used[0]).outputs.map((x) => x.lot), ["P1"]);
    assert.deepEqual(mk.madeFrom("P1").filter((x) => x.sku === "CELL").flatMap((x) => x.lots), ["C1", "C2"]);
    assert.deepEqual(st.whereLot("CELL", "C1"), { came: 100 * K, here: [{ wh: "SEA", qty: 60 * K }], road: 0, out: [{ kind: "to_production", qty: 40 * K }], balance: 0 });
    // The pack lot passes its own voltage check, but is recalled first: passing does not let it go while the recall stands.
    assert.ok(st.recallLot({ sku: "PACK", lot: "P1", why: "Contains recalled cells", day: clock.day }, "johnny").ok);
    const qc = mk.inspections[0].id;
    assert.equal(mk.inspect(qc, { Volts: 12_100 }, 0, "", "raj").why, "fa_why_own");
    assert.ok(mk.inspect(qc, { Volts: 12_100 }, 0, "", "li").ok);
    assert.equal(st.available("PACK", "SEA"), 0);
    const h = st.hold({ ref: "SO-1", sku: "PACK", wh: "SEA", qty: 5 * K });
    assert.deepEqual([h.held, h.backorder], [0, 5 * K]);
    // The maker clears P1 after tests: Mia, not Johnny, ends the hold, and the waiting order gets its 5.
    assert.ok(st.endRecall({ sku: "PACK", lot: "P1", why: "Tested safe", day: clock.day }, "mia").ok);
    assert.equal(st.held("PACK", "SEA"), 5 * K);
    assert.equal(st.available("CELL", "SEA"), 60 * K, "C1 is still held");
    agrees();
});
test("STK-13: 5,000 items in 4 warehouses and 40,000 moves agree with an independent calculation, item by item, in seconds", () => {
    // The independent calculation is written the plain way: each place is a list of (quantity, value) and every share is rounded half up
    // with big integers. It shares no code with the engine.
    const div = (a, b, c) => Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));
    const own = new Map(), at = (k) => { let a = own.get(k); if (!a)
        own.set(k, a = []); return a; };
    let seed = 20_261_224;
    const rnd = (n) => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return Math.floor(seed / 65_536) % n; };
    const st = new LiveStock(), WH = ["W1", "W2", "W3", "W4"], N = 5_000;
    WH.forEach((w) => st.addWarehouse(w, w));
    for (let i = 0; i < N; i++)
        st.addItem(`I${i}`, `Item ${i}`, { costing: i % 2 ? "fifo" : "average" });
    const take = (k, q, fifo) => {
        const a = at(k);
        let v = 0;
        if (fifo) {
            while (q) {
                const b = a[0], t = Math.min(q, b.q), p = t === b.q ? b.v : div(b.v, t, b.q);
                b.q -= t;
                b.v -= p;
                q -= t;
                v += p;
                if (!b.q)
                    a.shift();
            }
            return v;
        }
        const Q = a.reduce((s, b) => s + b.q, 0), V = a.reduce((s, b) => s + b.v, 0);
        v = q === Q ? V : div(V, q, Q);
        own.set(k, Q === q ? [] : [{ q: Q - q, v: V - v }]);
        return v;
    };
    let bought = 0, sold = 0, moves = 0;
    const started = Date.now();
    for (let n = 0; moves < 40_000; n++) {
        const i = rnd(N), sku = `I${i}`, wh = WH[rnd(4)], k = `${sku}@${wh}`, fifo = i % 2 === 1, have = at(k).reduce((s, b) => s + b.q, 0), kind = rnd(10);
        if (kind < 5 || !have) {
            const q = (1 + rnd(40)) * K + rnd(1_000), c = 50 + rnd(5_000), r = st.receive({ sku, wh, qty: q, unitCost: c, ref: `G${n}`, day: "2026-12-01" }), v = div(q, c, 1_000);
            assert.equal(r.cost, v);
            at(k).push({ q, v });
            bought += v;
        }
        else if (kind < 9) {
            const q = 1 + rnd(have), v = take(k, q, fifo), r = st.sell({ sku, wh, qty: q, ref: `P${n}`, day: "2026-12-02" });
            assert.equal(r.cost, v, `sale ${n}`);
            sold += v;
        }
        else {
            const to = WH[(WH.indexOf(wh) + 1) % 4], q = 1 + rnd(have), before = fifo ? at(k).map((b) => ({ ...b })) : [], v = take(k, q, fifo), r = st.ship({ from: wh, to, day: "2026-12-02", lines: [{ sku, qty: q }] }, "ana");
            assert.equal(r.value, v, `transfer ${n}`);
            assert.equal(st.receiveTransfer(r.id, [{ line: 0, qty: q }], "2026-12-03").value, v);
            const dest = at(`${sku}@${to}`);
            if (!fifo)
                dest.push({ q, v });
            else {
                let left = q;
                for (const b of before) {
                    if (!left)
                        break;
                    const t = Math.min(left, b.q);
                    dest.push({ q: t, v: t === b.q ? b.v : div(b.v, t, b.q) });
                    left -= t;
                }
            }
            if (fifo)
                own.set(`${sku}@${to}`, []); // the arrival's place in the queue is the engine's own rule, so this place is read back below
            if (fifo)
                own.set(`${sku}@${to}`, st.layers.filter((y) => y.sku === sku && y.wh === to && y.qty > 0).sort((a, b) => a.seq - b.seq).map((y) => ({ q: y.qty, v: y.value })));
        }
        moves++;
    }
    const took = Date.now() - started;
    assert.ok(took < 20_000, `40,000 moves took ${took} ms`);
    // Every place agrees in quantity and value; what was bought is what was sold and what is left; the engine's layers agree with its totals.
    for (const [k, a] of own) {
        const [sku, wh] = k.split("@");
        assert.deepEqual([st.onHand(sku, wh), st.value(sku, wh)], [a.reduce((s, b) => s + b.q, 0), a.reduce((s, b) => s + b.v, 0)], k);
    }
    assert.equal(st.totalValue(), bought - sold);
    assert.equal(st.inTransit(), 0);
    assert.equal(st.reconcile({ stock: bought - sold, transit: 0 }).layersAgree, true);
});
test("STK-14: three vans on the road: loaded by the oldest cost, one box lost, one van oversold and topped up, and the month closes to the cent", () => {
    const books = new LiveBooks(PEOPLE), { st, buy, sell, move, arrive, agrees } = shop(books);
    for (const v of ["VAN-1", "VAN-2", "VAN-3"])
        st.addWarehouse(v, v, "van");
    st.addItem("FILTER", "Air filter", { costing: "fifo" });
    // 100 at 8.00, 100 at 8.50 and 100 at 9.00: 2,550.00.
    for (const [i, c] of [[1, 800], [2, 850], [3, 900]])
        buy({ sku: "FILTER", wh: "SEA", qty: 100 * K, unitCost: c, ref: `G${i}`, day: `2026-12-0${i}` });
    // Van 1 takes 120: 800.00 + 20 x 8.50 = 970.00. Van 2 takes 120: 80 x 8.50 + 40 x 9.00 = 1,040.00. Van 3 asks for 80 on two lines, but
    // 60 are left: it gets 60 x 9.00 = 540.00.
    const t1 = move("SEA", "VAN-1", "FILTER", 120 * K, "2026-12-04"), t2 = move("SEA", "VAN-2", "FILTER", 120 * K, "2026-12-04");
    assert.deepEqual([t1.value, t2.value], [97_000, 104_000]);
    assert.equal(st.ship({ from: "SEA", to: "VAN-3", day: "2026-12-04", lines: [{ sku: "FILTER", qty: 40 * K }, { sku: "FILTER", qty: 40 * K }] }, "ana").why, "st_why_short");
    assert.equal(st.onHand("FILTER", "SEA"), 60 * K);
    const t3 = move("SEA", "VAN-3", "FILTER", 60 * K, "2026-12-04");
    assert.equal(t3.value, 54_000);
    agrees();
    arrive(t1.id, 120 * K, "2026-12-05");
    arrive(t3.id, 60 * K, "2026-12-05");
    // Van 2 counts 110: the same line typed twice (60 and 60) is refused; 110 arrive = 680.00 + 30 x 9.00 = 950.00. The other 10 (90.00) are lost:
    // Ana, who loaded the van, cannot close it; Johnny does.
    assert.equal(st.receiveTransfer(t2.id, [{ line: 0, qty: 60 * K }, { line: 0, qty: 61 * K }], "2026-12-05").why, "pr_why_more_than_ordered");
    assert.equal(arrive(t2.id, 110 * K, "2026-12-05").value, 95_000);
    assert.equal(st.closeTransfer(t2.id, "ana").why, "so_why_own");
    const lost = st.closeTransfer(t2.id, "johnny");
    assert.equal(lost.value, 9_000);
    assert.ok(books.stockDifference({ date: "2026-12-06", ref: t2.id, amount: -9_000, by: "ana", approvedBy: "johnny", transit: true }).ok);
    agrees();
    // Van 1 sells 100 (800.00) and brings 20 back (170.00). Van 2 sells 80 (680.00). Van 3 sells 65 with 60 on board: 540.00 + 5 x 9.00 = 585.00.
    assert.equal(sell({ sku: "FILTER", wh: "VAN-1", qty: 100 * K, ref: "V1", day: "2026-12-10" }).cost, 80_000);
    const b = move("VAN-1", "SEA", "FILTER", 20 * K, "2026-12-11");
    assert.equal(arrive(b.id, 20 * K, "2026-12-11").value, 17_000);
    assert.equal(sell({ sku: "FILTER", wh: "VAN-2", qty: 80 * K, ref: "V2", day: "2026-12-10" }).cost, 68_000);
    const s3 = sell({ sku: "FILTER", wh: "VAN-3", qty: 65 * K, ref: "V3", day: "2026-12-10" });
    assert.deepEqual([s3.cost, s3.flagged], [58_500, true]);
    // Van 3 is topped up with those 20 at 8.50. 5 settle what was oversold: 42.50 against 45.00 charged, so 2.50 less cost. 15 are left, 127.50.
    const top = move("SEA", "VAN-3", "FILTER", 20 * K, "2026-12-12"), a = arrive(top.id, 20 * K, "2026-12-12");
    assert.deepEqual([a.value, a.costDiff], [17_000, -250]);
    assert.equal(st.value("FILTER", "VAN-3"), 12_750);
    assert.equal(st.flags.filter((f) => f.open).length, 0);
    // The month: 2,550.00 bought = 2,062.50 cost of goods (800.00 + 680.00 + 585.00 - 2.50) + 90.00 lost + 397.50 on the vans (30 x 9.00 + 127.50).
    assert.deepEqual([books.balance("5000"), books.balance("5010"), books.balance("1200"), books.balance("1210")], [206_250, 9_000, 39_750, 0]);
    agrees();
});
