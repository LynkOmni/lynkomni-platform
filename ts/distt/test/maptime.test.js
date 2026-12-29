// MAP 45, 46 and 58: how long a way really takes, the best time to leave, and usual waits. Every expected figure is worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveTimes, mtDay, mtWay } from "../src/maptime.js";
const W = mtWay([-1_284_300, 36_821_500], [-1_300_000, 36_780_000], "car");
const fill = (T, min, took, day = "work") => { for (const [i, s] of took.entries())
    assert.ok(T.finished({ way: W, min: min + i, day, took_s: s, planned_s: 1_200 })); };
test("the same way for people who start and end near the same places, and another way for another vehicle", () => {
    assert.equal(mtWay([-1_284_900, 36_821_000], [-1_300_400, 36_779_500], "car"), W);
    assert.notEqual(mtWay([-1_284_300, 36_821_500], [-1_300_000, 36_780_000], "walk"), W);
    assert.equal(mtDay({ holiday: false, weekday: 5, weekend: [5, 6] }), "weekend");
    assert.equal(mtDay({ holiday: true, weekday: 5, weekend: [5, 6] }), "holiday");
    assert.equal(mtDay({ market: true, holiday: true, weekday: 1, weekend: [6, 7] }), "market");
    assert.equal(mtDay({ holiday: false, weekday: 1, weekend: [6, 7] }), "work");
});
test("the best time to leave: 40 minutes at eight, 24 at ten; nothing from four trips, and market days on their own", () => {
    const T = new LiveTimes();
    fill(T, 480, [2_400, 2_280, 2_520, 2_400]);
    assert.equal(T.usual(W, "work", 480), null, "four trips say nothing");
    fill(T, 485, [2_400]);
    assert.deepEqual(T.usual(W, "work", 480), { bp: 20_000, trips: 5 }, "2,400 s of 1,200 planned is twice as long");
    fill(T, 600, [1_440, 1_440, 1_380, 1_500, 1_440]);
    // now is 08:10; 08:30 and 09:00 still know the slow trips; from 09:30 on only the quick ones are within an hour: 80 minutes ahead
    assert.deepEqual(T.best(W, "work", 490, 1_200), { now: { s: 2_400, trips: 5 }, best: { in_min: 80, s: 1_440, trips: 5 } });
    assert.deepEqual(T.best(W, "work", 600, 1_200), { now: { s: 1_440, trips: 5 }, best: null }, "now is as good");
    assert.deepEqual(T.best(W, "market", 490, 1_200), { now: null, best: null });
    fill(T, 490, [3_600, 3_600, 3_600, 3_600, 3_600], "market");
    assert.equal(T.best(W, "market", 490, 1_200).now.s, 3_600);
    assert.equal(T.usual(W, "work", 480).bp, 20_000, "market days never change the others");
});
test("a gain under five minutes is not worth waiting for; a lunch stop teaches nothing; before midnight stays today", () => {
    const T = new LiveTimes();
    fill(T, 480, [1_500, 1_500, 1_500, 1_500, 1_500]);
    fill(T, 660, [1_260, 1_260, 1_260, 1_260, 1_260]);
    assert.equal(T.best(W, "work", 480, 1_200).best, null, "four minutes saved");
    assert.equal(T.finished({ way: W, min: 1, day: "work", took_s: 7_000, planned_s: 1_200 }), false, "5.8 times as long");
    assert.equal(T.finished({ way: W, min: 1, day: "work", took_s: 300, planned_s: 1_200 }), false);
    assert.equal(T.finished({ way: W, min: 1, day: "work", took_s: 0, planned_s: 1_200 }), false);
    const N = new LiveTimes();
    fill(N, 10, [600, 600, 600, 600, 600]);
    assert.equal(N.best(W, "work", 1_400, 1_200).best, null, "half past midnight is another day");
    assert.equal(N.count(W, "work"), 5);
    N.forget();
    assert.equal(N.count(W, "work"), 0);
});
test("a usual wait only from five different vehicles in the last day, each counted once", () => {
    const T = new LiveTimes(), now = 1_800_000_000;
    for (const [i, s] of [1_800, 2_400, 3_000, 5_400].entries())
        T.waited({ place: "RW>UG", vehicle: `v${i}`, t: now - 600 * i, s });
    T.waited({ place: "RW>UG", vehicle: "v0", t: now - 60, s: 2_100 });
    assert.equal(T.wait("RW>UG", now), null, "still four vehicles");
    T.waited({ place: "RW>UG", vehicle: "v9", t: now - 90_000, s: 100 });
    assert.equal(T.wait("RW>UG", now), null, "yesterday's is too old");
    T.waited({ place: "RW>UG", vehicle: "v4", t: now - 5, s: 3_600 });
    assert.deepEqual(T.wait("RW>UG", now), { s: 3_000, vehicles: 5 }, "2,400 3,000 1,800→2,100 5,400 3,600: the middle is 3,000");
    assert.equal(T.wait("UG>RW", now), null);
    assert.equal(T.waited({ place: "x", vehicle: "y", t: now, s: -1 }), false);
});
