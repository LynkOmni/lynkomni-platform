/** Johnny's AIR-02 to AIR-20 (section 7B, beat the leader for LynkMotion Air): nineteen real-life days for an invented sample
 *  operator with one aircraft, a second one and a drone, on LynkMotion alone. Every expected figure is worked by hand beside it
 *  (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveAir } from "../src/airlive.js";
const T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600, M = 60, D = 86_400;
const PEOPLE = [{ id: "johnny", role: "owner" }, { id: "ops", role: "ops" }, { id: "pia", role: "pilot" }, { id: "paul", role: "pilot" }, { id: "eng", role: "engineer" }, { id: "eng2", role: "engineer" }];
function world() {
    let now = T;
    const a = new LiveAir(PEOPLE, () => now), c = a.addCraft({ name: "Sample One", kind: "aircraft", airframe_s: 1_000 * H, landings: 900, engines: [400 * H], by: "johnny" }).id;
    return { a, c, to: (t) => { now = T + t; } };
}
const plan = (c, ref, leave, x = {}) => ({ craft: c, ref, pilot: "pia", from: "North", to: "South", leave: T + leave, deadline: T + leave + 2 * H, endurance_s: 4 * H, souls: 3, by: "ops", ...x });
/** A whole flight: in the air for `air` minutes from `leave`, ten minutes of taxi on each side; logged unless told not to. */
function fly(w, ref, leave, air, x = {}, log = true) {
    const id = w.a.plan(plan(x.craft ?? w.c, ref, leave, x)).id, pilot = x.pilot ?? "pia";
    w.to(leave);
    assert.ok(w.a.start(id, T + leave, pilot).ok, ref);
    w.to(leave + air * M);
    assert.ok(w.a.land(id, T + leave + air * M, pilot).ok);
    w.to(leave + (air + 10) * M);
    if (log)
        assert.ok(w.a.writeLog(id, { off_stand: T + leave - 10 * M, take_off: T + leave, landing: T + leave + air * M, on_stand: T + leave + (air + 10) * M, landings: 1, night_s: 0 }, pilot).ok);
    return id;
}
test("AIR-02: a survey drone's day is planned, flown and logged like any flight", () => {
    const w = world(), { a } = w, d = a.addCraft({ name: "Drone 1", kind: "drone", by: "johnny" }).id;
    assert.equal(a.plan(plan(d, "D0", 0, { souls: 0, endurance_s: 25 * M })).why, "beyond_fuel", "two hours on a 25 minute battery");
    const x = { craft: d, souls: 0, endurance_s: 25 * M, deadline: T + H + 20 * M };
    fly(w, "D1", H, 15, x);
    // 15 minutes in the air; a drone has no engine hours here.
    assert.deepEqual(a.hours(d), { airframe_s: 900, engines: [], landings: 1, unlogged: 0 });
    assert.equal(a.addCraft({ name: "drone 1", kind: "drone", by: "johnny" }).why, "name_taken");
});
test("AIR-03: leaving late moves no deadline by itself", () => {
    const { a, c, to } = world(), id = a.plan(plan(c, "F1", 0)).id;
    to(H);
    assert.ok(a.start(id, T + H, "pia").ok);
    to(2 * H);
    assert.deepEqual(a.overdue().map((x) => [x.tell, x.late_s, x.last]), [["ops", 0, null]], "the plan said two hours after six; nobody gave a new time");
    assert.equal(a.start(id, T + H, "pia").why, "state");
});
test("AIR-04: a flight in the air is not cancelled, and one handed to rescue stays open until it lands", () => {
    const { a, c, to } = world(), id = a.plan(plan(c, "F1", 0)).id;
    assert.equal(a.handToRescue(id, "ops").why, "state", "it never left");
    a.start(id, T, "pia");
    to(3 * H);
    assert.equal(a.cancel(id, "ops").why, "state");
    assert.ok(a.handToRescue(id, "ops").ok);
    assert.equal(a.extend(id, T + 4 * H, "Still looking", "ops").why, "state");
    assert.equal(a.flight(id).state, "handed_to_rescue");
    assert.equal(a.plan(plan(c, "F2", 3 * H)).ok, true, "the next plan may be written");
    assert.deepEqual(a.overdue(), [], "it is in other hands now; nothing more is told from here");
});
test("AIR-05: one aircraft is planned once at a time, back to back is fine", () => {
    const { a, c } = world(), b = a.addCraft({ name: "Sample Two", kind: "aircraft", by: "johnny" }).id;
    assert.ok(a.plan(plan(c, "F1", 0)).ok);
    assert.equal(a.plan(plan(c, "F2", 2 * H - 1)).why, "craft_taken");
    assert.ok(a.plan(plan(c, "F2", 2 * H)).ok, "it begins when the first must be down");
    assert.ok(a.plan(plan(b, "F3", 0, { pilot: "paul" })).ok, "another aircraft at the same time");
    assert.equal(a.plan(plan(b, "F3", 5 * H)).why, "ref");
    assert.equal(a.plan(plan("nothing", "F4", 0)).why, "no_craft");
});
test("AIR-06: a log needs a landing and four times that follow each other", () => {
    const { a, c, to } = world(), id = a.plan(plan(c, "F1", 0)).id;
    const x = { off_stand: T - 600, take_off: T, landing: T + 3_000, on_stand: T + 3_600, landings: 1, night_s: 0 };
    a.start(id, T, "pia");
    assert.equal(a.writeLog(id, x, "pia").why, "not_landed");
    to(H + 600);
    a.land(id, T + 3_000, "pia");
    assert.equal(a.writeLog(id, { ...x, landing: T - 1 }, "pia").why, "times");
    assert.equal(a.writeLog(id, { ...x, landings: 0 }, "pia").why, "landings");
    assert.equal(a.writeLog(id, { ...x, night_s: 4_201 }, "pia").why, "night", "more night than the 4 200 s from stand to stand");
    assert.equal(a.writeLog(id, x, "paul").why, "not_allowed", "another pilot");
    assert.ok(a.writeLog(id, x, "pia").ok);
    assert.deepEqual([a.current(id).block_s, a.current(id).air_s], [4_200, 3_000]);
});
test("AIR-07: an inspection every three landings falls due on the third", () => {
    const w = world(), { a, c } = w;
    a.addInspection({ craft: c, name: "Gear check", measure: "landings", every: 3, by: "eng" });
    fly(w, "F1", H, 30);
    fly(w, "F2", 4 * H, 30);
    assert.deepEqual(a.due(c).map((d) => [d.state, d.left]), [["ok", 1]], "one landing left is a third, not the last tenth");
    fly(w, "F3", 8 * H, 30);
    assert.deepEqual(a.due(c).map((d) => [d.state, d.left]), [["due", 0]]);
    assert.deepEqual(a.before(a.plan(plan(c, "F4", 12 * H)).id), ["inspection_due"]);
});
test("AIR-08: an inspection is not signed off while a flight's log is missing", () => {
    const w = world(), { a, c } = w, i = a.addInspection({ craft: c, name: "50 hour check", measure: "airframe_seconds", every: 50 * H, by: "eng" }).id;
    const id = fly(w, "F1", H, 60, {}, false);
    assert.equal(a.hours(c).unlogged, 1);
    assert.equal(a.inspected(i, "eng").why, "logs_missing", "the hours are not known yet");
    w.to(3 * H);
    a.writeLog(id, { off_stand: T + H - 600, take_off: T + H, landing: T + 2 * H, on_stand: T + 2 * H + 600, landings: 1, night_s: 0 }, "ops");
    assert.ok(a.inspected(i, "eng").ok);
    assert.deepEqual(a.due(c).map((d) => d.left), [50 * H], "the count starts again from the 1 001 hours it has now");
});
test("AIR-09: a pilot's certificate is reminded about and then named as expired", () => {
    const { a, to } = world(), c = a.addCraft({ name: "Sample Two", kind: "aircraft", needs: ["medical"], by: "johnny" }).id;
    const id = a.plan(plan(c, "F1", 300 * D)).id;
    assert.deepEqual(a.before(id), ["certificate_missing"]);
    a.addCertificate("pia", "medical", "2027-06-30", "ops");
    // 9 November to 30 June: 21 + 31 + 31 + 28 + 31 + 30 + 31 + 30 = 233 days.
    assert.deepEqual(a.certificateReminders(), []);
    to(143 * D);
    assert.deepEqual(a.certificateReminders(), [{ person: "pia", kind: "medical", days: 90 }], "1 April: 29 + 31 + 30 days left");
    assert.deepEqual(a.certificateReminders(), []);
    to(234 * D);
    assert.deepEqual(a.before(id), ["certificate_expired"], "1 July");
});
test("AIR-10: a small defect is kept on the list and stops nothing", () => {
    const { a, c } = world(), id = a.plan(plan(c, "F1", 0));
    const d = a.defect(c, "Reading light out", false, "pia").id;
    assert.equal(a.defect(c, " ", true, "pia").why, "text_missing");
    assert.deepEqual(a.before(id.id), []);
    assert.ok(a.start(id.id, T, "pia").ok);
    a.fix(d, "New bulb", "eng");
    assert.equal(a.release(d, "pia").why, "not_allowed");
    assert.ok(a.release(d, "johnny").ok, "an owner who did not repair it may release it");
    assert.equal(a.fix(d, "Again", "eng").why, "no_defect");
});
test("AIR-11: a flight inside a duty period with enough rest before it passes the operator's rule", () => {
    const { a } = world();
    a.setDutyRule({ flight_s: 8 * H, duty_s: 12 * H, rest_s: 10 * H, source: "Operations manual 7.2", by: "johnny" });
    a.addDuty("pia", T - 20 * H, T - 12 * H, "ops");
    a.addDuty("pia", T - H, T + 9 * H, "ops");
    // Rest from 12 hours before to 1 hour before is 11 h; the duty is 10 h; the flight is 2 h.
    assert.deepEqual(a.dutyCheck("pia", T, T + 2 * H), []);
    // A flight that begins inside the duty and ends at hour 12 stretches it to 13 h.
    assert.deepEqual(a.dutyCheck("pia", T + 8 * H, T + 12 * H), [{ what: "duty", has_s: 13 * H, rule_s: 12 * H }]);
    // One that begins an hour after the duty ended is a new duty after 1 h of rest.
    assert.deepEqual(a.dutyCheck("pia", T + 10 * H, T + 12 * H), [{ what: "rest", has_s: H, rule_s: 10 * H }]);
    assert.equal(a.addDuty("pia", T, T + H, "paul").why, "not_allowed");
    assert.equal(a.setDutyRule({ flight_s: 1.5, duty_s: 1, rest_s: 1, source: "x", by: "johnny" }).why, "not_whole");
});
test("AIR-12: a drone's way through an area or along a corridor names every zone it touches", () => {
    const { a } = world(), way = [[10_000, 0], [10_000, 100_000]], w = { way, margin_m: 50, height_m: 100, from: T, to: T + H };
    const z = (name, zone) => ({ id: name, name, zone, from_m: 0, to_m: 500, starts: null, ends: null });
    a.setZones("Sample authority", T, [
        z("Stadium", { shape: "polygon", points: [[-900_000, 40_000], [900_000, 40_000], [900_000, 50_000], [-900_000, 50_000]] }),
        z("Power line", { shape: "corridor", points: [[9_000, 90_000], [9_000, 95_000]], width_m: 200 }),
        z("Far field", { shape: "circle", lat: 500_000, lon: 0, radius_m: 1_000 })
    ]);
    // The power line runs 0.001 degree = 110.6 m south of the way; its half width and the margin reach 100 + 50 = 150 m.
    assert.deepEqual(a.droneCheck(w).zones, ["Power line", "Stadium"]);
    assert.deepEqual(a.droneCheck({ ...w, margin_m: 5 }).zones, ["Stadium"], "100 + 5 m does not reach 110.6 m");
    assert.equal(a.droneCheck({ ...w, way: [] }).answer, "unknown");
});
test("AIR-13: zone data is replaced whole and never taken from the future", () => {
    const { a, to } = world(), w = { way: [[0, 0]], margin_m: 0, height_m: 50, from: T, to: T + H };
    const zone = { id: "a", name: "Airport", zone: { shape: "circle", lat: 0, lon: 0, radius_m: 1_000 }, from_m: 0, to_m: 100, starts: null, ends: null };
    assert.equal(a.setZones("Sample authority", T + 1, [zone]).why, "source_missing");
    assert.equal(a.setZones("Sample authority", T, [{ ...zone, from_m: 200, to_m: 100 }]).why, "zone_broken");
    a.setZones("Sample authority", T, [zone]);
    assert.equal(a.droneCheck(w).answer, "in_zone");
    to(H);
    a.setZones("Sample authority", T + H, []);
    assert.deepEqual(a.droneCheck(w), { answer: "none_known", zones: [], source: "Sample authority", made: T + H });
});
test("AIR-14: the arrival time learns only from flights the same way round", () => {
    const w = world(), { a, c } = w;
    fly(w, "F1", 1 * H, 60);
    fly(w, "F2", 4 * H, 70, { from: "South", to: "North" });
    fly(w, "F3", 8 * H, 80);
    fly(w, "F4", 12 * H, 50, { from: "South", to: "North" });
    const back = { from: "South", to: "North" };
    assert.equal(a.arrival(a.plan(plan(c, "F5", 20 * H)).id).source, "plan", "two flights south are not enough");
    fly(w, "F6", 30 * H, 90, back);
    // North: 70, 50 and 90 minutes; the middle is 70 minutes.
    assert.deepEqual(a.arrival(a.plan(plan(c, "F7", 40 * H, back)).id), { at: T + 40 * H + 70 * M, source: "own_flights", flights: 3, estimate: true });
});
test("AIR-15: a shared flight ends when it is stopped or when its time is up", () => {
    const { a, c, to } = world(), id = a.plan(plan(c, "F1", H)).id;
    assert.equal(a.share(id, [], T + 2 * H, "johnny").why, "nobody");
    assert.equal(a.share(id, ["client"], T, "johnny").why, "times");
    const one = a.share(id, ["client", "family"], T + 90 * M, "johnny").id, two = a.share(id, ["client"], T + 5 * H, "johnny").id;
    assert.deepEqual(a.sharedView(one, "family"), { state: "planned", progress: 0, arrives: T + 3 * H, estimate: true }, "before it leaves: the plan's time");
    to(90 * M);
    assert.equal(a.sharedView(one, "family"), null, "its time is up");
    assert.equal(a.stopShare(two, "ops").why, "not_allowed");
    assert.ok(a.stopShare(two, "johnny").ok);
    assert.equal(a.sharedView(two, "client"), null);
    assert.equal(a.stopShare(two, "johnny").why, "no_share");
});
test("AIR-16: a late flight's shared arrival time never lies in the past", () => {
    const { a, c, to } = world(), id = a.plan(plan(c, "F1", 0)).id, s = a.share(id, ["client"], T + 6 * H, "johnny").id;
    a.start(id, T, "pia");
    to(H);
    assert.deepEqual(a.sharedView(s, "client"), { state: "airborne", progress: 50, arrives: T + 2 * H, estimate: true }, "one of two hours");
    to(3 * H);
    assert.deepEqual(a.sharedView(s, "client"), { state: "airborne", progress: 95, arrives: T + 3 * H, estimate: true });
    a.handToRescue(id, "ops");
    assert.equal(a.sharedView(s, "client"), null, "what happens next is not for a shared link");
});
test("AIR-17: each step of an overdue flight is told once, however often the desk looks", () => {
    const { a, c, to } = world(), id = a.plan(plan(c, "F1", 0)).id, other = a.plan(plan(a.addCraft({ name: "Sample Two", kind: "aircraft", by: "johnny" }).id, "F2", 0, { pilot: "paul" })).id;
    a.start(id, T, "pia");
    a.start(other, T, "paul");
    to(H);
    a.land(other, T + H, "paul");
    to(2 * H + 1_799);
    assert.deepEqual(a.overdue().map((x) => [x.flight, x.tell]), [[id, "ops"]]);
    assert.deepEqual(a.overdue(), []);
    to(3 * H);
    assert.deepEqual(a.overdue().map((x) => [x.tell, x.late_s, x.fuel_out]), [["contacts", H, false], ["call_rescue", H, false]]);
    to(9 * H);
    assert.deepEqual(a.overdue(), [], "nothing new to tell");
});
test("AIR-18: a pilot's logbook for one month holds only that month's confirmed flights", () => {
    const w = world(), { a } = w;
    const one = fly(w, "F1", H, 60), two = fly(w, "F2", 30 * D, 45), three = fly(w, "F3", 31 * D, 30, { pilot: "paul" });
    for (const [f, p] of [[one, "pia"], [two, "pia"], [three, "paul"]])
        assert.ok(a.confirmLog(f, p).ok);
    const dec = Date.UTC(2026, 11, 1) / 1000, jan = Date.UTC(2027, 0, 1) / 1000;
    // 9 December: 45 minutes in the air and 65 from stand to stand.
    assert.deepEqual(a.logbook("pia", dec, jan), { flights: 1, block_s: 3_900, air_s: 2_700, night_s: 0, landings: 1, waiting: 0 });
    assert.deepEqual([a.logbook("pia").flights, a.logbook("pia").air_s, a.logbook("paul").flights], [2, 6_300, 1]);
    assert.equal(a.confirmLog(one, "pia").why, "already_confirmed");
});
test("AIR-19: a new deadline is measured against the fuel from the planned leaving time", () => {
    const { a, c } = world(), id = a.plan(plan(c, "F1", H, { endurance_s: 3 * H })).id;
    assert.equal(a.extend(id, T + 4 * H + 1, "Slot moved", "pia").why, "beyond_fuel", "leaving at hour 1 with three hours of fuel");
    assert.ok(a.extend(id, T + 4 * H, "Slot moved", "pia").ok);
    assert.equal(a.extend(id, T + 3 * H, "Slot back", "paul").why, "not_allowed");
    assert.deepEqual(a.flight(id).deadlines, [{ was: T + 3 * H, reason: "Slot moved", by: "pia" }]);
    assert.equal(a.arrival(id).at, T + 4 * H);
});
test("AIR-20: a flying school's day adds up", () => {
    const w = world(), { a, c } = w;
    a.addInspection({ craft: c, name: "Engine oil", measure: "engine_seconds", every: 5 * H, by: "eng" });
    const ids = [fly(w, "L1", 1 * H, 50), fly(w, "L2", 3 * H, 55), fly(w, "L3", 5 * H, 45, { pilot: "paul" }), fly(w, "L4", 7 * H, 60)];
    for (const [i, p] of [[0, "pia"], [1, "pia"], [2, "paul"]])
        a.confirmLog(ids[i], p);
    // Air 50 + 55 + 45 + 60 = 210 min = 12 600 s. Stand to stand adds 20 min a flight: 290 min = 17 400 s.
    assert.deepEqual(a.hours(c), { airframe_s: 1_000 * H + 12_600, engines: [400 * H + 17_400], landings: 904, unlogged: 0 });
    // Oil: 18 000 - 17 400 = 600 s left, inside the last tenth (1 800 s).
    assert.deepEqual(a.due(c).map((d) => [d.state, d.left]), [["soon", 600]]);
    // Pia confirmed 50 and 55 minutes; her fourth lesson waits for her.
    assert.deepEqual(a.logbook("pia"), { flights: 2, block_s: 8_700, air_s: 6_300, night_s: 0, landings: 2, waiting: 1 });
    assert.deepEqual(a.logbook("paul"), { flights: 1, block_s: 3_900, air_s: 2_700, night_s: 0, landings: 1, waiting: 0 });
});
