/** Trip passes, cards and groups on a line (ts/src/bookride.ts), and a rented car given back elsewhere, a late flight and one more driver (ts/src/bookcar.ts). */
import test from "node:test";
import assert from "node:assert/strict";
import { CarPart } from "../src/bookcar.js";
import { RidePart } from "../src/bookride.js";
import { bkAt } from "../src/booklive.js";
const zone = "Africa/Kigali", now = { t: bkAt("2027-06-01", 360, zone) }, net = { on: true };
let n = 0;
const look = () => ({ t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s) => s, icon: () => "", lang: "en", locale: "en", money: (x) => `$${x / 100}`, num: (x) => String(x) });
function ride() {
    const V = new RidePart({ look, me: "me", by: "desk", online: () => net.on, now: () => now.t, zone: () => zone, currency: () => "USD", unit: () => 100, code: () => `CODE${++n}`, digest: (s) => s, codes: new Map() });
    V.line("bus", "Hills", "Hill Road", [["A", 0, 0], ["B", 60, 9]], [600, 900], 24, 5);
    V.line("train", "Rail", "R1", [["A", 0, 0], ["B", 60, 14]], [600], 48, 5);
    V.line("ferry", "Boat", "B1", [["A", 0, 0], ["C", 60, 7]], [600], 40, 5);
    return V;
}
const buy = (V, a) => { const r = V.act(a); if (r?.do !== "pay")
    throw new Error(`no pay: ${V.S.why}`); return r; };
test("a pass: ten trips for eight, one used once, given back in time, and the rest as money", () => {
    now.t = bkAt("2027-06-01", 360, zone);
    const V = ride();
    V.start("bus");
    V.S.day = "2027-06-04";
    const b = buy(V, "passbuy");
    assert.equal(b.amount, 7200);
    assert.equal(V.paid(b.order, 7100, "x"), false);
    assert.ok(V.paid(b.order, 7200, "p"));
    assert.equal(V.paid(b.order, 7200, "p2"), false);
    const t = V.found()[0].trip.id;
    V.act(`trip:${t}`);
    const u = V.act("passuse");
    if (u?.do !== "made")
        throw new Error("not made");
    const o = V.L.orders.get(u.order), left = () => V.L.passes.get(V.packs.get(b.order).pass).left;
    assert.deepEqual([o.state, o.total, left()], ["confirmed", 0, 9]);
    assert.equal(V.L.due(o), 0);
    V.act(`trip:${t}`);
    assert.equal(V.act("passuse"), null);
    assert.equal(V.S.why, "bo_why_already");
    V.act(`order:${o.id}`);
    V.act("cancel");
    assert.equal(left(), 10);
    assert.equal(V.owes(o.id), 0); // free in time
    V.act(`trip:${t}`);
    const w = V.act("passuse");
    if (w?.do !== "made")
        throw new Error("not made");
    now.t = bkAt("2027-06-04", 500, zone);
    V.act(`order:${w.order}`);
    V.act("cancel");
    assert.equal(left(), 9); // too late
    V.act(`pass:${b.order}`);
    assert.deepEqual(V.act("passback"), { do: "back", order: b.order });
    assert.equal(V.owes(b.order), 6480);
    assert.equal(V.act("passback"), null);
    V.gaveBack(b.order, 6480, "r");
    assert.equal(V.owes(b.order), 0);
    V.act("passgo");
    V.S.day = "2027-06-05";
    V.act(`trip:${V.found()[0].trip.id}`);
    assert.equal(V.act("passuse"), null);
});
test("cards take their share off, and one adult for each ten children travels free on the train", () => {
    now.t = bkAt("2027-06-01", 360, zone);
    const V = ride();
    V.start("ferry");
    Object.assign(V.S, { day: "2027-06-04", adults: 2, card: "resident" });
    V.act(`trip:${V.found()[0].trip.id}`);
    assert.equal(buy(V, "pay").amount, 700); // 2 x 7.00, half
    V.start("train");
    Object.assign(V.S, { day: "2027-06-04", adults: 3, kids: 20 });
    V.act(`trip:${V.found()[0].trip.id}`);
    assert.match(V.html(), /\$154/);
    const g = buy(V, "pay");
    assert.equal(g.amount, 15400); // 20 x 7.00 + 1 x 14.00
    V.start("bus");
    Object.assign(V.S, { day: "2027-06-04", adults: 1, kids: 0, card: "student" });
    V.act(`trip:${V.found()[0].trip.id}`);
    assert.equal(buy(V, "pay").amount, 675);
    Object.assign(V.S, { adults: 40, card: "" });
    assert.equal(V.found()[0].enough, false);
    net.on = false;
    V.S.adults = 1;
    assert.equal(V.act("passbuy"), null);
    net.on = true;
});
test("a car given back elsewhere, also over a border, a late flight and one more driver", () => {
    now.t = bkAt("2027-06-01", 360, zone);
    const V = new CarPart({ look, me: "me", by: "desk", online: () => true, now: () => now.t, zone: () => zone, country: () => "RW", currency: () => "USD", unit: () => 100 });
    V.fleet("RW", zone, "KE");
    Object.assign(V.S, { day: "2027-06-04", until: "2027-06-06", hour: 9, end: 9 });
    const pay = (back) => { V.act("start"); V.input("back", back); V.act("offer:1"); const r = V.act("pay"); if (r?.do !== "pay")
        throw new Error(V.S.why); return r; };
    assert.equal(pay("city").amount, 7080);
    assert.equal(pay("harbour").amount, 7080 + 2950);
    V.act("start");
    assert.equal(V.found()[0].total, 10030);
    const x = pay("border");
    assert.equal(x.amount, 7080 + 9440); // 2 x 30.00, 25.00 and 80.00, all with 18% tax
    assert.ok(V.paid(x.order, x.amount, "p"));
    assert.deepEqual(V.C.rentals.get(x.order).ask.countries, ["RW", "KE"]);
    V.act(`rental:${x.order}`);
    V.input("lands", "3");
    V.act("flight");
    assert.deepEqual([V.S.told, V.S.told_at], ["desk", bkAt("2027-06-04", 720, zone)]);
    V.input("lands", "12");
    V.act("flight");
    assert.equal(V.S.told, "morning");
    assert.equal(V.S.told_at, bkAt("2027-06-05", 420, zone));
    V.input("more_age", "18");
    V.act("driver");
    assert.equal(V.S.why, "too_young");
    V.input("more_age", "30");
    V.act("driver");
    assert.equal(V.S.told, "driver");
    const r = V.C.rentals.get(x.order);
    assert.equal(r.ask.drivers.length, 2);
    assert.equal(V.W.covered(r.id, "me-2", now.t), false);
    V.input("kind", "bicycle");
    V.act("start");
    assert.ok(V.found()[0].total < 5000);
});
