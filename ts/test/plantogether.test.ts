/** Friends who choose their own places on one LynkLayout (SEAT point 37; ts/src/plantogether.ts). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PlacePlan } from "../src/placeplan.js";
import { PlanPick } from "../src/planpick.js";
import { PlanTogether } from "../src/plantogether.js";

const make = (seats: number[], gone: string[] = []): { P: PlacePlan; id: string; T: PlanTogether; gone: Set<string> } => { const P = new PlacePlan(() => 0, (n) => `Table ${n}`), id = P.add("rows", 0, 0, { seats, section: P.section("Stalls", 1000) }), g = new Set(gone.map((x) => `${id}:${x}`)); return { P, id, gone: g, T: new PlanTogether(["me", "ama", "leo"], P, () => g) }; };
test("one place each, never a friend's, never a sold one, and the same press gives it back", () => {
  const { T, id } = make([6], ["0-1"]), s = (n: number): string => `${id}:0-${n}`;
  assert.deepEqual([T.pick("ama", s(3)), T.pick("me", s(3)), T.pick("me", s(1)), T.pick("me", s(4)), T.pick("me", s(5)), T.pick("zoe", s(6)), T.whose(s(3)), T.whose(s(4))], ["ok", "friend", "taken", "ok", "ok", "none", "ama", ""]); assert.equal(T.pick("me", s(5)), "ok"); assert.equal(T.picks.size, 1);
});
test("who has not chosen sits nearest to the others in their row; a wheelchair place is not given unasked; not enough room is said", () => {
  const { P, T, id } = make([6, 6]), s = (r: number, n: number): string => `${id}:${r}-${n}`; P.mark([s(0, 4)], "wheelchair"); T.pick("ama", s(0, 3)); const all = T.all()!; assert.deepEqual([...all.values()].sort(), [s(0, 1), s(0, 2), s(0, 3)]);
  assert.equal(new Set(make([6]).T.all()!.values()).size, 3); const few = make([3], ["0-1"]); few.T.pick("ama", `${few.id}:0-2`); assert.equal(few.T.all(), null);
});
test("a place sold meanwhile is told to its friend and is free to be chosen anew", () => { const { T, id, gone } = make([4]); T.pick("leo", `${id}:0-2`); gone.add(`${id}:0-2`); assert.deepEqual(T.lost(), ["leo"]); assert.deepEqual(T.lost(), []); });
test("the picture shows a friend's letter, names them to who cannot see it, and refuses with their name", () => {
  const { P, T, id } = make([4]); T.pick("ama", `${id}:0-2`); const K = new PlanPick({ t: (k, v) => `${k}${v?.["name"] ?? ""}`, esc: (x) => x, num: String, money: String, act: "x", people: () => 1, friend: (i) => (T.whose(i) === "ama" ? "Ama" : "") }, P);
  assert.equal(K.press(`${id}:0-2`), false); assert.ok(K.html().includes("pp_k_friendAma")); assert.ok(/class="pp-friend"/.test(K.html())); assert.ok(/aria-label="[^"]*Ama/.test(K.html())); assert.ok(K.press(`${id}:0-1`));
});
