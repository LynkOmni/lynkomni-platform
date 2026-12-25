import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tiRead, tiScaled } from "../src/trackerin.js";
import type { TiHow, TiSource } from "../src/trackerin.js";
import { locJoin, locTrips } from "../src/location.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/trackers.v1.json", import.meta.url), "utf8")) as { cases: { source: TiSource; text: string; how: TiHow; out: unknown }[] };

test("the port reads every source exactly as the reference does", () => {
  for (const c of V.cases) assert.deepEqual(JSON.parse(JSON.stringify(tiRead(c.source, "d1", c.text, c.how))), c.out, `${c.source}: ${c.text.slice(0, 60)}`);
});

test("numbers come from their digits, by hand", () => {
  assert.equal(tiScaled("-1.9400005", 1_000_000), -1_940_001);                                 // -1 940 000.5 rounds away from zero
  assert.equal(tiScaled("12.5", 4630, 9), 6431);                                               // 12.5 x 1852 / 3.6 = 6 430.56 mm/s
  assert.equal(tiScaled("50.5", 2500, 9), 14_028);                                             // 50.5 / 3.6 = 14.02778 m/s
  assert.equal(tiScaled("1e3", 1), null); assert.equal(tiScaled("", 1), null);
});

test("the same drive from two kinds of tracker is the same trip", () => {
  const T = 1_798_100_000, at = (i: number): string => (30 + i * 0.002).toFixed(3), rows = Array.from({ length: 11 }, (_, i) => i);   // ten steps of 0.002 degree east on the equator
  const a = tiRead("fields", "obd", JSON.stringify(rows.map((i) => ({ p: { a: 0.5, o: Number(at(i)) }, t: T + i * 30, v: 26.7 }))), { names: { lat: "p.a", lon: "p.o", t: "t", speed: "v" }, speed: "kmh", time: "s" });
  const b = tiRead("csv", "file", `lat,lon,time,speed\n${rows.map((i) => `0.5,${at(i)},${T + i * 30},26.7`).join("\n")}`);
  const trip = (r: typeof a) => locTrips(locJoin(r.fixes, "vehicle", T + 400, 86_400).kept, "vehicle").map((t) => [t.start - T, t.distance_m]);
  assert.deepEqual([a.bad, b.bad], [[], []]); assert.deepEqual(trip(a), trip(b)); assert.equal(trip(a).length, 1);
  assert.ok(Math.abs(trip(a)[0]![1]! - 2226) <= 1, "10 x 222.6 m");                             // 0.02 degree x 111 319.5 m x cos 0.5 = 2 226.3 m
});
