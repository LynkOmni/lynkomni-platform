/** The traveller's side of a line with stops (ts/src/bookride.ts), each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { RidePart } from "../src/bookride.js";
const T0 = Date.parse("2027-03-01T06:00:00Z") / 1000;
function make() {
    let t = T0, n = 0, net = true;
    const codes = new Map(), w = (k, v = {}) => `${k}(${Object.values(v).join()})`;
    const look = { t: w, esc: (s) => s, icon: () => "", lang: "en", locale: "en", money: (x) => `$${(x / 100).toFixed(2)}`, num: (x) => String(x) };
    const P = new RidePart({ look: () => look, me: "me", by: "op", online: () => net, now: () => t, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `CODE${String(++n).padStart(4, "0")}`, digest: (s) => `d:${s}`, codes });
    P.line("bus", "Green Hills Coach", "Hill Road", [["Central", 0, 0], ["Market", 35, 2], ["Lakeside", 80, 4.5]], [600, 900], 12, 5);
    P.start("bus");
    Object.assign(P.S, { from: "Central", to: "Lakeside", day: "2027-03-03", adults: 2 });
    return { P, codes, go: (d, m) => { t = Date.parse(`${d}T00:00:00Z`) / 1000 + m * 60; }, off: (x) => { net = !x; }, buy: () => { P.act(`trip:${P.found()[0].trip.id}`); const r = P.act("pay"); if (r?.do !== "pay")
            throw new Error("pay"); assert.ok(P.paid(r.order, r.amount, `p${++n}`)); P.act(`order:${r.order}`); return r.order; } };
}
test("a trip is found, two seats are paid and only then there are tickets", () => {
    const w = make(), P = w.P;
    assert.deepEqual(P.found().map((x) => x.seats), [8, 8]); // 12 seats, less 1 for a wheelchair and 3 kept for women
    P.act(`trip:${P.found()[0].trip.id}`);
    P.act("seat:2C");
    P.act("seat:2D");
    assert.ok(P.html().includes("$9.00"));
    const r = P.act("pay");
    assert.deepEqual([r?.do, r?.do === "pay" && r.amount, w.codes.size], ["pay", 900, 0]); // 2 x 4.50
    P.paid(r.order, 900, "prov");
    assert.equal(w.codes.size, 2);
    assert.deepEqual([...P.L.tickets.values()].map((x) => x.seat), ["2C", "2D"]);
    assert.equal(P.found()[0].seats, 6);
});
test("a child pays half, and without internet nothing is bought", () => {
    const w = make(), P = w.P;
    P.input("adults", "1");
    P.input("kids", "1");
    P.act(`trip:${P.found()[0].trip.id}`);
    w.off(true);
    assert.equal(P.act("pay"), null);
    assert.equal(P.L.orders.size, 0);
    w.off(false);
    const r = P.act("pay");
    assert.equal(r?.do === "pay" && r.amount, 675); // 4.50 + 2.25
});
test("cancelling gives luggage that was never handed in back too", () => {
    const w = make(), P = w.P, id = w.buy();
    P.input("bag", "bicycle");
    P.input("kg", "15");
    P.act("bag");
    P.act("bagok");
    const rest = P.act("rest");
    assert.equal(rest?.do === "pay" && rest.amount, 800);
    P.paid(id, 800, "prov2"); // a bicycle is 8.00
    P.act("cancelling");
    assert.equal(P.act("cancel")?.do, "back");
    assert.equal(P.L.orders.get(id).owed_back, 1700); // free more than a day before: 9.00 + 8.00
});
test("less than a day before, the business keeps its share", () => {
    const w = make(), P = w.P, id = w.buy();
    w.go("2027-03-02", 11 * 60);
    P.act("cancel");
    assert.equal(P.L.orders.get(id).owed_back, 630); // 30% of 9.00 is 2.70
});
test("a smaller bus: one answer for everyone, never an earlier trip, and the luggage goes along", () => {
    const w = make(), P = w.P, id = w.buy();
    P.act("bagok");
    const trip = P.L.tickets.get(P.L.orders.get(id).tickets[0]).trip, v = P.L.addVehicle({ name: "small", owner: "x", lift: true, hold_kg: 100, seats: P.plan(1) }, "op").id;
    P.swap(trip, v);
    assert.equal(P.told.size, 2);
    const h = P.html();
    assert.ok(h.includes("ln_on_top($2.26)") && !h.includes("CODE")); // 25% of 4.50 is 1.125, rounded to 1.13, twice
    P.act("yes");
    assert.equal(P.told.size, 0);
    const now = P.L.orders.get(id).tickets.map((k) => P.L.tickets.get(k)).filter((x) => x.state === "live");
    assert.deepEqual(now.map((x) => P.L.at(x.trip, 0)), [Date.parse("2027-03-03T15:00:00Z") / 1000, Date.parse("2027-03-03T15:00:00Z") / 1000]);
    P.O.follow();
    assert.ok(now.some((x) => x.id === [...P.O.bags.values()][0].ticket));
});
test("a trip that does not run gives a seat on the next one with a new code", () => {
    const w = make(), P = w.P, id = w.buy(), was = [...w.codes.values()];
    P.callOff(P.L.tickets.get(P.L.orders.get(id).tickets[0]).trip);
    const live = P.L.orders.get(id).tickets.map((k) => P.L.tickets.get(k)).filter((x) => x.state === "live");
    assert.equal(live.length, 2);
    assert.ok(live.every((x) => w.codes.has(x.id) && !was.includes(w.codes.get(x.id)) && x.digest === `d:${w.codes.get(x.id)}`));
});
test("a closed stop: the other stop at no higher price, or the money back", () => {
    const w = make(), P = w.P, id = w.buy(), k = P.L.tickets.get(P.L.orders.get(id).tickets[0]);
    P.close(k.trip, 2);
    assert.equal(P.told.size, 2);
    P.act("yes");
    assert.equal(k.to, 1);
    assert.equal(P.L.orders.get(id).owed_back, 500); // to Market it is 2.00, not 4.50, twice
});
test("a train: first class costs its own price, dinner is paid later and a delay pays once", () => {
    const w = make(), P = w.P;
    P.line("train", "City Rail", "City Rail 12", [["Central", 0, 0], ["Hillview", 110, 14]], [600], 16, 5, 2);
    P.start("train");
    Object.assign(P.S, { from: "Central", to: "Hillview", day: "2027-03-03", adults: 1, kind: "first" });
    const id = w.buy(), k = P.L.tickets.get(P.L.orders.get(id).tickets[0]);
    assert.equal(P.L.orders.get(id).paid.reduce((n, x) => n + x.amount, 0), 2200); // 14.00 + 8.00 for first class
    assert.ok(P.html().includes("ex_meal_dinner() · $12.00"));
    P.act("dinner");
    const r = P.act("rest");
    assert.equal(r?.do === "pay" && r.amount, 1200);
    P.paid(id, 1200, "meal");
    assert.equal(P.L.orders.get(id).owed_back, 0);
    P.R.platform(k.trip, 0, "4", "op");
    assert.ok(P.html().includes("bc_l_platform(4)"));
    P.R.platform(k.trip, 0, "9", "op");
    assert.ok(P.html().includes("bc_l_changed(4)") && P.html().includes("bc_l_platform(9)"));
    P.L.trips.get(k.trip).late_s = 61 * 60;
    P.R.delay(k.trip, 61, "op");
    assert.equal(P.L.orders.get(id).owed_back, 550);
    P.R.delay(k.trip, 61, "op");
    assert.equal(P.L.orders.get(id).owed_back, 550);
    assert.ok(P.html().includes("bc_l_delay($5.50)")); // 25% of the 22.00 ticket
});
test("beds: women's cabins stay women's, and a bed is never sold twice", () => {
    const w = make(), P = w.P, id = P.line("train", "City Rail", "Night Train 7", [["Central", 0, 0], ["Far Coast", 560, 30]], [1290], 36);
    P.beds.set(id, { cabins: 1, price: 1500, parties: new Map() });
    P.start("train");
    Object.assign(P.S, { from: "Central", to: "Far Coast", day: "2027-03-03", adults: 2, bed: "women" });
    const o = w.buy();
    assert.equal(P.L.orders.get(o).paid.reduce((n, x) => n + x.amount, 0), 9000); // 2 x 30.00 and 2 beds at 15.00
    P.start("train");
    Object.assign(P.S, { from: "Central", to: "Far Coast", day: "2027-03-03", adults: 1, bed: "any" });
    P.act(`trip:${P.found()[0].trip.id}`);
    const n = P.L.orders.size;
    assert.equal(P.act("pay"), null);
    assert.ok(P.S.why);
    assert.equal(P.L.orders.size, n); // the only cabin is a women's cabin
    P.S.bed = "";
    assert.equal(P.act("pay")?.do, "pay");
});
test("a ferry: the car is paid by its length, comes back on cancelling, and goes along when the boat does not sail", () => {
    const w = make(), P = w.P;
    P.line("ferry", "Island Boat", "Pine Island Line", [["Harbour", 0, 0], ["Pine Island", 45, 7]], [540, 720], 40, 5);
    const sea = () => { P.start("ferry"); Object.assign(P.S, { from: "Harbour", to: "Pine Island", day: "2027-03-03", adults: 2, car: "car", metres: 4.5 }); };
    sea();
    const a = w.buy(), trip = (o) => P.L.orders.get(o).tickets.map((x) => P.L.tickets.get(x)).find((x) => x.state === "live").trip, on = (t) => [...(P.boats.sailings.get(t)?.items.values() ?? [])].filter((x) => x.kind === "car").length;
    assert.equal(P.L.orders.get(a).paid.reduce((n, x) => n + x.amount, 0), 3200);
    assert.equal(on(trip(a)), 1); // 2 x 7.00 and 9 half metres at 2.00
    const was = trip(a);
    P.callOff(was);
    assert.notEqual(trip(a), was);
    assert.equal(on(trip(a)), 1);
    sea();
    const b = w.buy(), t = trip(b), n = on(t);
    P.act("cancel");
    assert.equal(P.L.orders.get(b).owed_back, 3200);
    assert.equal(on(t), n - 1);
    sea();
    P.S.car = "truck";
    P.S.metres = 12;
    P.act(`trip:${P.found()[0].trip.id}`);
    for (let i = 0; i < 6; i++) {
        P.S.at = "trip";
        P.act("pay");
    }
    assert.equal(P.S.why, "bc_l_car_no"); // the deck is 60 metres
});
test("help is confirmed only with a ramp and a person at both ends", () => {
    const w = make(), P = w.P;
    P.S.adults = 1;
    P.S.kind = "chair";
    const id = w.buy();
    P.act("help");
    assert.equal(P.S.why, "bc_l_help_no");
    for (const s of ["Central", "Lakeside"])
        P.R.setHelp(s, "2027-03-03", 1, true);
    P.act("help");
    assert.ok(P.html().includes("bc_l_help_ok()"));
    assert.ok(P.R.helps.has(P.L.orders.get(id).tickets[0]));
});
