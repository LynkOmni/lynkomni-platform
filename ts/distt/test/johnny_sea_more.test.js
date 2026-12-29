/** Johnny's SEA-02 to SEA-20 (section 7B, beat the leader for LynkMotion Sea): nineteen real-life days at sea for invented sample
 *  boats, from a canoe with a phone to a ferry line, on LynkMotion alone. Every expected figure is worked by hand beside it
 *  (TST-001). On the equator one degree of longitude is 111 319.49 m, so 0.01 degree is 1 113.195 m. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSea, voLeft, voSailed } from "../src/sealive.js";
const T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600, D = 86_400;
const PEOPLE = [{ id: "johnny", role: "owner" }, { id: "sky", role: "skipper" }, { id: "other", role: "skipper" }, { id: "cal", role: "crew" }, { id: "dee", role: "crew" }, { id: "shore", role: "shore" }];
let seq = 0;
const at = (t, lat, lon, acc_m = 5) => ({ device: "p", seq: ++seq, t: T + t, lat, lon, acc_m, state: "ok" });
function world(vessel = {}) {
    let now = T;
    const s = new LiveSea(PEOPLE, () => now), v = s.addVessel({ name: "Island Star", usual_mms: 5_000, capacity: 40, wind_mms: 12_000, wave_mm: 1_500, by: "johnny", ...vessel }).id;
    return { s, v, to: (t) => { now = T + t; } };
}
const LINE = [[0, 0], [0, 500_000]];
const base = (v, ref = "V-1") => ({ vessel: v, ref, skipper: "sky", line: LINE, width_m: 2_000, leave: T, deadline: T + 3 * H, crew: ["cal"], by: "sky" });
/** Ten minutes and 0.03 degree a step: 3 339.585 m in 600 s. */
const sailed = Array.from({ length: 11 }, (_, k) => at(k * 600, 0, k * 30_000));
test("SEA-02: a canoe with a phone goes fishing with no forecast and no papers", () => {
    const { s, to } = world(), canoe = s.addVessel({ name: "Canoe 7", usual_mms: 1_500, by: "johnny" }).id;
    const id = s.plan({ ...base(canoe), line: [[0, 0], [0, 100_000]] }).id;
    assert.deepEqual(s.depart(id, T, "sky"), { ok: true, warns: ["weather_unknown"] }, "unknown weather is shown, and the skipper decides");
    const out = Array.from({ length: 6 }, (_, k) => at(k * 600, 0, k * 20_000));
    to(3_000);
    assert.ok(s.arrive(id, "Beach", T + 3_000, "sky", true).ok);
    // 0.1 degree = 11 131.9 m in 3 000 s = 3 710 mm/s.
    const r = s.voyageReport(id, out);
    assert.deepEqual([r.distance_m, r.sailing_s, r.speed_mms, r.gaps, r.fuel_ml], [11_132, 3_000, 3_710, 0, null]);
});
test("SEA-03: a voyage over the date line is an ordinary voyage", () => {
    const { s, v, to } = world(), id = s.plan({ ...base(v), line: [[0, 179_000_000], [0, -178_500_000]], width_m: 5_000 }).id;
    s.depart(id, T, "sky");
    to(1_200);
    const p = [at(0, 0, 179_970_000), at(600, 0, 179_990_000), at(1_200, 0, -179_990_000)];
    // 0.02 degree and 0.02 degree = 4 452.8 m; nothing is off the line.
    assert.equal(voSailed(p, T, T + 1_200).distance_m, 4_453);
    assert.deepEqual(s.offLine(id, p), []);
    // From 179.99 W to 178.5 W is 1.49 degree = 165 866.0 m.
    assert.equal(voLeft([0, -179_990_000], s.voyage(id).line), 165_866);
});
test("SEA-04: two ports, and the time alongside is not sailing time", () => {
    const { s, v, to } = world(), id = s.plan(base(v)).id;
    assert.equal(s.leavePort(id, T, "sky").why, "no_voyage", "nothing to leave yet");
    to(4 * H);
    s.depart(id, T + 600, "sky");
    assert.equal(s.arrive(id, "Middle", T, "sky").why, "times", "before it left");
    assert.ok(s.arrive(id, "Middle", T + 4_200, "sky").ok);
    assert.equal(s.arrive(id, "Far", T + 5_000, "sky").why, "state", "it is alongside");
    assert.equal(s.leavePort(id, T + 4_000, "sky").why, "times");
    assert.ok(s.leavePort(id, T + 6_000, "sky").ok);
    assert.ok(s.arrive(id, "Far", T + 9_600, "sky", true).ok);
    // 600 s to 9 600 s is 9 000 s, of which 1 800 s alongside: 7 200 s of sailing.
    const r = s.voyageReport(id, []);
    assert.deepEqual([r.port_s, r.sailing_s, r.ports, r.distance_m, r.speed_mms], [1_800, 7_200, ["Middle", "Far"], 0, 0]);
});
test("SEA-05: more people than the ferry may carry are counted, shown, and need a reason to sail", () => {
    const { s, v } = world(), id = s.plan(base(v)).id;
    assert.deepEqual(s.count(id, 45, 0, "cal"), { ok: true, aboard: 45, over: true });
    assert.deepEqual(s.depart(id, T, "sky").warns, ["over_capacity", "weather_unknown"]);
    assert.ok(s.depart(id, T, "sky", "Second ferry broke down").ok);
    assert.equal(s.log.at(-1).note, "over_capacity: Second ferry broke down");
    assert.deepEqual(s.count(id, 0, 10, "cal"), { ok: true, aboard: 35, over: false });
    assert.equal(s.count(id, 1, 0, "other").why, "not_allowed", "only people of this voyage count its passengers");
});
test("SEA-06: a missing certificate is named, and a renewed one is not reminded about", () => {
    const { s, v, to } = world({ needs: ["master", "radio"] }), id = s.plan(base(v)).id;
    s.addCertificate("sky", "master", "2026-11-20", "johnny");
    s.addCertificate("sky", "master", "2027-11-20", "johnny");
    s.addCertificate("cal", "master", "2027-11-20", "johnny");
    s.addCertificate("sky", "radio", "2027-11-20", "johnny");
    assert.equal(s.addCertificate("sky", "radio", "2027-02-30", "johnny").why, "date", "30 February is no day");
    assert.deepEqual(s.before(id), ["certificate_missing", "weather_unknown"], "the deck hand has no radio certificate");
    assert.deepEqual(s.certificateReminders(), [], "11 days left on the old one, but it was renewed; 376 days on the new ones");
    s.addCertificate("cal", "radio", "2027-11-20", "johnny");
    to(20 * D);
    assert.deepEqual(s.before(id), ["weather_unknown"], "the old master certificate ran out, the new one stands");
});
test("SEA-07: a week of long watches is short of the weekly rest, though every day is in order", () => {
    const { s } = world();
    s.setRestRule(10 * H, 77 * H, "Company manual, page 12", "johnny");
    for (let d = 0; d < 7; d++)
        assert.ok(s.addDuty("cal", T + d * D, T + d * D + 14 * H, "sky").ok);
    // Each day 24 - 14 = 10 h of rest, as the rule asks. The week has 168 - 7 x 14 = 70 h where 77 are due. The seven watches run
    // from hour 0 to hour 158, so the first 168 hours that hold them all begin ten hours before the first watch.
    assert.deepEqual(s.restShort("cal"), [{ window_s: 168 * H, from: T - 10 * H, rest_s: 70 * H, needs_s: 77 * H }]);
    assert.deepEqual(s.restShort("dee"), []);
    assert.equal(s.addDuty("cal", T, T, "sky").why, "times");
    assert.equal(s.addDuty("cal", T + 20 * D, T + 20 * D + H, "cal").why, "not_allowed", "nobody writes their own watches");
});
test("SEA-08: a mooring watch replaces the anchor watch, and a circle must make sense", () => {
    const { s, v, to } = world();
    assert.equal(s.startWatch({ vessel: v, kind: "anchor", place: [0, 0], radius_m: 10, by: "cal" }).why, "circle");
    assert.equal(s.startWatch({ vessel: v, kind: "anchor", place: [0, 0], radius_m: 2_001, by: "cal" }).why, "circle");
    const a = s.startWatch({ vessel: v, kind: "anchor", place: [0, 0], radius_m: 60, by: "cal" }).id;
    to(600);
    const m = s.startWatch({ vessel: v, kind: "mooring", place: [0, 1_000], radius_m: 20, by: "cal" }).id;
    assert.equal(s.watches.find((w) => w.id === a).to, T + 600);
    assert.equal(s.stopWatch(a, "cal").why, "no_watch");
    assert.ok(s.stopWatch(m, "cal").ok);
    assert.deepEqual(s.readWatch(m, []), [], "a watch that was stopped raises nothing");
});
test("SEA-09: an unanswered anchor alarm reaches the shore office after five minutes", () => {
    const { s, v, to } = world(), w = s.startWatch({ vessel: v, kind: "anchor", place: [0, 500_000], radius_m: 50, by: "cal" }).id;
    // 0.0009 degree = 100.2 m from the middle: outside the 50 m circle.
    const p = [at(10, 0, 500_900), at(20, 0, 500_900)];
    to(20);
    assert.deepEqual(s.readWatch(w, p).map((x) => [x.alarm.t - T, x.reached]), [[10, ["watch_keeper"]]]);
    to(69);
    assert.deepEqual(s.readWatch(w, p)[0].reached, ["watch_keeper"]);
    to(70);
    assert.deepEqual(s.readWatch(w, p)[0].reached, ["watch_keeper", "crew"]);
    to(310);
    assert.deepEqual(s.readWatch(w, [...p, at(300, 0, 500_900)])[0].reached, ["watch_keeper", "crew", "shore"]);
    assert.equal(s.watches[0].alarms.length, 1, "the same drag is one alarm, however often it is read");
    assert.equal(s.answerAlarm(w, s.watches[0].alarms[0].id, "it is fine", "cal").why, "answer");
});
test("SEA-10: man overboard with an old position says how old it is", () => {
    const { s, v, to } = world();
    to(6_120);
    const m = s.overboard(v, sailed);
    assert.deepEqual([s.overboards[0].age_s, s.overboards[0].old], [120, true], "the last position is two minutes old");
    to(6_121);
    assert.equal(s.wayBack(m.id, [0, 300_000]).distance_m, 0);
    assert.equal(s.closeOverboard(m.id, "swam home", "sky").why, "outcome");
    assert.ok(s.closeOverboard(m.id, "handed_to_rescue", "sky").ok, "in port and with no voyage, a skipper ends it");
    assert.equal(s.wayBack(m.id, [0, 0]), null);
    assert.equal(s.overboard("nowhere", sailed).why, "no_vessel");
});
test("SEA-11: a logbook line taken out of the middle shows where the book breaks", () => {
    const { s, v, to } = world();
    to(100);
    for (const note of ["Left the berth", "Passed the light", "Rain"])
        s.write({ vessel: v, t: T + 50, kind: "other", note, by: "cal" });
    assert.equal(s.write({ vessel: v, t: T, kind: "other", note: " ", by: "cal" }).why, "note_missing");
    assert.equal(s.logBroken(v), null);
    s.log.splice(1, 1);
    assert.equal(s.logBroken(v), 1, "the third line no longer follows the first");
});
test("SEA-12: fuel needs two readings, and what was taken on counts", () => {
    const { s, v, to } = world();
    to(4 * H);
    s.readFuel(v, T, 800_000, "cal");
    assert.equal(s.fuelUsed(v, T, T + 4 * H), null, "one reading says nothing");
    s.readFuel(v, T + H, 300_000, "cal", true);
    s.readFuel(v, T + 2 * H, 200_000, "cal", true);
    s.readFuel(v, T + 3 * H, 1_050_000, "cal");
    // 800 + 300 + 200 - 1 050 = 250 litres.
    assert.deepEqual(s.fuelUsed(v, T, T + 4 * H), { ml: 250_000, check: false });
    assert.equal(s.readFuel(v, T + 5 * H, 1, "cal").why, "not_whole", "a reading from the future");
    assert.equal(s.readFuel(v, T, 1, "nobody").why, "not_allowed");
});
test("SEA-13: the second day's report begins where the first one ended", () => {
    const { s, v, to } = world(), id = s.plan(base(v)).id;
    s.depart(id, T, "sky");
    to(6_000);
    s.confirmNoon(s.noon(id, T + 6_000, sailed, "cal").id, "sky");
    s.arrive(id, "Middle", T + 6_000, "sky");
    to(11_800);
    s.leavePort(id, T + 7_800, "sky");
    const all = [...sailed, at(7_800, 0, 300_000), at(9_800, 0, 400_000), at(11_800, 0, 500_000)];
    const n = s.noon(id, T + 11_800, all, "cal").report;
    // 0.2 degree = 22 264 m; 5 800 s less 1 800 s alongside = 4 000 s; nothing is left; three silent stretches over ten minutes.
    assert.deepEqual([n.from - T, n.distance_m, n.speed_mms, n.gaps, n.left_m, n.arrives, n.fuel_ml], [6_000, 22_264, 5_566, 3, 0, T + 11_800, null]);
    const again = s.noon(id, T + 11_000, all, "cal");
    assert.equal(s.noons.filter((x) => !x.confirmed).length, 1, "a draft is replaced, never piled up");
    assert.equal(again.report.from, T + 6_000);
});
test("SEA-14: wind over the limit says return to port, and a boat with no limits is never told it is fine", () => {
    const { s, v } = world(), id = s.plan(base(v)).id;
    const hours = Array.from({ length: 14 }, (_, k) => ({ t: T + k * H, wind_mms: k === 2 ? 13_000 : 6_000, wave_mm: 800 }));
    s.setForecast({ voyage: id, source: "Sample weather partner", made: T, hours });
    assert.deepEqual([s.weather(id).answer, s.weather(id).at, s.weather(id).over], ["return_to_port", T + 2 * H, ["wind"]]);
    const bare = s.addVessel({ name: "Skiff", usual_mms: 2_000, by: "johnny" }).id, id2 = s.plan({ ...base(bare, "V-2") }).id;
    s.setForecast({ voyage: id2, source: "Sample weather partner", made: T, hours: hours.map((h) => ({ ...h, wind_mms: 1_000 })) });
    assert.equal(s.weather(id2).answer, "unknown", "no limits were set, so nothing can be within them");
    assert.equal(s.setForecast({ voyage: id, source: "x", made: T, hours: [{ t: T, wind_mms: 1.5, wave_mm: 0 }] }).why, "not_whole");
});
test("SEA-15: a high-risk area tells entering, staying too long and leaving", () => {
    const { s } = world();
    const zone = { shape: "polygon", points: [[-50_000, 100_000], [50_000, 100_000], [50_000, 200_000], [-50_000, 200_000]] };
    assert.equal(s.addArea({ name: "Strait", kind: "high_risk", zone, stay_s: 1_000, source: "Owner", by: "sky" }).why, "not_allowed");
    s.addArea({ name: "Strait", kind: "high_risk", zone: { ...zone, points: zone.points.map((p) => [...p]) }, stay_s: 1_000, source: "Owner", by: "johnny" });
    // Inside at 0.12, 0.15 and 0.18 degree (2 400 s to 3 600 s); 1 200 s inside is over the 1 000 s allowed.
    assert.deepEqual(s.areaMoves(sailed).map((m) => [m.what, m.t - T]), [["entered", 2_400], ["stayed_too_long", 3_600], ["left", 4_200]]);
    assert.equal(s.addArea({ name: "Dot", kind: "own", zone: { shape: "circle", lat: 0, lon: 0, radius_m: 5 }, source: "Owner", by: "johnny" }).why, "area_broken");
});
test("SEA-16: a catch is written as it is, and never on a voyage that is over", () => {
    const { s, v, to } = world(), id = s.plan(base(v)).id;
    assert.equal(s.addCatch({ voyage: id, species: "Tuna", kept_g: 1, returned_g: 0, by: "cal" }).why, "state", "not before leaving");
    s.depart(id, T, "sky");
    assert.equal(s.addCatch({ voyage: id, species: "Tuna", kept_g: 0, returned_g: 0, by: "cal" }).why, "not_whole");
    assert.equal(s.addCatch({ voyage: id, species: "Tuna", kept_g: 2_500.5, returned_g: 0, by: "cal" }).why, "not_whole");
    s.addCatch({ voyage: id, species: "Shark", kept_g: 0, returned_g: 30_000, by: "cal" });
    s.addCatch({ voyage: id, species: "tuna ", kept_g: 40_000, returned_g: 0, by: "cal" });
    s.addCatch({ voyage: id, species: "TUNA", kept_g: 20_000, returned_g: 1_000, by: "sky" });
    s.land(id, "Tuna", 57_000, "cal");
    // 60 000 g kept, 57 000 g landed: 3 000 g is 5 %, inside the 10 %.
    assert.deepEqual(s.catchReport(id), [{ species: "shark", kept_g: 0, returned_g: 30_000, landed_g: 0, check: false }, { species: "tuna", kept_g: 60_000, returned_g: 1_000, landed_g: 57_000, check: false }]);
    to(H);
    s.arrive(id, "Home", T + H, "sky", true);
    assert.equal(s.addCatch({ voyage: id, species: "Tuna", kept_g: 1, returned_g: 0, by: "cal" }).why, "state");
});
test("SEA-17: of two boats at sea, only the one that stopped reporting is flagged", () => {
    const { s, v, to } = world(), b = s.addVessel({ name: "Island Moon", usual_mms: 5_000, by: "johnny" }).id;
    const one = s.plan(base(v)).id, two = s.plan({ ...base(b, "V-2"), skipper: "other", by: "other" }).id;
    s.depart(one, T, "sky");
    s.depart(two, T, "other");
    const pos = new Map([[v, sailed], [b, [...sailed, at(6_800, 0, 310_000)]]]);
    // Reports every 60 s: silent after three misses, never sooner than 900 s. Last seen at 6 000 s and 6 800 s.
    to(6_899);
    assert.deepEqual(s.silent(pos, 60, "shore"), []);
    to(6_900);
    assert.deepEqual(s.silent(pos, 60, "shore").map((x) => [x.vessel, x.last - T]), [[v, 6_000]]);
    to(7_700);
    assert.deepEqual(s.silent(pos, 60, "shore").map((x) => x.vessel), [v, b]);
    assert.deepEqual(s.silent(new Map(), 60, "shore").map((x) => [x.last, x.place]), [[null, null], [null, null]], "never seen at all is said so");
});
test("SEA-18: a new deadline needs a reason, and being late is told afresh from it", () => {
    const { s, v, to } = world(), id = s.plan(base(v)).id;
    s.depart(id, T, "sky");
    to(3 * H + 10);
    assert.deepEqual(s.overdue().map((x) => [x.tell, x.late_s]), [["shore", 10]]);
    assert.equal(s.extend(id, T + 3 * H, "Tide", "sky").why, "times", "a deadline already past is no deadline");
    assert.equal(s.extend(id, T + 5 * H, "Tide", "cal").why, "not_allowed");
    assert.ok(s.extend(id, T + 5 * H, "Waiting for the tide", "sky").ok);
    assert.deepEqual(s.voyage(id).deadlines, [{ was: T + 3 * H, reason: "Waiting for the tide", by: "sky" }]);
    to(6 * H);
    assert.deepEqual(s.overdue().map((x) => x.tell), ["shore", "contacts"], "one hour late: the first two steps");
    s.arrive(id, "Home", T + 6 * H, "sky", true);
    to(9 * H);
    assert.deepEqual(s.overdue(), [], "a boat that is home is never late");
});
test("SEA-19: the voyage report counts what happened on the way", () => {
    const { s, v, to } = world(), id = s.plan(base(v)).id;
    s.depart(id, T, "sky");
    to(3_000);
    const m = s.overboard(v, sailed.slice(0, 6));
    s.closeOverboard(m.id, "recovered", "sky");
    const away = [...sailed.slice(0, 5), at(2_700, 20_000, 135_000), at(2_800, 20_000, 140_000), ...sailed.slice(5)];
    to(6_000);
    s.arrive(id, "Island", T + 6_000, "sky", true);
    const r = s.voyageReport(id, away);
    assert.deepEqual([r.off_line, r.overboards, r.alarms, r.late_s, r.ports], [1, 1, 0, 0, ["Island"]]);
    assert.equal(s.voyageReport(s.plan(base(v, "V-2")).id, away), null, "a voyage that never left has no report");
});
test("SEA-20: one boat is on one voyage at a time, and a cancelled plan frees it", () => {
    const { s, v, to } = world(), one = s.plan(base(v)).id, two = s.plan(base(v, "V-2")).id;
    s.depart(one, T, "sky");
    assert.equal(s.depart(two, T, "sky").why, "vessel_away");
    assert.equal(s.cancel(one, "sky").why, "state", "a voyage under way is ended, not cancelled");
    assert.equal(s.cancel(two, "other").why, "not_allowed");
    assert.ok(s.cancel(two, "johnny").ok);
    to(H);
    s.arrive(one, "Home", T + H, "sky", true);
    const three = s.plan(base(v, "V-3")).id;
    assert.ok(s.depart(three, T + H, "sky").ok);
    assert.deepEqual(s.voyages.map((x) => x.state), ["ended", "cancelled", "under_way"]);
});
