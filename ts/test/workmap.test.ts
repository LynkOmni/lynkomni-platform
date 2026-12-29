/** LynkHR's places of work and LynkProj's sites on LynkMap (ts/src/workmap.ts): what may be kept, the way by real roads, and what the card says. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PlaceBook } from "../src/placebook.js";
import { WorkMap, WorkSites, wmMinutes } from "../src/workmap.js";

const t = (k: string, v?: Record<string, string | number>): string => (v ? `${k}(${Object.values(v).join(",")})` : k), A = [-1_303_200, 36_848_600] as const, B = [-1_283_600, 36_823_000] as const;
test("one place for each unit; a new one takes its place, an empty one takes it off, and a size is whole and sensible", () => {
  const S = new WorkSites(); assert.equal(S.set("", "Riverside", null, "eve").why, "wm_why_place"); assert.equal(S.set("u1", " ", null, "eve").why, "wm_why_place"); for (const r of [9, 50_001, 10.5, NaN]) assert.equal(S.set("u1", "Riverside", r, "eve").why, "wm_why_radius");
  assert.ok(S.set("u1", " Riverside ", null, "eve").ok); assert.ok(S.set("u1", "Northgate", 10, "bo").ok); assert.deepEqual(S.sites, [{ ref: "u1", place: "Northgate", radius: 10, by: "bo" }]); assert.ok(S.set("u1", "", null, "bo").ok); assert.deepEqual(S.sites, []); assert.equal(S.log.length, 3);
});
test("the way by car is over real roads, or none is known; never a straight line", () => { const m = wmMinutes(A, B, 0)!; assert.ok(m > 3 && m < 60, String(m)); assert.equal(wmMinutes(A, A, 0), 1); assert.equal(wmMinutes(A, [0, 0], 0), null); });
test("the page: units at one place are one mark, the card names units and never people, and saving goes through the shared book", () => {
  const book = new PlaceBook(), M = new WorkMap({ t, ns: "wk:wf", slot: "x", places: book, kind: "hr", now: () => 0, refs: () => [{ id: "u1", name: "Bakers", note: "People: 4", n: 4 }, { id: "u2", name: "Drivers", note: "People: 2", n: 2 }] }); assert.doesNotMatch(M.html(), /wm_title_hr/);
  assert.ok(M.input("wk:wf:splace", "Riverside")); assert.equal(M.act("wk:wf:site", "eve")!.note!.ok, true); M.input("wk:wf:sref", "u2"); M.input("wk:wf:splace", "Riverside"); M.act("wk:wf:site", "eve"); assert.match(M.html(), /wm_title_hr/); assert.match(M.html(), /<option value="Riverside"/, "asks once where Riverside is");
  M.input("wk:wf:mtyped", "-1.3032, 36.8486"); assert.equal(M.act("wk:wf:mplaced", "eve")!.note!.ok, true); assert.deepEqual(book.get("riverside")?.at, [...A]); M.act("wk:wf:mspot:m0", "eve"); assert.match(M.html(), /Bakers · People: 4<\/li><li>Drivers · People: 2/); assert.equal(M.act("wk:wf:other", "eve"), null);
});
test("a project's site has a size, and a wrong one says which are right", () => {
  const M = new WorkMap({ t, ns: "wk:po", slot: "y", kind: "pj", now: () => 0, refs: () => [{ id: "p1", name: "P-01", note: "active", n: 1 }] }); M.input("wk:po:splace", "Yard"); M.input("wk:po:sradius", "5"); assert.match(M.act("wk:po:site", "eve")!.note!.text, /wm_why_radius\(10,50/); assert.match(M.html(), /value="5"/); M.input("wk:po:sradius", "300"); assert.ok(M.act("wk:po:site", "eve")!.note!.ok); assert.match(M.html(), /value="300"/);
});
