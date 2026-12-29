/** Johnny's LynkMotion Sea task SEA-01 (section 7B): "The island ferry and the fishing boat". For the invented sample company Contoso
 *  Ferries, on LynkMotion alone and with no network: a voyage on its planned line, leaving against a warning, the arrival time, a
 *  late vessel, anchor watch, man overboard, the sealed logbook, rest, fuel, a noon report, weather and catches. TST-001: every
 *  expected figure is worked by hand beside it. On the equator 0.01 degree of longitude is 6 378 137 m x pi / 18 000 = 1 113.195 m. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSea, voBearing, voLine } from "../src/sealive.js";
const T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600;
const PEOPLE = [{ id: "johnny", role: "owner" }, { id: "sky", role: "skipper" }, { id: "other", role: "skipper" }, { id: "cal", role: "crew" }, { id: "shore", role: "shore" }];
let seq = 0;
const at = (t, lat, lon, acc_m = 5) => ({ device: "p", seq: ++seq, t: T + t, lat, lon, acc_m, state: "ok" });
function world() {
    let now = T;
    const s = new LiveSea(PEOPLE, () => now), v = s.addVessel({ name: "Island Star", usual_mms: 5_000, capacity: 40, needs: ["master"], wind_mms: 12_000, wave_mm: 1_500, by: "johnny" }).id;
    s.addCertificate("sky", "master", "2027-01-01", "johnny");
    s.addCertificate("cal", "master", "2026-12-09", "johnny");
    return { s, v, to: (t) => { now = T + t; } };
}
const LINE = [[0, 0], [0, 500_000]];
const base = (v) => ({ vessel: v, ref: "V-1", skipper: "sky", line: LINE, width_m: 2_000, leave: T, deadline: T + 3 * H, crew: ["cal"], by: "sky" });
/** Ten minutes and 0.03 degree a step: 3 339.585 m in 600 s. */
const sailed = Array.from({ length: 11 }, (_, k) => at(k * 600, 0, k * 30_000));
test("SEA-01: a voyage is checked before it leaves, and a warning needs a reason", () => {
    const { s, v } = world();
    assert.equal(s.plan({ ...base(v), by: "cal" }).why, "not_allowed");
    assert.equal(s.plan({ ...base(v), deadline: T }).why, "times");
    assert.equal(s.plan({ ...base(v), width_m: 5 }).why, "line_width");
    const id = s.plan(base(v)).id;
    assert.equal(s.plan(base(v)).why, "ref");
    assert.deepEqual(s.before(id), ["weather_unknown"], "nobody knows the weather, and that is said");
    assert.deepEqual(s.count(id, 41, 0, "cal"), { ok: true, aboard: 41, over: true });
    assert.equal(s.count(id, 0, 42, "cal").why, "fewer_than_nobody");
    assert.equal(s.depart(id, T, "sky").why, "needs_reason");
    assert.equal(s.depart(id, T, "other", "x").why, "not_allowed", "another vessel's skipper never commands this one");
    s.count(id, 0, 1, "cal");
    assert.ok(s.depart(id, T, "sky").ok);
    assert.equal(s.depart(id, T, "sky").why, "state");
});
test("SEA-01: the planned line, the arrival time and the off-line alarm", () => {
    const { s, v, to } = world(), id = s.plan(base(v)).id;
    s.depart(id, T, "sky");
    to(6_000);
    // 10 steps = 33 395.8 m in 6 000 s = 5 566 mm/s. Left 0.2 degree = 22 263.9 m; 22 264 000 / 5 566 = 4 000 s.
    assert.deepEqual(s.arrival(id, sailed), { at: T + 10_000, left_m: 22_264, speed_mms: 5_566, source: "speed_made_good", late_s: 0 });
    // One position only: the usual 5 m/s. Left 0.5 degree = 55 659.7 m; 55 660 / 5 = 11 132 s, which is 332 s after the 10 800 s deadline.
    assert.deepEqual(s.arrival(id, sailed.slice(0, 1)), { at: T + 11_132, left_m: 55_660, speed_mms: 5_000, source: "usual_speed", late_s: 332 });
    assert.deepEqual(s.offLine(id, sailed), []);
    // 0.02 degree north is 2.2 km off, and the line is 1 km wide on each side. One stray position raises nothing.
    const stray = [...sailed.slice(0, 5), at(2_700, 20_000, 135_000), ...sailed.slice(5)];
    assert.deepEqual(s.offLine(id, stray), []);
    const away = [...sailed.slice(0, 5), at(2_700, 20_000, 135_000), at(2_800, 20_000, 140_000), ...sailed.slice(5)];
    assert.deepEqual(s.offLine(id, away), [{ t: T + 2_700, what: "left" }, { t: T + 3_000, what: "back" }]);
    // A 2.5 degree leg over the date line is cut into three even pieces.
    assert.deepEqual(voLine([[0, 179_000_000], [0, -178_500_000]]), [[0, 179_000_000], [0, 179_833_333], [0, -179_333_333], [0, -178_500_000]]);
});
test("SEA-01: a silent vessel is told ashore from its deadline, each step once", () => {
    const { s, v, to } = world(), id = s.plan(base(v)).id;
    s.depart(id, T, "sky");
    to(3 * H - 1);
    assert.deepEqual(s.overdue(), []);
    to(3 * H);
    assert.deepEqual(s.overdue().map((x) => x.tell), ["shore"]);
    assert.deepEqual(s.overdue(), []);
    to(5 * H);
    assert.deepEqual(s.overdue().map((x) => [x.tell, x.late_s]), [["contacts", 2 * H], ["call_rescue", 2 * H]]);
    assert.equal(s.extend(id, T + 6 * H, "", "shore").why, "reason_missing");
    assert.ok(s.extend(id, T + 6 * H, "Head wind", "shore").ok);
    assert.deepEqual(s.overdue(), []);
    const pos = new Map([[v, sailed]]);
    assert.deepEqual(s.silent(pos, 60, "shore"), [{ vessel: v, last: T + 6_000, place: [0, 300_000], why: "silent" }]);
    assert.deepEqual(s.silent(pos, 60, "cal"), [], "a deck hand never sees where the fleet is");
});
test("SEA-01: anchor watch sounds on board, climbs, and never goes quiet while the boat is still outside", () => {
    const { s, v, to } = world(), w = s.startWatch({ vessel: v, kind: "anchor", place: [0, 500_000], radius_m: 50, by: "cal" }).id;
    // 0.0004 degree = 44.5 m is inside; 0.0006 degree = 66.8 m is outside.
    const p = [at(10, 0, 500_400), at(20, 0, 500_600), at(30, 0, 500_400)];
    to(30);
    assert.deepEqual(s.readWatch(w, p), [], "one stray position is not an alarm");
    p.push(at(40, 0, 500_600), at(50, 0, 500_600));
    to(50);
    assert.deepEqual(s.readWatch(w, p).map((x) => [x.alarm.what, x.alarm.t - T, x.reached]), [["outside", 40, ["watch_keeper"]]]);
    to(100);
    assert.deepEqual(s.readWatch(w, p)[0].reached, ["watch_keeper", "crew"]);
    assert.equal(s.stopWatch(w, "cal").why, "alarm_open");
    assert.ok(s.answerAlarm(w, s.readWatch(w, p)[0].alarm.id, "checked_holding", "cal").ok);
    assert.deepEqual(s.readWatch(w, p), []);
    p.push(at(390, 0, 500_700), at(400, 0, 500_700));
    to(400);
    assert.deepEqual(s.readWatch(w, p).map((x) => [x.alarm.what, x.alarm.t - T]), [["outside", 400]], "answered at 100, still outside: again after 300 s");
    s.answerAlarm(w, s.readWatch(w, p)[0].alarm.id, "dragging_acted", "cal");
    const w2 = s.startWatch({ vessel: v, kind: "anchor", place: [0, 500_700], radius_m: 50, by: "cal" }).id;
    to(699);
    assert.deepEqual(s.readWatch(w2, p), []);
    to(700);
    assert.deepEqual(s.readWatch(w2, p).map((x) => x.alarm.what), ["blind"], "no position for 300 s: the watch says it cannot see");
});
test("SEA-01: man overboard is never refused, shows the way back, and only who commands ends it", () => {
    const { s, v, to } = world(), id = s.plan(base(v)).id;
    s.depart(id, T, "sky");
    to(6_030);
    const m = s.overboard(v, sailed);
    assert.deepEqual([m.ok, m.again, m.tell], [true, false, ["crew", "shore", "contacts", "call_rescue"]]);
    assert.deepEqual([s.overboards[0].place, s.overboards[0].age_s, s.overboards[0].old], [[0, 300_000], 30, false]);
    assert.equal(s.overboard(v, sailed).again, true);
    assert.equal(s.overboards[0].presses, 2);
    to(6_630);
    assert.deepEqual(s.wayBack(m.id, [0, 290_000]), { distance_m: 1_113, bearing: 90, since_s: 600, repeats: 2 });
    // 0.01 degree of latitude at the equator: 6 335 439 m x pi / 18 000 = 1 105.7 m, due south.
    assert.equal(s.wayBack(m.id, [10_000, 300_000]).distance_m, 1_106);
    assert.deepEqual([voBearing([10_000, 0], [0, 0]), voBearing([0, 0], [10_000, 0]), voBearing([0, 0], [0, -10_000])], [180, 0, 270]);
    assert.equal(s.closeOverboard(m.id, "recovered", "cal").why, "not_allowed");
    assert.ok(s.closeOverboard(m.id, "recovered", "sky").ok);
    assert.equal(s.log.at(-1).kind, "incident");
    assert.equal(s.overboard(v, []).ok, true, "with no position at all it still counts");
    assert.deepEqual([s.overboards[1].place, s.overboards[1].old], [null, true]);
});
test("SEA-01: the logbook is sealed and corrected only by a new line", () => {
    const { s, v, to } = world();
    to(2 * 86_400);
    const e = s.write({ vessel: v, t: T, kind: "engine", note: "Engine 1 200 rpm", by: "cal" });
    assert.equal(s.log[0].late, true, "written two days later");
    assert.equal(s.write({ vessel: v, t: T + 3 * 86_400, kind: "engine", note: "x", by: "cal" }).why, "times");
    assert.equal(s.correct(e.id, "Engine 1 250 rpm", "", "sky").why, "reason_missing");
    assert.ok(s.correct(e.id, "Engine 1 250 rpm", "Misread", "sky").ok);
    assert.equal(s.correct(e.id, "Engine 1 300 rpm", "Again", "sky").why, "already_corrected");
    assert.equal(s.logBroken(v), null);
    s.log[0].note = "Engine 900 rpm";
    assert.equal(s.logBroken(v), 0);
});
test("SEA-01: rest against the organisation's own rule, and certificates", () => {
    const { s, v, to } = world();
    assert.equal(s.restShort("cal"), null, "no rule, no verdict");
    assert.equal(s.setRestRule(10 * H, 77 * H, "", "johnny").why, "source_missing");
    s.setRestRule(10 * H, 77 * H, "Company manual, page 12", "johnny");
    for (const [a, b] of [[0, 8], [10, 16], [17, 19]])
        assert.ok(s.addDuty("cal", T + a * H, T + b * H, "sky").ok);
    assert.equal(s.addDuty("cal", T + 7 * H, T + 9 * H, "sky").why, "overlaps");
    // 8 + 6 + 2 = 16 h on watch in the day, so 8 h of rest where 10 are due. The week has 168 - 16 = 152 h.
    assert.deepEqual(s.restShort("cal"), [{ window_s: 24 * H, from: T - 5 * H, rest_s: 8 * H, needs_s: 10 * H }]);
    assert.ok(s.before(s.plan(base(v)).id).includes("rest_short"));
    assert.deepEqual(s.certificateReminders(), [{ person: "sky", kind: "master", days: 53 }, { person: "cal", kind: "master", days: 30 }]);
    assert.deepEqual(s.certificateReminders(), []);
    to(31 * 86_400);
    assert.ok(s.before(s.voyages[0].id).includes("certificate_expired"));
});
test("SEA-01: fuel, the noon report and the voyage report", () => {
    const { s, v, to } = world(), id = s.plan(base(v)).id;
    s.depart(id, T, "sky");
    s.readFuel(v, T, 500_000, "cal");
    to(6_000);
    s.readFuel(v, T + 3_000, 100_000, "cal", true);
    s.readFuel(v, T + 6_000, 540_000, "cal");
    const n = s.noon(id, T + 6_000, sailed, "cal");
    // 500 + 100 - 540 = 60 litres; 33 396 m in 6 000 s.
    assert.deepEqual([n.report.distance_m, n.report.speed_mms, n.report.fuel_ml, n.report.left_m, n.report.arrives], [33_396, 5_566, 60_000, 22_264, T + 10_000]);
    assert.equal(s.confirmNoon(n.id, "cal").why, "skipper_confirms");
    assert.ok(s.confirmNoon(n.id, "sky").ok);
    assert.equal(s.noon(id, T + 6_000, sailed, "cal").why, "times", "a confirmed day is never written again");
    to(4 * H);
    assert.ok(s.arrive(id, "Middle", T + 6_000, "sky").ok);
    assert.ok(s.leavePort(id, T + 7_800, "sky").ok);
    const all = [...sailed, at(7_800, 0, 300_000), at(9_800, 0, 400_000), at(11_800, 0, 500_000)];
    assert.ok(s.arrive(id, "Island", T + 11_800, "sky", true).ok);
    // 0.5 degree = 55 660 m; 11 800 s less 1 800 s in port = 10 000 s; 1 000 s after the deadline. Two gaps of 2 000 s and the stop of 1 800 s.
    const r = s.voyageReport(id, all);
    assert.deepEqual([r.distance_m, r.port_s, r.sailing_s, r.speed_mms, r.late_s, r.gaps, r.ports, r.fuel_ml], [55_660, 1_800, 10_000, 5_566, 1_000, 3, ["Middle", "Island"], 60_000]);
    s.readFuel(v, T + 4 * H, 900_000, "cal");
    assert.deepEqual(s.fuelUsed(v, T + 6_000, T + 4 * H), { ml: 0, check: true });
});
test("SEA-01: the weather is over the limits, within them or unknown, never safe", () => {
    const { s, v } = world(), id = s.plan(base(v)).id;
    const hours = Array.from({ length: 14 }, (_, k) => ({ t: T + k * H, wind_mms: 8_000, wave_mm: k === 5 ? 1_600 : 1_000 }));
    assert.equal(s.setForecast({ voyage: id, source: "", made: T, hours }).why, "source_missing");
    s.setForecast({ voyage: id, source: "Sample weather partner", made: T, hours });
    assert.deepEqual([s.weather(id).answer, s.weather(id).at, s.weather(id).over], ["return_to_port", T + 5 * H, ["wave"]]);
    assert.equal(s.depart(id, T, "sky").why, "needs_reason");
    const calm = hours.map((h) => ({ ...h, wave_mm: 1_000 }));
    s.setForecast({ voyage: id, source: "Sample weather partner", made: T, hours: calm });
    assert.equal(s.weather(id).answer, "within_limits");
    s.setForecast({ voyage: id, source: "Sample weather partner", made: T, hours: calm.slice(0, 6) });
    assert.equal(s.weather(id).answer, "unknown", "a forecast that ends too soon says nothing about the rest");
    s.setForecast({ voyage: id, source: "Sample weather partner", made: T - 13 * H, hours });
    assert.equal(s.weather(id).answer, "unknown", "an old forecast is unknown");
});
test("SEA-01: areas and catches ask for a look, never accuse", () => {
    const { s, v } = world(), id = s.plan(base(v)).id;
    s.depart(id, T, "sky");
    const zone = { shape: "circle", lat: 0, lon: 200_000, radius_m: 5_000 };
    assert.equal(s.addArea({ name: "Reef", kind: "protected", zone, source: "", by: "johnny" }).why, "source_missing");
    s.addArea({ name: "Reef", kind: "protected", zone, source: "Sample ministry list", by: "johnny" });
    // 5 km is 0.045 degree: in from 0.155 to 0.245, so at 0.18 and 0.21, out again at 0.27.
    assert.deepEqual(s.areaMoves(sailed), [{ what: "entered", t: T + 3_600, area: "Reef", kind: "protected" }, { what: "left", t: T + 5_400, area: "Reef", kind: "protected" }]);
    assert.equal(s.addCatch({ voyage: id, species: "Tuna", kept_g: 100_000, returned_g: 5_000, by: "cal" }).check, false);
    assert.equal(s.addCatch({ voyage: id, species: "Cod", kept_g: 20_000, returned_g: 0, place: [0, 200_000], by: "cal" }).check, true);
    s.land(id, "tuna", 90_000, "cal");
    // 10 000 g of 100 000 g is exactly 10 %, which is not above it.
    assert.deepEqual(s.catchReport(id), [{ species: "cod", kept_g: 20_000, returned_g: 0, landed_g: 0, check: true }, { species: "tuna", kept_g: 100_000, returned_g: 5_000, landed_g: 90_000, check: false }]);
    s.land(id, "tuna", 25_000, "cal");
    assert.equal(s.catchReport(id)[1].check, true, "115 000 g landed of 100 000 g kept");
});
