/** LynkLayout on the device and in the cloud give every place the same name (contract/vectors/layouts.v1.json; `python3 tools/layouts_vectors.py` after a change). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { llGone } from "../src/layoutlive.js";
import { PlacePlan } from "../src/placeplan.js";
import { ppMerge } from "../src/planmerge.js";

const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/layouts.v1.json`, "utf8")) as { now: number; cases: { book: object; names: Record<string, string>; sellable: string[]; capacity: number; gone: string[] }[] };
test("names, free places, how many and what would be gone are the same as core/layouts.py", () => {
  for (const c of V.cases) { const P = PlacePlan.from(JSON.stringify(c.book), () => V.now); assert.deepEqual(Object.fromEntries(P.names()), c.names); assert.deepEqual(P.places().filter((x) => x.mark !== "closed").map((x) => x.id).sort(), c.sellable); assert.equal(P.totals().places, c.capacity); assert.deepEqual(llGone(P, ["A1", "Stalls A1", "Nowhere 9"]), c.gone); }
});

test("two changes of one layout become the same one as in core/layouts.py, with the same questions", () => { const l = (V as unknown as { merges: { base: never; mine: never; theirs: never; keep: Record<string, "mine" | "theirs">; out: object }[] }).merges; assert.ok(l.length >= 7); for (const m of l) assert.deepEqual(ppMerge(m.base, m.mine, m.theirs, m.keep), m.out); });

test("a saved layout stays exactly as long as core/saved_layouts.py says", async () => { const { psState, psPrice, PS_TIERS } = await import("../src/plansaved.js"), S = (V as unknown as { saving: { states: { x: never; org: never; now: number; out: object }[]; prices: Record<string, number[]> } }).saving; for (const s of S.states) assert.deepEqual(psState(s.x, s.org, s.now), s.out); for (const k of PS_TIERS) assert.deepEqual([psPrice(k), psPrice(k, true)], S.prices[k]); });

test("who stays keeps the name on the ticket when a section beside it comes or goes, as in core/layouts.py", () => {
  const l = (V as unknown as { staying: { was: object | null; next: object; called: Record<string, Record<string, string> | null>; names: Record<string, string> }[] }).staying; assert.ok(l.length >= 6);
  for (const c of l) { const P = PlacePlan.from(JSON.stringify(c.next), () => V.now); P.keep_names(c.was && PlacePlan.from(JSON.stringify(c.was), () => V.now)); assert.deepEqual(Object.fromEntries(P.names()), c.names); assert.deepEqual(Object.fromEntries(P.b.parts.map((p) => [p.id, p.called ?? null])), c.called); }
});
