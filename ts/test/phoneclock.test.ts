import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pkSays } from "../src/phoneclock.js";
import { MyClock, pkFind } from "../src/myclock.js";
import type { PlaceFix } from "../src/permissions.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/phone-clock.v1.json", import.meta.url), "utf8")) as { now: number; cases: { area: Parameters<typeof pkSays>[0]; fixes: Parameters<typeof pkSays>[1]; says: string }[] };
test("the phone and the cloud give the same word for every sample", () => { for (const c of V.cases) assert.equal(pkSays(c.area, c.fixes, V.now), c.says, JSON.stringify(c)); });
const area = { lat: 4_051_000, lon: 9_768_000, radius_m: 100 }, near = (t: number, d = 0) => [0, 1, 2].map((k) => ({ t: t - 4 * k, lat: area.lat + d, lon: area.lon, acc_m: 9 }));
function clock(o: { d?: number; online?: boolean; why?: string } = {}) {
  let at = 1_800_000_000; const c = new MyClock({ t: (k, v) => (v ? `${k}:${v["time"]}` : k), online: () => o.online !== false, now: () => at, time: (s) => String(s - 1_800_000_000), draw: () => {}, prefix: "pk:", chip: (s) => `[${s}]`,
    find: async () => (o.why ? { why: o.why } : { fixes: near(at, o.d ?? 0) }) }, area);
  return { c, later: (s: number) => { at += s; } };
}
const rest = () => new Promise((r) => setTimeout(r, 0));
test("in, then out: what the page says, and nothing shows where the business did not switch it on", async () => {
  const { c, later } = clock(); assert.match(c.html(), /ppl_check_in/); c.act("pk:in"); assert.match(c.html(), /loading/); await rest(); assert.match(c.html(), /pk_in_since:0.*\[accepted\]/s); assert.doesNotMatch(c.html(), /ppl_check_in/);
  later(60); c.act("pk:out"); await rest(); assert.match(c.html(), /pk_out:60/); c.act("pk:stop"); assert.equal(c.agreed, false); c.area = null; assert.equal(c.html(), "");
});
test("away, a no and no internet each say what to do, and only no internet counts", async () => {
  const far = clock({ d: 9000 }); far.c.act("pk:in"); await rest(); assert.equal(far.c.since, null); assert.match(far.c.html(), /pk_outside/);
  const no = clock({ why: "said no" }); no.c.act("pk:in"); await rest(); assert.match(no.c.html(), /said no/); const off = clock({ online: false }); off.c.act("pk:in"); await rest(); assert.match(off.c.html(), /\[queued\]/);
});
test("a phone that lies still is asked again until there are three positions, and a no ends it", async () => {
  let t = 100, stops = 0; const w = (on: (f: PlaceFix) => void) => { on({ t, at: [1, 2], acc_m: 5, speed_mms: null }); return () => { stops++; }; }, wait = async (ms: number) => { t += ms / 1000; };
  assert.deepEqual(((await pkFind(w, wait)) as { t: number }[]).map((x) => x.t), [100, 105, 110]); assert.equal(stops, 3);
  assert.deepEqual(await pkFind((_on, bad) => { bad(1); return () => {}; }, wait), { bad: 1 }); assert.deepEqual(await pkFind(() => () => {}, wait), []);
});
