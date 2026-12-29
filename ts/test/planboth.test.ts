/** Two people changed one layout: a question only where they differ (SEAT points 28 and 48; ts/src/planboth.ts, in the layout maker ts/src/planview.ts). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PlacePlan } from "../src/placeplan.js";
import type { PpBook } from "../src/placeplan.js";
import { PlanBoth } from "../src/planboth.js";

test("what one changed is in; what both changed waits for a choice, and nothing goes on before it", () => {
  const P = new PlacePlan(() => 0, (n) => `Table ${n}`), a = P.add("table", 0, 0, { chairs: 4 }), b = P.add("table", 300, 0, { chairs: 4 }), base = JSON.parse(P.book) as PpBook, mine = JSON.parse(P.book) as PpBook, theirs = JSON.parse(P.book) as PpBook; mine.parts[0]!.x = 40; theirs.parts[0]!.y = 40; theirs.parts = theirs.parts.filter((p) => p.id !== b); mine.name = "Hall A"; let got: PlacePlan | null = null;
  const make = (t: PpBook): PlanBoth => new PlanBoth({ t: (k, v) => `${k}${v?.["name"] ?? ""}`, esc: (s) => s, act: "x", plan: (q) => PlacePlan.from(JSON.stringify(q)), done: (q) => { got = q; } }, base, mine, t, "Kofi"), B = make(theirs);
  assert.equal(B.left, 1); assert.ok(B.html().includes("Table 1") && B.html().includes("disabled")); assert.equal(B.act("go"), false); assert.equal(got, null); B.act("0-mine"); assert.equal(B.left, 0); assert.equal(B.act("go"), true); const g = got as unknown as PlacePlan; assert.deepEqual([g.part(a)!.x, g.part(a)!.y, g.part(b), g.b.name], [40, 0, null, "Hall A"].map((x, i) => (i === 2 ? g.part(b) : x))); assert.ok(!g.part(b));
  const free = make({ ...base, name: base.name, parts: base.parts.map((p) => (p.id === b ? { ...p, chairs: 6 } : p)) }); assert.equal(free.left, 0); assert.ok(free.html().includes("pp_b_in")); assert.ok(free.act("go"));
});
