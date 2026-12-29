import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fnHelps, fnPeriod, fnPeriods, fnPlaces, fnQueue, LiveFinder } from "../src/finder.js";
import { LiveGuard } from "../src/guardlive.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/finder.v1.json", import.meta.url), "utf8"));
test("the finder's rules agree with the Python reference", () => {
    for (const c of V.period)
        assert.equal(fnPeriod(c.t, c.apart), c.out);
    for (const c of V.periods)
        assert.deepEqual(fnPeriods(c.since, c.now), c.out);
    for (const c of V.helps)
        assert.equal(fnHelps(c.in), c.out);
    for (const c of V.queue)
        assert.deepEqual(fnQueue(c.in, c.now), c.out);
    for (const c of V.places)
        assert.deepEqual(fnPlaces(c.in, c.now), c.out);
});
const T = 1_800_000_000;
const world = () => {
    const w = { now: T, seen: [], lent: false };
    const G = new LiveGuard([{ id: "grace", role: "owner" }, { id: "eric", role: "manager" }, { id: "paul", role: "driver" }], () => w.now);
    G.protect({ unit: "Drill 12", kind: "thing", by: "grace" });
    G.protect({ unit: "Van 7", kind: "vehicle", by: "grace" });
    return { w, G, F: new LiveFinder(G, () => w.seen, () => w.lent) };
};
test("only a lost thing is looked for, only by the owner or a manager, and every look is written down", () => {
    const { w, F } = world();
    assert.equal(F.lost("Drill 12", "grace").why, "no_tag");
    assert.equal(F.pair("Drill 12", "TAG 7", "paul").why, "not_allowed");
    assert.ok(F.pair("Drill 12", "TAG 7", "eric").ok);
    assert.equal(F.pair("Van 7", "TAG 7", "eric").why, "tag");
    w.seen = [{ t: T - 100, lat: 1, lon: 1, acc_m: 9 }, { t: T + 50, lat: 1, lon: 1, acc_m: 9 }];
    assert.equal(F.look("Drill 12", "grace"), null);
    assert.ok(F.lost("Drill 12", "grace").ok);
    w.now = T + 60;
    assert.equal(F.look("Drill 12", "paul"), null);
    const p = F.look("Drill 12", "eric");
    assert.deepEqual([p.length, p[0].times, p[0].since], [1, 1, T + 50], "nothing from before it was marked as lost");
    assert.deepEqual(F.looks.map((l) => l.ok), [false, false, true]);
    assert.equal(F.pair("Drill 12", "TAG 9", "eric").why, "lost_now");
    assert.ok(F.back("Drill 12", "eric").ok);
    assert.equal(F.look("Drill 12", "grace"), null);
    assert.equal(F.back("Drill 12", "eric").why, "not_lost");
});
test("a thing lent out on time is never searched for", () => {
    const { w, F } = world();
    F.pair("Van 7", "TAG 8", "grace");
    w.lent = true;
    assert.equal(F.lost("Van 7", "grace").why, "lent_now");
    w.lent = false;
    assert.ok(F.lost("Van 7", "grace").ok);
});
