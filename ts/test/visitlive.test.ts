/** What tours, tables, appointments, classes and spaces share (ts/src/visitlive.ts), edge by edge. */
import test from "node:test";
import assert from "node:assert/strict";
import { VsInside, VsPlaces, VsPlan, VsYear, vsMatch, vsParts, vsStarsLook, vsTax } from "../src/visitlive.js";

const times = (n: number): number[] => [...Array(n).keys()], one = (kind: string, from: number, to: number, o: object = {}) => [{ needs: [{ kind, ...o }], from, to }];
test("a plan: opening hours, the time after a visit, and the order of what fits", () => {
  const p = new VsPlan(); p.add({ id: "r", kind: "room", from: 10, to: 100, after: 5 }); assert.deepEqual([p.isFree("r", 10, 100), p.isFree("r", 9, 50), p.isFree("r", 50, 101)], [true, false, false]); assert.ok(p.take("a", one("room", 40, 50)));
  assert.deepEqual([p.isFree("r", 54, 60), p.isFree("r", 55, 60), p.isFree("r", 30, 35), p.isFree("r", 30, 36), p.isFree("r", 40, 50, "a")], [false, true, true, false, true]); assert.ok(p.take("b", one("room", 10, 20))); assert.deepEqual(p.uses("r").map((x) => x.by), ["b", "a"]); assert.deepEqual(p.uses("none"), []);
  const f = new VsPlan(); f.add({ id: "z", kind: "t", size: 4 }); f.add({ id: "b", kind: "t", size: 2 }); f.add({ id: "a", kind: "t", size: 2 }); f.add({ id: "w", kind: "t", size: 2, has: ["x"] }); f.add({ id: "q", kind: "t", size: 1 }); assert.deepEqual(f.fits({ kind: "t", size: 2 }, 0, 1), ["a", "b", "w", "z"]); assert.deepEqual(f.fits({ kind: "t", first: ["z", "w"] }, 0, 1), ["w", "z", "q", "a", "b"]); assert.deepEqual(f.fits({ kind: "t", only: ["z"] }, 0, 1), ["z"]);
});
test("a plan: one who can do both does not block the other, and all or nothing", () => {
  const p = new VsPlan(); p.add({ id: "a", kind: "g", has: ["fr", "en"] }); p.add({ id: "b", kind: "g", has: ["fr"] }); assert.deepEqual(p.take("t", [{ needs: [{ kind: "g", has: ["fr"] }, { kind: "g", has: ["en"] }], from: 0, to: 9 }]), [["b", "a"]]); assert.equal(p.take("u", one("g", 5, 6)), null); p.leave("t", "a"); assert.deepEqual([p.uses("a").length, p.uses("b").length], [0, 1]);
  const m = new VsPlan(); for (const x of ["1", "2", "3"]) m.add({ id: x, kind: "k", has: x === "3" ? ["p"] : ["p", "q"] }); assert.equal(m.take("t", [{ needs: [{ kind: "k", has: ["p"] }, { kind: "k", has: ["p"] }, { kind: "k", has: ["q"] }], from: 0, to: 1 }])![0]!.length, 3); assert.equal(m.clashes(), 0);
  const c = new VsPlan(); c.add({ id: "x", kind: "k", after: 5 }); c.take("a", one("k", 20, 30)); c.take("b", one("k", 0, 10)); c.take("d", one("k", 50, 60)); assert.equal(c.clashes(), 0); c.units.get("x")!.after = 10; assert.equal(c.clashes(), 0); c.units.get("x")!.after = 11; assert.equal(c.clashes(), 1);
});
test("places and people inside: again is the same, and never one too many", () => {
  let now = 0; const p = new VsPlaces(5, () => now); assert.ok(p.hold("a", 2, 10)); assert.ok(p.hold("a", 5)); assert.equal(p.free(), 3); assert.ok(p.keep("a")); assert.ok(p.hold("a", 9)); assert.deepEqual([p.hold("b", 0), p.hold("b", 4), p.hold("b", 3, 10)], [false, false, true]); now = 9; assert.equal(p.free(), 0); now = 10; assert.equal(p.free(), 3); p.drop("a"); assert.equal(p.free(), 5);
  const i = new VsInside(10); assert.ok(i.add("a", 0, 100, 4)); assert.ok(i.add("b", 50, 60, 6)); assert.deepEqual([i.at(49), i.at(50), i.at(59), i.at(60), i.peak(0, 50), i.peak(0, 51), i.peak(60, 90)], [4, 10, 10, 4, 4, 10, 4]); i.out("a", 40); assert.deepEqual([i.at(39), i.at(40), i.at(55)], [4, 0, 6]); i.out("b", 20); assert.equal(i.at(50), 0); i.out("a", 90); assert.equal(i.at(60), 0); assert.ok(i.add("c", 10, 20, 6));
});
test("parts, tax and the year", () => {
  assert.deepEqual([vsParts(10, [1, 1, 1]), vsParts(10, [0, 1, 1, 1]), vsParts(5, [0, 0]), vsParts(9, [2, 1])], [[4, 3, 3], [0, 4, 3, 3], [0, 0], [6, 3]]); assert.equal(vsTax(11800, 1800), 1800);
  const y = new VsYear(); y.row("a", { paid: 11800, held: 1800, tax_bp: 0, commission: 100, costs: 50 }); assert.deepEqual(y.of("a"), { n: 1, paid: 11800, back: 0, tax: 0, costs: 50, commission: 100, keeps: 9850, held: 1800 }); y.row("b", { paid: 100, back: 100, tax_bp: 0, commission: 5 }); assert.deepEqual([y.of("b").commission, y.of("b").keeps, y.agrees()], [0, 0, true]); y.of("b").keeps = 1; assert.equal(y.agrees(), false);
});
test("stars: two signs are needed, and each has its edge", () => {
  const l = (n: number, dev: (i: number) => string, day: (i: number) => number, first: (i: number) => boolean) => times(n).map((i) => ({ by: `b${i}`, device: dev(i), day: day(i), stars: 5, first: first(i) })), own = (i: number): string => `d${i}`;
  assert.deepEqual(vsStarsLook(l(20, (i) => (i < 5 ? "x" : own(i)), (i) => (i < 10 ? 0 : i), () => false)), { look: true, why: ["device", "day"] }); assert.deepEqual(vsStarsLook(l(21, (i) => (i < 4 ? "x" : own(i)), (i) => (i < 10 ? 0 : i), () => false)).why, []); assert.deepEqual(vsStarsLook(l(10, own, (i) => i, (i) => i < 8)), { look: false, why: ["new"] }); assert.deepEqual(vsStarsLook(l(10, own, (i) => i, (i) => i < 7)).why, []); assert.deepEqual(vsStarsLook(l(9, own, () => 0, () => true)).why, []); assert.deepEqual(vsStarsLook(l(10, own, () => 0, () => true)).why, ["day", "new"]); assert.deepEqual(vsStarsLook([]), { look: false, why: [] });
});
test("a match: the most worth has a place, others move along, and nobody is lost", () => {
  const suits = (x: { id: string }, s: string): boolean => ({ a: "12", b: "1", c: "23", d: "4" } as Record<string, string>)[x.id]!.includes(s), m = vsMatch([{ id: "a", worth: 3 }, { id: "b", worth: 2 }, { id: "c", worth: 1 }], ["1", "2", "3"], suits); assert.deepEqual([...m].sort(), [["a", "2"], ["b", "1"], ["c", "3"]]);
  assert.deepEqual([...vsMatch([{ id: "b", worth: 1 }, { id: "a", worth: 9 }], ["1"], suits)], [["a", "1"]]); assert.deepEqual([...vsMatch([{ id: "z", worth: 1 }, { id: "y", worth: 1 }], ["1"], () => true)], [["y", "1"]]); assert.deepEqual([...vsMatch([{ id: "b", worth: 5 }, { id: "a", worth: 1 }], ["1"], suits)], [["b", "1"]]);
});
test("the last edges: what fits first, exact places, and books that differ", () => {
  const p = new VsPlan(); p.add({ id: "b", kind: "k", has: ["x"] }); p.add({ id: "c", kind: "k", has: ["x", "y"] }); p.add({ id: "a", kind: "k", has: ["x", "y", "z"] }); assert.deepEqual(p.fits({ kind: "k", has: ["x"] }, 0, 1), ["b", "c", "a"]);
  const q = new VsPlaces(3, () => 0); assert.ok(q.hold("a", 3)); assert.ok(q.keep("a")); assert.ok(q.keep("a")); assert.equal(q.keep("nobody"), false); assert.equal(q.hold("b", 1), false); const i = new VsInside(5); assert.ok(i.add("a", 0, 9, 5)); assert.equal(i.add("b", 3, 4, 1), false); assert.equal(i.at(3), 5);
  const y = new VsYear(); y.row("a", { paid: 1000, tax_bp: 0, costs: 300, commission: 100, back: 200 }); assert.deepEqual([y.of("a").keeps, y.of("a").costs, y.agrees()], [400, 300, true]); assert.deepEqual(y.differ(new Map([["a", 900], ["b", 0]])), [{ k: "a", by: 100 }]);
});
