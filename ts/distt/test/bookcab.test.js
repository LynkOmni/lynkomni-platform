/** The customer's side of taxis and airport transfers (ts/src/bookcab.ts), each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { CabPart } from "../src/bookcab.js";
const T0 = Date.parse("2027-03-01T08:00:00Z") / 1000;
function make() {
    let t = T0, net = true, n = 0;
    const w = (k, v = {}) => `${k}(${Object.values(v).join()})`, look = { t: w, esc: (s) => s, icon: () => "", lang: "en", locale: "en", money: (x) => `$${(x / 100).toFixed(2)}`, num: (x) => String(x) };
    const P = new CabPart({ look: () => look, me: "me", name: "Maria Silva", by: "op", online: () => net, now: () => t, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `C${++n}` });
    P.town();
    return { P, go: (s) => { t = s; }, off: (x) => { net = !x; }, pay: () => { const r = P.act("pay"); if (r?.do !== "pay")
            throw new Error(P.S.why); assert.ok(P.paid(r.order, r.amount, `p-${r.order}`)); return r.order; } };
}
test("a taxi: price and wait before the yes, a driver only once it is paid, and a new price only with a new yes", () => {
    const w = make(), P = w.P;
    P.act("start:local");
    assert.deepEqual(P.found().map((x) => [x.kind, x.total, x.wait]), [["taxi", 504, 11], ["moto", 302, 1], ["wheelchair", 504, 11], ["minibus", 706, 15]]); // 5 km: 1.00 + 3.00 + 625 s at 0.10 a minute is 5.04; 60% and 140% of it
    P.act("offer:taxi");
    assert.ok(P.html().includes("bc_x_r_closed($1.01)"));
    w.off(true);
    assert.equal(P.act("pay"), null);
    assert.equal(P.C.rides.size, 0);
    w.off(false);
    const a = P.act("pay");
    assert.deepEqual(a, { do: "pay", order: P.S.id, amount: 504 });
    const r = P.C.rides.get(P.S.id);
    assert.equal(r.driver, null);
    assert.ok(P.paid(r.id, 504, "p1"));
    assert.equal(P.paid(r.id, 504, "p1"), false);
    assert.equal(r.driver, "ama");
    w.go(r.arrives);
    P.C.start(r.id, "ama");
    P.input("next", "lake");
    P.act("price");
    assert.ok(P.html().includes("bc_x_new_price($5.04,$10.70,Bay of Reeds)"));
    assert.equal(r.price.total, 504);
    P.act("no");
    assert.equal(r.price.total, 504);
    P.act("price");
    P.act("yes");
    assert.equal(r.price.total, 1070);
    assert.deepEqual(P.act("rest"), { do: "pay", order: r.id, amount: 566 });
    P.act("quiet");
    assert.equal(P.C.help.length, 1); // 12 km: 1.00 + 7.20 + 2.50
});
test("cancelling is free at first, then costs the fee; what was paid above it goes back", () => {
    const w = make(), P = w.P;
    P.act("start:local");
    P.act("offer:taxi");
    const a = w.pay();
    assert.deepEqual(P.act("cancel"), { do: "back", order: a, amount: 504 });
    P.act("start:local");
    P.act("offer:taxi");
    const b = w.pay();
    w.go(T0 + 121);
    assert.deepEqual(P.act("cancel"), { do: "back", order: b, amount: 404 });
    assert.ok(P.html().includes("bc_back_waits($4.04)"));
    P.refunded(b);
    assert.ok(!P.html().includes("bc_back_waits"));
});
test("a place in the person's own words, too many people, and change that comes off the next ride", () => {
    const w = make(), P = w.P;
    P.act("start:local");
    P.input("near", "karibu na soko nova");
    assert.ok(P.html().includes("bc_x_found(Nova Market)"));
    P.input("from", "lake");
    P.act("there:market");
    assert.equal(P.S.to, "market");
    P.input("near", "zzzz");
    assert.ok(P.html().includes("bc_x_unknown"));
    P.input("people", "6");
    assert.deepEqual(P.found().map((x) => x.why), ["too_many", "too_many", "too_many", null]);
    P.act("start:local");
    P.act("offer:taxi");
    P.act("cash");
    const r = P.C.rides.get(P.S.id);
    w.go(r.arrives);
    P.C.start(r.id, r.driver);
    P.C.end(r.id, r.driver);
    P.C.cash(r.id, 1000, 296);
    assert.ok(P.html().includes("bc_x_credit($2.00)"));
    P.act("start:local");
    P.act("offer:taxi");
    assert.deepEqual(P.act("pay"), { do: "pay", order: P.S.id, amount: 304 }); // 10.00 given, 2.96 back
});
test("a transfer: the flight number is checked, the car fits, the sign has no name and the code is only with the guest", () => {
    const w = make(), P = w.P;
    P.act("start:transfer");
    P.input("flight", "lk472");
    assert.ok(P.html().includes("bc_x_mean(LK 412)"));
    P.act("mean:LK412");
    assert.equal(P.S.flight, "LK 412");
    const a = P.asked();
    assert.ok(!("why" in a) && a.price === 1700 && a.car === "RAC 301 T" && a.at === Date.parse("2027-03-02T14:15:00Z") / 1000); // 4.00 and 13 km at 1.00
    P.input("people", "8");
    assert.deepEqual(P.asked(), { why: "seats" });
    P.input("people", "5");
    P.input("bags", "9");
    assert.deepEqual(P.asked(), { why: "bags" });
    P.input("bags", "2");
    P.input("dog", "", true);
    assert.deepEqual(P.asked(), { why: "dog" });
    P.input("dog", "", false);
    P.act("offer:x");
    const id = w.pay(), t = P.T.trips.get(id);
    assert.equal(t.car, "RAC 302 T");
    const h = P.html();
    assert.ok(h.includes("MS 1") && h.includes("bc_x_code(C1)") && !h.includes("Silva"));
    P.T.flight(id, t.at + 7200, "airport2", () => 3600);
    assert.ok(P.html().includes("bc_x_come_there($17.00)"));
    assert.deepEqual(P.act("no"), { do: "back", order: id, amount: 1900 }); // six seats and more cost 6.00 and 13.00
    P.act("start:transfer");
    P.input("way", "in");
    P.input("closes", "9");
    const o = P.asked();
    assert.ok(!("why" in o) && o.leave.at === Date.parse("2027-03-02T09:00:00Z") / 1000 - 85 * 60); // 13 km at 8 m/s is 28 minutes, 7 of traffic, 30 and 20
});
