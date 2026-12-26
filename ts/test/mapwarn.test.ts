// MAP 60: warnings while travelling. Every expected figure is worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveWarnings } from "../src/mapwarn.js";

const T = 1_798_000_000, LEGS = [{ road: "a", m: 400 }, { road: "b", m: 300 }, { road: "c", m: 900 }, { road: "d", m: 100 }];
test("too fast: more than a twentieth above the limit for five seconds, once a minute, never without a limit", () => {
  const W = new LiveWarnings(), v = 14_600;       // 50 km/h is 13,889 mm/s; with the twentieth 14,583
  assert.equal(W.fast(50, 14_583, T), false); assert.equal(W.fast(50, 14_583, T + 60), false, "on the margin is not over it"); assert.equal(W.fast(50, v, T + 100), false); assert.equal(W.fast(50, v, T + 104), false); assert.equal(W.fast(50, v, T + 105), true); assert.equal(W.fast(50, v, T + 164), false); assert.equal(W.fast(50, v, T + 165), true);
  assert.equal(W.fast(50, 10_000, T + 230), false); assert.equal(W.fast(50, v, T + 231), false, "counted from the start again"); assert.equal(W.fast(null, 60_000, T + 300), false);
});
test("a danger is said once, in good time for the speed, with its age", () => {
  assert.deepEqual([0, 10_000, 20_000, 50_000].map((x) => LiveWarnings.ahead(x)), [200, 300, 600, 1_000]); const W = new LiveWarnings(), news = [{ road: "b", kind: "pothole", t: T - 600 }, { road: "c", kind: "accident", t: T - 60 }, { road: "a", kind: "mud", t: T }, { road: "d", kind: "jam", t: T + 5 }] as const;
  assert.deepEqual(W.dangers(LEGS, 50, 10_000, news, T), [], "b begins 350 m ahead, 300 m is seen"); assert.deepEqual(W.dangers(LEGS, 150, 10_000, news, T), [{ what: "pothole", m: 250, age_s: 600 }], "the road one is on is no longer ahead");
  assert.deepEqual(W.dangers(LEGS, 200, 20_000, news, T), [{ what: "accident", m: 500, age_s: 60 }]); assert.deepEqual(W.dangers(LEGS, 1_400, 50_000, news, T), [], "news from the future is not news");
});
test("a speed camera only where the law was confirmed", () => {
  const at = (country: string) => ({ country, roads: ["b"] }); assert.deepEqual(new LiveWarnings().dangers(LEGS, 300, 10_000, [], T, at("KE")), []); assert.deepEqual(new LiveWarnings(["XX"]).dangers(LEGS, 300, 10_000, [], T, at("KE")), []);
  const W = new LiveWarnings(["KE"]); assert.deepEqual(W.dangers(LEGS, 300, 10_000, [], T, at("KE")), [{ what: "camera", m: 100, age_s: null }]); assert.deepEqual(W.dangers(LEGS, 350, 10_000, [], T, at("KE")), []);
});
