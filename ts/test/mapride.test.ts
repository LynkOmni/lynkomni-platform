/** The air, official warnings and the page of public transport (MAP; the leader's options, 29 December 2026). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { MapRide, mrAirAt, mrAlerts, mrStep } from "../src/mapride.js";
import type { MrAir, MrAlert } from "../src/mapride.js";

const air: MrAir[] = [{ at: [0, 0], index: 62, source: "Met", t: 1_000 }, { at: [0, 100_000], index: 180, source: "Met", t: 1_000 }];
test("a reading comes from the nearest station that is near and fresh, or it is not known", () => {
  assert.equal(mrAirAt(air, [0, 10_000], 2_000)!.index, 62); assert.equal(mrAirAt(air, [0, 90_000], 2_000)!.index, 180); assert.equal(mrAirAt(air, [0, 400_000], 2_000), null); assert.equal(mrAirAt(air, [0, 0], 1_000 + 10_801), null); assert.equal(mrAirAt(air, [0, 0], 999), null, "nothing from the future");
  assert.deepEqual([50, 51, 100, 101, 150, 151].map(mrStep), [0, 1, 1, 2, 2, 3]);
});
test("a warning holds where it reaches and only for its time", () => { const w: MrAlert[] = [{ at: [0, 0], radius_m: 1_500, kind: "fire", source: "Office", t: 100, ends: 200 }]; assert.equal(mrAlerts(w, [[0, 10_000]], 150).length, 1); assert.equal(mrAlerts(w, [[0, 20_000]], 150).length, 0); assert.equal(mrAlerts(w, [[0, 0]], 200).length, 0); });
test("the page names its source, and says so when there is no timetable", () => {
  const R = new MapRide({ t: (k, v) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s) => s, locale: () => "en", now: () => 1_000, km: (m) => `${m}m`, long: (s) => `${s}s`, money: (m, c) => `${c}${m}`, btn: (a, x) => `<b data-act="map:${a}">${x}</b>`, clock: (s) => `c${s}`, moment: (t) => `t${t}` });
  assert.match(R.html([0, 0], 0, 1, "D"), /mp_tt_none/); R.find({ source: "City Bus", until: "2099-12-31", stops: [{ id: "a", name: "A", at: [0, 0] }, { id: "d", name: "D", at: [0, 90_000] }], lines: [{ id: "1", name: "1", kind: "bus", fare: 500, currency: "KES" }], trips: [{ id: "x", line: "1", stops: ["a", "d"], at: [600, 1_200], days: [1], late_s: 120 }] }, [0, 0], [0, 90_000], 300, 1, null);
  const h = R.html([0, 0], 300, 1, "D"); assert.match(h, /mp_tt_from\(City Bus\)/); assert.match(h, /mp_tt_late\(120s\)/); assert.match(h, /mp_tt_ride\(1,D,c720\)/); assert.match(h, /tt-ticket/); assert.deepEqual(R.points([0, 0], [0, 90_000]), [[0, 0], [0, 0], [0, 90_000]]);
  assert.equal(R.act("step", ""), true); assert.equal(R.act("full", "seats"), false); assert.match(R.air([0, 0], air, []), /mp_ai_1/); assert.equal(R.air([0, 900_000], air, []), "");
});
