/** Johnny's GRD-21 and GRD-22 (section 7B, LynkGuard's finder network): the invented sample company Contoso Riders loses a drill and a
 *  phone helps to find it, on LynkGuard alone. Along the equator 1 000 micro-degrees are 111.3 m. Every figure is worked by hand (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fnHelps, fnPeriods, LiveFinder } from "../src/finder.js";
import type { FnFix } from "../src/finder.js";
import { LiveGuard } from "../src/guardlive.js";

const T = Date.UTC(2026, 10, 3, 22) / 1000, DAY = 86_400;            // 3 November 2026, 22:00 UTC; the number of that day is 1 793 664 000 / 86 400 = 20 760
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dee", role: "driver" }];

test("GRD-21: a stolen drill crosses the town, is seen by four phones and comes back", () => {
  let now = T;
  const g = new LiveGuard(PEOPLE, () => now), asked: string[][] = [];
  // lon in micro-degrees: 0 and 1 000 are 111 m apart, one place; 20 000 is 2 226 m on; the last is the second place again, sharper
  const heard: FnFix[] = [{ t: T - 600, lat: 0, lon: 500_000, acc_m: 5 }, { t: T + 1_200, lat: 0, lon: 0, acc_m: 30 }, { t: T + 1_500, lat: 0, lon: 1_000, acc_m: 12 }, { t: T + 9_000, lat: 0, lon: 20_000, acc_m: 40 }, { t: T + 9_900, lat: 0, lon: 20_100, acc_m: 8 }];
  const f = new LiveFinder(g, (_tag, p) => { asked.push([...p]); return heard; });
  g.protect({ unit: "drill", kind: "thing", by: "omar" });
  assert.ok(f.pair("drill", "TAG 1", "johnny").ok); assert.ok(f.lost("drill", "omar").ok);
  now = T + 3 * 3600;                                                 // 01:00, the next day's number has begun
  assert.deepEqual(f.look("drill", "johnny"), [
    { lat: 0, lon: 20_100, acc_m: 8, since: T + 9_000, until: T + 9_900, times: 2 },
    { lat: 0, lon: 1_000, acc_m: 12, since: T + 1_200, until: T + 1_500, times: 2 }], "what was heard before it was lost stays unseen");
  assert.deepEqual(asked, [["a20761", "a20760"]]);
  assert.equal(f.look("drill", "dee"), null, "a driver never looks");
  assert.ok(f.back("drill", "omar").ok);
  assert.equal(f.look("drill", "omar"), null);
  assert.deepEqual(f.looks.map((l) => [l.who, l.ok]), [["johnny", true], ["dee", false], ["omar", false]]);
  assert.equal(fnPeriods(T, T + 30 * DAY).length, 8, "seven days back and today, never more");
});

test("GRD-22: a helper's day: silent at home, for a tag that travels along, for a weak battery, and one place too rough", () => {
  const home = [{ lat: 0, lon: 0, m: 200 }], at = (lon: number, acc_m = 10, t = T): FnFix => ({ t, lat: 0, lon, acc_m });
  const say = (x: Partial<Parameters<typeof fnHelps>[0]>) => fnHelps({ on: true, apart: true, follows: false, fix: at(50_000), battery: 80, own: home, now: T, ...x });
  assert.equal(say({ on: false }), "off");
  assert.equal(say({}), "yes");
  assert.equal(say({ fix: at(1_800) }), "own_place", "1 800 is 200.4 m: inside 200 m and the 10 m the phone may be wrong");
  assert.equal(say({ fix: at(1_900) }), "yes", "1 900 is 211.5 m: outside 210 m");
  assert.equal(say({ follows: true }), "travels_with_me");
  assert.equal(say({ apart: false }), "with_its_owner");
  assert.equal(say({ battery: 19 }), "battery");
  assert.equal(say({ fix: at(50_000, 101) }), "no_position");
  assert.equal(say({ fix: at(50_000, 10, T - 61) }), "no_position", "a place from a minute ago is not where the tag is");
});
