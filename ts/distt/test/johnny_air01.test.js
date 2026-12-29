/** Johnny's LynkMotion Air task AIR-01 (section 7B): "The charter flight and the survey drone". For the invented sample company Contoso
 *  Air, on LynkMotion alone: plans against fuel, an overdue flight, logs and corrected hours, inspections, a grounding defect, the
 *  pilot's logbook, duty times, drone zones, arrival times and one shared flight. TST-001: every expected figure is worked by hand
 *  beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveAir, avTouches } from "../src/airlive.js";
const T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600, M = 60;
const PEOPLE = [{ id: "johnny", role: "owner" }, { id: "ops", role: "ops" }, { id: "pia", role: "pilot" }, { id: "eng", role: "engineer" }, { id: "eng2", role: "engineer" }];
function world() {
    let now = T;
    const a = new LiveAir(PEOPLE, () => now), c = a.addCraft({ name: "Sample One", kind: "aircraft", airframe_s: 1_000 * H, landings: 900, engines: [400 * H, 380 * H], needs: ["medical"], by: "johnny" }).id;
    a.addCertificate("pia", "medical", "2027-06-30", "ops");
    return { a, c, to: (t) => { now = T + t; } };
}
const plan = (c, ref, leave, hours = 2) => ({ craft: c, ref, pilot: "pia", from: "North", to: "South", leave: T + leave, deadline: T + leave + hours * H, endurance_s: 4 * H, souls: 3, by: "ops" });
/** A whole flight: off at `leave`, down after `air` minutes, with ten minutes of taxi on each side. */
function fly(w, ref, leave, air) {
    const id = w.a.plan(plan(w.c, ref, leave)).id;
    w.to(leave);
    assert.ok(w.a.start(id, T + leave, "pia").ok);
    w.to(leave + air * M);
    assert.ok(w.a.land(id, T + leave + air * M, "pia").ok);
    w.to(leave + (air + 10) * M);
    assert.ok(w.a.writeLog(id, { off_stand: T + leave - 10 * M, take_off: T + leave, landing: T + leave + air * M, on_stand: T + leave + (air + 10) * M, landings: 1, night_s: 0 }, "pia").ok);
    return id;
}
test("AIR-01: a plan is checked against the fuel, the craft and who is on board", () => {
    const { a, c } = world();
    assert.equal(a.plan({ ...plan(c, "F1", 0), by: "eng" }).why, "not_allowed");
    assert.equal(a.plan({ ...plan(c, "F1", 0), pilot: "eng" }).why, "no_pilot");
    assert.equal(a.plan(plan(c, "F1", 0, 5)).why, "beyond_fuel", "five hours on four hours of fuel");
    assert.equal(a.plan({ ...plan(c, "F1", 0), souls: 0 }).why, "souls");
    assert.ok(a.plan(plan(c, "F1", 0)).ok);
    assert.equal(a.plan(plan(c, "F2", H)).why, "craft_taken");
    const d = a.addCraft({ name: "Drone 1", kind: "drone", by: "johnny" }).id;
    assert.equal(a.plan({ ...plan(d, "D1", 0), souls: 1 }).why, "souls");
    assert.ok(a.plan({ ...plan(d, "D1", 0), souls: 0 }).ok);
});
test("AIR-01: an overdue flight is raised from its deadline even when it is silent", () => {
    const { a, c, to } = world(), id = a.plan(plan(c, "F1", 0)).id;
    a.start(id, T, "pia");
    const seen = { device: "t", seq: 1, t: T + H, lat: 1_000_000, lon: 2_000_000, acc_m: 10, state: "ok" }, pos = new Map([[c, [seen]]]);
    to(2 * H - 1);
    assert.deepEqual(a.overdue(pos), []);
    to(2 * H);
    assert.deepEqual(a.overdue(pos), [{ flight: id, tell: "ops", late_s: 0, fuel_out: false, last: { t: T + H, place: [1_000_000, 2_000_000] } }]);
    to(2 * H + 1_800);
    assert.deepEqual(a.overdue(pos), [{ flight: id, tell: "contacts", late_s: 1_800, fuel_out: false, last: null }], "chosen contacts are told, never where");
    assert.equal(a.extend(id, T + 5 * H, "Holding", "ops").why, "beyond_fuel");
    assert.equal(a.extend(id, T + 3 * H, " ", "ops").why, "reason_missing");
    assert.ok(a.extend(id, T + 3 * H, "Holding for weather", "ops").ok);
    assert.deepEqual(a.overdue(pos), []);
    to(4 * H + 1);
    assert.deepEqual(a.overdue(pos).map((x) => [x.tell, x.late_s, x.fuel_out]), [["ops", 3_601, true], ["contacts", 3_601, true], ["call_rescue", 3_601, true]]);
    assert.equal(a.handToRescue(id, "pia").why, "not_allowed");
    assert.equal(a.called(id, "Tower", "pia").why, "not_allowed", "the desk keeps who was called");
    assert.equal(a.called(id, "  ", "ops").why, "note_missing");
    assert.ok(a.called(id, " Tower: looking ", "ops").ok);
    assert.deepEqual(a.calls.map((c) => [c.flight, c.by, c.note]), [[id, "ops", "Tower: looking"]]);
    assert.ok(a.handToRescue(id, "ops").ok);
    // The landing message had only been waiting for a network: it counts at its own time, ten minutes before the deadline.
    assert.deepEqual(a.land(id, T + 3 * H - 600, "pia"), { ok: true, was_late_s: 0 });
});
test("AIR-01: logs, a correction, and hours that are never counted twice", () => {
    const w = world(), { a, c } = w, id = fly(w, "F1", H, 90);
    // Air 90 min = 5 400 s; block 10 + 90 + 10 = 110 min = 6 600 s.
    assert.deepEqual(a.hours(c), { airframe_s: 1_000 * H + 5_400, engines: [400 * H + 6_600, 380 * H + 6_600], landings: 901, unlogged: 0 });
    assert.deepEqual(a.logbook("pia"), { flights: 0, block_s: 0, air_s: 0, night_s: 0, landings: 0, waiting: 1 });
    assert.equal(a.confirmLog(id, "ops").why, "pilot_confirms");
    assert.ok(a.confirmLog(id, "pia").ok);
    const x = { off_stand: T + H - 600, take_off: T + H, landing: T + H + 5_100, on_stand: T + H + 5_700, landings: 2, night_s: 1_200 };
    assert.equal(a.writeLog(id, x, "ops").why, "reason_missing");
    assert.equal(a.writeLog(id, { ...x, take_off: T }, "ops", "Typing").why, "times");
    assert.ok(a.writeLog(id, x, "ops", "Two landings").ok);
    // Air 85 min = 5 100 s; block 600 + 5 100 + 600 = 6 300 s. The first version stays, and the pilot confirms again.
    assert.deepEqual(a.hours(c), { airframe_s: 1_000 * H + 5_100, engines: [400 * H + 6_300, 380 * H + 6_300], landings: 902, unlogged: 0 });
    assert.equal(a.logs.length, 2);
    assert.equal(a.logbook("pia").waiting, 1);
    a.confirmLog(id, "pia");
    assert.deepEqual(a.logbook("pia"), { flights: 1, block_s: 6_300, air_s: 5_100, night_s: 1_200, landings: 2, waiting: 0 });
});
test("AIR-01: inspections by hours, landings and days, and leaving with one due needs the operator", () => {
    const w = world(), { a, c, to } = w;
    a.addInspection({ craft: c, name: "Airframe check", measure: "airframe_seconds", every: 10 * H, by: "eng" });
    a.addInspection({ craft: c, name: "Engine 2 oil", measure: "engine_seconds", engine: 1, every: 2 * H, by: "eng" });
    const days = a.addInspection({ craft: c, name: "Yearly", measure: "days", every: 365, by: "eng" }).id;
    assert.equal(a.addInspection({ craft: c, name: "Engine 3", measure: "engine_seconds", engine: 2, every: H, by: "eng" }).why, "no_engine");
    fly(w, "F1", H, 90);
    // Oil: 7 200 - 6 600 = 600 s left, inside the last tenth of 720 s. Airframe: 36 000 - 5 400 = 30 600 s.
    assert.deepEqual(a.due(c).map((d) => [d.name, d.state, d.left]), [["Engine 2 oil", "soon", 600], ["Airframe check", "ok", 30_600], ["Yearly", "ok", 365]]);
    fly(w, "F2", 5 * H, 30);
    assert.deepEqual(a.due(c).map((d) => [d.name, d.state, d.left]).slice(0, 1), [["Engine 2 oil", "due", -2_400]], "50 more minutes of block time");
    const id = a.plan(plan(c, "F3", 8 * H)).id;
    to(8 * H);
    assert.deepEqual(a.start(id, T + 8 * H, "pia", "I will be quick"), { ok: false, why: "needs_operator_reason", blocks: ["inspection_due"] });
    assert.equal(a.inspected(a.due(c)[0].id, "ops").why, "not_allowed");
    assert.ok(a.inspected(a.due(c)[0].id, "eng").ok);
    assert.ok(a.start(id, T + 8 * H, "pia").ok);
    to(336 * 86_400);
    assert.equal(a.due(c).find((d) => d.id === days).state, "soon", "365 - 336 = 29 days left");
});
test("AIR-01: a grounding defect needs a repair and another person's release", () => {
    const { a, c } = world(), id = a.plan(plan(c, "F1", 0)).id;
    const d = a.defect(c, "Left brake weak", true, "pia").id;
    a.defect(c, "Seat cover torn", false, "pia");
    assert.deepEqual(a.start(id, T, "ops", "Must go"), { ok: false, why: "grounded", blocks: ["grounding_defect"] }, "no reason passes it");
    assert.equal(a.release(d, "eng").why, "not_repaired");
    assert.equal(a.fix(d, "New pads", "ops").why, "not_allowed");
    a.fix(d, "New pads", "eng");
    assert.equal(a.release(d, "eng").why, "another_person");
    assert.ok(a.release(d, "eng2").ok);
    assert.ok(a.start(id, T, "pia").ok);
});
test("AIR-01: a repair that is not right goes back, and every signature is kept", () => {
    const w = world(), { a, c, to } = w, d = a.defect(c, "Left brake weak", true, "pia").id, id = a.plan(plan(c, "F9", 3 * H)).id;
    assert.equal(a.sendBack(d, "Still weak", "eng2").why, "not_repaired");
    a.fix(d, "New pads", "eng");
    assert.equal(a.fix(d, "My own work", "eng2").why, "already_repaired", "nobody takes over a repair to let its first worker release it");
    assert.equal(a.sendBack(d, "Still weak", "eng").why, "another_person");
    assert.equal(a.sendBack(d, "Still weak", "pia").why, "not_allowed");
    assert.equal(a.sendBack(d, " ", "eng2").why, "reason_missing");
    assert.ok(a.sendBack(d, "Still weak", "eng2").ok);
    assert.deepEqual(a.defects[0].backs.map((b) => [b.by, b.why, b.work]), [["eng2", "Still weak", "New pads"]]);
    assert.equal(a.release(d, "johnny").why, "not_repaired");
    to(3 * H);
    assert.equal(a.start(id, T + 3 * H, "ops", "Must go").why, "grounded", "it is on the ground again");
    a.fix(d, "New pads and fluid", "eng");
    assert.ok(a.release(d, "eng2").ok);
    const i = a.addInspection({ craft: c, name: "Landing gear", measure: "landings", every: 50, by: "eng" }).id;
    assert.ok(a.inspected(i, "eng2", "No cracks").ok);
    // the sample aircraft came with 900 landings and has not flown since
    assert.deepEqual(a.signed, [{ inspection: i, craft: c, name: "Landing gear", at: 900, by: "eng2", t: T + 3 * H, note: "No cracks" }]);
});
test("AIR-01: duty times against the operator's own rule", () => {
    const w = world(), { a, c } = w;
    assert.equal(a.dutyCheck("pia", T, T + 2 * H), null, "no rule, no verdict");
    assert.equal(a.setDutyRule({ flight_s: 3 * H, duty_s: 10 * H, rest_s: 11 * H, source: "", by: "johnny" }).why, "source_missing");
    a.setDutyRule({ flight_s: 3 * H, duty_s: 10 * H, rest_s: 11 * H, source: "Operations manual 7.2", by: "johnny" });
    fly(w, "F1", H, 90);
    // 6 600 s logged and 7 200 s planned = 13 800 s where 10 800 s are the operator's most.
    assert.deepEqual(a.dutyCheck("pia", T + 5 * H, T + 7 * H), [{ what: "flight", has_s: 13_800, rule_s: 10_800 }]);
    assert.deepEqual(a.dutyCheck("pia", T + 40 * H, T + 42 * H), []);
    a.addDuty("pia", T, T + 9 * H, "pia");
    a.addDuty("pia", T + 18 * H, T + 26 * H, "ops");
    // Rest from hour 9 to hour 18 is 9 h; duty from hour 18 to the end of the flight at hour 29 is 11 h.
    assert.deepEqual(a.dutyCheck("pia", T + 26 * H, T + 29 * H).map((x) => [x.what, x.has_s / H, x.rule_s / H]), [["duty", 11, 10], ["rest", 9, 11]]);
    assert.deepEqual(a.before(a.plan(plan(c, "F2", 5 * H)).id), ["duty_over"]);
});
test("AIR-01: a drone's way against official zones", () => {
    const { a } = world(), way = [[10_000, 0], [10_000, 100_000]], w = { way, margin_m: 100, height_m: 50, from: T, to: T + H };
    assert.equal(a.droneCheck(w).answer, "unknown", "no data is never none known");
    const circle = { id: "z1", name: "Airport", zone: { shape: "circle", lat: 0, lon: 50_000, radius_m: 1_000 }, from_m: 0, to_m: 3_000, starts: null, ends: null };
    assert.equal(a.setZones("Sample authority", T, [{ ...circle, zone: { ...circle.zone, radius_m: 1 } }]).why, "zone_broken");
    assert.ok(a.setZones("Sample authority", T, [circle]).ok);
    // The way passes 0.01 degree = 1 112 m from the middle: outside 1 000 + 100 m, inside 1 000 + 120 m.
    assert.deepEqual(a.droneCheck(w), { answer: "none_known", zones: [], source: "Sample authority", made: T });
    assert.deepEqual(a.droneCheck({ ...w, margin_m: 120 }).zones, ["Airport"]);
    assert.equal(a.droneCheck({ ...w, from: T + 24 * H, to: T + 25 * H }).answer, "unknown", "data a day old says nothing more");
    a.setZones("Sample authority", T, [{ ...circle, zone: { shape: "circle", lat: 10_000, lon: 50_000, radius_m: 1_000 }, from_m: 120, to_m: 3_000 }, { ...circle, name: "Show", zone: { shape: "circle", lat: 10_000, lon: 50_000, radius_m: 1_000 }, starts: T + 2 * H, ends: T + 3 * H }]);
    assert.deepEqual(a.droneCheck(w).zones, [], "one begins above the drone, the other begins later");
    assert.deepEqual(a.droneCheck({ ...w, height_m: 120, to: T + 2 * H + 1 }).zones, ["Airport", "Show"]);
    // A tall thin area with no corner near the way is still crossed by it.
    assert.equal(avTouches(way, 0, { shape: "polygon", points: [[-900_000, 40_000], [900_000, 40_000], [900_000, 50_000], [-900_000, 50_000]] }), true);
    assert.equal(avTouches(way, 0, { shape: "polygon", points: [[-900_000, 140_000], [900_000, 140_000], [900_000, 150_000]] }), false);
    assert.equal(avTouches([[0, 0]], 100, { shape: "corridor", points: [[-10_000, 1_000], [10_000, 1_000]], width_m: 50 }), true, "111 m away, 100 + 25 m of reach");
});
test("AIR-01: the arrival time says where it comes from, and a shared flight never shows a position", () => {
    const w = world(), { a, c, to } = w;
    fly(w, "F1", H, 80);
    fly(w, "F2", 5 * H, 100);
    const id = a.plan(plan(c, "F9", 30 * H)).id;
    assert.deepEqual(a.arrival(id), { at: T + 32 * H, source: "plan", flights: 2, estimate: true });
    a.cancel(id, "ops");
    fly(w, "F3", 10 * H, 90);
    const f = a.plan(plan(c, "F10", 30 * H)).id;
    // 80, 90 and 100 minutes: the middle is 90 minutes.
    assert.deepEqual(a.arrival(f), { at: T + 30 * H + 5_400, source: "own_flights", flights: 3, estimate: true });
    assert.equal(a.share(f, ["client"], T + 100 * H, "johnny").why, "times", "never longer than two days");
    assert.equal(a.share(f, ["client"], T + 40 * H, "ops").why, "not_allowed");
    const s = a.share(f, ["client"], T + 40 * H, "johnny").id;
    to(30 * H);
    a.start(f, T + 30 * H, "pia");
    to(30 * H + 2_000);
    // 2 000 of 5 400 s is 37 %, shown as 35 %.
    assert.deepEqual(a.sharedView(s, "client"), { state: "airborne", progress: 35, arrives: T + 30 * H + 5_400, estimate: true });
    assert.equal(a.sharedView(s, "stranger"), null);
    to(32 * H);
    assert.equal(a.sharedView(s, "client").progress, 95, "never whole before it has landed");
    a.land(f, T + 32 * H, "pia");
    assert.equal(a.sharedView(s, "client"), null);
});
test("AIR-01: a flight that leaves early is raised no later than its fuel lasts", () => {
    const { a, c, to } = world(), id = a.plan(plan(c, "E1", 5 * H)).id;
    // Planned from 5 h to 7 h; it leaves at 1 h with 4 h of fuel, so the fuel lasts until 5 h, before the old deadline.
    to(H);
    assert.ok(a.start(id, T + H, "pia").ok);
    assert.equal(a.flight(id).deadline, T + 5 * H);
    to(5 * H - 1);
    assert.deepEqual(a.overdue(), []);
    to(5 * H);
    assert.deepEqual(a.overdue().map((x) => x.tell), ["ops"]);
    // Leaving late moves nothing: planned from 6 h to 8 h, off at 7 h, still due at 8 h.
    const w = world(), late = w.a.plan(plan(w.c, "E2", 6 * H)).id;
    w.to(7 * H);
    assert.ok(w.a.start(late, T + 7 * H, "pia").ok);
    assert.equal(w.a.flight(late).deadline, T + 8 * H);
});
