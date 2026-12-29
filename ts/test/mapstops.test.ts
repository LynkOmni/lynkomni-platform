/** Stops, places along the way, reports behind the wheel and the parked car (MAP; the leader's options, 29 December 2026). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAP_REG } from "../src/map.generated.js";
import { MpGuide, MpNet, mpNews } from "../src/mapnet.js";
import { MpHistory } from "../src/maplive.js";
import type { MpNode, MpReport, MpRoad } from "../src/mapnet.js";
import { MstDrive, mstBeside, mstOrder, mstParked, mstPoints } from "../src/mapstops.js";

/** A straight street of six crossings about 1,113 m apart, and a ferry straight from the first to the last. */
const nodes: MpNode[] = [0, 1, 2, 3, 4, 5].map((i) => ({ id: i, at: [0, i * 10_000] }));
const roads: MpRoad[] = [0, 1, 2, 3, 4].map((i) => ({ id: `r${i}`, a: i, b: i + 1, kind: "street", name: `Street ${i}` }));

test("the best order: the way straight along the street, never back and forth", () => {
  // Start 0, stops at 3, 1 and 2, end 4, one minute between neighbours: 0-1-2-3-4 is 4 minutes; as typed it is 3+2+1+2 = 8.
  const at = [0, 3, 1, 2, 4], s = at.map((a) => at.map((b) => Math.abs(a - b) * 60)); assert.deepEqual(mstOrder(s), { order: [2, 3, 1], s: 240 });
  assert.equal(mstOrder([[0, 60], [60, 0]]), null);
  assert.equal(mstOrder([[null, null, 60], [null, null, 60], [null, null, null]]), null, "a stop with no way to it has no best order");
  const n = 10, t0 = performance.now(), big = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => 100 + ((i * 37 + j * 53) % 90))); const b = mstOrder(big)!;
  assert.equal(new Set(b.order).size, 8); assert.ok(performance.now() - t0 < 500, "eight stops are ordered at once on a phone");
});

test("the best order is never worse than any other order", () => {
  const n = 6, s = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? null : 50 + ((i * 71 + j * 29 + i * j * 13) % 200)))), all = (l: number[]): number[][] => (l.length < 2 ? [l] : l.flatMap((x, i) => all([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r]))), cost = (o: number[]): number => [0, ...o, n - 1].slice(1).reduce((c, x, i, a) => c + s[i ? a[i - 1]! : 0]![x]!, 0);
  assert.equal(mstOrder(s)!.s, Math.min(...all([1, 2, 3, 4]).map(cost)));
});

test("one way through several places: the parts join, their sums are the whole, and each leaves when the one before arrives", () => {
  const net = new MpNet(nodes, roads, 1_766_534_400), q = { from: 0, to: 5, mode: "car" as const, at: 1_000 }, r = net.through(q, [2, 4]); assert.ok(r.ok);
  assert.deepEqual(r.parts.map((p) => p.r.legs.map((l) => l.road)), [["r0", "r1"], ["r2", "r3"], ["r4"]]); assert.equal(r.r.m, r.parts.reduce((s, p) => s + p.r.m, 0));
  assert.equal(r.parts[1]!.ask.at, r.parts[0]!.r.arrive); assert.equal(r.parts[2]!.ask.at, r.parts[1]!.r.arrive);
  assert.equal(net.through(q, [2, 2]).ok, false); assert.equal(net.through(q, [99]).ok, false);
});

test("no ferries: the ferry is taken when it is allowed and never when it is not", () => {
  const net = new MpNet(nodes, [...roads, { id: "f", a: 0, b: 5, m: 100, kind: "ferry", name: "Boat" }], 1_766_534_400), q = { from: 0, to: 5, mode: "car" as const, at: 0, choice: "shortest" as const }, a = net.route(q), b = net.route({ ...q, no_ferry: true }); assert.ok(a.ok && b.ok);
  assert.deepEqual(a.legs.map((l) => l.road), ["f"]); assert.ok(!b.legs.some((l) => l.road === "f"));
  const only = new MpNet(nodes, [{ id: "f", a: 0, b: 5, m: 100, kind: "ferry" }], 1_766_534_400); assert.equal(only.route({ ...q, no_ferry: true }).ok, false, "with no other way it says so");
});

test("beside the way: only what is close to the line, the nearest first", () => {
  const line = nodes.map((n) => n.at), far = { id: "far", at: [40_000, 20_000] as [number, number] }, near = { id: "near", at: [900, 20_000] as [number, number] }, mid = { id: "mid", at: [9_000, 30_000] as [number, number] };
  assert.deepEqual(mstBeside(line, [far, mid, near]).map((x) => x.id), ["near", "mid"]); assert.ok(mstBeside(line, [near])[0]!.off_m <= 101);
  assert.deepEqual(mstBeside([line[0]!], [near]), []); assert.equal(mstPoints(line, 2_000).length, 3);
});

