// MAP 45: local life on the way. Every expected figure is worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBusy } from "../src/maplocal.js";
import type { MjClock } from "../src/maplocal.js";
import type { LocPlace } from "../src/location.js";

const S: LocPlace = [-1_284_300, 36_821_500], c = (date: string, weekday: number, min: number): MjClock => ({ date, weekday, min });
const school = (B: LiveBusy, x: object = {}) => B.tell({ kind: "school", at: S, name: "Kilimani School", weekdays: [1, 2, 3, 4, 5], from: 420, to: 480, by: "ama", ...x });

test("one tells, another confirms; the place's own business needs nobody", () => {
  const B = new LiveBusy(), at = () => B.met([S, [S[0], S[1] + 9_000]], 600, () => c("2026-12-28", 1, 430)).length; assert.deepEqual(school(B), { ok: true, id: "b1", sure: false }); assert.equal(at(), 0, "not confirmed, so it does not count");
  assert.deepEqual(B.confirm("b1", "ama"), { ok: false, why: "own" }); assert.deepEqual(B.confirm("b1", "kofi"), { ok: true }); assert.equal(at(), 1); assert.deepEqual(school(B), { ok: false, why: "twice" }); assert.deepEqual(school(B, { from: 900, to: 930, owns: true }), { ok: true, id: "b2", sure: true }); assert.equal(B.drop("b1"), true); assert.equal(at(), 0);
});
test("each kind on its own days, by the clock of the place", () => {
  const B = new LiveBusy(); for (const x of [{ kind: "school", weekdays: [1, 5], from: 420, to: 480 }, { kind: "prayer", weekdays: [5], from: 750, to: 840 }, { kind: "match", date: "2027-01-10", from: 960, to: 1_110 }, { kind: "payday", month_day: 31 }] as const) assert.equal(B.tell({ at: S, name: "x", by: "o", owns: true, ...x }).ok, true);
  const [s, p, m, d] = B.list as [never, never, never, never]; assert.deepEqual([419, 420, 479, 480].map((n) => LiveBusy.on(s, c("2026-12-28", 1, n))), [false, true, true, false]); assert.equal(LiveBusy.on(s, c("2026-12-29", 2, 430)), false); assert.equal(LiveBusy.on(p, c("2027-01-01", 5, 760)), true);
  assert.equal(LiveBusy.on(m, c("2027-01-10", 7, 1_000)), true); assert.equal(LiveBusy.on(m, c("2027-01-11", 1, 1_000)), false); assert.equal(LiveBusy.on(d, c("2027-01-31", 7, 5)), true); assert.equal(LiveBusy.on(d, c("2027-02-28", 7, 5)), true, "February ends on the 28th"); assert.equal(LiveBusy.on(d, c("2028-02-28", 1, 5)), false, "2028 has a 29th");
});
test("a way meets a busy time only when it passes near it at that time", () => {
  const B = new LiveBusy(); school(B, { owns: true }); const line: LocPlace[] = [0, 1, 2, 3, 4].map((i): LocPlace => [S[0] + (4 - i) * 20_000, S[1]]);   // 2.2 km apart; the school is at the end
  assert.equal(B.met(line, 1_200, (s) => c("2026-12-28", 1, 405 + Math.floor(s / 60))).length, 1, "leaving 6:45, there 7:05"); assert.equal(B.met(line, 1_200, (s) => c("2026-12-28", 1, 395 + Math.floor(s / 60))).length, 0, "there 6:55"); assert.equal(B.met([[0, 0], [9_000, 0]], 600, () => c("2026-12-28", 1, 430)).length, 0);
});
test("the extra time only from five trips then and five at calm times", () => {
  const B = new LiveBusy(), W = "a>b/car"; for (const bp of [10_000, 10_200, 9_800, 10_000, 10_100]) B.finished(W, [], bp); for (const bp of [13_000, 12_500, 12_000, 14_000]) B.finished(W, ["school", "school"], bp); assert.equal(B.extra(W, "school", 1_200), null, "four trips");
  B.finished(W, ["school"], 12_400); assert.deepEqual(B.extra(W, "school", 1_200), { s: 300, trips: 5 }, "12,500 - 10,000 = a quarter of 1,200 s"); assert.equal(B.extra(W, "prayer", 1_200), null); assert.equal(B.extra("other", "school", 1_200), null); assert.equal(B.finished(W, [], 90_000), false, "stopped for lunch"); B.forget(); assert.equal(B.extra(W, "school", 1_200), null);
});
test("what cannot be true is refused", () => {
  const B = new LiveBusy(); assert.deepEqual(school(B, { name: " " }), { ok: false, why: "name" }); assert.deepEqual(school(B, { weekdays: [] }), { ok: false, why: "days" }); assert.deepEqual(school(B, { weekdays: [8] }), { ok: false, why: "days" }); assert.deepEqual(school(B, { from: 480, to: 420 }), { ok: false, why: "times" }); assert.deepEqual(school(B, { from: 0, to: 361 }), { ok: false, why: "times" });
  assert.deepEqual(B.tell({ kind: "match", at: S, name: "x", date: "2026-13-40", from: 1, to: 2, by: "a" }), { ok: false, why: "days" }); assert.deepEqual(B.tell({ kind: "payday", at: S, name: "x", month_day: 32, by: "a" }), { ok: false, why: "days" });
});
