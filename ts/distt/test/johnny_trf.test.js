/** Johnny's tasks for airport transfers in LynkBooking (blueprint 64.12.12 and the 510 tasks, TRF-01 to TRF-30). On LynkBooking alone. Airports, hotels, people and
 *  prices are invented; every expected figure is worked out by hand beside it. Places are metres along one road, and a car makes 10 metres a second. */
import test from "node:test";
import assert from "node:assert/strict";
import { bkAt } from "../src/booklive.js";
import { LiveTransfers, XfRota, XfYear, xfCare, xfChain, xfFlight, xfGroups, xfList, xfLoss, xfNight, xfPassport, xfPays, xfShuttle, xfSplit, xfTime, xfWorkers, xfZone } from "../src/xferlive.js";
const Z = "Africa/Kigali", times = (n) => [...Array(n).keys()], H = 3600, line = (a, b) => { const m = Math.abs(Number(a) - Number(b)); return { m, s: m / 10 }; }, at = (d, m) => bkAt(d, m, Z);
function make(start = at("2027-06-01", 480), way = line) {
    let now = start, n = 0;
    const T = new LiveTransfers(() => now, way, () => `C${String(++n).padStart(3, "0")}`), car = (id, x = {}) => T.addCar({ id, at: "0", ...x });
    return { T, car, now: () => now, go: (t) => { now = t; }, book: (x = {}) => { const r = T.book({ guest: "g", from: "0", to: "18000", at: at("2027-06-01", 600), price: 3000, ...x }); assert.ok(r.ok, r.why); return r.id; } };
}
const km = (a, b) => 1000 + Math.abs(Number(a) - Number(b)) / 10;
test("TRF-01 three hours late and then another airport: the driver goes to the right place, and the extra cost is agreed first", () => {
    const w = make();
    w.car("a");
    const id = w.book(), t = w.T.trips.get(id), l = at("2027-06-01", 780);
    assert.deepEqual(w.T.flight(id, l, "0", km), { ok: true, more: 0 });
    assert.equal(t.at, l);
    assert.deepEqual(w.T.flight(id, l + 1800, "60000", km), { ok: true, more: 2200 });
    assert.deepEqual([t.from, t.price], ["0", 3000]);
    assert.equal(w.T.agree(id, "x", true).ok, false);
    assert.ok(w.T.agree(id, "g", true).ok);
    assert.deepEqual([t.from, t.at, t.price, t.car], ["60000", l + 1800, 5200, "a"]); // 10.00 + 42 km at 1.00 is 52.00, less 30.00
    w.T.flight(id, l, "0", km);
    assert.ok(w.T.agree(id, "g", false).ok);
    assert.deepEqual([t.state, t.from, t.price], ["off", "60000", 5200]);
});
test("TRF-02 11 flights, 164 guests, 9 hotels, 70 minutes: nobody waits longer than the promise", () => {
    const t = at("2027-06-01", 600), g = times(164).map((i) => ({ who: `g${i}`, hotel: String(3000 + (i % 9) * 1000), ready: t + (i % 11) * 420 })), cars = times(12).map((i) => ({ id: `v${i}`, seats: i < 8 ? 16 : 8 })), r = xfGroups(cars, g, "0", 2400, line);
    assert.deepEqual(r.late, []);
    assert.ok(r.longest <= 2400);
    assert.equal(new Set(r.runs.flatMap((x) => x.guests)).size, 164);
    assert.ok(r.runs.every((x) => x.guests.length <= cars.find((c) => c.id === x.car).seats && x.stops.length <= 2));
    for (const c of cars) {
        const l = r.runs.filter((x) => x.car === c.id).sort((a, b) => a.leaves - b.leaves);
        l.forEach((x, i) => { if (i) {
            const p = l[i - 1];
            let s = 0, pl = "0";
            for (const h of [...p.stops, "0"]) {
                s += line(pl, h).s;
                pl = h;
            }
            assert.ok(x.leaves >= p.leaves + s);
        } });
    }
    assert.ok(xfGroups([{ id: "v", seats: 4 }], g, "0", 2400, line).late.length > 0); // one small car cannot, and it is said
    assert.deepEqual(xfGroups([{ id: "s", seats: 8 }, { id: "b", seats: 16 }], times(4).map((i) => ({ who: `f${i}`, hotel: "3000", ready: t, people: i === 3 ? 5 : 4 })), "0", 2400, line).runs.map((x) => [x.car, x.guests]), [["b", ["f0", "f1", "f2"]], ["s", ["f3"]]]); // 4 + 4 + 4 is 12, and 5 more do not fit 16
});
test("TRF-03 two guests with the same name on one flight: each finds their own driver, and no full name is on a sign", () => { const w = make(); w.car("a"); w.car("b"); const x = w.book({ guest: "g1", flight: "LK 12" }), y = w.book({ guest: "g2", flight: "LK 12" }), s = [w.T.sign(x, "Maria Silva"), w.T.sign(y, "Maria Silva")]; assert.deepEqual(s, ["MS 1", "MS 2"]); assert.ok(!s.join().includes("Silva") && !s.join().includes("C00")); });
test("TRF-04 bags for six do not fit the car: seen at booking", () => { const w = make(); w.car("a", { seats: 6, bags: 4 }); assert.deepEqual(w.T.book({ guest: "g", from: "0", to: "1", at: w.now(), price: 1, people: 6, bags: 8 }), { ok: false, why: "no_car_fits", missing: "bags" }); w.car("van", { seats: 7, bags: 9 }); const id = w.book({ people: 6, bags: 8 }); assert.equal(w.T.trips.get(id).car, "van"); });
test("TRF-05 two hours at passport control: the free time and what follows are exactly as shown", () => { const t = at("2027-06-01", 600); assert.deepEqual([LiveTransfers.wait(t, t + 2 * H, 60, 400), LiveTransfers.wait(t, t + H, 60, 400), LiveTransfers.wait(t, t + H + 60, 60, 400)], [{ free_until: t + H, pays: 1600 }, { free_until: t + H, pays: 0 }, { free_until: t + H, pays: 400 }]); }); // 4 quarters of an hour at 4.00
test("TRF-06 the desk closes at 05:10: when to leave, with each reason", () => { const w = make(), c = at("2027-06-02", 310), l = w.T.leave("24000", "0", c, true); assert.deepEqual(l.parts, [{ what: "drive", min: 40 }, { what: "traffic", min: 10 }, { what: "margin", min: 30 }, { what: "bags", min: 20 }]); assert.equal(l.at, at("2027-06-02", 210)); assert.equal(w.T.leave("24000", "0", c, false, 0).at, at("2027-06-02", 240)); }); // 24 km is 40 minutes; 5:10 less 1:40 is 3:30
test("TRF-07 the driver has an accident: a second car in time, or the next flight is prepared", () => {
    const w = make(at("2027-06-01", 610));
    w.car("a");
    w.car("b", { at: "6000" });
    const id = w.book({ from: "18000", to: "0" }), nf = () => ({ flight: "LK 90", at: 9 });
    assert.deepEqual(w.T.broken(id, "12000", w.now() + 1800, nf), { how: "car", car: "b", at_airport: w.now() + 1800 });
    w.T.trips.get(id).car = "a";
    assert.deepEqual(w.T.broken(id, "12000", w.now() + 1799, nf), { how: "flight", flight: "LK 90", at: 9 });
    assert.deepEqual(w.T.broken(id, "12000", w.now(), () => null), { how: "none" }); // 600 s to the place and 1,200 s to the airport
});
test("TRF-08 a free shuttle with 14 seats and 19 guests: fair places, and something real for the rest", () => { const l = times(19).map((i) => ({ who: `g${i}`, closes: i < 10 ? 900 + i : 2000, asked: 100 - i })), r = xfShuttle(14, l, (_, c) => (c >= 2000 ? "08:40" : null)); assert.deepEqual(r.on, ["g0", "g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8", "g9", "g18", "g17", "g16", "g15"]); assert.deepEqual(r.other, ["g14", "g13", "g12", "g11", "g10"].map((who) => ({ who, way: "08:40" }))); });
test("TRF-09 the road closes for a visit: 38 transfers are planned again, and nobody misses a flight", () => {
    const w = make(), t = at("2027-06-01", 720);
    const l = times(38).map((i) => { w.car(`c${i}`); return { id: w.book({ from: "18000", to: "0", at: t + (i % 6) * 600 }), closes: t + (i % 6) * 600 + 100 * 60 }; }), round = (a, b) => { const x = line(a, b); return { m: x.m * 2, s: x.s * 2 }; }, r = w.T.again(l, round);
    assert.equal(r.filter((x) => x.ok).length, 38);
    r.forEach((x, i) => assert.equal(x.leave, l[i].closes - 125 * 60));
    assert.ok(r.every((x, i) => x.leave < t + (i % 6) * 600)); // 60 minutes, 15 of traffic, 30 and 20
    w.go(l[0].closes - 60 * 60);
    assert.equal(w.T.again([l[0]], round)[0].ok, false);
});
test("TRF-10 a child seat, a ramp and a dog in one car: confirmed only with all three", () => { const w = make(), needs = ["child_seat", "ramp", "dog"]; w.car("a", { has: ["child_seat", "ramp"] }); w.car("b", { has: ["ramp", "dog"] }); assert.deepEqual(w.T.book({ guest: "g", from: "0", to: "1", at: 0, price: 1, needs }), { ok: false, why: "no_car_fits", missing: "dog" }); w.car("c", { has: needs }); assert.equal(w.T.trips.get(w.book({ needs })).car, "c"); });
test("TRF-11 a congress of 2,300 guests whose list changes: one page each, one list for the organiser", () => { const a = times(2300).map((i) => ({ key: `g${i}`, text: `LK ${i % 40}` })), one = xfList(new Map(), a), two = xfList(one.now, [...a.slice(5).map((x, i) => (i < 12 ? { ...x, text: "LK 99" } : x)), { key: "new", text: "LK 1" }, { key: "g40", text: "LK 0" }]); assert.deepEqual([one.added.length, two.added, two.changed.length, two.gone, two.twice, two.now.size], [2300, ["new"], 12, ["g0", "g1", "g2", "g3", "g4"], ["g40"], 2296]); });
test("TRF-12 one digit of the flight is wrong: noticed because city and time do not fit", () => { const t = 100000, k = [{ no: "LK412", from: "Nairobi", lands: t }, { no: "LK472", from: "Lagos", lands: t }, { no: "LK413", from: "Nairobi", lands: t + 5 * H }]; assert.deepEqual(xfFlight("LK472", "Nairobi", t + 600, k), { ok: false, mean: ["LK412"] }); assert.deepEqual(xfFlight("LK412", "Nairobi", t, k), { ok: true, mean: [] }); assert.deepEqual(xfFlight("LK413", "Nairobi", t, k), { ok: false, mean: ["LK412"] }); assert.deepEqual(xfFlight("XX999", "Nairobi", t, k), { ok: false, mean: [] }); });
test("TRF-13 a false driver with a sign: the guest's code proves the right one", () => { const w = make(); w.car("a"); w.car("false"); const id = w.book(); assert.deepEqual([w.T.proves(id, "a", "C001"), w.T.proves(id, "false", "C001"), w.T.proves(id, "a", "C002")], [true, false, false]); });
test("TRF-14 over a border by land: papers of driver, car and guest before the day", () => { const w = make(); w.car("a", { papers: { driver: ["passport"], car: ["registration", "cover_abroad"] } }); const id = w.book(); assert.deepEqual(w.T.border(id, []), ["driver:licence_abroad", "guest:passport"]); w.T.cars.get("a").papers.driver.push("licence_abroad"); assert.deepEqual(w.T.border(id, ["passport"]), []); });
test("TRF-15 00:20 on the 14th: everybody means the same night", () => { assert.deepEqual([xfNight(at("2027-06-14", 20), Z), xfNight(at("2027-06-14", 1220), Z)], [{ date: "2027-06-14", time: "00:20", night: ["2027-06-13", "2027-06-14"] }, { date: "2027-06-14", time: "20:20", night: null }]); });
test("TRF-16 the flight is cancelled: a fixed transfer, a flexible hotel, and the smallest loss first", () => {
    const p = [{ what: "transfer", ways: [{ do: "cancel", lose: 4000, needs_new_flight: false }, { do: "move", lose: 500, needs_new_flight: true }] }, { what: "hotel", ways: [{ do: "cancel", lose: 0, needs_new_flight: false }, { do: "move", lose: 1200, needs_new_flight: true }] }];
    assert.deepEqual(xfLoss(p, true)[0], { lose: 500, plan: [{ what: "transfer", do: "move" }, { what: "hotel", do: "cancel" }] });
    assert.deepEqual(xfLoss(p, true).map((x) => x.lose), [500, 1700, 4000, 5200]);
    assert.deepEqual(xfLoss(p, false), [{ lose: 4000, plan: [{ what: "transfer", do: "cancel" }, { what: "hotel", do: "cancel" }] }]);
});
test("TRF-17 a boat, a car and a small plane to one lodge: when the plane cannot land the whole chain is made again", () => {
    const l = [{ id: "early", kind: "boat", from: "strip", to: "bay", leaves: 3000, s: 1000 }, { id: "car1", kind: "car", from: "port", to: "strip", leaves: 1000, s: 1000 }, { id: "plane", kind: "plane", from: "strip", to: "lodge", leaves: 5000, s: 1000 }, { id: "boat", kind: "boat", from: "strip", to: "bay", leaves: 4000, s: 3000 }, { id: "car2", kind: "car", from: "bay", to: "lodge", leaves: 9000, s: 1000 }];
    assert.deepEqual(xfChain(l, "port", "lodge", 0, new Set()), ["car1", "plane"]);
    assert.deepEqual(xfChain(l, "port", "lodge", 0, new Set(["plane"])), ["car1", "boat", "car2"]);
    assert.equal(xfChain(l, "port", "lodge", 0, new Set(["plane", "car2"])), null); // the early boat leaves 1,000 s after the car comes, and the change needs 1,800
});
test("TRF-18 ten companies and a rota set by law: kept, also when one refuses", () => { const r = new XfRota(times(10).map((i) => `c${i}`)); assert.equal(r.next("1", () => true), "c0"); assert.equal(r.next("2", (c) => c !== "c1"), "c2"); assert.deepEqual(r.order(), ["c3", "c4", "c5", "c6", "c7", "c8", "c9", "c0", "c1", "c2"]); assert.deepEqual(r.log.map((l) => l.company + l.what), ["c0took", "c1refused", "c2took"]); assert.equal(r.next("3", () => false), null); assert.equal(r.order()[0], "c3"); });
test("TRF-19 landed without data or local money: driver, meeting point and payment still work", () => { const w = make(); w.car("a"); const id = w.book(); assert.deepEqual(w.T.card(id, "Door 3, under the clock"), { point: "Door 3, under the clock", code: "C001", car: "a", driver: "driver a", paid: true, at: at("2027-06-01", 600) }); assert.ok(w.T.proves(id, "a", w.T.card(id, "x").code)); });
test("TRF-20 the empty way back is sold cheaper and never makes the next guest wait", () => {
    const w = make();
    w.car("a");
    const id = w.book(), t = at("2027-06-01", 600);
    assert.deepEqual(w.T.emptyBack(id, 1200), { from: "18000", to: "0", from_t: t + 1800, until: t + 1800 + H, price: 1200 });
    w.book({ guest: "h", at: t + 2 * H });
    assert.equal(w.T.trips.size, 2);
    assert.equal(w.T.emptyBack(id, 1200).until, t + 2 * H - 1800);
    w.T.trips.get("x2").at = t + 3500;
    assert.equal(w.T.emptyBack(id, 1200), null); // 30 minutes out and 30 back
});
test("TRF-21 a guest who needs oxygen and a nurse: vehicle, person and paper are all there, or no early", () => { assert.deepEqual(xfCare(new Map([["vehicle", "2027-12-31"], ["person", "2027-06-01"]]), "2027-06-02"), ["person", "paper"]); assert.deepEqual(xfCare(new Map([["vehicle", "2027-12-31"], ["person", "2027-06-02"], ["paper", "2028-01-01"]]), "2027-06-02"), []); });
test("TRF-22 an address on the line between two zones: the same rule every time", () => { const z = [{ from: 0, to: 5000, price: 2000 }, { from: 5000, to: 9000, price: 3500 }]; assert.deepEqual([xfZone(4999, z), xfZone(5000, z), xfZone(5000, [...z].reverse()), xfZone(5001, z), xfZone(9999, z)], [2000, 2000, 2000, 3500, null]); });
test("TRF-23 the driver at terminal 1, the guest at terminal 3: together in five minutes, no number shared", () => { const w = make(), walk = (a, b) => { const x = line(a, b); return { m: x.m, s: x.m }; }; assert.deepEqual(w.T.join("0", "2400", walk), { who: "driver", to: "2400", s: 240, in_time: true }); assert.deepEqual(new LiveTransfers(() => 0, () => null, () => "").join("0", "280", walk), { who: "guest", to: "0", s: 280, in_time: true }); assert.equal(w.T.join("0", "9000", () => null).in_time, false); });
test("TRF-24 40 workers at 04:00 for several farms: each to the right one, and the list is signed", () => { const l = times(40).map((i) => ({ who: `w${i}`, farm: `farm${i % 3}` })), m = xfWorkers(l, new Set(l.filter((x) => x.who !== "w4").map((x) => x.who))); assert.deepEqual([...m].map(([f, x]) => [f, x.came.length, x.missing]), [["farm0", 14, []], ["farm1", 12, ["w4"]], ["farm2", 13, []]]); });
test("TRF-25 one ride charged to hotel, guest and agent: the right one pays, two get it back", () => { const c = ["hotel", "guest", "agent"].map((who, i) => ({ who, amount: 3000, ref: `r${i}` })); assert.deepEqual(xfPays("agent", c), { keeps: c[2], back: [c[0], c[1]] }); assert.deepEqual(xfPays("other", c), { keeps: null, back: c }); });
test("TRF-26 snow closes the airport for 14 hours: three clear rules", () => {
    const w = make(), t = w.now();
    for (const i of times(4))
        w.car(`c${i}`);
    const a = w.book({ at: t }), b = w.book({ at: t + 600 }), c = w.book({ at: t + 3 * H }), d = w.book({ at: t + 20 * H });
    w.T.trips.get(a).state = "waiting";
    w.T.trips.get(b).state = "on_way";
    assert.deepEqual(w.T.snow(t + 14 * H, 1000), [{ id: a, rule: "waiting", at: null, driver_gets: 1000, guest_back: 2000 }, { id: b, rule: "on_way", at: null, driver_gets: 1500, guest_back: 1500 }, { id: c, rule: "planned", at: t + 17 * H, driver_gets: 0, guest_back: 0 }]);
    assert.equal(w.T.trips.get(d).at, t + 20 * H);
});
test("TRF-27 fifty hotels, twelve currencies: hotel, driver and commission add up to the bill", () => { let n = 0; for (const total of [1, 99, 3333, 250000, 1234567])
    for (const bp of [0, 750, 1234])
        for (const found of [true, false]) {
            const s = xfSplit(total, bp, found);
            assert.equal(s.hotel + s.driver + s.commission, total);
            n++;
        } assert.equal(n, 30); assert.deepEqual(xfSplit(3333, 1000, true), { hotel: 333, commission: 100, driver: 2900 }); assert.equal(xfSplit(3333, 1000, false).commission, 0); });
