/** Ferries and buses on the arrivals board. Johnny's SEA-21 and MOT-31; every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveArrivals } from "../src/arriveboard.js";
import { bfBus, bfSea, bfTrips } from "../src/boardfeed.js";
import type { BfSail } from "../src/boardfeed.js";
import type { LocKept, LocPlace } from "../src/location.js";
import { LiveSea } from "../src/sealive.js";

const T = Date.UTC(2026, 11, 29, 8) / 1000, H = 3600, M = 60;
const fix = (seq: number, t: number, lat: number, lon: number): LocKept => ({ device: "a", seq, t, lat, lon, acc_m: 5, state: "ok" });

test("SEA-21 a port's board on a day with a late ferry, a cancelled one and a boat that cannot leave before it came", () => {
  const c = { t: T }, sea = new LiveSea([{ id: "sky", role: "skipper" }, { id: "own", role: "owner" }], () => c.t), boat = (name: string) => sea.addVessel({ name, usual_mms: 5_000, capacity: 200, by: "own" }).id!;
  // One degree of the equator is 111,195 m; the crossing is 0.2 of it, 22,239 m, at 5 m/s 4,448 s: about 74 minutes.
  const line: LocPlace[] = [[0, 0], [0, 200_000]], back: LocPlace[] = [[0, 200_000], [0, 0]], A = boat("Dove"), B = boat("Heron"), plan = (vessel: string, ref: string, l: LocPlace[], leave: number) => sea.plan({ vessel, ref, skipper: "sky", line: l, width_m: 2_000, leave, deadline: leave + 6 * H, by: "sky" }).id!;
  const v1 = plan(A, "D1", line, T), v2 = plan(A, "D2", back, T + 2 * H), v3 = plan(B, "H1", line, T + 30 * M);
  const sails: BfSail[] = [
    { id: "d1", voyage: v1, line: "Dove", from: { port: "Lakeside", bay: "1" }, to: { port: "Old Town", bay: "2" }, leaves: T, arrives: T + 80 * M },
    { id: "d2", voyage: v2, line: "Dove", from: { port: "Old Town", bay: "2" }, to: { port: "Lakeside", bay: "1" }, leaves: T + 100 * M, arrives: T + 180 * M, ramp: true, after: { id: "d1", turn_s: 20 * M } },
    { id: "h1", voyage: v3, line: "Heron", from: { port: "Lakeside", bay: "3" }, to: { port: "Old Town", bay: "4" }, leaves: T + 90 * M, arrives: T + 170 * M }];
  assert.deepEqual(bfTrips(sails, "old town").map((x) => [x.id, x.way, x.place, x.bay]), [["d1:in", "in", "Lakeside", "2"], ["d2:out", "out", "Lakeside", "2"], ["h1:in", "in", "Lakeside", "4"]]);
  const pos: Record<string, LocKept[]> = {}, board = (): { rows: ReturnType<LiveArrivals["rows"]> } => { const b = new LiveArrivals(); for (const x of bfTrips(sails, "Old Town")) assert.ok(b.plan(x)); const f = bfSea(sea, sails, "Old Town", (v) => pos[v] ?? []); for (const x of [...f, ...f].reverse()) b.take(x, c.t * 1000); return { rows: b.rows(c.t * 1000) }; };
  assert.deepEqual(board().rows.map((r) => [r.id, r.state]), [["d1:in", "timetable"], ["d2:out", "timetable"]], "before anybody speaks the timetable stands; h1 is more than two hours away");
  const early = plan(boat("Swift"), "S1", line, T + 45 * M); sea.cancel(early, "sky"); assert.equal(bfSea(sea, [{ ...sails[2]!, id: "s1", voyage: early }], "Old Town", () => [])[0]!.at, T * 1000, "a crossing cancelled before it leaves is on the board at once");
  sea.count(v1, 10, 0, "sky"); assert.ok(sea.depart(v1, T, "sky").ok, "leaves"); sea.cancel(v3, "sky");
  // After 60 minutes it made only a third of the way: 7,413 m in 3,600 s would be 2.059 m/s; the last ten minutes decide (window), all at this pace.
  c.t = T + 60 * M; pos[A] = Array.from({ length: 61 }, (_, i) => fix(i + 1, T + i * M, 0, Math.round((66_667 * i) / 60)));
  const due = sea.arrival(v1, pos[A]!)!, rows = board().rows, late = Math.round((due.at - (T + 80 * M)) / M);
  assert.ok(due.at > T + 175 * M && due.at < T + 185 * M, "two thirds are left, so about two hours more");
  assert.deepEqual(rows.find((r) => r.id === "d1:in"), undefined, "its boat is two hours away, so it comes back on the board when it is near");
  assert.ok(late >= 95 && late <= 105); assert.equal(rows.find((r) => r.id === "h1:in")?.state, "cancelled");
  const d2 = bfSea(sea, sails, "Old Town", (v) => pos[v] ?? []).find((f) => f.trip === "d2:out")!; assert.deepEqual([d2.what, d2.time], ["expected", (due.at + 20 * M) * 1000], "it cannot leave before it came and had its twenty minutes");
  // It comes in at 11:01, and is seen here at once.
  c.t = T + 181 * M; assert.ok(sea.arrive(v1, "Old Town", c.t - 10, "sky", true).ok); const last = board().rows;
  assert.equal(last.find((r) => r.id === "d1:in")!.state, "here"); assert.deepEqual([last.find((r) => r.id === "d2:out")!.state, last.find((r) => r.id === "d2:out")!.time], ["late", (T + 181 * M - 10 + 20 * M) * 1000]);
  assert.doesNotMatch(JSON.stringify(bfSea(sea, sails, "Old Town", (v) => pos[v] ?? [])), /lat|lon|sky|skipper/, "never a position or a person");
});

test("MOT-31 a bus at a stop: worked out from its own pace, never from a guess, here once and gone once", () => {
  const line: LocPlace[] = [[0, 0], [0, 100_000]], stop: LocPlace = [0, 50_000], at = (n: number, step: number): LocKept[] => Array.from({ length: n }, (_, i) => fix(i + 1, T + i * 30, 0, i * step)), b = { trip: "12", line, stop, usual_mms: 8_000, from: T };
  // 2,000 micro-degrees in 30 s are 222.39 m: 7.41 m/s. After ten of them 20,000 are done and 30,000 are left, 3,336 m: 450 s.
  const e = bfBus({ ...b, kept: at(11, 2_000) }); assert.equal(e.length, 1); assert.equal(e[0]!.what, "expected"); assert.ok(Math.abs(e[0]!.time! / 1000 - (T + 300 + 450)) <= 2, String(e[0]!.time! / 1000 - T));
  assert.ok(Math.abs(bfBus({ ...b, kept: at(1, 0) })[0]!.time! / 1000 - (T + 695)) <= 1, "standing at the start: 5,560 m at its usual 8 m/s");
  assert.deepEqual(bfBus({ ...b, kept: at(26, 2_000) }).map((f) => [f.what, f.at / 1000 - T]), [["here", 750]]);                                     // the 26th position is at 50,000
  assert.deepEqual(bfBus({ ...b, kept: at(30, 2_000) }).map((f) => [f.what, f.at / 1000 - T]), [["here", 750], ["left", 780]]);
  assert.deepEqual(bfBus({ ...b, kept: at(11, 2_000).map((x) => ({ ...x, acc_m: 900 })) }), [], "no good position, no time"); assert.deepEqual(bfBus({ ...b, kept: at(11, 2_000), from: T + 9_000 }), [], "yesterday's run is not today's");
});
