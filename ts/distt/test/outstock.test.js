import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveStock } from "../src/stocklive.js";
import { LiveOutside } from "../src/outstock.js";
const T = Date.parse("2026-12-10T08:00:00Z") / 1000, RATES = { currency: "USD", in_each: 25, out_each: 40, keep_day: 1000 };
function world(live = true) {
    let t = T;
    const S = new LiveStock();
    S.people = [{ id: "own", role: "owner" }, { id: "ana", role: "stock_staff" }, { id: "li", role: "manager" }];
    S.addWarehouse("HOME", "Home");
    S.addItem("LAMP", "Lamp", { costing: "average" });
    S.addItem("MILK", "Milk", { tracking: "lot", costing: "fifo" });
    S.receive({ sku: "LAMP", wh: "HOME", qty: 100_000, unitCost: 1200, ref: "R1", day: "2026-12-01" });
    S.receive({ sku: "MILK", wh: "HOME", qty: 40_000, unitCost: 150, ref: "R2", day: "2026-12-01", lot: "L1" });
    const O = new LiveOutside(S, () => t);
    assert.ok(O.ask({ code: "FAR", name: "Far store", operator: "Fabrikam Storage" }, "own").ok);
    if (live)
        assert.ok(O.answered("FAR", { ok: true, ref: "AG-1", day: "2026-12-02", rates: RATES }).ok);
    return { S, O, go: (s) => { t += s; } };
}
/** 60 lamps and 40 milk sent on the 3rd; all arrived the same day. */
function filled() {
    const w = world(), r = w.O.sendIn({ from: "HOME", to: "FAR", day: "2026-12-03", lines: [{ sku: "LAMP", qty: 60_000 }, { sku: "MILK", qty: 40_000, lot: "L1" }] }, "ana");
    assert.equal(r.value, 78_000); // 60 at 12.00 and 40 at 1.50
    assert.equal(w.O.arrived("FAR", { ref: "IN-1", transfer: r.id, day: "2026-12-03", lines: [{ sku: "LAMP", qty: 60_000 }, { sku: "MILK", qty: 40_000 }] }).value, 78_000);
    return { ...w, trf: r.id };
}
test("only the partner's answer connects a warehouse; nothing goes there before", () => {
    const { O } = world(false);
    assert.equal(O.sendIn({ from: "HOME", to: "FAR", day: "2026-12-03", lines: [{ sku: "LAMP", qty: 1000 }] }, "ana").why, "ou_why_not_live");
    assert.equal(O.report({ ref: "a", wh: "FAR", t: T, lines: [] }).why, "ou_why_not_live");
    assert.equal(O.ask({ code: "NEW", name: "x", operator: "y" }, "ana").why, "so_why_role");
    assert.equal(O.answered("FAR", { ok: true, ref: "AG", day: "2026-12-02" }).ok, false, "an agreement has its prices");
    assert.ok(O.answered("FAR", { ok: false, ref: "", day: "2026-12-02", why: "full" }).ok);
    assert.equal(O.site("FAR").state, "refused");
    assert.ok(O.ask({ code: "FAR", name: "Far store", operator: "Other" }, "li").ok, "it may be asked again");
});
test("goods arrive at the cost they left at, once, and what is too many waits for a person", () => {
    const { S, O, trf } = filled(), again = { ref: "IN-1", transfer: trf, day: "2026-12-04", lines: [{ sku: "LAMP", qty: 60_000 }] };
    assert.equal(O.arrived("FAR", again).value, 0);
    assert.equal(S.onHand("LAMP", "FAR"), 60_000);
    const r = O.sendIn({ from: "HOME", to: "FAR", day: "2026-12-05", lines: [{ sku: "LAMP", qty: 10_000 }] }, "ana");
    assert.equal(O.arrived("FAR", { ref: "IN-2", transfer: r.id, day: "2026-12-05", lines: [{ sku: "LAMP", qty: 12_000 }, { sku: "HAT", qty: 1000 }] }).value, 12_000);
    assert.deepEqual(O.odd.map((x) => [x.what, x.sku, x.qty]), [["more_than_sent", "LAMP", 2000], ["unknown_item", "HAT", 1000]]);
    assert.equal(S.onHand("LAMP", "FAR"), 70_000);
    assert.equal(O.settleOdd(0, "sent back", "ana").why, "so_why_role");
    assert.ok(O.settleOdd(0, "sent back", "li").ok);
});
test("an order goes out in parts, never more than held, and its cost comes back once", () => {
    const { S, O } = filled(), h = S.hold({ ref: "SO-1", sku: "LAMP", wh: "FAR", qty: 30_000 }).id;
    assert.equal(O.sendOut({ hold: h, qty: 31_000, day: "2026-12-06" }, "ana").why, "st_why_short");
    const no = O.sendOut({ hold: h, qty: 30_000, day: "2026-12-06" }, "ana").id;
    assert.equal(O.sendOut({ hold: h, qty: 1000, day: "2026-12-06" }, "ana").why, "st_why_short", "already asked for");
    assert.equal(O.sent(no, { ref: "D1", qty: 20_000, day: "2026-12-06" }).cost, 24_000);
    assert.equal(O.sent(no, { ref: "D1", qty: 20_000, day: "2026-12-06" }).cost, 0);
    assert.equal(O.orders[0].state, "part_sent");
    assert.equal(O.sent(no, { ref: "D2", qty: 11_000, day: "2026-12-07" }).cost, 12_000);
    assert.equal(O.orders[0].state, "sent");
    assert.deepEqual(O.odd.map((x) => [x.what, x.qty]), [["more_than_ordered", 1000]]);
    assert.equal(S.onHand("LAMP", "FAR"), 30_000);
});
test("a report shows the difference and moves nothing; the count waits for a second person", () => {
    const { S, O, go } = filled();
    assert.equal(O.gaps("FAR"), null, "no report is not the same as all agrees");
    assert.ok(O.old("FAR"));
    O.report({ ref: "Q2", wh: "FAR", t: T - 60, lines: [{ sku: "LAMP", qty: 58_000 }, { sku: "MILK", qty: 41_000, lot: "L1" }] });
    O.report({ ref: "Q1", wh: "FAR", t: T - 90_000, lines: [] });
    assert.equal(O.newest("FAR").ref, "Q2", "an older one that comes late is not the present");
    assert.deepEqual(O.gaps("FAR"), [{ sku: "LAMP", lot: "", ours: 60_000, theirs: 58_000 }, { sku: "MILK", lot: "L1", ours: 40_000, theirs: 41_000 }]);
    assert.equal(S.onHand("LAMP", "FAR"), 60_000);
    const no = O.countIt("FAR", "2026-12-10", "li").id;
    assert.equal(S.onHand("LAMP", "FAR"), 60_000);
    assert.equal(S.approveCount(no, "li").why, "so_why_own");
    assert.equal(S.approveCount(no, "own").value, -2250); // 2 lamps at 12.00 short, 1 milk at 1.50 over
    assert.deepEqual(O.gaps("FAR"), []);
    go(130_000);
    assert.ok(O.old("FAR"));
    assert.equal(O.countIt("FAR", "2026-12-12", "li").why, "ou_why_old");
});
test("the operator's bill is worked from what truly came, went and was kept", () => {
    const { S, O } = filled(), h = S.hold({ ref: "SO-1", sku: "LAMP", wh: "FAR", qty: 30_000 }).id, no = O.sendOut({ hold: h, qty: 30_000, day: "2026-12-06" }, "ana").id;
    O.sent(no, { ref: "D1", qty: 30_000, day: "2026-12-06" });
    // 100 in at 0.25 = 25.00; 30 out at 0.40 = 12.00; kept: 3 days of 100 and 2 days of 70 = 440 unit days at 10.00 a thousand = 4.40
    const b = O.bill("FAR", "2026-12-01", "2026-12-07", 4140);
    assert.deepEqual([b.ins, b.outs, b.kept, b.should, b.state], [100_000, 30_000, 440_000, 4140, "agrees"]);
    assert.equal(O.bill("FAR", "2026-12-01", "2026-12-07", 4181).state, "agrees", "within one in a hundred");
    assert.equal(O.bill("FAR", "2026-12-01", "2026-12-07", 4182).state, "ask");
    assert.equal(O.bill("FAR", "2026-12-07", "2026-12-08", 0).should, 140, "what was there before counts from its first day");
    assert.equal(O.bill("FAR", "2026-12-07", "2026-12-01", 0), null);
});
test("ending keeps what is still there in view", () => {
    const { O } = filled();
    assert.equal(O.end("FAR", "2026-12-08", "", "own").why, "so_why_reason");
    assert.equal(O.end("FAR", "2026-12-08", "Closer one found", "own").left, 100_000);
    assert.equal(O.here("FAR").length, 2);
    assert.equal(O.sendIn({ from: "HOME", to: "FAR", day: "2026-12-09", lines: [{ sku: "LAMP", qty: 1000 }] }, "ana").why, "ou_why_not_live");
});