test("while driving: the road one is on, and one question about a danger that was just passed", () => {
  const legs = [{ road: "a", m: 100 }, { road: "b", m: 200 }, { road: "c", m: 900 }], n = (road: string): MpReport => ({ road, kind: "object", t: 0, by: "", state: "warns" }), D = new MstDrive();
  assert.equal(MstDrive.road(legs, 0), "a"); assert.equal(MstDrive.road(legs, 100), "b"); assert.equal(MstDrive.road(legs, 5_000), "c");
  assert.equal(D.passed(legs, 150, [n("b")]), null, "still on it"); assert.equal(D.passed(legs, 320, [n("b")])?.road, "b"); assert.equal(D.passed(legs, 330, [n("b")]), null, "asked once");
  assert.equal(new MstDrive().passed(legs, 100 + MAP_REG.journey.ask_within_m + 1, [n("a")]), null, "too far behind"); const M = new MstDrive(); M.mine("b", "object"); assert.equal(M.passed(legs, 320, [n("b")]), null, "one's own report is not asked back");
});

test("two people who say it is gone end a report; one does not", () => {
  const a = { road: "x", kind: "works" as const, t: 10, by: "p1" }; assert.equal(mpNews([a, { ...a, t: 20, by: "p2", gone: true }], 30).length, 1); assert.equal(mpNews([a, { ...a, t: 20, by: "p2", gone: true }, { ...a, t: 25, by: "p3", gone: true }], 30).length, 0);
  for (const k of ["works", "lane_closed", "object", "low_sight", "ice"] as const) assert.equal(MAP_REG.reports.kinds[k].does, "slows");
});

test("the parked car is forgotten after two days", () => {
  const p = { at: [1, 2] as [number, number], note: "Level 2", t: 1_000 }; assert.equal(mstParked(p, 1_000 + 172_799), p); assert.equal(mstParked(p, 1_000 + 172_800), null); assert.equal(mstParked(null, 5), null); assert.equal(mstParked(p, 999), null);
});

test("a quicker way is offered only when it saves enough, and changes nothing until it is taken", () => {
  // Two ways from 0 to 3: the straight one (0-1-2-3) and one round it (1-4-5-2), 3 times as long between 1 and 2.
  const N: MpNode[] = [[0, 0], [0, 20_000], [0, 40_000], [0, 60_000], [20_000, 20_000], [20_000, 40_000]].map((at, id) => ({ id, at: at as [number, number] }));
  const R: MpRoad[] = [["a", 0, 1], ["b", 1, 2], ["c", 2, 3], ["d", 1, 4], ["e", 4, 5], ["f", 5, 2]].map(([id, a, b]) => ({ id: id as string, a: a as number, b: b as number, kind: "street" as const }));
  const net = new MpNet(N, R, 1_766_534_400), ask = { from: 0, to: 3, mode: "car" as const, at: 0 }, r = net.route(ask); assert.ok(r.ok); assert.deepEqual(r.legs.map((l) => l.road), ["a", "b", "c"]);
  const G = new MpGuide(net, ask, r); G.fix({ t: 1, at: [0, 1_000], acc_m: 5, speed_mms: 9_000 }); assert.equal(G.better([], 1), null, "nothing is quicker than the best way");
  const crawl = (road: string): number | null => (road === "b" ? 200 : null), x = G.better([], 1, crawl); assert.ok(x); assert.deepEqual(x.r.legs.map((l) => l.road), ["d", "e", "f", "c"]); assert.ok(x.saves_s >= MAP_REG.journey.better_s);
  assert.deepEqual(G.route.legs.map((l) => l.road), ["a", "b", "c"], "only offered"); const left = r.m - G.route.legs[0]!.m; assert.ok(left > 0);
  G.switch(x.r, []); assert.deepEqual(G.route.legs.map((l) => l.road), ["a", "d", "e", "f", "c"]); const n = G.fix({ t: 3, at: [0, 1_200], acc_m: 5, speed_mms: 9_000 }); assert.equal(n.state, "on_route"); assert.ok(Math.abs(n.left_m - (G.route.m - 133)) < 15, "it goes on from where the person is");
});

test("history: a visit is corrected, never invented", () => {
  const H = new MpHistory(); H.on = true; H.keep({ t: 5, place: "Shop", at: [0, 0] }); assert.equal(H.fix(5, "  Clinic "), true); assert.equal(H.items[0]!.place, "Clinic"); assert.equal(H.fix(5, " "), false); assert.equal(H.fix(6, "X"), false); assert.equal(H.items.length, 1);
});
