/** The customer's side of a rented vehicle (ts/src/bookcar.ts), each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { CarPart } from "../src/bookcar.js";
import { bkDay } from "../src/booklive.js";
const CT0 = Date.parse("2027-03-01T06:00:00Z") / 1000;
function make() {
    let t = CT0, net = true;
    const w = (k, v = {}) => `${k}(${Object.values(v).join()})`, look = { t: w, esc: (s) => s, icon: () => "", lang: "en", locale: "en", money: (x) => `$${(x / 100).toFixed(2)}`, num: (x) => String(x) };
    const P = new CarPart({ look: () => look, me: "me", by: "op", online: () => net, now: () => t, zone: () => "UTC", country: () => "RW", currency: () => "USD", unit: () => 100 });
    P.fleet("RW", "UTC");
    P.act("start");
    Object.assign(P.S, { day: "2027-03-03", hour: 9, until: "2027-03-06", end: 9 });
    return { P, go: (s) => { t = s; }, off: (x) => { net = !x; }, rent: (cls = 1) => { P.act(`offer:${cls}`); const r = P.act("pay"); if (r?.do !== "pay")
            throw new Error(P.S.why); assert.ok(P.paid(r.order, r.amount, `p-${r.order}`)); P.act(`rental:${r.order}`); return r.order; } };
}
test("three days of a small car: one whole price, paid once, and the bank's deposit beside it", () => {
    const w = make(), P = w.P;
    assert.deepEqual(P.found().map((x) => [x.cls, x.total, x.why]), [[1, 10620, null], [2, 14868, null], [3, 21240, null]]); // 3 x 30.00, 42.00 and 60.00, and 18% tax
    P.act("offer:1");
    assert.ok(P.html().includes("$106.20") && P.html().includes("bc_c_deposit($200.00)") && P.html().includes("bc_c_r_km(600,$0.20)"));
    w.off(true);
    assert.equal(P.act("pay"), null);
    assert.equal(P.C.rentals.size, 0);
    w.off(false);
    const id = w.rent(), r = P.C.rentals.get(id);
    assert.deepEqual([r.state, r.deposits.map((d) => d.amount), P.C.bill(id).open], ["confirmed", [20000], 0]);
});
test("too young, a licence that ends, and hand controls that are not there are said before paying", () => {
    const w = make(), P = w.P;
    P.input("age", "20");
    assert.ok(P.found().every((x) => x.why === "too_young"));
    P.input("age", "30");
    P.input("ends", "2027-02");
    assert.ok(P.found().every((x) => x.why === "licence_ends"));
    P.input("ends", "later");
    P.input("hands", "", true);
    assert.deepEqual(P.found().map((x) => x.why), [null, null, "not_fitted"]);
    w.rent(2);
    P.act("start");
    assert.ok(P.found().every((x) => x.why === "not_fitted")); // only one car has them, and a small booking may get it as a free upgrade
});
test("cancelling: free a day before, then 30%, and the money goes back once", () => {
    const w = make(), P = w.P, a = w.rent();
    assert.equal(P.act("cancel")?.do, "back");
    const r = P.C.rentals.get(a);
    assert.equal(r.owed_back, 10620);
    assert.ok(P.C.refunded(a, 10620, "x").ok);
    P.C.refunded(a, 10620, "x");
    assert.equal(r.owed_back, 0);
    P.act("start");
    const b = w.rent();
    w.go(P.C.rentals.get(b).ask.from - 3600);
    P.act("cancel");
    assert.equal(P.C.rentals.get(b).owed_back, 7434); // 30% of 106.20 is 31.86
});
test("keeping it longer: the price of one more day, or another car when this one is promised", () => {
    const w = make(), P = w.P, id = w.rent(), r = P.C.rentals.get(id);
    w.go(r.ask.from);
    P.handOut(id);
    assert.equal(r.state, "out");
    P.act("open:longer");
    assert.ok(P.html().includes("+ $35.40"));
    P.act("longer");
    assert.deepEqual([r.ask.to, P.C.bill(id).open], [Date.parse("2027-03-07T09:00:00Z") / 1000, 3540]); // 30.00 and tax
    for (let i = 0; i < 3; i++) {
        const h = P.C.hold({ ...r.ask, from: r.ask.to + 7200, to: r.ask.to + 90000 }, { customer: `x${i}`, key: `x${i}` });
        assert.ok(h.ok);
        P.C.paid(h.id, h.total, `x${i}`);
    }
    const was = r.car;
    P.act("open:longer");
    assert.ok(P.html().includes("bc_c_promised()"));
    P.act("longer");
    assert.notEqual(r.car, was);
    assert.equal(P.C.cars.get(r.car).cls, 2);
});
test("after an accident help comes first, and the page has no word about money until it is over", () => {
    const w = make(), P = w.P, id = w.rent(), r = P.C.rentals.get(id);
    w.go(r.ask.from);
    P.handOut(id);
    const was = r.car;
    P.act("open:accident");
    assert.ok(P.html().includes("bc_c_a_help()") && !P.html().includes("bu_f_bill()"));
    w.off(true);
    P.act("step:help");
    P.act("step:safe");
    assert.equal(r.accident, "safe");
    w.off(false);
    for (const s of ["report", "replacement", "insurer"]) {
        P.act(`step:${s}`);
        assert.ok(!P.html().includes("$106.20"));
    }
    assert.notEqual(r.car, was);
    assert.ok(P.html().includes("bc_c_a_done()"));
});
test("the bill after the return names each line's proof, and the rest is paid once", () => {
    const w = make(), P = w.P, id = w.rent(), r = P.C.rentals.get(id);
    w.go(r.ask.from);
    P.handOut(id);
    w.go(r.ask.to + 7200);
    P.takeBack(id, 700, 6);
    assert.deepEqual(P.C.bill(id).used.map((u) => [u.what, u.amount]), [["km", 2000], ["fuel", 1688], ["late", 1200]]); // 100 km at 0.20; 2/8 of 45 litres at 1.50 is 16.875; 2 hours at 6.00
    assert.ok(P.html().includes("700 − 600 km") || P.html().includes("700 − 600"));
    const x = P.act("rest");
    assert.equal(x?.do === "pay" && x.amount, 4888);
    P.paid(id, 4888, "rest");
    assert.equal(P.C.bill(id).open, 0);
    assert.ok(bkDay("2027-03-06", 1) === "2027-03-07");
});
