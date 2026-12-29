/** Live traffic (MAP): only from enough vehicles, only for the near part of a way, never making a time shorter. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveTraffic, MtfTeacher, mtfLevel, mtfSample } from "../src/maptraffic.js";
import { MpNet } from "../src/mapnet.js";
import type { MpRoute } from "../src/mapnet.js";

const T = 1_800_000_000, nodes = [[0, 0], [0, 10_000], [0, 20_000], [10_000, 10_000]].map((at, id) => ({ id, at: at as [number, number] }));
// 0 -a- 1 -b- 2, and the way round 0 -c- 3 -d- 2
const net = new MpNet(nodes, [{ id: "a", a: 0, b: 1, m: 1100, kind: "main" }, { id: "b", a: 1, b: 2, m: 1100, kind: "main" }, { id: "c", a: 0, b: 3, m: 1500, kind: "main" }, { id: "d", a: 3, b: 2, m: 1500, kind: "main" }]);
const fill = (L: LiveTraffic, road: string, mms: number, n = 5, on = true, mode = "car", t = T): void => { for (let i = 0; i < n; i++) L.pass(road, on, mode, `v${i}`, mms, t - i); };
const go = (L: LiveTraffic, o: { mode?: "car" | "motorbike" | "walk"; from?: number; to?: number } = {}): MpRoute => { const r = net.route({ from: o.from ?? 0, to: o.to ?? 2, mode: o.mode ?? "car", at: T, flow: L.ask(o.mode ?? "car", T) }); assert.ok(r.ok); return r; };

test("four vehicles say nothing, five do, and the way goes round a jam", () => {
  const L = new LiveTraffic(); fill(L, "b", 1_000, 4); const free = go(L); assert.deepEqual(free.legs.map((l) => l.road), ["a", "b"]); assert.equal(free.traffic_s, undefined);
  fill(L, "b", 1_000); assert.deepEqual(go(L).legs.map((l) => l.road), ["c", "d"]);
  assert.deepEqual(go(L, { from: 2, to: 0 }).legs.map((l) => l.road), ["b", "a"], "the other direction is free");
  assert.deepEqual(go(L, { mode: "motorbike" }).legs.map((l) => l.road), ["a", "b"], "a motorbike goes between the cars");
  assert.deepEqual(go(L, { mode: "walk" }).legs.map((l) => l.road), ["a", "b"]);
});
test("a slow road is counted, a fast driver never shortens a way, and news from long ago or for much later is not used", () => {
  const usual = net.pace("b", true, "car"), L = new LiveTraffic(); fill(L, "b", Math.floor((usual * 7) / 10)); const r = go(L), bare = net.route({ from: 0, to: 2, mode: "car", at: T }) as MpRoute;
  assert.deepEqual(r.legs.map((l) => l.road), ["a", "b"]); assert.ok(Math.abs(r.traffic_s! - (1_100_000 / usual) * (3 / 7)) < 2); assert.ok(Math.abs(r.s - bare.s - r.traffic_s!) < 2);
  const fast = new LiveTraffic(); fill(fast, "b", usual * 2); assert.equal(go(fast).s, bare.s);
  const ask = L.ask("car", T); assert.ok(ask("b", true, 60_000)); assert.equal(ask("b", true, 1_800_001), null); assert.equal(L.now("b", true, "car", T + 901), null);
});
test("a pass that cannot be true is not taken; levels go by the usual speed", () => {
  const L = new LiveTraffic(); assert.deepEqual([L.pass("a", true, "car", "x", 0, T), L.pass("a", true, "car", "x", 70_000, T), L.pass("a", true, "walk", "x", 1_000, T), L.pass("a", true, "car", "", 1_000, T), L.pass("a", true, "bus", "x", 1_000, T)], [false, false, false, false, true]);
  assert.deepEqual([mtfLevel(7_000, 10_000), mtfLevel(6_999, 10_000), mtfLevel(3_499, 10_000)], ["flowing", "slow", "heavy"]);
});
test("the map draws the slower direction, the slowest roads last, and its sample always looks the same", () => {
  const L = new LiveTraffic(), usual = net.pace("a", true, "car"); fill(L, "a", usual); fill(L, "a", Math.floor(usual / 5), 5, false); fill(L, "c", usual);
  assert.deepEqual(L.lines(net, "car", T).map((l) => [l.road, l.level]), [["c", "flowing"], ["a", "heavy"]]);
  assert.deepEqual(mtfSample(net, T).lines(net, "car", T), mtfSample(net, T).lines(net, "car", T)); assert.equal(mtfSample(net, T).lines(net, "car", T).length, 4);
});
test("a trip teaches only roads driven whole with a good position", () => {
  const got: unknown[] = [], r = go(new LiveTraffic()), X = new MtfTeacher("t1", "car", (...p) => got.push(p));
  X.at(net, r, 0, T, true); X.at(net, r, 600, T + 50, true); X.at(net, r, 1_110, T + 110, true); assert.deepEqual(got, [["a", true, "car", "t1", 10_000, T + 110]]);
  X.at(net, r, 1_500, T + 150, false); X.at(net, r, 2_200, T + 220, true); assert.equal(got.length, 1, "through a tunnel nothing is learned");
  const Y = new MtfTeacher("t2", "car", (...p) => got.push(p)); Y.at(net, r, 500, T, true); Y.at(net, r, 1_100, T + 60, true); assert.equal(got.length, 1, "half a road is not a road"); Y.at(net, r, 2_200, T + 170, true); assert.deepEqual(got[1], ["b", true, "car", "t2", 10_000, T + 170]);
});
