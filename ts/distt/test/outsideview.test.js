import { strict as assert } from "node:assert";
import { test } from "node:test";
import { OutsideDesk, otLine, otSample, otTotal } from "../src/outsideview.js";
const T = 1_800_000_000, L = { t: (k, v) => k + (v ? JSON.stringify(v) : ""), esc: (s) => s, money: (n) => `m${n}`, num: (n) => String(n), clock: (s) => `c${s}`, online: true, currency: "USD", now: T };
test("an order from another channel: accepted, made ready, handed over as one sale, also offline", () => {
    const sold = [], d = new OutsideDesk(otSample([{ id: "p1", name: "Rice", price: 1800 }, { id: "p2", name: "Oil", price: 5000 }, { id: "p3", name: "Tea", price: 1001 }], T), (o, n) => { sold.push([o, n]); }), one = d.orders[0];
    assert.equal(otTotal(one), 4601);
    assert.equal(otLine({ product: "x", name: "", qtyMilli: 333, price: 1001 }), 333);
    assert.equal(d.waiting, 1);
    assert.ok(d.html(L).includes("c1800003120")); // 2 x 1,800 + 1,001; 333.333; placed 480 s ago, answered within an hour
    d.act("do:x1:accepted", { online: false, now: T });
    assert.equal(one.step, "placed");
    d.act("do:x1:refused", L);
    assert.equal(one.step, "placed", "a refusal needs its reason");
    d.act("do:x1:hand_over", L);
    assert.equal(sold.length, 0);
    for (const to of ["accepted", "ready", "on_the_way"])
        d.act(`do:x1:${to}`, L);
    d.act("do:x1:hand_over", { online: false, now: T });
    d.act("do:x1:hand_over", L);
    assert.deepEqual(sold.map((x) => x[1]), [4601]);
    assert.equal(one.step, "received");
    assert.ok(d.html(L).includes("trk_received"));
});
test("an order can be refused with a reason, and one nobody answers ends by itself", () => {
    const d = new OutsideDesk(otSample([{ id: "p1", name: "Rice", price: 1800 }], T), () => undefined);
    d.act("ask:x1", L);
    assert.ok(d.html(L).includes("ot:do:x1:refused:out_of_stock"));
    d.act("do:x1:refused:out_of_stock", L);
    assert.deepEqual([d.orders[0].step, d.orders[0].why], ["refused", "out_of_stock"]);
    const e = new OutsideDesk(otSample([{ id: "p1", name: "Rice", price: 1800 }], T), () => undefined);
    assert.ok(e.html({ ...L, now: T + 3120 }).includes("mkd_lapsed"));
    e.act("do:x1:accepted", { online: true, now: T + 3120 });
    assert.equal(e.orders[0].step, "lapsed");
});
