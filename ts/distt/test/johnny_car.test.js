/** Johnny's tasks for rented vehicles in LynkBooking (blueprint 64.12.12 and the 510 tasks, CAR-01 to CAR-30). On LynkBooking alone; only CAR-30 joins LynkAcc.
 *  Companies, people, places and prices are invented; every expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { bkAt, bkDay } from "../src/booklive.js";
import { CarCare } from "../src/carcare.js";
import { LiveCars } from "../src/carlive.js";
const Z = "Africa/Kigali", H = 3600, D = 86400, PEOPLE = [{ id: "o", role: "owner" }, { id: "d", role: "desk" }, { id: "s", role: "staff" }], times = (n) => [...Array(n).keys()];
const RULES = { currency: "USD", tax_bp: 0, young_day: 500, seat_day: 300, seat_most: 2000, seasons: [], fuel_litre: 150, charge_percent: 40, clean_most: 8000, late_grace_min: 30, cancel_free_h: 24, late_fee_bp: 3000 };
const RATE = { hour: 600, day: 3000, week: 18000, km_day: 200, km_extra: 20, deposit: 0, excess: 50000 };
const drv = (who = "ann", x = {}) => ({ who, age: 34, licence: { kinds: ["B"], ends: "2030-01-01", abroad: false }, checked: 1, ...x });
const shots = (at, x = {}, tag = "p") => ["front", "back", "left", "right", "inside"].map((side) => ({ side, at, by: "d", digest: `${tag}-${side}`, marks: x[side] ?? [] }));
function make(o = {}) {
    let now = bkAt(o.now ?? "2027-06-01", 480, Z), k = 0;
    const C = new LiveCars(PEOPLE, () => now, { ...RULES, ...o.rules }), W = new CarCare(C);
    C.addBranch({ id: "A", name: "City", country: "RW", zone: Z, open: 420, close: 1200, keybox: false, ...o.branch }, "o");
    for (const c of times(6))
        for (const kind of ["car", "van", "truck", "motorbike", "bicycle"])
            C.setRate(kind, c + 1, { ...RATE, ...o.rate }, "o");
    const car = (id, cls = 1, x = {}) => { assert.ok(C.addCar({ id, branch: "A", cls, ...x }, "o").ok); return id; }, at = (d, m = 480) => bkAt(d, m, Z);
    const ask = (from, to, x = {}) => ({ cls: 1, out: "A", back: "A", from, to, drivers: [drv()], ...x });
    const book = (a, customer = `u${++k}`, source = "own_link") => { const h = C.hold(a, { customer, key: `k${++k}`, source }); assert.ok(h.ok, h.why); assert.ok(C.paid(h.id, h.total, `pay${k}`).ok); return h.id; };
    const meter = (km = 0, fuel = 8, x = {}, tag = "p") => ({ km, fuel, photos: shots(now, x, tag) });
    return { C, W, car, at, ask, book, meter, now: () => now, go: (t) => { now = t; }, take: (id, km = 0, fuel = 8, x = {}) => { const r = C.out(id, meter(km, fuel, x, "out"), "d"); assert.ok(r.ok, r.why); } };
}
/** Nobody is promised a vehicle that somebody else has: checked against the plan, with the hour of washing. */
const clean = (C) => { const by = new Map(); for (const [r, c] of C.plan) {
    const x = C.rentals.get(r);
    if (!["held", "confirmed", "out"].includes(x.state))
        continue;
    (by.get(c) ?? by.set(c, []).get(c)).push([x.ask.from, Math.max(x.due, x.ask.to) + H]);
} return [...by.values()].every((l) => l.sort((a, b) => a[0] - b[0]).every((x, i) => i === 0 || l[i - 1][1] <= x[0])); };
test("CAR-01 40 cars in five classes and 212 trips: nobody is promised the same car, and the fewest upgrades", () => {
    const w = make();
    for (const c of times(5))
        for (const i of times(8))
            w.car(`${c + 1}-${i}`, c + 1);
    let n = 0;
    const day = (i) => w.at(bkDay("2027-06-02", i));
    for (const d of times(5))
        for (const c of times(5))
            for (const i of times(c === 0 ? 10 : 8)) {
                if (c === 1 && i >= 6)
                    continue;
                w.book(w.ask(day(d), day(d) + 10 * H, { cls: c + 1 }));
                n++;
            } // 5 days x (10 + 6 + 8 + 8 + 8)
    for (const i of times(12)) {
        w.book(w.ask(day(5), day(5) + 10 * H, { cls: 1 + (i % 3) }));
        n++;
    }
    assert.equal(n, 212);
    const p = w.C.work("A", "car");
    assert.deepEqual([p.ok, p.cars.size, p.upgrades, p.least], [true, 212, 10, 10]);
    assert.ok(clean(w.C)); // 2 too many in class 1 each day, and class 2 has 2 free
    for (const c of [3, 4, 5])
        assert.equal(w.C.hold(w.ask(day(0), day(0) + H, { cls: c }), { customer: "x", key: `x${c}` }).why, "full");
    const v = make();
    v.car("small");
    v.car("large", 2);
    const t = v.at("2027-06-02"), long = v.book(v.ask(t, t + 9 * D));
    for (const i of [1, 3, 5])
        v.book(v.ask(t + i * D, t + (i + 1) * D));
    const s = v.C.work("A", "car");
    assert.deepEqual([s.upgrades, s.least, s.cars.get(long)], [1, 1, "large"]); // one long upgrade, not three short ones
});
test("CAR-02 five hours late while somebody waits: the next one gets an equal or better car, the late one pays the rule shown", () => {
    const w = make();
    w.car("a");
    w.car("b", 2);
    const one = w.book(w.ask(w.at("2027-06-02"), w.at("2027-06-04")));
    w.go(w.at("2027-06-02"));
    w.take(one);
    assert.equal(w.C.rentals.get(one).car, "a");
    const two = w.book(w.ask(w.at("2027-06-04", 600), w.at("2027-06-05")));
    assert.equal(w.C.plan.get(two), "a");
    w.go(w.at("2027-06-04", 540));
    const l = w.W.late(one, w.at("2027-06-04", 780));
    assert.deepEqual([l.moved, l.without], [[{ rental: two, to: "b", up: 1 }], []]);
    w.go(w.at("2027-06-04", 780));
    const b = w.C.back(one, w.meter(100), "d");
    assert.deepEqual(b.used, [{ what: "late", amount: 3000, proof: "18000" }]); // 5 hours at 6.00 is 30.00, which is also the most for a day
    assert.equal(w.C.lateFee(w.C.rentals.get(one).quote, 20 * 60), 0);
    assert.equal(w.C.lateFee(w.C.rentals.get(one).quote, 2 * H), 1200);
});
test("CAR-03 one way over a border: licence, papers, fee and the way home before the yes", () => {
    const w = make({ rules: { tax_bp: 1800 } });
    w.C.addBranch({ id: "B", name: "Coast", country: "TZ", zone: Z, open: 480, close: 1080, keybox: false }, "o");
    w.car("a");
    w.car("b", 1, { countries: ["RW", "TZ"] });
    const from = w.at("2027-06-02"), to = w.at("2027-06-04"), a = w.ask(from, to, { back: "B" }), x = { customer: "u", key: "1", papers: [], fee: 9000, home: null };
    assert.equal(w.C.hold(a, x).why, "one_way");
    assert.deepEqual(w.W.oneWay(a, x).missing, ["licence_abroad", "registration", "owner_letter", "cover_abroad", "way_home"]);
    a.drivers = [drv("ann", { licence: { kinds: ["B"], ends: "2030-01-01", abroad: true } })];
    x.papers = ["registration", "owner_letter", "cover_abroad"];
    x.home = { by: "driver", arrives: to + 2 * D };
    const r = w.W.oneWay(a, x);
    assert.deepEqual([r.ok, r.total, w.C.plan.get(r.id)], [true, 17700, "b"]); // (60.00 + 90.00) x 1.18, and only car b may cross
    assert.equal(w.W.oneWay({ ...a, from: to + D, to: to + 3 * D }, { ...x, key: "2", home: { by: "driver", arrives: to + 9 * D } }).why, "full"); // it is still on its way home
});
test("CAR-04 a scratch: the photos before and after decide, and the deposit part is right", () => {
    const w = make({ rate: { deposit: 30000, excess: 25000 } });
    w.car("a");
    const id = w.book(w.ask(w.at("2027-06-01", 500), w.at("2027-06-02")));
    assert.equal(w.C.out(id, w.meter(), "d").why, "deposit");
    w.C.deposit(id, 30000, "dep");
    assert.equal(w.C.out(id, { ...w.meter(), photos: w.meter().photos.slice(1) }, "d").why, "photos");
    w.go(w.at("2027-06-01", 500));
    w.take(id, 0, 8, { left: ["old dent"] });
    w.go(w.at("2027-06-02"));
    w.C.back(id, w.meter(50, 8, { left: ["old dent", "scratch"], front: ["chip"] }, "in"), "d");
    assert.equal(w.W.damage(id, "left", "old dent", 9000).why, "was_there");
    assert.equal(w.W.damage(id, "right", "scratch", 9000).why, "not_seen");
    assert.deepEqual(w.W.damage(id, "left", "scratch", 18000), { ok: true, charge: 18000, from_deposit: 18000, deposit_back: 12000 });
    assert.equal(w.W.damage(id, "left", "scratch", 18000).why, "twice");
    assert.equal(w.W.damage(id, "front", "chip", 18000).charge, 7000);
    w.C.rentals.get(id).in.photos.forEach((p) => { p.at += 2 * H; });
    assert.equal(w.W.damage(id, "back", "x", 1).why, "no_proof"); // never above 250.00 together, and a late photo proves nothing
});
test("CAR-05 a licence that ends on day 4 of 9 is seen at booking", () => {
    const w = make();
    w.car("a");
    const bad = drv("ann", { licence: { kinds: ["B"], ends: "2027-06-05", abroad: false } });
    const h = w.C.hold(w.ask(w.at("2027-06-02"), w.at("2027-06-11"), { drivers: [bad] }), { customer: "u", key: "1" });
    assert.deepEqual(h.problems, ["licence_ends"]);
    assert.equal(w.C.rentals.size, 0);
    assert.ok(w.C.hold(w.ask(w.at("2027-06-02"), w.at("2027-06-05"), { drivers: [bad] }), { customer: "u", key: "2" }).ok);
});
test("CAR-06 the price: a week, days, hours, a young driver, a child seat, tax; the bill is the price and only what was used", () => {
    const w = make({ rules: { tax_bp: 1800 } });
    w.car("a");
    const a = w.ask(w.at("2027-06-01", 600), w.at("2027-06-10", 780), { drivers: [drv("kim", { age: 22 })], seats: 1 }), q = w.C.quote(a);
    assert.ok(typeof q !== "string");
    if (typeof q === "string")
        return;
    assert.deepEqual([q.weeks, q.days, q.hours, q.lines.map((l) => l.amount), q.tax, q.total, q.km], [1, 9, 3, [24000, 1800, 5000, 2000], 5904, 38704, 2000]); // 180 + 2 x 30; 3 x 6; 10 x 5; 10 x 3 but never above 20; 18% of 328.00
    const id = w.book(a);
    w.go(a.from);
    w.take(id, 1000);
    w.go(a.to);
    w.C.back(id, w.meter(3150, 8), "d");
    assert.deepEqual(w.C.bill(id), { first: 38704, used: [{ what: "km", amount: 3000, proof: "2150 - 2000" }], total: 41704, paid: 38704, open: 3000 }); // 150 km too many at 0.20
});
test("CAR-07 fuel from 5/8 to 3/8 in a 60 litre tank", () => { const w = make(); w.car("a", 1, { litres: 60 }); const id = w.book(w.ask(w.at("2027-06-01", 500), w.at("2027-06-02"))); w.go(w.at("2027-06-01", 500)); w.take(id, 0, 5); w.go(w.at("2027-06-02")); assert.deepEqual(w.C.back(id, w.meter(10, 3), "d").used, [{ what: "fuel", amount: 2250, proof: "2/8 x 60" }]); }); // 15 litres at 1.50
test("CAR-08 a fine seven weeks later, three drivers that day: the right one, with proof", () => {
    const w = make();
    w.car("a");
    const id = w.book(w.ask(w.at("2027-06-01", 500), w.at("2027-06-02"), { drivers: [drv("ann"), drv("ben"), drv("cas")] })), t = w.at("2027-06-01", 500);
    w.go(t);
    w.take(id);
    assert.ok(w.W.wheel(id, "ben", t + 2 * H).ok);
    assert.ok(w.W.wheel(id, "cas", t + 5 * H).ok);
    assert.equal(w.W.wheel(id, "dan", t + 6 * H).why, "driver_check");
    w.go(w.at("2027-06-02"));
    w.C.back(id, w.meter(9), "d");
    w.go(w.now() + 49 * D);
    assert.deepEqual([1, 3, 6].map((h) => w.W.driverAt("a", t + h * H).who), ["ann", "ben", "cas"]);
    assert.deepEqual(w.W.driverAt("a", t + 3 * H).proof, { out: t, back: w.at("2027-06-02"), from: t + 2 * H });
    assert.equal(w.W.driverAt("a", t - H), null);
    assert.equal(w.W.driverAt("a", w.at("2027-06-02") + H), null);
});
test("CAR-09 a stolen car: one plan, and nobody sees a private trip", () => {
    const w = make();
    w.car("a");
    const id = w.book(w.ask(w.at("2027-06-01", 500), w.at("2027-06-03")));
    w.go(w.at("2027-06-01", 500));
    w.take(id);
    w.go(w.at("2027-06-02"));
    const s = w.W.stolen("a", "d");
    assert.deepEqual(s.steps, ["stopped", "position", "police", "insurer", "customer"]);
    assert.equal(w.W.stolenStep(s.id, "insurer", "i").why, "police_first");
    assert.ok(w.W.stolenStep(s.id, "police", "P-77").ok);
    assert.ok(w.W.stolenStep(s.id, "insurer", "I-3").ok);
    assert.equal(w.W.stolenStep(s.id, "customer", " ").why, "no_proof");
    const all = [{ at: w.now() - H, place: "a home" }, { at: w.now() + 60, place: "road 4" }];
    assert.equal(w.W.where(s.id, "x", "customer", () => all), null);
    assert.equal(w.W.where(s.id, "d", "desk", () => all), null);
    assert.deepEqual(w.W.where(s.id, "p", "police", () => all), [all[1]]);
    assert.deepEqual(w.W.reports.get(s.id).looks.map((l) => l.given), [false, false, true]);
    assert.equal(w.C.hold(w.ask(w.at("2027-06-10"), w.at("2027-06-11")), { customer: "u", key: "9" }).why, "full");
});
test("CAR-10 a stolen identity is stopped, an honest customer with a new phone is not", () => { assert.deepEqual([CarCare.risk(5, ["new_phone", "identity_reported_stolen"]), CarCare.risk(5, ["face_not_same"]), CarCare.risk(5, ["new_phone"]), CarCare.risk(5, ["new_phone", "new_card"]), CarCare.risk(1, ["new_phone", "new_card", "new_account"])], ["stop", "stop", "ok", "check", "ok"]); });
test("CAR-11 the flight is six hours late and the desk is closed: kept, by key box or in the morning", () => {
    const go = (keybox, checked) => { const w = make({ branch: { keybox }, rate: { deposit: 100 } }); w.car("a"); const id = w.book(w.ask(w.at("2027-06-02", 1080), w.at("2027-06-04"), { drivers: [drv("ann", { checked: checked ? 1 : null })] })); w.C.deposit(id, 100, "x"); return { w, id }; }, land = (w) => w.at("2027-06-02", 1080) + 6 * H; // 18:00 and 6 hours is midnight
    const a = go(true, true);
    assert.deepEqual(a.w.W.flight(a.id, land(a.w)), { ok: true, how: "key_box", at: land(a.w) });
    const b = go(true, false);
    assert.deepEqual(b.w.W.flight(b.id, land(b.w)), { ok: true, how: "morning", at: b.w.at("2027-06-03", 420) });
    const c = go(false, true);
    assert.equal(c.w.W.flight(c.id, c.w.at("2027-06-02", 1140)).how, "desk");
    assert.equal(c.w.W.flight(c.id, land(c.w) + 7 * H).why, "too_late");
});
test("CAR-12 an owner lends a car: both checked, the cover is real, the share is right", () => {
    const w = make({ rules: { tax_bp: 1800 } });
    w.car("own", 1, { owner: "lea" });
    w.car("other");
    const a = w.ask(w.at("2027-06-02"), w.at("2027-06-04")), x = { customer: "u", key: "1", owner_checked: true };
    assert.equal(w.W.lend("own", a, { ...x, owner_checked: false }).why, "owner_check");
    assert.equal(w.W.lend("own", { ...a, drivers: [drv("z", { checked: null })] }, x).why, "driver_check");
    assert.equal(w.W.lend("own", a, x).why, "no_cover");
    w.W.covers.set("p", { car: "own", from: a.from, to: a.to - 1, ref: "p" });
    assert.equal(w.W.lend("own", a, x).why, "no_cover");
    w.W.covers.set("p", { car: "own", from: a.from, to: a.to, ref: "p" });
    const r = w.W.lend("own", a, x);
    assert.deepEqual([r.total, r.owner, r.commission, w.C.plan.get(r.id)], [7080, 5640, 360, "own"]); // 60.00 + 18%; 6% of 60.00 is 3.60
    assert.equal(w.W.lend("own", a, { ...x, key: "2" }).ok, false);
});
test("CAR-13 an electric car at 11% and 240 km to go: the time at the plug, or another car", () => {
    const w = make();
    w.car("e", 1, { electric: { range_km: 300, percent_h: 30 }, charge: 11 });
    w.car("b", 2);
    const t = w.now();
    assert.deepEqual(w.W.ready("e", 240, t + 3 * H), { ok: true, percent: 90, minutes: 158, at: t + 158 * 60 }); // 240 + 30 of 300 km is 90%; 79 parts at 30 an hour is 2 hours 38
    assert.deepEqual(w.W.readyOr("e", 1, 240, t + 3 * H, t + 9 * H), { car: "e", minutes: 158 });
    assert.deepEqual(w.W.readyOr("e", 1, 240, t + 2 * H, t + 9 * H), { car: "b", minutes: 0 });
    w.C.cars.get("b").state = "stopped";
    assert.equal(w.W.readyOr("e", 1, 240, t + 2 * H, t + 9 * H), null);
});
test("CAR-14 a company with rules: class, limit, approval, one bill, and an exception that stays visible", () => {
    const w = make();
    for (const c of [1, 2, 4])
        w.car(`c${c}`, c);
    w.C.setRate("car", 4, { ...RATE, day: 9000 }, "o");
    const p = { classes_to: 2, day_most: 4000, approver: "boss", exception_by: ["director"] }, f = w.at("2027-06-02"), a = w.ask(f, f + 2 * D), x = { customer: "kim", company: "Big Co", key: "1" };
    assert.deepEqual(w.W.company(p, a, x).needs, ["approval"]);
    assert.ok(w.W.company(p, a, { ...x, approved_by: "boss" }).ok);
    assert.deepEqual(w.W.company(p, { ...a, cls: 4 }, { ...x, key: "2", approved_by: "boss" }).needs, ["class", "limit"]);
    assert.equal(w.W.company(p, { ...a, cls: 4 }, { ...x, key: "2", exception: { by: "kim", why: "nice" } }).ok, false);
    assert.ok(w.W.company(p, { ...a, cls: 4 }, { ...x, customer: "director", key: "3", exception: { by: "director", why: "Guests with luggage" } }).ok);
    const b = w.W.companyBill("Big Co", "2027-06", Z);
    assert.deepEqual([b.total, b.rows.map((r) => r.exception)], [24000, ["", "exception:director:Guests with luggage"]]); // 2 x 30.00 + 2 x 90.00
});
test("CAR-15 a driver added on the way: the cover starts with the check", () => {
    const w = make();
    w.car("a");
    const id = w.book(w.ask(w.at("2027-06-01", 500), w.at("2027-06-03")));
    w.go(w.at("2027-06-01", 500));
    w.take(id);
    const t = w.now();
    assert.ok(w.W.addDriver(id, drv("ben", { checked: 5 })).ok);
    assert.equal(w.W.wheel(id, "ben", t + H).why, "driver_check");
    w.W.checked(id, "ben", t + 2 * H);
    assert.deepEqual([w.W.covered(id, "ben", t + 2 * H - 1), w.W.covered(id, "ben", t + 2 * H)], [false, true]);
    assert.ok(w.W.wheel(id, "ben", t + 2 * H).ok);
    assert.equal(w.W.addDriver(id, drv("old", { licence: null })).why, "no_licence");
});
test("CAR-16 a model is called back for its brakes: found, told, swapped", () => {
    const w = make();
    for (const i of times(4))
        w.car(`m${i}`, 1, { model: "Kite" });
    for (const i of times(3))
        w.car(`s${i}`, 2, { model: "Lark" });
    const t = w.at("2027-06-01", 500), out = times(2).map(() => w.book(w.ask(t, t + 3 * D))), later = w.book(w.ask(t + D, t + 2 * D));
    w.go(t);
    for (const i of out)
        w.take(i);
    const r = w.W.recall("Kite", null, (c) => c.id, "o");
    assert.equal(r.stopped.length, 4);
    assert.deepEqual(r.tell.map((x) => x.rental), out);
    assert.equal(new Set(r.tell.map((x) => x.swap)).size, 2);
    assert.ok(r.tell.every((x) => x.swap?.startsWith("s")));
    for (const x of r.tell)
        assert.ok(w.W.swap(x.rental, x.swap, "d").ok);
    assert.equal(w.C.cars.get("m0").state, "stopped");
    w.C.again("A");
    assert.equal(w.C.plan.get(later), "s2");
    assert.ok(r.later.some((x) => x.rental === later && x.to?.startsWith("s")));
    assert.equal(w.C.hold(w.ask(t + D, t + 2 * D), { customer: "u", key: "z" }).why, "full");
});
test("CAR-17 the season changes on day 15 of 30: the customer pays what was shown", () => {
    const w = make({ rules: { seasons: [{ from: "2027-06-16", to: "2027-08-31", bp: 15000 }] } });
    w.car("a");
    const a = w.ask(w.at("2027-06-02"), w.at("2027-07-02")), id = w.book(a);
    assert.equal(w.C.rentals.get(id).quote.total, 99000); // 14 days: 2 weeks, 360.00; 14 more at 1.5: 540.00; 2 days at 45.00
    w.C.rules.seasons[0].bp = 30000;
    w.C.setRate("car", 1, { ...RATE, day: 9900, km_extra: 999 }, "o");
    w.go(a.from);
    w.take(id);
    w.go(a.to);
    w.C.back(id, w.meter(6100), "d");
    assert.deepEqual([w.C.bill(id).total, w.C.bill(id).open], [101000, 2000]); // 100 km over 6,000 at the old 0.20
});
test("CAR-18 three more days, but the car is promised tomorrow: an honest choice for both", () => {
    const w = make();
    w.car("a");
    w.car("b", 2);
    const t = w.at("2027-06-01", 500), one = w.book(w.ask(t, t + 2 * D));
    w.go(t);
    w.take(one);
    const two = w.book(w.ask(t + 2 * D + 2 * H, t + 4 * D));
    w.C.plan.set(two, "a");
    const o = w.W.longer(one, t + 5 * D);
    assert.deepEqual([o.pays, o.same, o.other_for_me, o.other_for_them], [9000, false, ["b"], [{ rental: two, cars: ["b"] }]]);
    assert.equal(w.W.extend(one, t + 5 * D, {}).why, "choose");
    assert.equal(w.W.extend(one, t + 5 * D, { next: { rental: two, car: "b", yes: false } }).why, "choose");
    assert.deepEqual(w.W.extend(one, t + 5 * D, { next: { rental: two, car: "b", yes: true } }), { ok: true, pays: 9000 });
    assert.deepEqual([w.C.plan.get(two), w.C.rentals.get(one).due], ["b", t + 5 * D]);
    assert.ok(clean(w.C)); // 3 days at 30.00
});
test("CAR-19 a desk with no network for six hours: 14 out, 9 back, 3 walk-ins, and all agrees", () => {
    const w = make();
    for (const i of times(26))
        w.car(`c${String(i).padStart(2, "0")}`);
    const t = w.at("2027-06-01", 500), nine = times(9).map(() => w.book(w.ask(t, t + 2 * H))), f = times(14).map(() => w.book(w.ask(t + 3 * H, t + 2 * D)));
    w.go(t);
    for (const i of nine)
        w.take(i);
    const m = (km, at) => ({ km, fuel: 8, photos: shots(at) }), car = (i) => w.C.plan.get(i);
    const list = [...f.map((r, i) => ({ key: `o${i}`, t: t + 3 * H + i, by: "d", what: "out", rental: r, car: car(r), meter: m(0, t) })), ...nine.map((r, i) => ({ key: `b${i}`, t: t + 2 * H + i, by: "d", what: "back", rental: r, meter: m(40, t) }))], free = [...w.C.cars.keys()].filter((c) => !f.some((r) => car(r) === c) && !nine.some((r) => w.C.rentals.get(r).car === c));
    const walk = times(3).map((i) => ({ key: `w${i}`, t: t + 4 * H + i, by: "d", what: "walk_in", ask: w.ask(t + 4 * H, t + D), customer: `walk${i}`, car: free[i], meter: m(0, t), amount: 3000 }));
    w.go(t + 6 * H);
    const all = [...walk, ...list].reverse(), r = w.C.join(all);
    assert.deepEqual([r.taken.length, r.again, r.clash], [26, 0, []]);
    assert.equal(w.C.join(all).again, 26);
    const n = (s) => [...w.C.rentals.values()].filter((x) => x.state === s).length;
    assert.deepEqual([n("out"), n("back")], [17, 9]);
    assert.ok(clean(w.C));
    assert.deepEqual(w.C.join([{ ...walk[0], key: "w9" }]).clash, [{ key: "w9", why: "car_taken" }]);
});
test("CAR-20 tolls from three countries over 60 days: once each, with the receipt", () => {
    const w = make();
    w.car("a", 1, { plate: "RAA 1" });
    const t = w.at("2027-06-01", 500), id = w.book(w.ask(t, t + 5 * D));
    w.go(t);
    w.take(id);
    w.go(t + 5 * D);
    w.C.back(id, w.meter(9), "d");
    w.go(t + 60 * D);
    const x = (ref, country, at, plate = "RAA 1") => ({ ref, country, plate, at, amount: 250, receipt: `R${ref}` });
    assert.deepEqual(w.W.toll([x("1", "RW", t + D), x("1", "UG", t + 2 * D), x("7", "TZ", t + 3 * D), x("1", "RW", t + D), x("8", "TZ", t + 9 * D), x("9", "UG", t + D, "RAB 2")]), { added: 3, again: 1, nobody: ["TZ|8", "UG|9"] });
    assert.deepEqual([w.C.bill(id).used.map((u) => u.proof), w.C.bill(id).open], [["R1", "R1", "R7"], 750]);
});
test("CAR-21 85 branches and 130 cars to where next week needs them: cheaper than the lost rentals", () => {
    const at = (s) => Math.floor(Number(s) / 3) * 10 + (Number(s) % 3), b = times(85).map((i) => ({ id: String(i), spare: i < 39 && i % 3 === 0 ? 10 : 0, short: i < 39 && i % 3 ? 5 : 0 })), p = CarCare.moves([...b, { id: "far", spare: 0, short: 4 }, { id: "idle", spare: 4, short: 0 }], (x, y) => (y === "far" || x === "idle" ? 9000 : Math.abs(at(x) - at(y)) * 1000), 4000);
    assert.deepEqual([p.list.reduce((n, m) => n + m.cars, 0), p.cost, p.saves], [130, 195000, 325000]); // 13 x (5 x 1 + 5 x 2) x 10.00; 130 x 40.00 less that
    const q = CarCare.moves([{ id: "a", spare: 1, short: 0 }, { id: "b", spare: 1, short: 0 }, { id: "x", spare: 0, short: 1 }, { id: "y", spare: 0, short: 1 }], (s, d) => ({ ax: 1, ay: 2, bx: 2, by: 9 })[`${s}${d}`], 100);
    assert.equal(q.cost, 4); // the nearest first would cost 1 + 9
});
test("CAR-22 hand controls: confirmed only when the car is really fitted", () => {
    const w = make();
    w.car("a");
    const a = w.ask(w.at("2027-06-05"), w.at("2027-06-07"), { needs: ["hand_controls"] }), x = { customer: "u", key: "1" };
    assert.equal(w.C.hold(a, x).why, "not_fitted");
    w.C.cars.get("a").fitted.set("hand_controls", "2027-06-06");
    assert.equal(w.C.hold(a, x).why, "not_fitted");
    w.C.cars.get("a").fitted.set("hand_controls", "2027-06-04");
    assert.ok(w.C.hold(a, x).ok);
    assert.equal(w.C.hold({ ...a, needs: [] }, { ...x, key: "2" }).why, "full");
});
test("CAR-23 an accident with injured people: help first, then the report, then another car, and no word about money", () => {
    const w = make();
    w.car("a");
    w.car("b");
    const t = w.at("2027-06-01", 500), id = w.book(w.ask(t, t + 2 * D));
    w.go(t);
    w.take(id);
    assert.deepEqual(w.W.accident(id, "report", "u"), { ok: false, why: "order", next: "help", asks_money: false });
    const l = ["help", "safe", "report", "replacement", "insurer"].map((s) => w.W.accident(id, s, "u"));
    assert.ok(l.every((x) => x.ok && !x.asks_money));
    assert.deepEqual(l.map((x) => x.next), ["safe", "report", "replacement", "insurer", null]);
    assert.deepEqual([w.C.rentals.get(id).car, w.C.cars.get("a").state], ["b", "stopped"]);
});
test("CAR-24 motorbikes, vans, trucks and bicycles by the hour, each with its own rule", () => {
    const w = make();
    for (const k of ["motorbike", "van", "truck", "bicycle"])
        w.car(k, 1, { kind: k });
    w.C.ages.set("motorbike", 21);
    w.C.ages.set("truck", 25);
    const f = w.at("2027-06-02"), a = (kind, d) => w.ask(f, f + 3 * H, { ...(kind ? { kind } : {}), drivers: [drv("u", d)] }), lic = (...kinds) => ({ kinds, ends: "2030-01-01", abroad: false });
    assert.deepEqual([a("motorbike", { age: 20 }), a("motorbike", { licence: lic("A") }), a("truck", { age: 24, licence: lic("C") }), a("truck", { licence: lic("B") }), a("van", {}), a("bicycle", { licence: null, age: 15 })].map((x) => w.C.problems(x)), [["too_young", "wrong_licence"], [], ["too_young"], ["wrong_licence"], [], []]);
    const q = w.C.quote(a("van", {}));
    assert.equal(typeof q !== "string" && q.total, 1800); // 3 x 6.00
});
test("CAR-25 the bank blocks a deposit twice: the wrong one is released, and the customer sees the day", () => {
    const w = make({ rate: { deposit: 30000 } });
    w.car("a");
    const id = w.book(w.ask(w.at("2027-06-02"), w.at("2027-06-03")));
    assert.equal(w.C.deposit(id, 30000, "one").twice, undefined);
    assert.equal(w.C.deposit(id, 30000, "two").twice, "two");
    assert.equal(w.C.deposit(id, 30000, "two").twice, undefined);
    assert.ok(w.C.released(id, "two", CarCare.freeOn("2027-06-01", 5)).ok);
    assert.deepEqual(w.C.rentals.get(id).deposits.map((d) => [d.ref, d.state, d.free_on]), [["one", "held", null], ["two", "released", "2027-06-06"]]);
    assert.equal(w.C.released(id, "two", "x").why, "state");
});
test("CAR-26 sand and smoke: the cleaning fee needs proof and has a limit", () => {
    const w = make();
    w.car("a");
    const t = w.at("2027-06-01", 500), id = w.book(w.ask(t, t + D));
    w.go(t);
    w.take(id);
    w.go(t + D);
    w.C.back(id, w.meter(9), "d");
    const p = (digest, marks, late = 0) => ({ side: "inside", at: w.now() + late, by: "d", digest, marks });
    assert.equal(w.W.cleaning(id, 12000, [p("1", ["sand"])]).why, "no_proof");
    assert.equal(w.W.cleaning(id, 12000, [p("1", ["sand"]), p("2", ["ash"], 2 * H)]).why, "no_proof");
    assert.equal(w.W.cleaning(id, 12000, [p("1", ["sand"]), p("2", ["ash"])]).charge, 8000);
    assert.equal(w.W.cleaning(id, 1, [p("1", ["sand"]), p("2", ["ash"])]).why, "twice");
});
test("CAR-27 a wedding: 11 white cars with drivers for 7 hours, all or none, and a spare by name", () => {
    const w = make();
    for (const i of times(11))
        w.car(`w${i}`, 1, { colour: "white" });
    w.car("red", 1, { colour: "red" });
    const f = w.at("2027-06-05"), a = w.ask(f, f + 7 * H, { colour: "white" }), men = times(11).map((i) => `driver${i}`), x = { customer: "u", key: "w" };
    assert.equal(w.W.group(a, 11, men, x).why, "full");
    assert.equal(w.C.plan.size, 0);
    assert.equal(w.W.group(a, 11, men.slice(1), x).why, "no_driver");
    w.car("w11", 1, { colour: "white" });
    const g = w.W.group(a, 11, men, { ...x, key: "w2" });
    assert.deepEqual([g.ids.length, g.total], [11, 33000]);
    assert.ok(g.spare.startsWith("w") && !g.ids.some((i) => w.C.plan.get(i) === g.spare));
    assert.equal(new Set(g.ids.map((i) => w.C.rentals.get(i).drive[0].who)).size, 11); // 7 hours at 6.00 is dearer than the day at 30.00
});
test("CAR-28 fourteen months: services, tyres, a new tax, and leaving early as agreed", () => {
    const x = { months: 14, from: "2027-01-31", month: 60000, tax: [{ from: "2000-01-01", bp: 1800 }, { from: "2027-07-01", bp: 2000 }], short: [{ from_months: 1, month: 75000 }, { from_months: 6, month: 66000 }, { from_months: 12, month: 60000 }], service_km: 10000, tyres_km: 25000 }, m = CarCare.months(x, times(14).map(() => 2000));
    assert.deepEqual([m[0].month, m[1].month, m[13].month, m[0].total, m[5].total, m[6].total], ["2027-01-31", "2027-02-28", "2028-02-29", 70800, 70800, 72000]);
    assert.deepEqual(m.map((y, i) => [i + 1, y.due]).filter((y) => y[1].length), [[5, ["service"]], [10, ["service"]], [13, ["tyres"]]]);
    assert.equal(m.reduce((n, y) => n + y.total, 0), 6 * 70800 + 8 * 72000);
    assert.deepEqual([CarCare.leave(x, 8), CarCare.leave(x, 13), CarCare.leave(x, 3)], [{ price: 66000, pays: 48000 }, { price: 60000, pays: 0 }, { price: 75000, pays: 45000 }]); // 8 months at 60.00 more
});
test("CAR-29 forty attacks from somebody who never rented: none is shown, and the real bad one stays", () => {
    const w = make();
    w.car("a");
    const t = w.at("2027-06-01", 500), id = w.book(w.ask(t, t + D), "real");
    assert.equal(w.W.review(id, "real", 1).why, "no_rental");
    w.go(t);
    w.take(id);
    w.go(t + D);
    w.C.back(id, w.meter(9), "d");
    assert.ok(times(40).every((i) => w.W.review(i % 2 ? id : `r${900 + i}`, "attacker", 1).why === "no_rental"));
    assert.ok(w.W.review(id, "real", 1).ok);
    assert.equal(w.W.review(id, "real", 1).why, "twice");
    assert.deepEqual(w.W.reviews.map((r) => r.stars), [1]);
});
test("CAR-30 the year closes: use, repairs, 60 cars sold, commission and tax agree with LynkAcc", () => {
    const w = make({ rules: { tax_bp: 1800 }, now: "2027-01-01" });
    for (const i of times(10))
        w.car(`c${i}`);
    for (const i of times(10))
        for (const d of times(5)) {
            const f = w.at(bkDay("2027-02-01", d * 20)), id = w.book(w.ask(f, f + 7 * D), `u${i}`, d < 3 ? "lynkbooking" : "own_link");
            void id;
        }
    for (const r of [...w.C.rentals.values()].sort((a, b) => a.ask.from - b.ask.from)) {
        w.go(r.ask.from);
        w.take(r.id, w.C.cars.get(w.C.plan.get(r.id)).km);
        w.go(r.ask.to);
        const o = w.C.back(r.id, w.meter(r.out.km + 100), "d");
        assert.ok(o.ok, o.why);
        if (r !== [...w.C.rentals.values()].at(-1))
            w.go(r.ask.from);
    }
    const y = w.W.year("2027", Z, { repairs: 250000, sales: times(60).map((i) => ({ car: `old${i}`, price: 400000, cost: 1500000, lost: 1050000 })) });
    assert.deepEqual([y.income, y.tax, y.commission], [900000, 162000, 32400]);
    assert.equal(y.use.reduce((n, u) => n + u.days, 0), 350); // 50 weeks at 180.00; 18%; 6% of the 30 that LynkBooking brought
    const sum = (k) => y.lines.reduce((n, l) => n + l[k], 0);
    assert.equal(sum(1), sum(2));
    const B = new LiveBooks([{ id: "o", role: "owner" }, { id: "m", role: "manager" }]);
    B.gl.entity = { ...B.gl.entity, currency: "USD" };
    const p = B.sendKeyed({ date: "2027-12-31", lines: y.lines, ref: "Cars 2027", by: "m", key: "cars:2027" });
    assert.ok(p.ok, p.why ?? "");
    assert.ok(B.approvePending(B.pending.at(-1).id, "o").ok);
    assert.deepEqual(["4000", "2100", "6100", "6140", "6900"].map((a) => Math.abs(B.balance(a))), [900000, 162000, 32400, 250000, 3000000]);
    assert.equal(B.sendKeyed({ date: "2027-12-31", lines: y.lines, ref: "Cars 2027", by: "m", key: "cars:2027" }).ok, false); // 60 x (4,500 left in the books - 4,000)
});
