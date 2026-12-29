/** A change tried on past days (MAP 56). Places lie on one straight road: node n is n km from 0, and a km takes 60 s. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mcTry } from "../src/mapcopy.js";
import type { McDay } from "../src/mapcopy.js";
import type { MpStop, MpWay } from "../src/mapwork.js";

const way: MpWay = (a, b) => ({ m: Math.abs(a - b) * 1000, s: Math.abs(a - b) * 60 }), stop = (id: string, at: number, x: Partial<MpStop> = {}): MpStop => ({ id, at, stay_s: 300, load: 1, ...x });
const van = { from: 28_800, to: 28_800 + 3600, room: 10 };                                    // 08:00 to 09:00
test("one van more reaches what one van could not, and says how many km more that costs", () => {
  // One van: 10 km out and back is 1200 s and a stop 300 s. To 10 and to -20 in one hour: 20 + 40 km = 3600 s + 600 s, too long, so one is missed.
  const day: McDay = { day: "2026-12-01", depot: 0, vans: [van], stops: [stop("a", 10), stop("b", -20)] }, r = mcTry([day, { ...day, day: "2026-12-02" }], { vans: 1 }, way);
  assert.ok(r.ok); assert.deepEqual([r.was.missed, r.now.missed, r.now.vans], [2, 0, 2]);
  assert.deepEqual([r.now.m, r.now.s], [120_000, 2 * (1200 + 2400)]);              // 20 + 40 km a day, two days
  assert.equal(r.days.length, 2);
});
test("a depot nearer the customers saves the way there and back; an earlier start and longer hours reach more", () => {
  const day: McDay = { day: "2026-12-01", depot: 0, vans: [{ ...van, to: van.from + 7200 }], stops: [stop("a", 18), stop("b", 20)] }, r = mcTry([day], { depot: 18 }, way);
  assert.ok(r.ok); assert.deepEqual([r.was.m, r.now.m], [40_000, 4_000]);                       // 0-18-20-0 is 40 km, 18-20-18 is 4 km
  const early: McDay = { day: "2026-12-01", depot: 0, vans: [van], stops: [stop("a", 10, { to: 28_800 + 300 })] }, e = mcTry([early], { earlier_s: 600 }, way);
  assert.ok(e.ok); assert.deepEqual([e.was.missed, e.now.missed], [1, 0]);                      // promised by 08:05, ten minutes away
  const far: McDay = { day: "2026-12-01", depot: 0, vans: [van], stops: [stop("a", 40)] }, l = mcTry([far], { longer_s: 1500 }, way);
  assert.ok(l.ok); assert.deepEqual([l.was.missed, l.now.missed, l.now.s], [1, 0, 4800]);       // 80 km is 4800 s; with the stop of 300 s it needs 1500 s more than the hour
});
test("what cannot be tried says why, and the past day itself never changes", () => {
  const day: McDay = { day: "2026-12-01", depot: 0, vans: [van], stops: [stop("a", 5)] }, before = JSON.stringify(day), why = (x: Parameters<typeof mcTry>[1], d: McDay[] = [day]): string => { const r = mcTry(d, x, way); return r.ok ? "ok" : r.why; };
  assert.deepEqual([why({}), why({ vans: 0 }), why({ vans: -1 }), why({ vans: 0.5 }), why({ earlier_s: 20_000 }), why({ vans: 1 }, []), why({ depot: 0 })], ["same", "same", "vans", "change", "change", "days", "ok"]);
  assert.equal(JSON.stringify(day), before);
});
