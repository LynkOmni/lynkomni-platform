/** Johnny's GRD-02 to GRD-20 (section 7B, beat the leader for LynkGuard): nineteen more real-life nights for the invented sample
 *  company Contoso Riders, on LynkGuard alone. Every expected figure is worked by hand beside it (TST-001). Along the equator
 *  1 000 micro-degrees are 111.3 m. Nothing here is an accusation, and nothing contacts the police. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGuard } from "../src/guardlive.js";
import { locJoin } from "../src/location.js";
const T = Date.UTC(2026, 10, 3, 22) / 1000; // 3 November 2026, 22:00 UTC
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "lee", role: "staff" }];
let seq = 0;
const fx = (t, lon, more = {}) => ({ device: "b", seq: ++seq, t: T + t, lat: 0, lon: lon + 1, acc_m: 10, speed_mms: 0, engine_on: false, ...more });
const kept = (f) => locJoin(f, "vehicle", T + 3 * 86_400, 7 * 86_400).kept;
const SECRET = "k".repeat(32), OTHER = "m".repeat(32), still = (t) => ({ online: true, speed_mms: 0, speed_t: T + t }), on = { engine_on: true };
function guard(more = {}) {
    let t = T;
    const g = new LiveGuard(PEOPLE, () => t);
    assert.ok(g.protect({ unit: "bike", kind: "vehicle", by: "omar", trusted: ["dee"], certified_stop: true, ...more }).ok);
    return { g, at: (s) => { t = T + s; } };
}
test("GRD-02: protection is set by the owner or a manager, inside sensible limits", () => {
    const { g } = guard();
    assert.equal(g.protect({ unit: "van", kind: "vehicle", by: "dee" }).why, "not_allowed");
    assert.equal(g.protect({ unit: "van", kind: "vehicle", by: "johnny", moved_m: 49 }).why, "distance");
    assert.equal(g.protect({ unit: "van", kind: "vehicle", by: "johnny", moved_m: 2_001 }).why, "distance");
    assert.equal(g.protect({ unit: "van", kind: "vehicle", by: "johnny", hours: { from_min: 0, to_min: 1_441, offset_min: 0 } }).why, "hours");
    assert.ok(g.protect({ unit: "van", kind: "vehicle", by: "johnny", moved_m: 50 }).ok);
    assert.equal(g.arm("trailer", [0, 0], "omar").why, "not_protected");
    assert.equal(g.arm("van", [0, 0], "lee").why, "not_allowed");
    assert.equal(g.disarm("van", "lee").why, "not_allowed");
});
test("GRD-03: a yard of 500 m lets the bike move about inside it", () => {
    const { g } = guard({ moved_m: 500 });
    g.arm("bike", [0, 1], "dee");
    // 4 000 micro-degrees = 445 m, less 10 m of error, is inside 500 m; 5 000 = 557 m is out.
    assert.deepEqual(g.watch("bike", kept([fx(60, 4_000, on), fx(120, 4_000, on)])), []);
    assert.deepEqual(g.watch("bike", kept([fx(180, 5_000, on), fx(240, 5_000, on)])).map((a) => [a.alarm, a.t - T]), [["moved_without_owner", 180]]);
});
test("GRD-04: watched again after a false alarm, it speaks again", () => {
    const { g, at } = guard();
    g.arm("bike", [0, 1], "dee");
    const first = g.watch("bike", kept([fx(60, 3_000), fx(120, 3_000)]));
    assert.deepEqual(first.map((a) => a.alarm), ["towed"], "it moved with the engine off");
    g.itWasMe(first[0].id, "dee");
    assert.deepEqual(g.watch("bike", kept([fx(180, 9_000), fx(240, 9_000)])), [], "nobody is watching it now");
    at(1_000);
    g.arm("bike", [0, 6_001], "dee");
    assert.deepEqual(g.watch("bike", kept([fx(1_060, 12_000), fx(1_120, 12_000)])).map((a) => [a.alarm, a.t - T]), [["towed", 1_060]]);
    assert.equal(g.alarms.length, 2);
});
test("GRD-05: where it was before the watch began says nothing", () => {
    const { g, at } = guard();
    at(100);
    g.arm("bike", [0, 1], "dee");
    assert.deepEqual(g.watch("bike", kept([fx(50, 9_000), fx(60, 9_000), fx(100, 9_000)])), [], "all from before, or at the moment of arming");
    assert.deepEqual(g.watch("bike", kept([fx(160, 9_000)])), [], "one position is never enough");
});
test("GRD-06: a rough position is no reason for an alarm", () => {
    const { g } = guard();
    g.arm("bike", [0, 1], "dee");
    assert.deepEqual(g.watch("bike", kept([fx(60, 2_000, { acc_m: 300 }), fx(120, 2_000, { acc_m: 300 })])), [], "300 m of error is too poor to count");
    // 1 900 micro-degrees = 212 m; with 120 m of error it may be only 92 m away, inside the 100 m.
    assert.deepEqual(g.watch("bike", kept([fx(180, 1_900, { acc_m: 120 }), fx(240, 1_900, { acc_m: 120 })])), []);
    assert.deepEqual(g.watch("bike", kept([fx(300, 1_900), fx(360, 1_900)])).map((a) => a.t - T), [300], "with 10 m of error it is at least 202 m away");
});
test("GRD-07: a night watchman's bike may move from eight in the evening to four in the morning", () => {
    const { g } = guard({ hours: { from_min: 1_200, to_min: 240, offset_min: 0 } }), go = { speed_mms: 5_000, engine_on: true };
    assert.deepEqual(g.watch("bike", kept([fx(60, 0, go), fx(4 * 3_600, 0, go)])), [], "22:01 and 02:00 are inside the hours");
    assert.deepEqual(g.watch("bike", kept([fx(7 * 3_600 + 60, 0, go)])).map((a) => [a.alarm, a.level]), [["after_hours", "warning"]], "05:01 is not");
    assert.deepEqual(g.watch("bike", kept([fx(8 * 3_600, 0, go)])), [], "said once for the day");
    assert.deepEqual(g.watch("bike", kept([fx(31 * 3_600 + 60, 0, go)])).map((a) => a.alarm), ["after_hours"], "and again the next morning");
});
test("GRD-08: standing still outside its hours is not moving", () => {
    const { g } = guard({ hours: { from_min: 360, to_min: 1_260, offset_min: 0 } });
    assert.deepEqual(g.watch("bike", kept([fx(60, 0), fx(120, 0), fx(180, 0, { speed_mms: null })])), []);
    assert.deepEqual(g.watch("bike", kept([fx(240, 0, { speed_mms: 1 })])).map((a) => a.alarm), ["after_hours"]);
});
test("GRD-09: leaving the yard, coming back and leaving again are two breaches", () => {
    const { g } = guard({ zone: { shape: "polygon", points: [[-10_000, -10_000], [10_000, -10_000], [10_000, 10_000], [-10_000, 10_000]] } });
    const p = kept([fx(60, 0), fx(120, 0), fx(180, 20_000), fx(240, 20_000), fx(300, 0), fx(360, 0), fx(420, 20_000), fx(480, 20_000)]);
    assert.deepEqual(g.watch("bike", p).map((a) => [a.alarm, a.t - T]), [["zone_breach", 180], ["zone_breach", 420]]);
    assert.deepEqual(g.watch("bike", p), []);
});
test("GRD-10: what the hardware says comes with its own weight", () => {
    const { g } = guard(), signals = [{ alarm: "seal_broken", t: T + 10 }, { alarm: "door_opened", t: T + 20 }, { alarm: "shock", t: T + 30 }];
    assert.deepEqual(g.watch("bike", [], signals).map((a) => [a.alarm, a.level]), [["seal_broken", "urgent"], ["door_opened", "warning"], ["shock", "notice"]]);
    assert.deepEqual(g.watch("bike", [], signals), [], "the same signal sent again is the same signal");
    assert.deepEqual(g.watch("bike", [], [{ alarm: "shock", t: T + 31 }]).length, 1);
    assert.deepEqual(g.watch("ghost", [], signals), []);
});
test("GRD-11: positions that stop making sense three times in a row are told once an hour", () => {
    const { g } = guard(), s = { suspect: true };
    assert.deepEqual(g.watch("bike", kept([fx(10, 0, s), fx(20, 0, s), fx(30, 0), fx(40, 0, s), fx(50, 0, s)])), [], "never three in a row");
    assert.deepEqual(g.watch("bike", kept([fx(100, 0, s), fx(110, 0, s), fx(120, 0, s)])).map((a) => [a.alarm, a.t - T]), [["jamming", 120]]);
    assert.deepEqual(g.watch("bike", kept([fx(200, 0, s), fx(210, 0, s), fx(220, 0, s)])), [], "the same hour");
    assert.deepEqual(g.watch("bike", kept([fx(3_700, 0, s), fx(3_710, 0, s), fx(3_720, 0, s)])).length, 1, "the next hour");
});
test("GRD-12: a tracker that reports every ten minutes is silent after three missed reports", () => {
    const { g, at } = guard();
    at(1_799);
    assert.equal(g.silent("bike", T, 600), null);
    at(1_800);
    assert.deepEqual([g.silent("bike", T, 600).alarm, g.alarms[0].level], ["gone_silent", "warning"]);
    assert.equal(g.silent("ghost", T, 600), null);
    at(9_000);
    assert.equal(g.silent("bike", T, 600), null, "one silence is told once");
    assert.equal(g.silent("bike", T + 5_000, 600).alarm, "gone_silent", "it spoke and fell silent again");
});
test("GRD-13: it was me stays in the record under the name of who said it first", () => {
    const { g, at } = guard();
    g.arm("bike", [0, 1], "dee");
    const a = g.watch("bike", kept([fx(60, 3_000, on), fx(120, 3_000, on)]))[0];
    at(200);
    assert.ok(g.itWasMe(a.id, "johnny").ok);
    at(300);
    assert.ok(g.itWasMe(a.id, "omar").ok);
    assert.deepEqual(g.alarms[0].ended, { by: "johnny", t: T + 200 });
    assert.equal(g.itWasMe("nothing", "omar").why, "no_alarm");
});
test("GRD-14: how often a tracker reports, by plan and battery, and at the fastest pace once it is stolen", () => {
    const { g } = guard();
    assert.deepEqual(["free", "plus", "pro", "max"].map((p) => g.reportEvery("bike", p, true)), [60, 30, 10, 1]);
    assert.equal(g.reportEvery("bike", "pro", false), 300);
    assert.equal(g.reportEvery("bike", "free", true, 15), 240, "four times slower under 20 %");
    assert.equal(g.reportEvery("bike", "pro", true, 8), 900, "every fifteen minutes under 10 %");
    g.theft("bike", true, "omar");
    assert.deepEqual(["free", "max"].map((p) => g.reportEvery("bike", p, false, 8)), [1, 1]);
});
test("GRD-15: two recovery links for two helpers, each ending by itself or when stopped", () => {
    const { g, at } = guard();
    g.theft("bike", true, "omar");
    assert.equal(g.link("bike", 2, "Police", "omar", "abc").why, "secret_short");
    assert.equal(g.link("bike", 2, " ", "omar", SECRET).why, "who_missing");
    assert.equal(g.link("bike", 2, "Police", "dee", SECRET).why, "not_allowed");
    assert.equal(g.link("bike", 0, "Police", "omar", SECRET).why, "hours");
    const a = g.link("bike", 2, "Police, report 118", "omar", SECRET).id;
    g.link("bike", 4, "Recovery partner", "johnny", OTHER);
    g.openLink(SECRET);
    g.openLink(SECRET);
    assert.deepEqual(g.links.map((l) => [l.to, l.opened]), [["Police, report 118", 2], ["Recovery partner", 0]]);
    assert.equal(g.stopLink(a, "dee").why, "not_allowed");
    g.stopLink(a, "omar");
    assert.equal(g.openLink(SECRET), null);
    at(4 * 3_600 - 1);
    assert.deepEqual(g.openLink(OTHER), { unit: "bike", ends: T + 4 * 3_600 });
    at(4 * 3_600);
    assert.equal(g.openLink(OTHER), null);
});
test("GRD-16: theft mode keeps the time it began and takes every link with it when it ends", () => {
    const { g, at } = guard();
    g.theft("bike", true, "omar");
    at(500);
    g.theft("bike", true, "johnny");
    assert.deepEqual(g.item("bike").theft, { t: T, by: "omar" });
    g.link("bike", 2, "Police", "omar", SECRET);
    g.link("bike", 2, "Recovery partner", "omar", OTHER);
    g.theft("bike", false, "johnny");
    assert.deepEqual([g.openLink(SECRET), g.openLink(OTHER), g.item("bike").theft], [null, null, null]);
    assert.equal(g.theft("ghost", true, "omar").why, "not_protected");
    assert.equal(g.link("bike", 2, "Police", "omar", SECRET).why, "not_in_theft_mode");
});
test("GRD-17: a safe stop is for vehicles and machines with a certified fitting only", () => {
    const { g } = guard();
    g.protect({ unit: "digger", kind: "equipment", by: "omar", certified_stop: true });
    g.protect({ unit: "van", kind: "vehicle", by: "omar" });
    g.protect({ unit: "drone", kind: "drone", by: "omar", certified_stop: true });
    assert.ok(g.askStop("digger", "omar", true, "Taken from the site", still(0)).ok);
    assert.deepEqual(g.askStop("van", "omar", true, "Stolen", still(0)).problems, ["not_certified"]);
    assert.deepEqual(g.askStop("drone", "omar", true, "Stolen", still(0)).problems, ["never_for_this_kind"], "nothing in the air is ever stopped");
    assert.equal(g.askStop("ghost", "omar", true, "Stolen", still(0)).why, "not_protected");
});
test("GRD-18: a stop is confirmed or failed only by the fitting's own answer", () => {
    const { g } = guard(), s = g.askStop("bike", "omar", true, "Stolen", still(0)).id;
    assert.equal(g.askStop("bike", "omar", true, "Stolen", still(0)).why, "already_asked");
    g.agreeStop(s, "johnny", true, still(0));
    assert.equal(g.askStop("bike", "omar", true, "Stolen", still(0)).why, "already_asked", "one is on its way");
    assert.ok(g.stopAnswer(s, false).ok);
    assert.equal(g.stops[0].state, "failed");
    assert.equal(g.stopAnswer(s, true).why, "not_sent", "an answer counts once");
    assert.ok(g.askStop("bike", "omar", true, "Stolen", still(0)).ok, "after a failure it may be asked again");
});
test("GRD-19: the second person is checked like the first, and every step keeps its name", () => {
    const { g, at } = guard();
    assert.equal(g.askStop("bike", "omar", true, "Stolen", still(5)).why, "speed_unknown", "a speed from the future is no speed");
    const s = g.askStop("bike", "omar", true, "Stolen", still(0)).id;
    assert.equal(g.agreeStop(s, "lee", true, still(0)).why, "not_allowed");
    assert.equal(g.agreeStop(s, "dee", true, still(0)).why, "not_allowed");
    assert.equal(g.agreeStop(s, "johnny", false, still(0)).why, "pin");
    at(20);
    assert.ok(g.agreeStop(s, "johnny", true, still(15)).ok);
    at(25);
    g.stopAnswer(s, true);
    assert.deepEqual(g.stops[0].log.map((l) => [l.state, l.by, l.t - T]), [["asked", "omar", 0], ["sent", "johnny", 20], ["confirmed", "fitting", 25]]);
    assert.equal(g.agreeStop(s, "johnny", true, still(25)).why, "not_asked");
});
test("GRD-20: one night across the fleet: a bike gone, a van out of its yard, a trailer knocked", () => {
    const { g } = guard(), heard = [];
    g.onAlarm = (a) => heard.push(a);
    g.protect({ unit: "van", kind: "vehicle", by: "omar", zone: { shape: "circle", lat: 0, lon: 1, radius_m: 500 } });
    g.protect({ unit: "trailer", kind: "equipment", by: "omar" });
    g.arm("bike", [0, 1], "dee");
    g.watch("bike", kept([fx(60, 3_000, on), fx(120, 6_000, on)]));
    // 500 m is 4 492 micro-degrees: 2 000 is inside, 9 000 is out.
    g.watch("van", kept([fx(200, 2_000), fx(260, 2_000), fx(320, 9_000), fx(380, 9_000)]));
    g.watch("trailer", [], [{ alarm: "shock", t: T + 400 }]);
    assert.deepEqual(heard.map((a) => [a.unit, a.alarm, a.level, a.t - T]), [["bike", "moved_without_owner", "urgent", 60], ["van", "zone_breach", "warning", 320], ["trailer", "shock", "notice", 400]]);
    assert.deepEqual(g.alarms.filter((a) => !a.ended).length, 3);
});