test("TRF-28 a passport left in the car: the quickest way back before the gate closes, or the truth", () => { const l = [{ who: "same driver", s: 1500 }, { who: "nearest car", s: 1100 }, { who: "runner", s: 1900 }]; assert.deepEqual(xfPassport(l, 1000, 2100), { who: "nearest car", at: 2100 }); assert.equal(xfPassport(l, 1000, 2099), null); });
test("TRF-29 live flight data stops for 50 minutes: the last known time, its age, and a little earlier", () => { const t = 100000; assert.deepEqual([xfTime({ lands: t + 5 * H, seen: t }, t + 4 * H, t + 600), xfTime({ lands: t + 5 * H, seen: t }, t + 4 * H, t + 3000), xfTime(null, t + 4 * H, t)], [{ lands: t + 5 * H, be_there: t + 5 * H, from: "live", age_min: 10 }, { lands: t + 5 * H, be_there: t + 5 * H - 900, from: "old", age_min: 50 }, { lands: t + 4 * H, be_there: t + 4 * H, from: "plan", age_min: 0 }]); });
test("TRF-30 a year of 310,000 transfers: waiting, on time, complaints, commission and driver pay agree", () => { const y = new XfYear(); for (const i of times(310000))
    y.row(3000, i % 20 === 0 ? 12 : 0, i % 4, i % 1000 === 0, i % 2 === 0); assert.deepEqual([y.paid, y.commission, y.drivers], [930000000, 13950000, 916050000]); assert.deepEqual(y.report(), { on_time_bp: 9500, wait_avg_s: 90, complaints_per_10000: 10, agrees: true }); }); // 3% of 30.00 on 155,000; 1 in 20 is late; 0, 1, 2 and 3 minutes
test("a transfer that is not paid is kept ten minutes, and cancelling costs what was shown", () => {
    const w = make(), t = at("2027-06-03", 600);
    w.car("a");
    const x = w.book({ paid: false, at: t });
    assert.equal(w.T.book({ guest: "h", from: "0", to: "18000", at: t, price: 1 }).why, "full");
    w.go(w.now() + 601);
    const y = w.book({ guest: "h", at: t });
    assert.equal(w.T.paid(x).why, "full");
    assert.equal(w.T.trips.get(x).state, "off");
    assert.equal(w.T.cancel(y, "g").ok, false);
    w.go(t - 24 * H);
    assert.equal(w.T.cancelFee(y), 0);
    w.go(t - 24 * H + 1);
    assert.deepEqual(w.T.cancel(y, "h"), { ok: true, fee: 1500 });
    const z = w.book({ paid: false, at: t + H });
    w.go(w.now() + 700);
    assert.ok(w.T.paid(z).ok);
    assert.equal(w.T.paid(z).ok, false); // half of 30.00
});
