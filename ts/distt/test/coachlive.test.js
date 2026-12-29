/** LynkMotion's driver coaching and driving hours (section 7B; catalog/motion.v1.json coaching and hours). Every expected figure is
 *  worked by hand beside it. 9 November 2026 is a Monday. H is 3 600 s. The sample rule is invented for the test, no country's law. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMotion } from "../src/motionlive.js";
import { LiveCoach } from "../src/coachlive.js";
const H = 3_600, D = 86_400, T = Date.UTC(2026, 10, 9) / 1000, W = 7 * D;
const PEOPLE = [{ id: "olga", role: "owner" }, { id: "max", role: "manager" }, ...["ann", "bo", "cy", "di", "ed"].map((id) => ({ id, role: "driver" }))];
const RULE = { drive_day_s: 9 * H, drive_unbroken_s: 4 * H, break_s: H / 2, rest_s: 11 * H, drive_week_s: 40 * H };
function world(country = () => null) {
    let t = T;
    const m = new LiveMotion(PEOPLE, () => t), c = new LiveCoach(m, 25_000, country), u = m.addUnit({ name: "Van", kind: "vehicle", by: "olga" }).id;
    let n = 0;
    const trip = (driver, from, to, km, purpose = "business") => { m.trips.push({ id: `x${++n}`, unit: u, driver, purpose, claimed: null, differs_m: 0, start: T + from * H, end: T + to * H, distance_m: km * 1000, duration_s: (to - from) * H, stopped_s: 0, stops: 0, idle_s: 0, gaps: 0, top_mms: 0, open: false }); };
    return { m, c, u, trip, at: (h) => { t = T + h * H; } };
}
test("a week is worked from business trips only, and says nothing below 50 km", () => {
    const { c, u, trip, at } = world();
    trip("ann", 8, 10, 200);
    trip("ann", 12, 13, 30, "private");
    trip("bo", 14, 15, 49);
    at(20);
    const felt = (kind, h, source = "tracker") => c.felt({ unit: u, kind, t: T + h * H, source });
    felt("hard_brake", 9);
    assert.equal(felt("hard_brake", 9, "phone").id, c.seen[0].id, "the tracker and the phone felt the same thing");
    felt("hard_turn", 9.5);
    assert.equal(felt("hard_brake", 12.5).why, "not_on_business");
    assert.equal(felt("hard_brake", 11).why, "not_on_business");
    // 3 + 2 = 5 points on 200 km is 2.5 for 100 km, rounded half up to 3: 97
    const w = c.week("ann", T, "ann");
    assert.ok(w && w !== "driver_first");
    assert.deepEqual([w.metres, w.score, w.counts.hard_brake, w.counts.hard_turn], [200_000, 97, 1, 1]);
    const b = c.week("bo", T, "bo");
    assert.ok(b && b !== "driver_first");
    assert.equal(b.score, null);
});
test("faster than the organisation's own limit counts after two readings in a row, once for each stretch", () => {
    const { c, u, trip, at } = world();
    trip("ann", 8, 10, 100);
    at(20);
    const k = (min, speed_mms, state = "ok") => ({ device: "d", seq: min, t: T + 8 * H + min * 60, lat: 0, lon: 0, acc_m: 5, speed_mms, state });
    const list = [k(1, 26_000), k(2, 20_000), k(3, 26_000), k(4, 27_000), k(5, 28_000), k(6, 10_000), k(7, 30_000), k(8, 30_000)];
    assert.equal(c.readSpeed(u, list), 2, "minutes 3 to 5, and 7 to 8");
    assert.equal(c.readSpeed(u, list), 0, "read again, nothing doubles");
    const w = c.week("ann", T, "ann");
    assert.ok(w && w !== "driver_first");
    assert.equal(w.score, 92, "2 x 4 = 8 on 100 km");
});
test("the driver looks first; a manager only after that or three days after the week", () => {
    const { c, trip, at } = world();
    trip("ann", 8, 10, 100);
    trip("bo", 8, 10, 100);
    at(20);
    assert.equal(c.week("ann", T, "max"), "driver_first");
    assert.equal(c.week("ann", T, "bo"), null, "never another driver");
    c.week("ann", T, "ann");
    assert.equal(c.week("ann", T, "max"), "driver_first", "a look before the week is over does not open it");
    at(7 * 24 + 1);
    assert.equal(c.week("ann", T, "max"), "driver_first");
    c.week("ann", T, "ann");
    assert.notEqual(c.week("ann", T, "max"), "driver_first");
    assert.equal(c.week("bo", T, "max"), "driver_first");
    assert.equal(c.events("bo", T, "max"), null);
    at(10 * 24);
    assert.notEqual(c.week("bo", T, "max"), "driver_first", "7 + 3 days");
});
test("the driver says why, somebody else answers, and what is accepted no longer counts", () => {
    const { c, u, trip, at } = world();
    trip("ann", 8, 10, 100);
    at(20);
    const id = c.felt({ unit: u, kind: "hard_brake", t: T + 9 * H, source: "phone" }).id;
    assert.equal(c.answer(id, "max", true).why, "nothing_said");
    assert.equal(c.say(id, "bo", "x").why, "not_yours");
    assert.equal(c.say(id, "ann", " ").why, "reason_missing");
    c.say(id, "ann", "A child ran out");
    assert.equal(c.answer(id, "ann", true).why, "not_allowed");
    assert.equal(c.answer(id, "max", false).why, "reason_missing");
    assert.ok(c.answer(id, "max", true).ok);
    const w = c.week("ann", T, "ann");
    assert.ok(w && w !== "driver_first");
    assert.deepEqual([w.score, w.left_out], [100, 1]);
    assert.equal(c.say(id, "ann", "more").why, "answered");
});
test("a tip is agreed by the driver, and the week before stands beside the week now; the team needs five", () => {
    const { c, u, trip, at } = world();
    trip("ann", 8, 10, 100);
    trip("ann", 14 * 24 + 8, 14 * 24 + 10, 100);
    at(20);
    for (const m of [1, 2])
        c.felt({ unit: u, kind: "hard_brake", t: T + 9 * H + m, source: "phone" });
    at(7 * 24 + 9);
    const id = c.tip("ann", "keep_distance", "max").id;
    assert.equal(c.since(id, "ann"), null, "not agreed yet");
    assert.equal(c.agreeTip(id, "max").why, "not_yours");
    c.agreeTip(id, "ann");
    assert.equal(c.tip("ann", "keep_distance", "max").why, "already_given");
    at(21 * 24 + 1);
    assert.deepEqual(c.since(id, "ann"), { before: 94, now: 100 }, "2 x 3 = 6 on 100 km, then nothing");
    for (const d of ["bo", "cy", "di"])
        trip(d, 8, 10, 100);
    assert.equal(c.team(T, "max"), null, "four");
    trip("ed", 8, 10, 100);
    assert.equal(c.team(T, "ann"), null);
    assert.deepEqual(c.team(T, "max"), { drivers: 5, score: 99 }, "(94 + 4 x 100) / 5 = 98.8");
});
test("no rule, no hours; the organisation's own rule counts once someone else approves it, and a confirmed country rule only makes it stricter", () => {
    let law = null;
    const { c, at } = world(() => law);
    at(1);
    assert.equal(c.hoursNow("ann", "ann"), null, "a legal limit is never invented");
    assert.equal(c.setRule(RULE, " ", "olga").why, "source_missing");
    assert.equal(c.setRule({ ...RULE, drive_unbroken_s: 10 * H }, "Own", "olga").why, "limits");
    assert.equal(c.setRule(RULE, "Own", "ann").why, "not_allowed");
    const id = c.setRule(RULE, "Our safety policy", "olga").id;
    assert.equal(c.limits(), null);
    assert.equal(c.approveRule(id, "olga").why, "someone_else");
    assert.ok(c.approveRule(id, "max").ok);
    assert.deepEqual(c.limits(), RULE);
    law = { drive_day_s: 8 * H, drive_unbroken_s: 5 * H, break_s: H };
    assert.deepEqual(c.limits(), { ...RULE, drive_day_s: 8 * H, break_s: H });
});
test("driving, breaks and rests: what is left, and what comes first", () => {
    const { c, trip, at } = world();
    c.approveRule(c.setRule(RULE, "Own", "olga").id, "max");
    trip("ann", 6, 9, 200);
    trip("ann", 9.25, 9.75, 20);
    at(10);
    // 3 h, a quarter of an hour that is no break, half an hour: 3.5 h unbroken, half an hour left
    let n = c.hoursNow("ann", "ann");
    assert.deepEqual([n.drive_unbroken_s, n.drive_day_s, n.left_s, n.first, n.state], [3.5 * H, 3.5 * H, H / 2, "drive_unbroken_s", "soon"]);
    at(10.25);
    n = c.hoursNow("ann", "max");
    assert.deepEqual([n.drive_unbroken_s, n.drive_day_s, n.state], [0, 3.5 * H, "ok"], "half an hour free is a break");
    assert.equal(c.hoursNow("ann", "bo"), null);
    // loading for 20 minutes in the break leaves only 10 minutes free
    assert.ok(c.addWork("ann", T + 9.75 * H, T + 9.75 * H + 1200, "Loading", "ann").ok);
    assert.equal(c.hoursNow("ann", "ann").drive_unbroken_s, 3.5 * H);
    assert.equal(c.addWork("ann", T + 9.8 * H, T + 10 * H, "x", "ann").why, "time");
    assert.equal(c.addWork("ann", T, T + H, "x", "max").why, "not_yours");
    at(20.75);
    assert.equal(c.hoursNow("ann", "ann").drive_day_s, 3.5 * H, "from 10 h 05 to 20 h 45 is not yet 11 h");
    at(21.1);
    assert.equal(c.hoursNow("ann", "ann").drive_day_s, 0);
});
test("going over is a fact with how long, on a trip under way too", () => {
    const { c, trip, at } = world();
    c.approveRule(c.setRule(RULE, "Own", "olga").id, "max");
    at(5);
    const n = c.hoursNow("ann", "ann", T);
    assert.deepEqual([n.left_s, n.state], [-H, "over"], "5 h without a break against 4 h");
    trip("ann", 0, 5, 300);
    trip("ann", 6, 10.5, 300);
    at(12);
    // unbroken: passed at 4 h by 1 h, then at 10 h by half an hour; day: 5 + 4.5 = 9.5 h, passed at 10 h by half an hour
    assert.deepEqual(c.overs("ann", T, T + D, "ann").map((o) => [o.limit, (o.t - T) / H, o.by_s / H]), [["drive_unbroken_s", 4, 1], ["drive_day_s", 10, 0.5], ["drive_unbroken_s", 10, 0.5]]);
    // on again from 10 h 45, no break: both lines grow by a quarter of an hour, and no new one opens
    trip("ann", 10.75, 11, 10);
    assert.deepEqual(c.overs("ann", T, T + D, "ann").map((o) => o.by_s / H), [1, 0.75, 0.75]);
    assert.equal(c.overs("ann", T, T + D, "bo"), null);
});
test("the week counts the last seven days, to the second", () => {
    const { c, trip, at } = world();
    c.approveRule(c.setRule(RULE, "Own", "olga").id, "max");
    for (let d = 0; d < 6; d++) {
        trip("ann", d * 24, d * 24 + 3.5, 200);
        trip("ann", d * 24 + 4, d * 24 + 7, 200);
    }
    at(5 * 24 + 8);
    const n = c.hoursNow("ann", "ann");
    assert.deepEqual([n.drive_week_s, n.left_s, n.first], [39 * H, H, "drive_week_s"], "6 x 6.5 h = 39 h");
    at(7 * 24 + 1);
    assert.equal(c.hoursNow("ann", "ann").drive_week_s, 38 * H, "the first hour is more than seven days ago");
});
test("a confirmed day never changes; a correction is a new line with its reason", () => {
    const { c, trip, at } = world();
    trip("ann", 6, 9, 200);
    at(20);
    assert.equal(c.confirmDay("ann", "2026-11-09", "ann").why, "day_not_over");
    at(25);
    assert.equal(c.confirmDay("ann", "2026-11-09", "max").why, "not_yours");
    assert.equal(c.confirmDay("ann", "2026-02-30", "ann").why, "time");
    assert.ok(c.confirmDay("ann", "2026-11-09", "ann").ok);
    assert.equal(c.confirmDay("ann", "2026-11-09", "ann").why, "already_confirmed");
    c.addWork("ann", T + 10 * H, T + 11 * H, "Loading", "ann");
    assert.equal(c.confirmDay("ann", "2026-11-09", "ann").why, "reason_missing");
    assert.ok(c.confirmDay("ann", "2026-11-09", "ann", "Loading was missing").ok);
    assert.deepEqual(c.days.map((d) => [d.drive_s / H, d.other_s / H, d.corrects]), [[3, 0, null], [3, 1, c.days[0].id]]);
});
