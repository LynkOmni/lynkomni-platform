/** Backup power (ts/src/power.ts) against the cases of core/power.py, and what a person reads. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LivePower, pwProblem, pwState, pwWords } from "../src/power.js";
import type { PwReading } from "../src/power.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/power.v1.json", import.meta.url), "utf8")) as { cases: { reading: PwReading | null; now: number; state: string }[]; refused: { reading: PwReading; why: string | null }[] };
test("the shared cases", () => { assert.ok(V.cases.length > 20); for (const c of V.cases) assert.equal(pwState(c.reading, c.now), c.state, JSON.stringify(c)); for (const c of V.refused) assert.equal(pwProblem(c.reading), c.why, JSON.stringify(c)); });
test("nothing is made up: an older word, no unit, a unit that went quiet", () => {
  let now = 1000; const P = new LivePower(() => now), r = (x: Partial<PwReading> = {}): PwReading => ({ t: now, source: "battery", percent: 48, minutes: null, low: false, worn: false, ...x }), say = (): string => pwWords(P.of("s"), (k, v) => `${k}${v ? Object.values(v).join() : ""}`, String);
  assert.deepEqual([P.of("s").state, say(), P.needs("s")], ["none", "", false]); assert.equal(P.says("s", r()), true); assert.equal(say(), "pw_battery_unknown"); assert.equal(P.says("s", r({ t: 999 })), false); assert.equal(P.says("s", r({ percent: 101 })), false);
  P.says("s", r({ minutes: 6 })); assert.equal(say(), "pw_battery6 pw_low"); now = 1200; P.still(); now = 1400; assert.equal(say(), "pw_battery6 pw_low"); now = 1501; P.still(); assert.deepEqual([say(), P.needs("s")], ["pw_quiet", true]);
  P.says("s", r({ source: "solar", percent: 70 })); assert.deepEqual([say(), P.needs("s")], ["pw_sun_n70", false]); P.says("s", r({ source: "mains", worn: true })); assert.equal(say(), "pw_worn");
});
