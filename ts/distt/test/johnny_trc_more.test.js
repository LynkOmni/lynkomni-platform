/** Johnny's TRC-02 to TRC-20 (section 7B, beat the leader for LynkTrace): nineteen more real-life shipments for the invented sample
 *  company Contoso Medical, from one parcel across town to cold goods over three legs, on LynkTrace alone. Every expected figure is
 *  worked by hand beside it (TST-001). Hours are 3 600 s; temperatures are tenths of a degree. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveYard } from "../src/traceyard.js";
import { LiveBooking } from "../src/booklive.js";
import { LiveTrace } from "../src/tracelive.js";
const T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600, MIN = 60;
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "hub", role: "hub" }, { id: "fin", role: "accountant" }, { id: "lee", role: "staff" }];
const leg = (mode, carrier, from, to, leave, arrive, cost = 0) => ({ mode, carrier, from, to, leave: T + leave * H, arrive: T + arrive * H, cost, currency: "USD" });
function world() { let t = T; return { l: new LiveTrace(PEOPLE, () => t), at: (h) => { t = T + h * H; } }; }
const town = (from = 0) => [leg("road", "Own", "shop", "home", from, from + 2)];
const parcel = (l, ref = "P-1", more = {}) => l.send({ ref, weights: [2_000], legs: town(), by: "johnny", ...more }).id;
const hand = (l, id, pieces, from, to, h, proof_ok = true) => l.handOver(id, { pieces, from, to, method: "code", proof_ok, t: T + h * H, by: "dee" });
/** A finished trip across town that took so many minutes, starting at hour `from`. */
function done(l, ref, from, minutes, carrier = "Own", cost = 0, late = false) {
    const id = l.send({ ref, weights: [2_000], legs: [leg("road", carrier, "shop", "home", from, from + (late ? 1 : 24), cost)], by: "johnny" }).id;
    assert.ok(l.leg(id, 0, "left", T + from * H, "dee").ok);
    assert.ok(l.leg(id, 0, "came", T + from * H + minutes * MIN, "dee").ok, ref);
}
test("TRC-02: one parcel across town, as the receiver sees it", () => {
    const { l, at } = world(), id = parcel(l);
    assert.deepEqual(l.receiverView(id), { pieces: 1, delivered: 0, step: "waiting", arrival: { arrive: T + 2 * H, early: T + 2 * H, late: T + 2 * H }, choices: [] });
    at(2);
    l.scan(id, { id: "s1", piece: 1, step: "picked_up", t: T, by: "dee" });
    hand(l, id, [1], "sender", "rider", 0);
    l.leg(id, 0, "left", T, "dee");
    l.scan(id, { id: "s2", piece: 1, step: "out_for_delivery", t: T + H, by: "dee" });
    assert.equal(l.receiverView(id).step, "out_for_delivery");
    l.leg(id, 0, "came", T + 2 * H - 300, "dee");
    hand(l, id, [1], "rider", "receiver", 2);
    const v = l.receiverView(id);
    assert.deepEqual([v.delivered, v.step, v.arrival.arrive], [1, "delivered", T + 2 * H - 300]);
    assert.deepEqual(Object.keys(v).sort(), ["arrival", "choices", "delivered", "pieces", "step"], "never who carried it or where it was");
    assert.equal(l.receiverView("nothing"), null);
});
test("TRC-03: a leg leaves after the one before it came in, and is said once", () => {
    const { l, at } = world(), id = l.send({ ref: "V-1", weights: [1_000], legs: [leg("road", "Own", "a", "b", 0, 2), leg("air", "SkyCo", "b", "c", 4, 8)], by: "johnny" }).id;
    at(9);
    assert.equal(l.leg(id, 1, "left", T + 4 * H, "dee").why, "leg_before");
    assert.equal(l.leg(id, 0, "came", T + 2 * H, "dee").why, "not_left");
    assert.ok(l.leg(id, 0, "left", T, "dee").ok);
    assert.ok(l.leg(id, 0, "left", T, "dee").ok, "said again with the same time changes nothing");
    assert.equal(l.leg(id, 0, "left", T + 60, "dee").why, "already_said");
    assert.equal(l.leg(id, 0, "came", T - 60, "dee").why, "not_left");
    assert.ok(l.leg(id, 0, "came", T + 3 * H, "dee").ok);
    assert.equal(l.leg(id, 1, "left", T + 2 * H, "dee").why, "time", "before the first leg came in");
    assert.equal(l.leg(id, 1, "left", T + 10 * H, "dee").why, "time", "not yet");
    assert.equal(l.leg(id, 2, "left", T, "dee").why, "no_leg");
    assert.equal(l.leg(id, 1, "left", T + 4 * H, "lee").why, "not_allowed");
});
test("TRC-04: leaving half an hour late moves the arrival by half an hour and says why", () => {
    const { l, at } = world(), id = parcel(l);
    at(1);
    l.leg(id, 0, "left", T + H / 2, "dee");
    assert.deepEqual(l.arrival(id), { arrive: T + 2 * H + H / 2, early: T + 2 * H + H / 2, late: T + 2 * H + H / 2, from: "plan", reasons: ["left_late"] });
});
test("TRC-05: a parcel that should have come an hour ago is said to be running late, never given a time in the past", () => {
    const { l, at } = world(), id = parcel(l);
    l.leg(id, 0, "left", T, "dee");
    at(3);
    assert.deepEqual(l.arrival(id), { arrive: T + 3 * H, early: T + 3 * H, late: T + 3 * H, from: "plan", reasons: ["running_late"] });
    at(1);
    const late = parcel(l, "P-2");
    at(3);
    // Not left by hour 3: it leaves now at the earliest, and two hours later is hour 5.
    assert.deepEqual([l.arrival(late).arrive, l.arrival(late).reasons], [T + 5 * H, ["left_late"]]);
});
test("TRC-06: five finished trips the same way give the time and its range", () => {
    const { l, at } = world();
    at(100);
    [100, 110, 120, 130].forEach((m, i) => done(l, `D-${i}`, i * 10, m));
    const id = parcel(l, "P-9", { legs: town(100) });
    assert.equal(l.arrival(id).from, "plan", "four trips are not enough");
    done(l, "D-4", 40, 200);
    // Sorted 100, 110, 120, 130, 200 minutes: the middle is 120, the tenth is 100 and the nine tenths is 200.
    assert.deepEqual(l.arrival(id), { arrive: T + 100 * H + 120 * MIN, early: T + 100 * H + 100 * MIN, late: T + 100 * H + 200 * MIN, from: "history", reasons: [] });
    assert.deepEqual(l.usual({ mode: "road", carrier: "Own", from: "shop", to: "home" }).map((s) => s / MIN), [100, 110, 120, 130, 200]);
    assert.deepEqual(l.usual({ mode: "road", carrier: "Own", from: "home", to: "shop" }), [], "the other way round is another way");
});
test("TRC-07: when the way usually takes longer than planned, the time says so", () => {
    const { l, at } = world();
    at(100);
    for (let i = 0; i < 5; i++)
        done(l, `D-${i}`, i * 10, 150);
    const slow = parcel(l, "P-1", { legs: town(100) });
    assert.deepEqual([l.arrival(slow).arrive, l.arrival(slow).reasons], [T + 100 * H + 150 * MIN, ["usual_slower"]]);
    for (let i = 5; i < 12; i++)
        done(l, `D-${i}`, i * 5 + 30, 90);
    // Now five trips of 150 and seven of 90 minutes: the sixth of twelve is 90.
    assert.deepEqual([l.arrival(slow).arrive, l.arrival(slow).reasons], [T + 100 * H + 90 * MIN, ["usual_faster"]]);
});
test("TRC-08: nobody home: only the next steps that fit are offered, and a manager closes it", () => {
    const { l } = world(), id = parcel(l);
    const p = l.problem(id, "nobody_home", "dee");
    assert.deepEqual(p.offer, ["new_time", "pickup_point", "return_to_sender"]);
    assert.equal(l.problem(id, "nobody_home", "dee").why, "already_open");
    assert.equal(l.problem(id, "lost", "dee").why, "problem");
    assert.deepEqual(l.receiverView(id).choices, ["new_time", "pickup_point", "return_to_sender"]);
    assert.equal(l.choose(id, p.id, "documents").why, "not_offered");
    assert.ok(l.choose(id, p.id, "pickup_point").ok);
    assert.deepEqual(l.receiverView(id).choices, [], "once chosen, nothing more is asked");
    assert.deepEqual(l.arrival(id).reasons, ["problem_open"]);
    assert.equal(l.solved(id, p.id, "dee").why, "not_allowed");
    assert.ok(l.solved(id, p.id, "johnny").ok);
    assert.deepEqual(l.arrival(id).reasons, []);
    assert.equal(l.choose(id, p.id, "new_time").why, "no_problem");
});
test("TRC-09: a customs hold ends by itself when the parcel is handed over", () => {
    const { l, at } = world(), id = parcel(l);
    const p = l.problem(id, "customs_hold", "hub").id;
    l.choose(id, p, "documents");
    at(3);
    hand(l, id, [1], "sender", "carrier", 1);
    assert.equal(hand(l, id, [1], "carrier", "receiver", 3, false).why, "proof_missing");
    assert.ok(hand(l, id, [1], "carrier", "receiver", 3).ok);
    assert.deepEqual(l.get(id).issues.map((i) => [i.problem, i.next, i.ended]), [["customs_hold", "documents", T + 3 * H]]);
});
const cold = { min: 20, max: 80, allow_s: 1_800 };
function chilled(l, at, temps, limits = cold) {
    const id = parcel(l, "C-1", { cold: limits });
    at(2);
    l.leg(id, 0, "left", T, "dee");
    l.leg(id, 0, "came", T + 2 * H, "dee");
    l.read(id, temps.flatMap((d, k) => (d === null ? [] : [{ t: T + k * 1_200, d }])));
    return id;
}
test("TRC-10: cold goods kept between 2 and 8 degrees all the way have a clean record", () => {
    const { l, at } = world(), id = chilled(l, at, [50, 52, 48, 50, 61, 50, 50]);
    assert.deepEqual(l.coldReport(id), { verdict: "kept", lowest: 48, highest: 61, outside_s: 0, gaps: [], readings: 7 });
    assert.equal(l.coldReport(parcel(l, "P-2")), null, "an ordinary parcel has no cold record");
});
test("TRC-11: an hour too warm is out of limits, and a shorter time inside the allowance is kept and shown", () => {
    const a = world(), id = chilled(a.l, a.at, [50, 50, 90, 90, 50, 50, 50]);
    // Readings every 20 minutes. Too warm at 40 and 60 minutes: the stretches 20 to 40, 40 to 60 and 60 to 80 count, 3 600 s.
    assert.deepEqual(a.l.coldReport(id), { verdict: "out_of_limits", lowest: 50, highest: 90, outside_s: 3_600, gaps: [], readings: 7 });
    const b = world(), ok = chilled(b.l, b.at, [50, 50, 90, 50, 50, 50, 50], { ...cold, allow_s: 2_400 });
    // One warm reading counts the stretch before it and the one after: 2 400 s, exactly what is allowed.
    assert.deepEqual([b.l.coldReport(ok).verdict, b.l.coldReport(ok).outside_s], ["kept", 2_400]);
    const c = world(), cold2 = chilled(c.l, c.at, [50, 50, 10, 50, 50, 50, 50]);
    assert.deepEqual([c.l.coldReport(cold2).verdict, c.l.coldReport(cold2).lowest], ["out_of_limits", 10], "frozen counts like warm");
});
test("TRC-12: an hour without readings is shown as a gap, never filled in", () => {
    const { l, at } = world(), id = chilled(l, at, [50, 50, null, null, 50, 50, 50]);
    assert.deepEqual(l.coldReport(id), { verdict: "please_check", lowest: 50, highest: 50, outside_s: 0, gaps: [{ from: T + 1_200, to: T + 4_800 }], readings: 5 });
    assert.deepEqual(l.read(id, [{ t: T + 1_200, d: 99 }, { t: T + 2_400, d: 50.5 }, { t: T + 9 * H, d: 50 }, { t: T + 2_400, d: 51 }]), { ok: true, kept: 1 }, "a second reading for the same time, half a tenth and one from the future are not kept");
    const b = world(), none = chilled(b.l, b.at, []);
    assert.deepEqual([b.l.coldReport(none).verdict, b.l.coldReport(none).readings, b.l.coldReport(none).gaps.length], ["please_check", 0, 1]);
    assert.equal(l.read(parcel(l, "P-2"), [{ t: T, d: 50 }]).why, "not_cold");
    assert.equal(l.send({ ref: "C-9", weights: [1], legs: town(), cold: { min: 80, max: 20, allow_s: 0 }, by: "johnny" }).why, "limits");
});
test("TRC-13: a hand-over by somebody who never received the parcel is kept and marked as a gap", () => {
    const { l, at } = world(), id = l.send({ ref: "V-1", weights: [1_000, 1_000], legs: town(), by: "johnny" }).id;
    at(3);
    assert.equal(hand(l, id, [1], "sender", "rider", 0).gap, false);
    assert.equal(hand(l, id, [1, 2], "rider", "receiver", 2).gap, true, "box 2 was never handed to the rider");
    assert.deepEqual(l.chain(id), { whole: true, broken_at: null, gaps: [1] });
    assert.deepEqual(l.pieces(id).map((p) => p.delivered), [true, true]);
});
test("TRC-14: a hand-over changed afterwards breaks the chain from there", () => {
    const { l, at } = world(), id = parcel(l);
    at(3);
    hand(l, id, [1], "sender", "rider", 0);
    hand(l, id, [1], "rider", "carrier", 1);
    hand(l, id, [1], "carrier", "receiver", 2);
    assert.deepEqual(l.chain(id), { whole: true, broken_at: null, gaps: [] });
    l.get(id).hands[1].t += 60;
    assert.deepEqual(l.chain(id), { whole: false, broken_at: 1, gaps: [] });
    l.get(id).hands[1].t -= 60;
    l.get(id).hands.splice(0, 1);
    assert.equal(l.chain(id).broken_at, 0, "the first one was taken out");
    assert.deepEqual(l.chain("nothing"), { whole: false, broken_at: null, gaps: [] });
});
test("TRC-15: a hand-over must make sense", () => {
    const { l, at } = world(), id = parcel(l);
    at(5);
    const h = (from, to, t) => l.handOver(id, { pieces: [1], from: from, to: to, method: "pin", proof_ok: true, t: T + t * H, by: "dee" });
    assert.equal(h("receiver", "rider", 0).why, "holders");
    assert.equal(h("rider", "sender", 0).why, "holders");
    assert.equal(h("rider", "rider", 0).why, "holders");
    assert.ok(h("sender", "carrier", 1).ok);
    assert.ok(h("carrier", "carrier", 2).ok, "one carrier to the next");
    assert.equal(h("carrier", "rider", 1).why, "time", "before the last one");
    assert.equal(l.handOver(id, { pieces: [2], from: "carrier", to: "rider", method: "pin", proof_ok: true, t: T + 3 * H, by: "dee" }).why, "no_piece");
    assert.equal(l.handOver(id, { pieces: [1], from: "carrier", to: "rider", method: "pin", proof_ok: true, t: T + 3 * H, by: "lee" }).why, "not_allowed");
    assert.ok(h("carrier", "receiver", 4).ok);
    assert.equal(h("receiver", "receiver", 5).why, "holders");
    assert.equal(h("rider", "pickup_point", 5).why, "delivered");
});
test("TRC-16: one box of three goes another way and keeps its link and its cold limits", () => {
    const { l } = world(), id = l.send({ ref: "V-1", weights: [5_000, 5_000, 2_000], legs: town(), cold, by: "johnny" }).id;
    assert.equal(l.split(id, [3], "V-1", town(), "johnny").why, "ref");
    assert.equal(l.split(id, [4], "V-1b", town(), "johnny").why, "no_piece");
    assert.equal(l.split(id, [3], "V-1b", town(), "dee").why, "not_allowed");
    const b = l.split(id, [3], "V-1b", [leg("air", "SkyCo", "shop", "home", 1, 2)], "johnny").id;
    assert.deepEqual([l.get(b).weights, l.get(b).of, l.get(b).cold], [[2_000], { shipment: id, pieces: [3], why: "split" }, cold]);
    assert.equal(l.receiverView(id).pieces, 2);
    assert.equal(l.split(id, [3], "V-1c", town(), "johnny").why, "piece_gone");
    assert.equal(l.split(id, [1, 2], "V-1c", town(), "johnny").why, "nothing_left", "something must stay");
    assert.ok(l.split(id, [2], "V-1c", town(), "johnny").ok);
    assert.equal(l.receiverView(id).pieces, 1);
});
test("TRC-17: only what was delivered comes back, and only once", () => {
    const { l, at } = world(), id = l.send({ ref: "V-1", weights: [1_000, 3_000], legs: town(), cold, by: "johnny" }).id;
    at(4);
    assert.equal(l.comeBack(id, [1], "R-1", town(5), "johnny").why, "not_delivered");
    hand(l, id, [1], "sender", "receiver", 2);
    assert.equal(l.comeBack(id, [1, 2], "R-1", town(5), "johnny").why, "not_delivered", "box 2 is still on its way");
    const r = l.comeBack(id, [1], "R-1", town(5), "johnny").id;
    assert.deepEqual([l.get(r).weights, l.get(r).of.why, l.get(r).cold], [[1_000], "return", null]);
    assert.equal(l.comeBack(id, [1], "R-2", town(5), "johnny").why, "already_back");
    assert.equal(l.receiverView(id).pieces, 2, "a return takes nothing out of the first count");
});
test("TRC-18: carriers are compared only from five finished legs, on time and by the kilogram", () => {
    const { l, at } = world();
    at(200);
    for (let i = 0; i < 5; i++)
        done(l, `S-${i}`, i * 10, i === 4 ? 90 : 30, "SkyCo", 1_000, true);
    for (let i = 0; i < 4; i++)
        done(l, `N-${i}`, i * 10, 30, "NewCo", 500, true);
    assert.equal(l.carriers("dee"), null, "a driver never reads what carriers cost");
    // SkyCo: four of five inside the hour = 8 000 basis points; 5 000 cents for 5 x 2 kg = 500 cents a kilogram. NewCo has four legs.
    assert.deepEqual(l.carriers("fin"), [{ carrier: "SkyCo", legs: 5, on_time: 4, on_time_bp: 8_000, per_kg: [{ currency: "USD", amount: 500 }] }]);
    done(l, "N-4", 50, 30, "NewCo", 500, true);
    assert.deepEqual(l.carriers("fin").map((c) => [c.carrier, c.on_time_bp, c.per_kg[0].amount]), [["NewCo", 10_000, 250], ["SkyCo", 8_000, 500]]);
});
test("TRC-19: a box that was not scanned where the others were shows as missing until it is", () => {
    const { l, at } = world(), id = l.send({ ref: "V-1", weights: [1_000, 1_000], legs: town(), by: "johnny" }).id;
    at(3);
    const scan = (n, piece, step, t, place = null, by = "hub") => l.scan(id, { id: n, piece, step, place, t: T + t * H, by });
    scan("a", 1, "picked_up", 0);
    scan("b", 2, "picked_up", 0);
    scan("c", 1, "at_hub", 1, "depot");
    assert.deepEqual(l.pieces(id).map((p) => [p.step, p.missing]), [["at_hub", false], ["picked_up", true]]);
    assert.equal(l.receiverView(id).step, "picked_up");
    assert.equal(scan("d", 2, "at_hub", 4, "depot").why, "time", "not from the future");
    assert.equal(scan("d", 2, "lost", 2, "depot").why, "step");
    assert.equal(scan("d", 2, "at_hub", 2, "depot", "lee").why, "not_allowed");
    assert.ok(scan("d", 2, "at_hub", 2, "depot").ok);
    assert.deepEqual(l.pieces(id).map((p) => p.missing), [false, false]);
    assert.equal(l.receiverView(id).step, "at_hub");
});
test("TRC-20: three legs with waiting time between them: a late first leg is absorbed, a late second start is said", () => {
    const { l, at } = world();
    const id = l.send({ ref: "V-1", weights: [5_000], legs: [leg("road", "Own", "factory", "airport", 0, 2), leg("air", "SkyCo", "airport", "city", 4, 10), leg("road", "Own", "city", "clinic", 12, 14)], promised: T + 14 * H, by: "johnny" }).id;
    at(3);
    l.leg(id, 0, "left", T, "dee");
    l.leg(id, 0, "came", T + 3 * H, "dee");
    // An hour late at the airport, but the flight leaves at hour 4 anyway: still hour 14 at the clinic.
    assert.deepEqual(l.arrival(id), { arrive: T + 14 * H, early: T + 14 * H, late: T + 14 * H, from: "plan", reasons: [] });
    at(5);
    // The flight has not left at hour 5: six hours from now is hour 11, before the last leg's start at hour 12. Still hour 14.
    assert.deepEqual([l.arrival(id).arrive, l.arrival(id).reasons], [T + 14 * H, ["left_late"]]);
    at(8);
    // Not left at hour 8: in the city at hour 14, two more hours by road: hour 16.
    assert.deepEqual([l.arrival(id).arrive, l.arrival(id).reasons], [T + 16 * H, ["left_late"]]);
});
test("TRC-21: six doors, 120 trucks, 24 of them late, no door ever holds two, and nobody is sent away", () => {
    const day = Date.UTC(2026, 10, 23) / 1000, c = { t: day + 5 * 3_600 }, L = new LiveTrace([{ id: "own", role: "owner" }, { id: "hub", role: "hub" }], () => c.t), Y = new LiveYard(L), D = Array.from({ length: 6 }, (_, i) => Y.addDoor("own", { name: `Door ${i + 1}`, loads: i < 2 ? ["general", "cold"] : ["general"], from: 360, to: 1_320, days: [1, 2], gap: 0, base: 15, each: 1 }).id);
    // 15 + 25 = 40 minutes is 45; 960 minutes a door is 21 visits, so 126 places for 120 trucks; every fifth is late by 40 minutes
    assert.equal(Y.minutes(Y.door(D[0]), 25), 45);
    const V = [];
    for (let i = 0; i < 120; i++) {
        const load = i % 6 === 0 ? "cold" : "general", door = D[i % 6], from = day + 21_600 + Math.floor(i / 6) * 2_700, r = Y.book("own", { ref: `T${i}`, way: i % 2 ? "in" : "out", load, pallets: 25, carrier: `C${i % 4}`, door, from });
        assert.ok(r.ok, `${i} ${r.why}`);
        V.push({ id: r.id, from, late: i % 5 === 4 });
    }
    assert.equal(Y.free(day, "general", 25).length, 12, "an hour is left at the end of each door: two starts for 45 minutes");
    const come = new Map(V.map((v) => [v.id, v.from + (v.late ? 2_400 : -300)]));
    let first = 0;
    for (c.t = day + 21_000; c.t < day + 2 * 86_400; c.t += 300) {
        if (c.t === day + 86_400)
            first = Y.visits.filter((v) => v.state === "left").length;
        Y.tick();
        for (const v of V)
            if (come.get(v.id) <= c.t && Y.get(v.id).came === null)
                assert.equal(Y.arrive("hub", v.id).late, v.late);
        for (const d of D) {
            const x = Y.at(d);
            if (x && c.t >= x.docked + 2_700)
                Y.leave("hub", x.id);
            const n = Y.next(d);
            if (n)
                assert.ok(Y.dock("hub", n.visit, d).ok);
        }
        for (const d of D)
            assert.ok(Y.visits.filter((v) => v.door === d && v.state === "at_dock").length <= 1);
    }
    const done = Y.visits.filter((v) => v.state === "left");
    assert.equal(done.length, 120, "every truck, late ones too");
    assert.equal(first, 102, "96 in time and one late one at each door in its last hour; a time given free after half an hour has only 15 minutes left, so 18 wait for Tuesday");
    assert.equal(Y.visits.filter((v) => v.late).length, 24);
    for (const d of D) {
        const l = done.filter((v) => v.door === d).sort((a, b) => a.docked - b.docked);
        for (let i = 1; i < l.length; i++)
            assert.ok(l[i].docked >= l[i - 1].left);
    }
    for (const v of done.filter((x) => x.load === "cold"))
        assert.ok([D[0], D[1]].includes(v.door), "cold goods only at a cold door");
    assert.equal(Y.carriers("own").reduce((n, x) => n + x.visits, 0), 120);
    assert.deepEqual(Y.carriers("own").map((x) => x.on_time_bp), [8_000, 8_000, 8_000, 8_000], "24 of 30 for each");
});
test("TRC-22: the same doors are also booked in LynkBooking, and no time is promised twice", () => {
    const day = Date.UTC(2026, 10, 23) / 1000, c = { t: day + 5 * 3_600 }, L = new LiveTrace([{ id: "own", role: "owner" }], () => c.t), B = new LiveBooking([{ id: "own", role: "owner" }], () => c.t, { digest: (x) => x, code: () => "C" }), pl = B.addPlace("Warehouse", "UTC", "own").id, unit = {};
    const Y = new LiveYard(L, () => 0, { free: (d, f, t) => B.unitFree(B.unit(unit[d]), f, t), take: (d, f, t, v) => { B.block({ unit: unit[d], from: f, to: t, why: "yard", outside: v, by: "own" }); }, give: (v) => { B.busy = B.busy.filter((b) => b.outside !== v); } });
    const d = Y.addDoor("own", { name: "Door 1", loads: ["general"], from: 480, to: 720, days: [1], gap: 0, base: 30, each: 0 }).id;
    unit[d] = B.addUnit({ place: pl, name: "Door 1", kind: "room", by: "own" }).id;
    assert.equal(Y.free(day, "general", 1).length, 15);
    B.block({ unit: unit[d], from: day + 9 * 3_600, to: day + 10 * 3_600, why: "A customer collects", by: "own" });
    assert.equal(Y.free(day, "general", 1).length, 10, "five starts touch 09:00 to 10:00");
    const x = { ref: "A", way: "in", load: "general", pallets: 1, carrier: "RoadCo", door: d };
    assert.equal(Y.book("own", { ...x, from: day + 34_200 }).why, "taken");
    const v = Y.book("own", { ...x, from: day + 28_800 }).id;
    assert.equal(B.unitFree(B.unit(unit[d]), day + 28_800, day + 30_600), false);
    Y.cancel("own", v);
    assert.equal(B.unitFree(B.unit(unit[d]), day + 28_800, day + 30_600), true);
});
