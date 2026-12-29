/** Johnny's tasks for local transport in LynkBooking (blueprint 64.12.12 and the 510 tasks, LOC-01 to LOC-30). On LynkBooking alone. Towns, people and prices
 *  are invented; every expected figure is worked out by hand beside it. Places are metres along one road, and a car makes 10 metres a second. */
import test from "node:test";
import assert from "node:assert/strict";
import { bkAt } from "../src/booklive.js";
import { CabCare, CabMonth } from "../src/cabcare.js";
import { LiveCabs } from "../src/cablive.js";
const Z = "Africa/Kigali", PEOPLE = [{ id: "o", role: "owner" }, { id: "d", role: "desk" }, { id: "s", role: "staff" }], times = (n) => [...Array(n).keys()];
const FARE = { from: 0, base: 100, km: 50, minute: 10, least: 200 }, RULES = { currency: "USD", fares: [FARE], law_most_bp: null, own_most_bp: 5000, detour_most_bp: 0, free_cancel_s: 120, cancel_fee: 100 };
const line = (a, b) => { const m = Math.abs(Number(a) - Number(b)); return { m, s: m / 10 }; };
function make(x = {}, way = line, at = bkAt("2027-06-01", 720, Z)) {
    let now = at, k = 0;
    const L = new LiveCabs(PEOPLE, () => now, { ...RULES, ...x }, way), W = new CabCare(way);
    const cab = (id, place = "0", y = {}) => { L.addDriver({ id, name: `Name ${id}`, plate: `RA ${id}`, at: place, ...y }); for (const p of ["licence", "vehicle", "cover"])
        L.paper(id, p, "ok"); L.looked(id, "d", true); L.face(id, true, Z); return id; };
    const ask = (a, customer = `u${++k}`, y = {}) => { const r = L.ask(a, { customer, key: `k${++k}`, ...y }); assert.ok(r.ok, r.why); return r.id; };
    return { L, W, cab, ask, now: () => now, go: (t) => { now = t; }, pass: (s) => { now += s; }, ride: (a, customer) => { const id = ask(a, customer); L.match(); const r = L.rides.get(id); now = r.arrives; assert.ok(L.start(id, r.driver).ok); return id; } };
}
test("LOC-01 a stadium empties: 800 requests in 10 minutes, 260 drivers, fair and with true waiting times", () => {
    const w = make(), t0 = w.now();
    for (const i of times(260))
        w.cab(`d${String(i).padStart(3, "0")}`, "3000");
    const told = new Map();
    for (const i of times(800)) {
        w.go(t0 + Math.floor((i * 600) / 800));
        const id = w.ask({ from: "0", to: "6000" });
        told.set(id, w.L.match()[0].wait_s);
    }
    const r = [...w.L.rides.values()], wait = (i) => told.get(r[i].id);
    assert.deepEqual([wait(0), wait(259), wait(260), wait(799)], [300, 300, 1305, 3315]); // 3 km away is 300 s; ride 260 asks at 195 and takes the car free at 900, 600 s away; ride 799 asks at 599 and is reached at 3914
    assert.ok(r.every((x, i) => i === 0 || x.arrives >= r[i - 1].arrives));
    const by = new Map();
    for (const x of r)
        (by.get(x.driver) ?? by.set(x.driver, []).get(x.driver)).push([x.arrives, x.arrives + x.price.s]);
    assert.ok([...by.values()].every((l) => l.every((y, i) => i === 0 || y[0] >= l[i - 1][1] + 600)));
    assert.ok(r.every((x) => told.get(x.id) === x.arrives - x.asked));
    const v = make();
    v.cab("new");
    v.cab("old");
    v.L.drivers.get("old").idle_since -= 600;
    v.ask({ from: "100", to: "200" });
    assert.equal(v.L.match()[0].driver, "old"); // as near as the other, and waiting longer
});
test("LOC-02 a road closed by the police: only the rule that was shown can change the price", () => {
    const go = (bp) => { const w = make({ detour_most_bp: bp }); w.cab("a"); const id = w.ride({ from: "0", to: "10000" }); assert.equal(w.L.rides.get(id).price.total, 767); return w.L.closedRoad(id, 6000, 600); }; // 1.00 + 10 x 0.50 + 1000 s at 0.10 a minute
    assert.deepEqual([go(0), go(2000), go(9000)], [{ ok: true, more: 0, total: 767 }, { ok: true, more: 153, total: 920 }, { ok: true, more: 400, total: 1167 }]); // 6 km and 10 minutes cost 4.00; 20% of 7.67 is 1.53
});
test("LOC-03 a driver gives rides back after seeing the address: found, and the area still gets cars", () => {
    const w = make();
    w.cab("bad", "100");
    w.cab("good", "5000");
    for (const i of times(3)) {
        w.pass(3600);
        const id = w.ask({ from: "0", to: "900", area: "East hill" }, `u${i}`);
        assert.deepEqual(w.L.driverSees(id), { area: "East hill", km: 0.9, pays: 200 });
        w.L.drivers.get("bad").at = "100";
        w.L.match();
        assert.equal(w.L.rides.get(id).driver, "bad");
        assert.equal(w.L.driverSees(id).to, "900");
        const r = w.L.driverDrops(id, "bad");
        assert.equal(r.again.driver, "good");
        w.L.rides.get(id).state = "done";
        w.L.drivers.get("good").at = "5000";
        w.L.drivers.get("good").free_at = 0;
    }
    assert.deepEqual(w.L.patterns(), [{ driver: "bad", area: "East hill", times: 3 }]);
    assert.equal(w.L.drivers.get("bad").stopped, "");
    w.pass(31 * 86400);
    assert.deepEqual(w.L.patterns(), []); // a person looks; nothing happens by itself
});
test("LOC-04 four people share a car: nobody comes later than the limit they accepted", () => {
    const w = make(), t = 1000, l = [{ who: "a", from: "0", to: "6000", by: t + 700 }, { who: "b", from: "1000", to: "3000", by: t + 320 }, { who: "c", from: "2000", to: "8000", by: t + 900 }, { who: "d", from: "3000", to: "5000", by: t + 520 }], r = w.W.pool("0", t, 4, l);
    assert.equal(r.m, 8000); // one straight way of 8 km
    for (const x of l)
        assert.ok(r.order.find((o) => o.who === x.who && o.what === "out").at <= x.by);
    assert.deepEqual(r.order.map((o) => o.who + o.what), ["ain", "bin", "cin", "bout", "din", "dout", "aout", "cout"]);
    assert.equal(w.W.pool("0", t, 4, [l[0], { ...l[1], by: t + 299 }]), null);
    assert.equal(w.W.pool("0", t, 2, l)?.m ?? null, null); // b needs 300 s at least, and two seats are not enough for these limits
});
test("LOC-05 the rider's phone dies: ride, price and receipt stay right, and family sees the arrival", () => {
    const w = make();
    w.cab("a");
    const id = w.ask({ from: "0", to: "10000" }, "rita");
    w.L.match();
    assert.equal(w.L.watch(id, "mum", "x").why, "not_allowed");
    w.L.watch(id, "mum", "rita");
    const t = w.now();
    w.L.start(id, "a");
    w.pass(500);
    assert.deepEqual(w.L.sees(id, "mum"), { state: "on_way", arrives: t + 1000, share: 50 });
    assert.equal(w.L.sees(id, "neighbour"), null);
    w.pass(500);
    assert.deepEqual(w.L.end(id, "a"), { ok: true, total: 767 });
    assert.deepEqual(w.L.sees(id, "mum"), { state: "done", arrives: t + 1000, share: 100 });
});
test("LOC-06 a quiet call for help: the right people see the place, the driver's screen shows nothing", () => {
    const w = make();
    w.cab("a");
    const id = w.ride({ from: "0", to: "10000" }, "rita");
    w.L.watch(id, "mum", "rita");
    const before = JSON.stringify([w.L.driverSees(id), w.L.rides.get(id).steps]), r = w.L.quietHelp(id, "rita", () => "km 4");
    assert.deepEqual(r.told, [{ to: "safety_desk", place: "km 4" }, { to: "mum", place: "km 4" }]);
    assert.equal(r.driver_shows, null);
    assert.equal(JSON.stringify([w.L.driverSees(id), w.L.rides.get(id).steps]), before);
    assert.ok(!JSON.stringify(w.L.help).includes("km 4"));
    assert.equal(w.L.quietHelp(id, "a", () => "x").ok, false); // the place is shown and never kept
});
test("LOC-07 a cousin drives with the account: the face check at the start of work finds it", () => { const w = make(); w.cab("a"); assert.ok(w.L.can("a").ok); w.pass(86400); assert.equal(w.L.face("a", false, Z).why, "other_person"); assert.equal(w.L.can("a").why, "face"); assert.equal(w.L.offer({ from: "0", to: "1000" }).why, "nobody"); });
test("LOC-08 no street names: a landmark said in a local language is found, and two that fit are asked", () => {
    const m = [{ id: "mango", names: ["Big mango tree", "Igiti cy'umwembe kinini", "Mti wa mwembe mkubwa"] }, { id: "mosque_n", names: ["North mosque", "Umusigiti wo hejuru"] }, { id: "mosque_s", names: ["South mosque", "Umusigiti wo hepfo"] }, { id: "mosque", names: ["Umusigiti"] }];
    assert.deepEqual(CabCare.find("ndi hafi y'igiti cy'umwembe kinini", m), { id: "mango", ask: [] });
    assert.deepEqual(CabCare.find("umusigiti wo hepfo, vuba", m), { id: "mosque_s", ask: [] });
    assert.deepEqual(CabCare.find("near a tree", m), { id: null, ask: [] });
    assert.deepEqual(CabCare.find("soko kuu", [{ id: "a", names: ["Soko kuu"] }, { id: "b", names: ["Soko Kuu"] }]), { id: null, ask: ["a", "b"] });
});
test("LOC-09 a motorbike taxi with one helmet never takes two riders", () => { const w = make(); w.cab("m", "0", { kind: "moto", seats: 1, helmets: 1 }); assert.ok(w.L.offer({ from: "0", to: "1000", kind: "moto" }).ok); assert.equal(w.L.offer({ from: "0", to: "1000", kind: "moto", people: 2 }).why, "too_many"); w.L.drivers.get("m").helmets = 0; assert.equal(w.L.offer({ from: "0", to: "1000", kind: "moto" }).why, "nobody"); });
test("LOC-10 the only wheelchair taxi is 35 minutes away, and that is what is said", () => { const w = make(); w.cab("near", "200"); w.cab("ramp", "21000", { needs: ["ramp"] }); assert.equal(w.L.offer({ from: "0", to: "1000" }).wait_min, 1); assert.equal(w.L.offer({ from: "0", to: "1000", needs: ["ramp"] }).wait_min, 35); assert.equal(w.L.offer({ from: "0", to: "1000", needs: ["ramp", "nurse"] }).why, "nobody"); }); // 21 km at 10 m/s
test("LOC-11 half the city without a network: the keeper of the rank and basic phones still bring people together", () => {
    const w = make();
    for (const d of ["a", "b"])
        w.cab(d);
    w.cab("m", "0", { kind: "moto", seats: 1, helmets: 1 });
    const l = [{ key: "1", t: 10, what: "driver", who: "b" }, { key: "2", t: 20, what: "driver", who: "a" }, { key: "3", t: 30, what: "rider", who: "x", ask: { from: "0", to: "4000" } }, { key: "4", t: 31, what: "rider", who: "y", ask: { from: "0", to: "4000", kind: "moto" } }, { key: "5", t: 32, what: "rider", who: "z", ask: { from: "0", to: "4000" } }, { key: "6", t: 40, what: "driver", who: "m" }, { key: "7", t: 41, what: "rider", who: "v", ask: { from: "0", to: "4000" } }];
    assert.deepEqual(w.L.rank([...l].reverse()), { pairs: [{ rider: "x", driver: "b" }, { rider: "z", driver: "a" }, { rider: "y", driver: "m" }], waiting: ["v"], again: 0 });
    assert.equal(w.L.rank(l).again, 7);
    assert.equal(w.L.rides.size, 3);
    assert.equal([...w.L.rides.values()][0].price.total, 367); // 1.00 + 4 x 0.50 + 400 s at 0.10 a minute
});
test("LOC-12 no change for the note: the difference is kept for the next ride", () => {
    const w = make();
    w.cab("a");
    const one = w.ride({ from: "0", to: "10000" }, "rita");
    w.pass(1000);
    w.L.end(one, "a");
    assert.equal(w.L.cash(one, 700, 0).ok, false);
    assert.deepEqual(w.L.cash(one, 1000, 100), { ok: true, kept: 133 });
    w.L.drivers.get("a").at = "0";
    const two = w.ride({ from: "0", to: "4000" }, "rita");
    assert.equal(w.L.useCredit(two), 234);
    assert.equal(w.L.credits.get("rita"), 0);
    w.pass(400);
    w.L.end(two, "a");
    assert.deepEqual(w.L.cash(two, 234, 0), { ok: true, kept: 0 }); // 10.00 - 7.67 - 1.00; 3.67 - 1.33
});
test("LOC-13 a school shuttle: 26 children, 14 stops, each to a named adult, a missing one noticed at once", () => {
    const w = make(), kids = times(26).map((i) => ({ who: `k${i}`, stop: i % 14, adults: [`mum${i}`, `gran${i}`] }));
    assert.deepEqual(w.W.board("am", 0, kids, ["k0", "k14"]), { missing: [], unknown: [] });
    assert.deepEqual(w.W.board("am", 1, kids, ["k15", "k9"]), { missing: ["k1"], unknown: ["k9"] });
    for (let s = 2; s < 14; s++)
        w.W.board("am", s, kids, kids.filter((k) => k.stop === s).map((k) => k.who));
    assert.equal(w.W.still("am").length, 25);
    assert.equal(w.W.hand("am", "k0", "mum1", kids).why, "not_named");
    assert.equal(w.W.hand("am", "k1", "mum1", kids).why, "not_on_board");
    for (const k of kids)
        if (k.who !== "k1" && k.who !== "k7")
            assert.ok(w.W.hand("am", k.who, k.adults[1], kids).ok);
    assert.deepEqual(w.W.still("am"), ["k7"]);
});
test("LOC-14 a hospital's 140 rides with unknown return times: the fewest cars that keep the promise", () => {
    const rides = times(140).map((i) => ({ ready: Math.floor(i / 10) * 3600, s: 1800 })), n = CabCare.cars(rides, 1800);
    assert.equal(n, 5);
    assert.equal(Math.max(...CabCare.waits(5, rides)), 1800);
    assert.equal(Math.max(...CabCare.waits(4, rides)) > 1800, true);
    assert.equal(CabCare.cars(rides, 0), 10);
    assert.equal(CabCare.waits(5, rides).filter((x) => x === 0).length, 70); // 10 ready each hour, half an hour each: 5 cars take 5 at once and 5 after
});
test("LOC-15 eleven hours in three apps: LynkBooking keeps its own rule and offers rest first", () => {
    const w = make();
    w.cab("a");
    const t = w.now(), d = w.L.drivers.get("a");
    d.work = [{ from: t - 11 * 3600, to: t - 7 * 3600, app: "x" }, { from: t - 6 * 3600, to: t - 2 * 3600, app: "y" }];
    assert.deepEqual([w.L.worked("a"), w.L.can("a").rest_soon], [480, false]);
    assert.equal(w.L.can("a", 60).rest_soon, true);
    d.work.push({ from: t - 2 * 3600, to: t - 1740, app: "lynkbooking" });
    assert.equal(w.L.worked("a"), 571);
    assert.equal(w.L.can("a").rest_soon, true);
    assert.equal(w.L.can("a", 30).why, "rest");
    d.work.push({ from: t - 1740, to: t, app: "z" });
    assert.equal(w.L.worked("a"), 600);
    assert.equal(w.L.can("a", 1).why, "rest");
    w.pass(24 * 3600 - 1800);
    assert.equal(w.L.can("a").ok, true);
});
test("LOC-16 the signal jumps 4 km in a tunnel: the metres that are charged are the real ones", () => {
    const w = make(), gap = (a, b) => Math.abs(Number(a) - Number(b)), p = (t, at) => ({ t, at: String(at) });
    assert.deepEqual(w.L.metres([p(0, 0), p(30, 300), p(60, 600), p(65, 4600), p(70, 4650), p(180, 1800), p(210, 2100)], gap), { m: 2100, jumps: 2 });
    assert.deepEqual(w.L.metres([p(0, 0), p(30, 300)], gap), { m: 300, jumps: 0 });
    assert.deepEqual(w.L.metres([], gap), { m: 0, jumps: 0 });
});
test("LOC-17 booked for a grandmother without a phone: she hears the name and plate, he gets the right door", () => {
    const w = make();
    w.cab("a", "3000");
    const id = w.ask({ from: "0", to: "9000", rider: { who: "gran", tell: "voice", door: "Blue gate, second house" } }, "tom");
    assert.equal(w.L.driverSees(id).door, undefined);
    w.L.match();
    assert.deepEqual(w.L.tell(id), [{ to: "gran", by: "voice", name: "Name a", plate: "RA a", min: 5 }, { to: "tom", by: "app", name: "Name a", plate: "RA a", min: 5 }]);
    assert.equal(w.L.driverSees(id).door, "Blue gate, second house");
});
test("LOC-18 rain doubles demand: a higher price stays under the law's and the operator's limit, and is shown first", () => {
    const p = (law, own) => { const w = make({ law_most_bp: law, own_most_bp: own }); w.cab("a"); return w.L.offer({ from: "0", to: "10000" }, 10000).price.total; };
    assert.deepEqual([p(null, 5000), p(2000, 5000), p(0, 5000), p(2000, 1000)], [1151, 920, 767, 844]); // 50%, 20%, nothing and 10% on 7.67
});
test("LOC-19 left in the car: medicine goes first and costs nothing, the rest follows the rule", () => {
    const w = make(), x = (ride, what, found) => ({ ride, what, at: "5000", home: "0", found });
    assert.deepEqual(w.W.back([x("1", "bag", 1), x("2", "phone", 2), x("3", "medicine", 3)], (m, s) => 100 + (m * 50) / 1000 + Math.round((s * 10) / 60)), [{ ride: "3", what: "medicine", pays: 0, s: 500 }, { ride: "2", what: "phone", pays: 433, s: 500 }, { ride: "1", what: "bag", pays: 433, s: 500 }]); // 1.00 + 2.50 + 0.83
});
test("LOC-20 two stories about one ride: what can be known is said, and a person decides the rest", () => {
    const w = make();
    w.cab("a", "3000");
    const id = w.ask({ from: "0", to: "10000" }, "u");
    w.L.match();
    const r = w.L.rides.get(id);
    w.go(r.arrives + 720);
    r.steps.push({ t: w.now(), what: "at_door", by: "a" });
    w.L.start(id, "a");
    assert.deepEqual(CabCare.facts(r, [{ by: "u", says: "came_late" }, { by: "u", says: "longer_way" }, { by: "a", says: "rude" }, { by: "u", says: "never_started" }], 10900), { known: [{ by: "u", says: "came_late", true_: true, seen: 12 }, { by: "u", says: "longer_way", true_: false, seen: 900 }, { by: "u", says: "never_started", true_: false, seen: r.started }], person: [{ by: "a", says: "rude" }] });
});
test("LOC-21 a company takes 2,000 people home after 21:00: only from work, only home, and no address is shown", () => {
    const w = make(), dg = (s) => `#${s.length}${s.at(-1)}${s.at(0)}${s}`.split("").reverse().join("").slice(0, 6), home = new Map(times(2000).map((i) => [`e${i}`, dg(`${i} Hill road`)])), p = { after: 21 * 60, before: 5 * 60, work: "tower", zone: Z, home, digest: dg }, t = (m, d = "2027-06-01") => bkAt(d, m, Z);
    assert.ok(w.W.staff(p, { who: "e7", from: "tower", to: "7 Hill road", t: t(1300) }).ok);
    assert.ok(w.W.staff(p, { who: "e7", from: "tower", to: "7 Hill road", t: t(120) }).ok);
    const bad = [{ who: "e7", from: "tower", to: "7 Hill road", t: t(1259) }, { who: "e7", from: "bar", to: "7 Hill road", t: t(1300) }, { who: "e7", from: "tower", to: "Casino", t: t(1300) }, { who: "zz", from: "tower", to: "x", t: t(1300) }].map((x) => w.W.staff(p, x));
    assert.deepEqual(bad.map((b) => b.why), ["hours", "not_from_work", "other_address", "not_listed"]);
    assert.ok(!JSON.stringify(bad).includes("Casino") && !JSON.stringify(bad).includes("Hill"));
});
test("LOC-22 the fares change at midnight in the middle of 310 rides: each keeps the fare it started with", () => {
    const night = bkAt("2027-06-02", 0, Z), w = make({ fares: [FARE, { ...FARE, from: night, km: 80 }] }, line, night - 600);
    for (const i of times(310))
        w.cab(`c${i}`);
    const ids = times(310).map(() => w.ask({ from: "0", to: "10000" }));
    w.L.match();
    for (const i of ids)
        w.L.start(i, w.L.rides.get(i).driver);
    w.go(night + 400);
    const x = w.L.change(ids[0], { to: "12000" });
    assert.equal(x.total, 900);
    for (const i of ids)
        assert.equal(w.L.end(i, w.L.rides.get(i).driver).total, 767);
    w.cab("new");
    assert.equal(w.L.offer({ from: "0", to: "10000" }).price.total, 1067); // 1.00 + 6.00 + 2.00 at the old fare; 1.00 + 8.00 + 1.67 at the new one
});
test("LOC-23 a minibus with seats and standing people: the places that are truly free, shown before it comes", () => {
    const on = [...times(10).map(() => ({ to: 3 })), ...times(9).map(() => ({ to: 11 }))], booked = [{ from: 2, to: 6 }, { from: 2, to: 6 }, { from: 5, to: 9 }];
    assert.deepEqual([1, 2, 3, 5, 6].map((s) => CabCare.places(18, 6, on, booked, s)), [{ seats: 0, standing: 5 }, { seats: 0, standing: 3 }, { seats: 7, standing: 6 }, { seats: 6, standing: 6 }, { seats: 8, standing: 6 }]); // 19 inside; 21 at stop 2; 9 + 2 at 3; 9 + 3 at 5; 9 + 1 at 6
});
test("LOC-24 a driver's day of 61 rides, tips, cash, tolls and an advance, right to the cent", () => {
    const rides = times(61).map((i) => ({ price: 733, cash: i < 20, source: (i % 2 ? "own_link" : "lynkbooking"), toll: i < 5 ? 150 : 0, tip: i === 0 ? 200 : 0 }));
    assert.deepEqual(CabCare.day({ rides, advance: 5000 }), { rides: 44713, tips: 200, tolls: 750, commission: 682, earned: 44981, cash: 15610, advance: 5000, pays_out: 24371 }); // 61 x 7.33; 31 x 0.22; 20 x 7.33 + 2.00 + 7.50 in cash
});
test("LOC-25 false papers, well made: the register and a person find them before the first ride", () => {
    const w = make();
    w.L.addDriver({ id: "x", name: "X", plate: "RA 1", at: "0" });
    w.L.face("x", true, Z);
    assert.equal(w.L.can("x").why, "papers");
    for (const p of ["licence", "vehicle"])
        w.L.paper("x", p, "ok");
    w.L.paper("x", "cover", "no");
    w.L.looked("x", "d", true);
    assert.equal(w.L.can("x").why, "papers");
    w.L.paper("x", "cover", "ok");
    w.L.drivers.get("x").seen_by = null;
    assert.equal(w.L.can("x").why, "papers");
    assert.equal(w.L.looked("x", "s", true).why, "not_allowed");
    w.L.looked("x", "d", false);
    assert.equal(w.L.can("x").why, "papers");
    assert.equal(w.L.offer({ from: "0", to: "1000" }).why, "nobody");
});
test("LOC-26 the rider goes elsewhere twice and adds a stop: each new price is shown and agreed", () => {
    const w = make();
    w.cab("a");
    const id = w.ride({ from: "0", to: "10000" }, "u"), r = w.L.rides.get(id);
    assert.deepEqual(w.L.change(id, { to: "13000" }), { ok: true, total: 967, more: 200 });
    assert.equal(r.price.total, 767);
    w.L.agree(id, "u", false);
    assert.deepEqual([r.price.total, r.ask.to], [767, "10000"]);
    w.L.change(id, { to: "7000" });
    assert.equal(w.L.agree(id, "a", true).ok, false);
    w.L.agree(id, "u", true);
    assert.equal(r.price.total, 567);
    assert.equal(w.L.change(id, { stops: ["9000"] }).total, 833);
    w.L.agree(id, "u", true);
    assert.deepEqual([w.L.end(id, "a").total, r.steps.filter((s) => s.what === "changed").length], [833, 2]); // 13 km is 9.67, 7 km 5.67, 9 + 2 km 8.33
});
test("LOC-27 90 electric cars and 22 chargers: as many as possible are ready at 18:00", () => {
    const t = bkAt("2027-06-01", 720, Z), cars = times(90).map((i) => ({ id: `e${String(i).padStart(2, "0")}`, percent: i < 46 ? 50 : i < 60 ? 90 : 20 })), r = CabCare.charge(cars, 22, 30, t, t + 6 * 3600);
    assert.deepEqual([r.ready, r.plan.length, r.at_plug_peak], [90, 76, 0]); // 14 are ready, 46 need 1 hour, 30 need 2: 106 hours of 132, and all fit
    const s = CabCare.charge(cars, 10, 30, t, t + 6 * 3600);
    assert.deepEqual([s.ready, s.plan.length], [67, 53]);
    for (const c of times(10))
        assert.ok(s.plan.filter((p) => p.charger === c).every((p, i, l) => i === 0 || p.from >= l[i - 1].to)); // 10 chargers have 60 hours: 46 cars of 1 hour and 7 of 2 fill them all
});
test("LOC-28 a visitor who cannot read the letters gets there and pays what everybody pays", () => {
    const w = make();
    w.cab("a");
    const p = (lang) => w.L.offer({ from: "0", to: "10000", lang }).price.total;
    assert.equal(p("ja"), p("rw"));
    const c = CabCare.card({ names: { en: "Lake Hotel", rw: "Hoteli y'Ikiyaga", ja: "レイクホテル" }, near: { en: "Beside the post office", rw: "Iruhande rw'iposita" } }, "rw", "ja", "7.67");
    assert.deepEqual(c, { driver: ["Hoteli y'Ikiyaga", "Iruhande rw'iposita", "7.67"], rider: ["レイクホテル", "Beside the post office", "7.67"] });
});
test("LOC-29 streets close one by one: no car goes into water, and people inside are helped first", () => {
    const wet = new Set(), way = (a, b) => { const lo = Math.min(Number(a), Number(b)), hi = Math.max(Number(a), Number(b)); return [...wet].some((x) => Number(x) >= lo && Number(x) <= hi) ? null : line(a, b); }, w = make({}, way), cars = [{ id: "c1", at: "0" }, { id: "c2", at: "1000" }], who = [{ who: "far", at: "3000", inside: false, walks: true }, { who: "in", at: "4000", inside: true, walks: true }, { who: "chair", at: "4500", inside: true, walks: false }];
    assert.deepEqual(w.W.flood(cars, who), { send: [{ car: "c2", who: "chair", s: 350 }, { car: "c1", who: "in", s: 400 }], by_rescue: [], waiting: ["far"] });
    wet.add("4200");
    assert.deepEqual(w.W.flood(cars, who), { send: [{ car: "c2", who: "in", s: 300 }, { car: "c1", who: "far", s: 300 }], by_rescue: ["chair"], waiting: [] });
    w.cab("a");
    assert.equal(w.L.offer({ from: "0", to: "5000" }).why, "no_way");
});
test("LOC-30 1.9 million rides in 14 towns: driver pay, 3% commission, tolls, tax and refunds agree everywhere", () => {
    const m = new CabMonth(14, 200), books = new Map();
    for (let i = 0; i < 1900000; i++) {
        const town = i % 14, back = i % 1000 === 0 ? 700 : 0;
        m.row(town, 700, i % 10 === 0 ? 50 : 0, back, i % 2 === 0);
        books.set(town, (books.get(town) ?? 0) + 700 + (i % 10 === 0 ? 50 : 0));
    }
    const all = times(14).map((i) => m.town(i)), sum = (k) => all.reduce((n, x) => n + x[k], 0);
    assert.equal(m.rows, 1900000);
    assert.deepEqual([sum("paid"), sum("tolls"), sum("back"), sum("commission"), sum("tax")], [1339500000, 9500000, 1330000, 19910100, 26573400]);
    assert.ok(m.agrees()); // 21 cents on 948,100 rides (950,000 less 1,900 given back); 14 cents on 1,898,100
    assert.deepEqual(m.differ(books), []);
    books.set(3, books.get(3) - 1);
    assert.deepEqual(m.differ(books), [{ town: 3, by: 1 }]);
});
test("cancelling a ride: free at first and when the driver is late, else the fee that was shown", () => {
    const w = make();
    w.cab("a", "6000");
    const id = w.ask({ from: "0", to: "6000" }, "me");
    w.L.match();
    assert.equal(w.L.cancel(id, "x").ok, false);
    w.pass(120);
    assert.equal(w.L.cancelFee(id), 0);
    w.pass(1);
    assert.equal(w.L.cancelFee(id), 100);
    w.pass(600 + 180);
    assert.equal(w.L.cancelFee(id), 0);
    w.pass(-300);
    assert.deepEqual(w.L.cancel(id, "me"), { ok: true, fee: 100 });
    assert.equal(w.L.drivers.get("a").free_at, w.now());
    assert.equal(w.L.cancel(id, "me").ok, false); // told 600 s, free again from 901 s
    const b = w.ask({ from: "0", to: "6000" }, "me");
    w.L.match();
    const r = w.L.rides.get(b);
    assert.ok(w.L.atDoor(b, "a").ok);
    assert.equal(w.L.atDoor(b, "a").ok, false);
    w.L.start(b, "a");
    assert.equal(w.L.cancel(b, "me").ok, false);
    assert.equal(r.steps.filter((x) => x.what === "at_door").length, 1);
});
test("a motorbike taxi costs its own part of the fare, and the least price stays", () => { const w = make({ kind_bp: { moto: 6000 } }), a = { from: "0", to: "10000" }; assert.deepEqual([w.L.price(a).total, w.L.price({ ...a, kind: "moto" }).total, w.L.price({ from: "0", to: "100", kind: "moto" }).total], [767, 460, 200]); }); // 7.67 and 60% of it
