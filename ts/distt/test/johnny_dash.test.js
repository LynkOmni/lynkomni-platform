/** Johnny's dashcam tasks MOT-21 and MOT-22 (LynkMotion Land alone; build section 7B). Invented figures of an invented fleet; every
 *  expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMotion } from "../src/motionlive.js";
import { LiveCoach } from "../src/coachlive.js";
import { LiveDash } from "../src/dashlive.js";
import { mp4 } from "./dashfile.js";
const H = 3_600, D = 86_400, T = Date.UTC(2026, 10, 9) / 1000;
function fleet(n, doors = {}) {
    let t = T;
    const people = [{ id: "olga", role: "owner" }, { id: "max", role: "manager" }, ...Array.from({ length: n }, (_, i) => ({ id: `d${i}`, role: "driver" }))];
    const m = new LiveMotion(people, () => t), c = new LiveCoach(m), d = new LiveDash(m, c, doors), units = Array.from({ length: n }, (_, i) => m.addUnit({ name: `Van ${i + 1}`, kind: "vehicle", by: "olga" }).id);
    let k = 0;
    const trip = (i, day, from, to, purpose) => { m.trips.push({ id: `x${++k}`, unit: units[i], driver: `d${i}`, purpose, claimed: null, differs_m: 0, start: T + day * D + from * H, end: T + day * D + to * H, distance_m: 90_000, duration_s: (to - from) * H, stopped_s: 0, stops: 0, idle_s: 0, gaps: 0, top_mms: 0, open: false }); };
    return { m, c, d, units, trip, set: (day, h) => { t = T + day * D + h * H; }, now: () => t };
}
test("MOT-21: forty vans for five days: every clip once, nothing private, the driver first, all gone after thirty days", () => {
    const { c, d, units, trip, set, now } = fleet(40);
    for (const u of units)
        d.addCamera(u, "road", "olga");
    units.slice(0, 10).forEach((u, i) => { d.addCamera(u, "cab", "olga"); if (i < 4)
        d.sayYes(`d${i}`, true, `d${i}`); });
    for (let day = 0; day < 5; day++) {
        units.forEach((_, i) => { trip(i, day, 8, 12, "business"); trip(i, day, 18, 19, "private"); });
        set(day, 20);
        units.forEach((u) => { const at = T + day * D; for (const h of [9, 9, 11])
            c.felt({ unit: u, kind: "hard_brake", t: at + h * H, source: h === 9 ? "tracker" : "phone" }); c.felt({ unit: u, kind: "hard_start", t: at + 10 * H, source: "tracker" }); c.felt({ unit: u, kind: "hard_turn", t: at + 18.5 * H, source: "tracker" }); });
        // two brakes a day: 40 x 2 on the road and 4 x 2 inside, where the driver said yes: 88 a day
        assert.equal(d.fromEvents(), 88);
        assert.equal(d.fromEvents(), 0, "read again, nothing doubles");
        for (const u of units)
            for (const k of d.due(u, "wifi")) {
                d.sent(k.id, "wifi");
                assert.ok(d.came(k.id, mp4(20_000)).ok);
            }
    }
    assert.equal(d.clips.length, 440, "5 x 88");
    assert.ok(d.clips.every((k) => k.state === "confirmed" && (k.from - T) % D >= 8 * H && (k.to - T) % D <= 12 * H), "never from a private trip");
    assert.equal(d.clips.filter((k) => k.side === "cab").length, 40, "4 drivers x 2 x 5");
    const last = d.clips.filter((k) => k.t === now());
    assert.ok(last.every((k) => d.may(k.id, "max") === "driver_first"));
    assert.equal(d.clips.filter((k) => d.may(k.id, "max") === "yes").length, 176, "after three days: Monday's and Tuesday's, 2 x 88");
    assert.ok(d.clips.every((k) => d.may(k.id, k.driver === "d0" ? "d1" : "d0") === "no"), "never another driver");
    assert.ok(d.hold(d.clips[0].id, "max", "Claim 7").ok === true);
    set(33, 19.9);
    assert.equal(d.tick(), 263, "days 0 to 2 are thirty days old: 3 x 88, less the one held");
    set(34, 20);
    assert.equal(d.tick(), 176);
    assert.equal(d.clips.filter((k) => k.gone === null).length, 1);
});
test("MOT-22: another car's driver says our van ran the light: the driver's own clip, a second yes, and proof it was not changed", () => {
    const { d, units, trip, set } = fleet(2, { blur: () => true, code: () => "R4T9WB" });
    const u = units[0];
    d.addCamera(u, "road", "olga");
    trip(0, 0, 8, 12, "business");
    set(1, 9);
    // Tuesday 09:00; it happened on Monday at 10:15. The camera still holds it: 22.75 hours of 48
    assert.equal(d.askOwn(u, T + 10.25 * H, "d1").why, "not_yours");
    const id = d.askOwn(u, T + 10.25 * H, "d0").id, k = d.clip(id);
    assert.deepEqual([k.from - T, k.to - T], [36_840, 36_960], "10:14 to 10:16");
    d.sent(id, "mobile");
    assert.equal(d.mobileUsed(u), 30_000_000, "120 s x 250 000, until the file is here");
    d.lost(id);
    assert.equal(k.state, "queued", "the network went");
    d.sent(id, "wifi");
    const file = mp4(119_000);
    assert.ok(d.came(id, file).ok);
    assert.equal(d.mobileUsed(u), 0);
    d.look(id, "d0");
    const s = d.askShare([id], "insurer", "Claim 2026-31", false, "max").id;
    assert.equal(d.open(s, "R4T9WB"), null, "not before the second yes");
    assert.equal(d.approveShare(s, "max").why, "someone_else");
    const r = d.approveShare(s, "olga");
    assert.ok(r.ok);
    const got = d.open(s, r.code);
    assert.deepEqual(got.clips.map((c) => [c.from - T, c.sha, c.blurred]), [[36_840, k.sha, true]]);
    assert.ok(d.stopShare(s, "max").ok);
    assert.equal(d.open(s, r.code), null);
    set(60, 9);
    assert.equal(d.tick(), 0, "held for the claim");
    assert.equal(d.letGo(id, "max").why, "someone_else");
    assert.ok(d.letGo(id, "olga").ok);
    assert.equal(d.tick(), 1);
    assert.deepEqual(d.looks.map((l) => `${l.who} ${l.what}`), ["d0 looked", "olga shared", "insurer opened", "olga let_go", "lynkmotion deleted"]);
});
