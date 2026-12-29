/** Johnny's task STK-02 (catalog/requirements.v1.json): "Supply planning and warehouse execution", at Microsoft with invented sample
 *  items and figures. MRP for 300 items with safety stock and lead times, landed cost on an import, wave picking in a bin-managed
 *  warehouse, an engineering change, and a maintenance work order using spares. Passes when planned orders match the independent MRP
 *  run, landed cost reaches stock value, picks never exceed stock, and the work order's cost settles to the asset. Proves PLN-001,
 *  PLN-002, WH-003, MFG-003 and EAM-001. Every expected figure is worked by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
import { LiveSuppliers } from "../src/suplive.js";
import { LiveProcure } from "../src/p2plive.js";
import { LiveMaking } from "../src/makinglive.js";
import { LiveFixed } from "../src/fixlive.js";
import { LivePlanning, LiveLanded, plAdd, plDoors, plNet } from "../src/planlive.js";
import { LiveFloor } from "../src/floorlive.js";
import { LiveCare, LiveChanges } from "../src/carelive.js";
const DAY = "2026-12-23", P = [{ id: "owner", role: "owner" }, { id: "johnny", role: "manager" }, { id: "mia", role: "stock_staff" }, { id: "ana", role: "staff" }, { id: "raj", role: "accountant" }];
const K = 1000;
/** The independent run: one calendar day at a time, with no shared code, for the same rules. */
function byDay(s, needs, supplies, today, horizon) {
    const out = [], left = supplies.map((x) => ({ ...x })).sort((a, b) => (a.day + a.ref < b.day + b.ref ? -1 : 1));
    let have = s.onHand;
    for (let i = 0, d = today; i <= horizon; i++, d = plAdd(d, 1)) {
        for (const x of left)
            if (x.qty && x.day <= d) {
                have += x.qty;
                x.qty = 0;
            }
        const asked = needs.filter((n) => n.day === d || (i === 0 && n.day < d)).reduce((a, n) => a + n.qty, 0);
        if (!asked && i)
            continue;
        have -= asked;
        for (const x of left)
            if (x.qty && have < s.safety) {
                have += x.qty;
                x.qty = 0;
            }
        if (have >= s.safety)
            continue;
        let q = s.safety - have;
        if (s.rule === "fixed" && q < s.size)
            q = s.size;
        if (s.rule === "multiple")
            while (q % s.size)
                q++;
        if (s.rule === "period")
            for (let k = 1; k < s.days; k++)
                q += needs.filter((n) => n.day === plAdd(d, k)).reduce((a, n) => a + n.qty, 0);
        const st = plAdd(d, -s.lead);
        out.push({ qty: q, need: d, start: st < today ? today : st });
        have += q;
    }
    return out;
}
test("STK-02 planning: 300 items match an independent run, parts follow their products, and a plan orders nothing by itself", () => {
    // By hand first. 100 on hand, safety 20, lead 7 days. Needs: 50 on 30 December, 60 on 6 January; 10 arrive on 2 January.
    // 30 Dec: 100 - 50 = 50, fine. 2 Jan: 60. 6 Jan: 60 - 60 = 0, under 20: short 20, needed 6 January, started 30 December.
    const base = { onHand: 100 * K, safety: 20 * K, lead: 7, rule: "exact", size: 0, days: 0 }, N = [{ day: "2026-12-30", qty: 50 * K, ref: "A" }, { day: "2027-01-06", qty: 60 * K, ref: "B" }], S = [{ ref: "PO", sku: "", wh: "", day: "2027-01-02", qty: 10 * K }];
    assert.deepEqual(plNet(base, N, S, DAY).planned, [{ qty: 20 * K, need: "2027-01-06", start: "2026-12-30", short: 20 * K, late: false, pegs: ["B"] }]);
    assert.equal(plNet({ ...base, rule: "multiple", size: 12 * K }, N, S, DAY).planned[0].qty, 24 * K, "whole boxes of 12");
    assert.equal(plNet({ ...base, rule: "fixed", size: 50 * K }, N, S, DAY).planned[0].qty, 50 * K);
    assert.deepEqual([plNet({ ...base, lead: 20 }, N, S, DAY).planned[0].late, plNet({ ...base, lead: 20 }, N, S, DAY).planned[0].start], [true, DAY], "17 December has passed: it starts today and is late");
    // The 10 come on 10 January instead: they are asked for sooner (to 6 January) before 10 more are planned. With nothing needed they are not needed.
    const late = plNet(base, N, [{ ...S[0], day: "2027-01-10" }], DAY);
    assert.deepEqual([late.sooner, late.planned[0].qty], [[{ ref: "PO", day: "2027-01-10", to: "2027-01-06" }], 20 * K]);
    assert.deepEqual(plNet(base, [], S, DAY).spare, ["PO"]);
    // 300 items, every rule, their needs and supplies made by a fixed formula, through the engine and through the day-by-day run.
    const stock = new LiveStock(), needs = [], supplies = [], plan = new LivePlanning(P, stock, { needs: () => needs, supplies: () => supplies }, () => DAY), rules = ["exact", "fixed", "multiple", "period"];
    let x = 20261223;
    const r = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor(x / 65536) % n; };
    stock.addWarehouse("SEA", "Seattle");
    for (let i = 0; i < 300; i++) {
        const sku = `IT-${String(i).padStart(3, "0")}`;
        stock.addItem(sku, sku);
        const have = r(80);
        if (have)
            assert.ok(stock.receive({ sku, wh: "SEA", qty: have * K, unitCost: 100, ref: `R${i}`, day: "2026-12-01" }).ok);
        const rule = rules[i % 4];
        assert.ok(plan.set({ sku, wh: "SEA", lead: r(45), safety: r(20) * K, rule, size: (5 + r(30)) * K, days: 7 + r(21), supplier: "Contoso", price: 100 }, "mia").ok);
        for (let k = 0; k < 8; k++)
            needs.push({ sku, wh: "SEA", day: plAdd(DAY, r(160)), qty: (1 + r(25)) * K, ref: `SO-${i}-${k}` });
        for (let k = 0; k < 2; k++)
            supplies.push({ ref: `PO-${i}-${k}`, sku, wh: "SEA", day: plAdd(DAY, r(120)), qty: (1 + r(40)) * K });
    }
    assert.equal(plan.run("raj").why, "fa_why_role");
    assert.ok(plan.run("mia").ok);
    const run = plan.latest();
    let lines = 0;
    for (const s of plan.settings) {
        const mine = run.lines.filter((l) => l.sku === s.sku).map(({ qty, need, start }) => ({ qty, need, start })), other = byDay({ ...s, onHand: stock.onHand(s.sku, "SEA") }, needs.filter((n) => n.sku === s.sku), supplies.filter((n) => n.sku === s.sku), DAY, 182);
        assert.deepEqual(mine, other, s.sku);
        lines += other.length;
    }
    assert.equal(run.lines.length, lines);
    assert.ok(lines > 600, String(lines));
    assert.equal(plan.released.length, 0);
});
test("STK-02 planning through the real doors: a product's parts, a forecast, release, and nothing planned twice", () => {
    const clock = { day: DAY }, books = new LiveBooks(P), stock = new LiveStock(), sups = new LiveSuppliers(P, books, () => clock.day), proc = new LiveProcure(P, books, stock, sups, () => clock.day), mk = new LiveMaking(P, stock, null, () => clock.day), eng = new LiveChanges(mk, () => clock.day);
    stock.addWarehouse("SEA", "Seattle");
    for (const s of ["DESK", "TOP", "LEG", "LEG2"])
        stock.addItem(s, s);
    const c = sups.add({ name: "Contoso", legal_name: "Contoso Ltd", tax_id: "GB123456789", country: "GB", currency: "USD", terms: 30, bank: { iban: "GB82 WEST 1234 5698 7654 32", holder: "Contoso Ltd" } }, "ana");
    const ca = sups.approve(c.id, "johnny");
    assert.ok(c.ok && ca.ok, c.why ?? ca.why);
    mk.setCentre({ code: "ASM", name: "Assembly", rate: 6000 }, "johnny");
    mk.setPrice({ sku: "TOP", price: 5000, source: "Quote" }, "ana");
    mk.setPrice({ sku: "LEG", price: 1000, source: "Quote" }, "ana");
    mk.setPrice({ sku: "LEG2", price: 900, source: "Quote" }, "ana");
    const steps = [{ centre: "ASM", setup: 0, run: 500 }], b = mk.addBom({ product: "DESK", lot: K, comps: [{ sku: "TOP", qty: K, lossBp: 0 }, { sku: "LEG", qty: 4 * K, lossBp: 0 }], steps }, "ana");
    assert.ok(mk.releaseBom(b.id, "johnny").ok);
    assert.ok(mk.releaseCost(mk.rollUp("DESK", "ana").id, "johnny").ok);
    stock.receive({ sku: "LEG", wh: "SEA", qty: 100 * K, unitCost: 1000, ref: "G1", day: DAY });
    const plan = new LivePlanning(P, stock, plDoors({ stock, procure: proc, making: mk, parts: eng.parts, today: () => clock.day }), () => clock.day);
    assert.ok(plan.set({ sku: "DESK", wh: "SEA", source: "make", lead: 5 }, "mia").ok);
    for (const s of ["TOP", "LEG", "LEG2"])
        assert.ok(plan.set({ sku: s, wh: "SEA", lead: 10, supplier: "Contoso", price: 1000 }, "mia").ok);
    assert.equal(plan.forecast({ sku: "DESK", wh: "SEA", month: "2027-02" }, "mia").why, "sn_why_history", "no past months: no forecast");
    assert.equal(plan.forecast({ sku: "DESK", wh: "SEA", month: "2027-02", qty: 30 * K }, "mia").why, "ct_why_reason");
    assert.ok(plan.forecast({ sku: "DESK", wh: "SEA", month: "2027-02", qty: 30 * K, reason: "New office" }, "mia").ok);
    // 30 desks for 1 February, started 5 days before, 27 January. Parts for 27 January: 30 tops, started 17 January; 120 legs less the 100 here = 20.
    assert.ok(plan.run("mia").ok);
    const L = plan.latest().lines;
    assert.deepEqual(L.map((l) => [l.sku, l.source, l.qty / K, l.need, l.start]), [["DESK", "make", 30, "2027-02-01", "2027-01-27"], ["LEG", "buy", 20, "2027-01-27", "2027-01-17"], ["TOP", "buy", 30, "2027-01-27", "2027-01-17"]]);
    assert.deepEqual([proc.reqs.length, mk.orders.length], [0, 0], "the plan ordered nothing");
    assert.equal(plan.release(L[2].id, "mia").why, "so_why_role");
    assert.ok(plan.release(L[2].id, "johnny").ok);
    assert.equal(plan.release(L[2].id, "johnny").why, "acl_why_state");
    assert.ok(plan.release(L[0].id, "johnny").ok);
    assert.deepEqual([proc.reqs[0].state, proc.reqs[0].lines[0].qty, mk.orders[0].due], ["submitted", 30 * K, "2027-02-01"], "the request still needs its own approval");
    assert.ok(plan.run("mia").ok);
    assert.deepEqual(plan.latest().lines.map((l) => [l.sku, l.qty / K]), [["LEG", 20]], "what was released counts as coming, once");
    clock.day = "2026-12-24";
    assert.equal(plan.release(plan.latest().lines[0].id, "johnny").why, "sn_why_old_run");
});
test("STK-02 landed cost: freight and duty join the import's stock value to the cent, and too high a bill waits", () => {
    const books = new LiveBooks(P), stock = new LiveStock(), land = new LiveLanded(P, stock, () => books, () => DAY);
    stock.addWarehouse("SEA", "Seattle");
    stock.addItem("CAM", "Camera");
    stock.addItem("MIC", "Microphone", { costing: "fifo" });
    // 100 cameras at 60.00 = 6,000.00 and 300 microphones at 10.00 = 3,000.00: 9,000.00 in stock.
    const inn = (sku, qty, unitCost) => { const r = stock.receive({ sku, wh: "SEA", qty: qty * K, unitCost, ref: "GRN-1", day: DAY }); assert.ok(r.ok, r.why); assert.ok(books.stockIn({ date: DAY, ref: `GRN-1/${sku}`, amount: r.cost, way: "credit", supplier: "Contoso", by: "ana" }).ok); };
    inn("CAM", 100, 6000);
    inn("MIC", 300, 1000);
    const h = stock.hold({ ref: "SO-1", sku: "CAM", wh: "SEA", qty: 40 * K }), d = stock.deliver({ holdId: h.id, qty: 40 * K, ref: "DN-1", day: DAY });
    assert.ok(books.stockCost({ date: DAY, ref: "DN-1", amount: d.cost, by: "ana" }).ok); // 40 cameras gone: 2,400.00
    const bal = (a) => books.entries.flatMap((e) => e.lines).filter(([x]) => x === a).reduce((s, [, x, y]) => s + x - y, 0);
    assert.deepEqual([bal("1200"), stock.totalValue(), bal("5000")], [660_000, 660_000, 240_000]);
    const o = land.open({ name: "Shenzhen, December", basis: "value", receipts: ["GRN-1"], charges: [{ kind: "freight", carrier: "Fabrikam Freight", agreed: 90_000 }, { kind: "duty", carrier: "Customs", agreed: 45_001 }] }, "ana");
    assert.equal(o.why, "fa_why_role");
    const no = land.open({ name: "Shenzhen, December", basis: "value", receipts: ["GRN-1"], charges: [{ kind: "freight", carrier: "Fabrikam Freight", agreed: 90_000 }, { kind: "duty", carrier: "Customs", agreed: 45_001 }] }, "raj").id;
    // Freight agreed at 900.00, billed 930.00: 30.00 over, more than 2% (18.00): it waits. Sent back, billed right at 900.00.
    assert.equal(land.bill(no, 0, { number: "FF-1", amount: 93_000 }, "raj").value, 3_000);
    assert.equal(books.bills.length, 0);
    assert.equal(land.accept(no, 0, "raj", "ok").why, "acl_why_own");
    assert.ok(land.sendBack(no, 0, "raj", "Agreed 900.00").ok);
    assert.ok(land.bill(no, 0, { number: "FF-2", amount: 90_000 }, "raj").ok);
    assert.equal(land.share(no, 0, "raj").why, "sn_why_bill", "not before the bill is approved");
    assert.equal(stock.totalValue(), 660_000);
    const ab = books.approveBill(books.bills[0].id, "owner");
    assert.ok(ab.ok, ab.why ?? "");
    assert.ok(land.share(no, 0, "raj").ok);
    assert.equal(land.share(no, 0, "raj").why, "acl_why_state");
    // By value, 6,000 : 3,000. Cameras 600.00, of which 60 of 100 are here: 360.00 on the shelf, 240.00 to cost of goods. Microphones 300.00, all here.
    assert.deepEqual([land.shipment(no).charges[0].shares, land.shipment(no).charges[0].kept, land.shipment(no).charges[0].gone], [[60_000, 30_000], 66_000, 24_000]);
    assert.deepEqual([stock.value("CAM", "SEA"), stock.value("MIC", "SEA")], [396_000, 330_000]);
    assert.deepEqual([bal("1200"), stock.totalValue(), bal("5000")], [726_000, 726_000, 264_000]);
    // Duty 450.01: cameras 300.01 (300.0067 rounded), microphones the other 150.00. Of 300.01, 60% is 180.01 here and 120.00 gone.
    assert.ok(land.bill(no, 1, { number: "D-1", amount: 45_001 }, "raj").ok);
    const a2 = books.approveBill(books.bills[1].id, "johnny");
    assert.ok(a2.ok, a2.why ?? "");
    assert.ok(land.share(no, 1, "raj").ok);
    assert.deepEqual([land.shipment(no).charges[1].shares, stock.value("CAM", "SEA"), stock.value("MIC", "SEA")], [[30_001, 15_000], 414_001, 345_000]);
    assert.deepEqual([bal("1200"), stock.totalValue(), bal("5000")], [759_001, 759_001, 276_000], "the books and the stock agree");
    assert.equal(stock.avgCost("CAM", "SEA"), 6_900, "4,140.01 for 60 cameras");
});
test("STK-02 warehouse: directed put-away, a wave, picks that never exceed a bin, units, labels and dispatch of exactly what was picked", () => {
    const stock = new LiveStock(), fl = new LiveFloor(P, stock, () => DAY);
    stock.addWarehouse("SEA", "Seattle");
    for (const b of ["IN", "A1", "A2", "B1", "OUT"])
        stock.addBin("SEA", b[0], b);
    for (const [bin, kind, seq, room] of [["IN", "receiving", 0, 0], ["A1", "pick", 10, 30], ["A2", "pick", 20, 30], ["B1", "bulk", 30, 100], ["OUT", "dispatch", 99, 0]])
        assert.ok(fl.setBin({ wh: "SEA", bin, kind, seq, room: room * K }, "mia").ok);
    stock.addItem("MILK", "Milk", { tracking: "lot", expiry: true });
    stock.addItem("CUP", "Cups");
    const rc = (sku, qty, lot = "", expiry = "") => { assert.ok(stock.receive({ sku, wh: "SEA", qty: qty * K, unitCost: 100, ref: `G-${sku}${lot}`, day: DAY, bin: "IN", ...(lot ? { lot, expiry } : {}) }).ok); };
    rc("MILK", 40, "L1", "2027-01-31");
    rc("MILK", 20, "L2", "2027-01-15");
    rc("CUP", 50);
    // Bins hold one item and lot. L1: 30 in A1, 10 in A2. L2: B1 (20). Cups: no empty bin is left, all 50 stay at receiving.
    const p = fl.putAway("SEA", "ana");
    assert.deepEqual([p.value, p.left], [3, [{ sku: "CUP", qty: 50 * K }]]);
    assert.deepEqual(fl.tasks.map((t) => [t.lot, t.to, t.qty / K]), [["L1", "A1", 30], ["L1", "A2", 10], ["L2", "B1", 20]]);
    assert.equal(fl.putAway("SEA", "ana").value, 0, "nothing is sent twice");
    assert.equal(fl.put("PUT-1001", { bin: "A2", item: "MILK" }, "ana").why, "sn_why_scan_bin");
    assert.equal(fl.put("PUT-1001", { bin: "A1", item: "CUP" }, "ana").why, "sn_why_scan_item");
    for (const t of fl.tasks)
        assert.ok(fl.put(t.id, { bin: t.to, item: "MILK" }, "ana").ok);
    const v = stock.totalValue();
    stock.hold({ ref: "SO-1", sku: "MILK", wh: "SEA", qty: 25 * K });
    stock.hold({ ref: "SO-2", sku: "MILK", wh: "SEA", qty: 50 * K });
    assert.equal(fl.plan({ wh: "SEA", name: "Noon", orders: ["SO-9"] }, "mia").why, "so_why_nothing_held");
    const w = fl.plan({ wh: "SEA", name: "Noon", orders: ["SO-1", "SO-2"] }, "mia").id;
    assert.equal(fl.plan({ wh: "SEA", name: "Two", orders: ["SO-1"] }, "mia").why, "sn_why_in_wave");
    assert.ok(fl.release(w, "mia").ok);
    // L2 ends first. SO-1 takes 20 of L2 and 5 of L1; SO-2 holds 35 (60 - 25): 25 left in A1 and 10 in A2. In walking order: A1, A1, A2, B1.
    assert.deepEqual(fl.picks(w).map((t) => [t.order, t.lot, t.from, t.qty / K]), [["SO-1", "L1", "A1", 5], ["SO-2", "L1", "A1", 25], ["SO-2", "L1", "A2", 10], ["SO-1", "L2", "B1", 20]]);
    for (const bin of ["A1", "A2", "B1"])
        assert.ok(fl.picks(w).filter((t) => t.from === bin).reduce((s, t) => s + t.qty, 0) <= stock.layers.filter((l) => l.bin === bin).reduce((s, l) => s + l.qty, 0), bin);
    const u1 = fl.openUnit({ wh: "SEA", order: "SO-1", kind: "carton" }, "ana").id, u2 = fl.openUnit({ wh: "SEA", order: "SO-2", kind: "pallet" }, "ana").id, [a, b, c, d] = fl.picks(w).map((t) => t.id);
    assert.equal(fl.pick(a, { bin: "A1", item: "MILK", qty: 6 * K, unit: u1 }, "ana").why, "mk_why_more");
    assert.equal(fl.pick(a, { bin: "A1", item: "MILK", qty: 5 * K, unit: u2 }, "ana").why, "sn_why_unit", "never into another order's unit");
    assert.ok(fl.pick(a, { bin: "A1", item: "MILK", qty: 5 * K, unit: u1 }, "ana").ok);
    assert.ok(fl.pick(b, { bin: "A1", item: "MILK", qty: 25 * K, unit: u2 }, "ana").ok);
    assert.equal(fl.pick(c, { bin: "A2", item: "MILK", qty: 8 * K, unit: u2 }, "ana").why, "ct_why_reason");
    assert.ok(fl.pick(c, { bin: "A2", item: "MILK", qty: 8 * K, unit: u2, why: "damaged" }, "ana").ok);
    assert.equal(fl.dispatch("SO-1", "ana").why, "sn_why_closed");
    assert.ok(fl.pick(d, { bin: "B1", item: "MILK", qty: 20 * K, unit: u1 }, "ana").ok);
    assert.deepEqual([fl.wave(w).state, fl.wave(w).short], ["picked", [{ order: "SO-2", sku: "MILK", qty: 2 * K }]]);
    assert.equal(stock.totalValue(), v, "moving goods changes no value");
    assert.ok(fl.closeUnit(u1, 26_000, "ana").ok);
    assert.deepEqual(fl.label(u1), { unit: "HU-1001", order: "SO-1", n: 1, of: 1, grams: 26_000, lines: [{ sku: "MILK", lot: "L1", qty: 5 * K }, { sku: "MILK", lot: "L2", qty: 20 * K }] });
    const out = fl.dispatch("SO-1", "ana");
    assert.ok(out.ok, out.why);
    assert.equal(out.deliveries.length, 2);
    assert.deepEqual(stock.moves.filter((m) => m.kind === "deliver").map((m) => [m.picks[0].lot, m.qty / K]), [["L1", 5], ["L2", 20]]);
    assert.ok(fl.closeUnit(u2, 40_000, "ana").ok);
    assert.ok(fl.dispatch("SO-2", "ana").ok);
    assert.deepEqual([stock.onHand("MILK", "SEA") / K, stock.layers.filter((l) => l.qty > 0 && l.sku === "MILK").map((l) => [l.bin, l.lot, l.qty / K])], [2, [["A2", "L1", 2]]], "60 in, 58 out, the 2 damaged still where they are");
    assert.equal(fl.dispatch("SO-2", "ana").ok, false);
});
test("STK-02 engineering change: approved by someone else, in force on its day, and the plan follows it", () => {
    const clock = { day: DAY }, stock = new LiveStock(), mk = new LiveMaking(P, stock, null, () => clock.day), ch = new LiveChanges(mk, () => clock.day);
    stock.addWarehouse("SEA", "Seattle");
    for (const s of ["LAMP", "BULB", "LED"])
        stock.addItem(s, s);
    mk.setCentre({ code: "ASM", name: "Assembly", rate: 6000 }, "johnny");
    mk.setPrice({ sku: "BULB", price: 300, source: "Quote" }, "ana");
    mk.setPrice({ sku: "LED", price: 250, source: "Quote" }, "ana");
    const steps = [{ centre: "ASM", setup: 0, run: 100 }];
    const b = mk.addBom({ product: "LAMP", lot: K, comps: [{ sku: "BULB", qty: 2 * K, lossBp: 0 }], steps }, "ana");
    mk.releaseBom(b.id, "johnny");
    mk.releaseCost(mk.rollUp("LAMP", "ana").id, "johnny");
    stock.receive({ sku: "BULB", wh: "SEA", qty: 70 * K, unitCost: 300, ref: "G", day: DAY });
    const mo = mk.plan({ product: "LAMP", qty: 10 * K, wh: "SEA", due: "2027-01-05" }, "ana").id;
    const o = { product: "LAMP", comps: [{ sku: "LED", qty: 2 * K, lossBp: 0 }], steps, reason: "quality", note: "Bulbs break in transport", day: "2027-01-10" };
    assert.equal(ch.prepare({ ...o, day: "2026-12-01" }, "ana").why, "fa_why_date");
    const no = ch.prepare(o, "ana").id;
    assert.equal(ch.prepare(o, "ana").why, "sn_why_change_open");
    assert.ok(ch.submit(no, "ana").ok);
    // One lamp: 2 x 3.00 + 0.1 hour at 60.00 = 12.00 before, 2 x 2.50 + 6.00 = 11.00 after. 70 bulbs at 3.00 = 210.00 are left over.
    assert.deepEqual(ch.change(no).impact, { orders: [mo], dropped: [{ sku: "BULB", qty: 70 * K, value: 21_000 }], before: 1_200, after: 1_100 });
    assert.equal(ch.decide(no, true, "ana").why, "acl_why_own");
    assert.equal(ch.decide(no, true, "mia").why, "so_why_role");
    stock.sell({ sku: "BULB", wh: "SEA", qty: 10 * K, ref: "S", day: DAY });
    assert.equal(ch.decide(no, true, "johnny").why, "sn_why_moved", "10 bulbs were sold meanwhile: it is read again");
    assert.ok(ch.decide(no, true, "johnny").ok);
    assert.equal(mk.bomOf("LAMP").id, "LAMP/1", "not before its day");
    assert.deepEqual([ch.parts("LAMP", 10 * K, "2027-01-09"), ch.parts("LAMP", 10 * K, "2027-01-10")], [[{ sku: "BULB", qty: 20 * K }], [{ sku: "LED", qty: 20 * K }]]);
    clock.day = "2027-01-10";
    assert.deepEqual(ch.tick(), [no]);
    assert.deepEqual([mk.bomOf("LAMP").id, mk.order(mo).bom.id, ch.bomOn("LAMP", "2027-01-05").id, ch.bomOn("LAMP", "2027-02-01").id], ["LAMP/2", "LAMP/1", "LAMP/1", "LAMP/2"], "the open order keeps its revision");
    assert.deepEqual(ch.inForce.map((x) => [x.bom, x.from, x.to]), [["LAMP/1", "", "2027-01-10"], ["LAMP/2", "2027-01-10", ""]]);
});
test("STK-02 maintenance: due by days or meter, spares and labour to the books once, downtime, and the cost linked to the asset", () => {
    const clock = { day: DAY }, books = new LiveBooks(P), stock = new LiveStock(), fx = new LiveFixed(books, () => clock.day);
    stock.addWarehouse("SEA", "Seattle");
    stock.addItem("BELT", "Belt");
    const r = stock.receive({ sku: "BELT", wh: "SEA", qty: 5 * K, unitCost: 4_000, ref: "G", day: DAY });
    books.stockIn({ date: DAY, ref: "G", amount: r.cost, way: "credit", supplier: "Contoso", by: "ana" });
    fx.users = [{ id: "owner", role: "owner" }];
    const a = books.buyAsset({ date: "2026-01-01", code: "PRESS-1", name: "Press", cost: 5_000_000, residual: 0, years: 10, method: "straight_line", rateBp: 0, way: "bank", by: "ana" });
    assert.ok(a.ok, a.why ?? "");
    const asset = books.assets[0], cost = asset.cost, care = new LiveCare(P, stock, { post: (o) => books.maintenance(o), asset: (c) => books.assets.some((x) => x.code === c), link: (o, by) => fx.linkMaintenance(books.assets.find((x) => x.code === o.asset).id, o, by) }, () => clock.day);
    assert.equal(care.add({ code: "PR1", name: "Press", asset: "NONE", place: "Hall 1" }, "johnny").why, "fa_why_state");
    assert.ok(care.add({ code: "PR1", name: "Press", asset: "PRESS-1", place: "Hall 1", meter: "h", reading: 900 }, "johnny").ok);
    assert.ok(care.addPlan({ equipment: "PR1", name: "Change the belt", kind: "service", days: 90, units: 500, lastDay: "2026-11-01", lastRead: 600, spares: [{ sku: "BELT", qty: K }] }, "johnny").ok);
    assert.equal(care.due().length, 0, "next by days is 30 January, by meter at 1,100");
    assert.equal(care.due("2027-01-30").length, 1);
    assert.equal(care.read("PR1", 800, "ana").why, "sn_why_meter");
    assert.ok(care.read("PR1", 1_120, "ana").ok);
    assert.deepEqual(care.due().map((d) => [d.by, d.over]), [["meter", 20]]);
    assert.equal(care.askDue("ana").value, 1);
    assert.equal(care.askDue("ana").value, 0, "one open work order for a plan");
    const no = care.orders[0].no;
    assert.equal(care.spare(no, { sku: "BELT", qty: K, wh: "SEA" }, "ana").why, "acl_why_state");
    assert.equal(care.decide(no, true, "ana").why, "acl_why_own");
    assert.ok(care.decide(no, true, "johnny").ok);
    assert.ok(care.stopped("PR1", "2026-12-23T08:00", "ana").ok);
    assert.equal(care.spare(no, { sku: "BELT", qty: 9 * K, wh: "SEA" }, "ana").why, "st_why_short");
    assert.equal(care.spare(no, { sku: "BELT", qty: 2 * K, wh: "SEA" }, "ana").value, 8_000);
    assert.equal(care.labour(no, { who: "ana", minutes: 95, rate: 3_600 }, "ana").value, 5_700); // 95 minutes at 36.00 an hour = 57.00
    assert.equal(care.finish(no, "Belt worn on one side", "ana").why, "sn_why_down");
    assert.equal(care.runs("PR1", "2026-12-23T10:15", no, "ana").value, 135);
    assert.ok(care.finish(no, "Belt worn on one side", "ana").ok);
    const bal = (x) => books.entries.flatMap((e) => e.lines).filter(([k]) => k === x).reduce((s, [, d, c]) => s + d - c, 0);
    assert.deepEqual([bal("6140"), bal("6970"), bal("1200"), stock.totalValue()], [13_700, -5_700, 12_000, 12_000]);
    assert.equal(care.close(no, "ana").why, "acl_why_own");
    const c = care.close(no, "owner");
    assert.ok(c.ok, c.why);
    assert.equal(c.value, 13_700);
    assert.deepEqual(fx.maint.map((m) => [m.asset, m.ref, m.cost, m.next]), [[asset.id, no, 13_700, "2027-03-23"]], "the whole 137.00 is on the asset, next due in 90 days");
    assert.equal(asset.cost, cost, "never added to its cost");
    assert.equal(care.due().length, 0);
    assert.deepEqual(care.record("PR1", "2026-12-01", "2026-12-31"), { stops: 1, down: 135, repairs: 0, cost: 13_700, between: 742 }); // 744 hours less 2.25, rounded
});
