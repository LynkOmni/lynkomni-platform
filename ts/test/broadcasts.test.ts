import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveAround, brRead } from "../src/broadcasts.js";
import type { BrHeard, BrSource } from "../src/broadcasts.js";
import { LiveAir } from "../src/airlive.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/broadcasts.v1.json", import.meta.url), "utf8")) as { t: number; cases: { source: BrSource; text: string; out: unknown }[] };
test("the port hears exactly what the reference hears", () => { for (const c of V.cases) assert.deepEqual(JSON.parse(JSON.stringify(brRead(c.source, c.text, V.t))), c.out, c.text.slice(0, 50)); });

test("others are live only: fresh ones show, old ones are forgotten, a distress signal comes first, the user's own go to the location core", () => {
  let now = 10_000;
  const A = new LiveAround(() => now, () => ({ "675000001": "boat-1" })), ship = (id: string, lon: number, more: Partial<BrHeard> = {}): BrHeard => ({ kind: "vessel", id, t: now, lat: 0, lon, ...more });
  const r = A.hear([ship("675000001", 5000, { speed_mms: 4000 }), ship("111111111", 20_000), ship("222222222", 10_000), ship("970000001", 90_000, { distress: true }), ship("333333333", 3_000_000)], "own");
  assert.deepEqual(r.own, [{ device: "boat-1", seq: 10_000, t: 10_000, lat: 0, lon: 5000, acc_m: 25, speed_mms: 4000 }]);
  assert.deepEqual(A.around([0, 0], 50_000).map((x) => [x.id, x.away_m]), [["970000001", 10_019], ["222222222", 1113], ["111111111", 2226]]);   // 0.01 degree of the equator is 1 113.2 m
  A.hear([{ kind: "vessel", id: "111111111", t: now + 60, name: "EVER" }], "partner"); now += 601;
  assert.deepEqual(A.around([0, 0], 50_000), [], "a name alone does not make an old place fresh"); assert.equal(A.size, 0);
  A.hear([{ kind: "aircraft", id: "4CA2D6", t: now, lat: 0, lon: 0 }], "own"); now += 61; assert.equal(A.around([0, 0], 50_000).length, 0);
  A.hear([ship("444444444", 0, { satellite: true })], "partner"); now += 3000; assert.equal(A.around([0, 0], 1000).length, 1); assert.equal(A.around([0, 0], 1000, "aircraft").length, 0);
});

const T = 1_800_000_000, M = 60;
function air(): { L: LiveAir; at: (t: number) => void; fly: (n: number, out: number, up: number, inn: number, confirm?: boolean) => void; plan: () => string } {
  let now = T;
  const L = new LiveAir([{ id: "o", role: "owner" }, { id: "p", role: "pilot" }], () => now), c = L.addCraft({ name: "5Y-ABC", kind: "aircraft", by: "o" }).id!;
  const plan = (n: number): string => L.plan({ craft: c, ref: `F${n}`, pilot: "p", from: "KGL", to: "NBO", leave: T + n * 86_400, deadline: T + n * 86_400 + 120 * M, endurance_s: 240 * M, souls: 2, by: "o" }).id!;
  const fly = (n: number, out: number, up: number, inn: number, confirm = true): void => {
    const id = plan(n), t = T + n * 86_400, off = t + out * M, down = off + up * M; now = off; assert.ok(L.start(id, off, "o").ok); now = down + inn * M; assert.ok(L.land(id, down, "o").ok);
    assert.ok(L.writeLog(id, { off_stand: t, take_off: off, landing: down, on_stand: down + inn * M, landings: 1, night_s: 0 }, "p").ok); if (confirm) assert.ok(L.confirmLog(id, "p").ok);
  };
  return { L, at: (t) => { now = t; }, fly, plan: () => plan(9) };
}

test("a flight's time in its parts: the middle of the confirmed logs, with how many, by hand", () => {
  const { L, at, fly, plan } = air();
  fly(1, 10, 80, 5); fly(2, 14, 84, 9); at(T + 9 * 86_400 - 600); const f = plan(), t = T + 9 * 86_400;
  let p = L.predict(f)!; assert.deepEqual([p.from, p.out_s, p.out_n, p.in_s, p.landing, p.on_stand], ["plan", null, 2, null, t + 120 * M, null]);   // two flights are too few
  const { L: K, at: at2, fly: fly2, plan: plan2 } = air(); fly2(1, 10, 80, 5); fly2(2, 14, 84, 9); fly2(3, 30, 95, 6); fly2(4, 1, 1, 1, false); at2(t - 600); const g = plan2();
  p = K.predict(g)!; assert.deepEqual([p.from, p.out_s, p.air_s, p.in_s, p.air_n], ["confirmed_logs", 14 * M, 84 * M, 6 * M, 3]);   // the unconfirmed log counts for nothing
  assert.deepEqual([p.take_off, p.landing, p.on_stand, p.late_s], [t + 14 * M, t + 98 * M, t + 104 * M, 0]);
  at2(t + 40 * M); assert.ok(K.start(g, t + 40 * M, "o").ok); p = K.predict(g)!; assert.deepEqual([p.landing, p.late_s], [t + 124 * M, 4 * M]);   // left 40 minutes on: 4 past the deadline
});

test("weather is read against the owner's own limits at both ends, and what is not known is said so", () => {
  const { L, at, plan } = air(); at(T + 9 * 86_400 - 600); const f = plan(), t = T + 9 * 86_400, c = L.crafts[0]!.id, hours = (a: number, wind: number, vis = 9999, base = 1500) => [-1, 0, 1, 2].map((h) => ({ t: a + h * 3600, wind_mms: wind, visibility_m: vis, cloud_base_m: base }));
  assert.equal(L.weather(f)!.answer, "unknown");
  assert.equal(L.setLimits(c, { wind_mms: 12_000 }, "p").why, "not_allowed"); assert.ok(L.setLimits(c, { wind_mms: 12_000, visibility_m: 5000, cloud_base_m: 450 }, "o").ok);
  assert.equal(L.setForecast("KGL", { source: "", made: t - 3600, hours: hours(t, 1) }).why, "source_missing");
  L.setForecast("KGL", { source: "S", made: t - 3600, hours: hours(t, 6000) }); assert.deepEqual(L.weather(f)!.ends.map((e) => e.answer), ["within_limits", "unknown"]);
  L.setForecast("NBO", { source: "S", made: t - 3600, hours: hours(t + 7200, 6000, 9999, 300) }); let w = L.weather(f)!; assert.deepEqual([w.answer, w.ends[1]!.over, w.ends[1]!.at], ["over_limits", ["cloud_base"], t + 3600]);
  L.setForecast("NBO", { source: "S", made: t - 3600, hours: hours(t + 7200, 6000) }); assert.equal(L.weather(f)!.answer, "within_limits");
  L.setForecast("NBO", { source: "S", made: t - 3600, hours: hours(t + 7200, 6000).map((h) => ({ t: h.t, wind_mms: h.wind_mms })) }); assert.equal(L.weather(f)!.answer, "unknown");
  at(t - 600 + 43_201 - 3000); w = L.weather(f)!; assert.equal(w.answer, "unknown", "an old forecast says nothing");
});
