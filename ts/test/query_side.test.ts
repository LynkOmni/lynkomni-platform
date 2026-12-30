/** A business beside its rivals, where visits begin and end, and a chosen way: every figure worked out by hand. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { qsWorld } from "../src/querysample.js";
import { qyChosenWay, qyEnds, qySideIs, qySides, qyWayOn } from "../src/queryside.js";
import type { QySideKind } from "../src/queryside.js";
import { QueryView } from "../src/queryview.js";

const read = (n: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${n}/strings.en.json`, import.meta.url), "utf8")) as Record<string, string>, W = { ...read("fields"), ...read("query") };
const make = (): { v: QueryView; w: ReturnType<typeof qsWorld> } => { const w = qsWorld(1_798_200_000); return { w, v: new QueryView({ t: (k, g) => Object.entries(g ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), W[k] ?? `MISSING:${k}`), num: (n) => n.toLocaleString("en"), money: (n) => `$${n / 100}`, day: (d) => d, month: (m) => `M${m}`, land: (x) => x, tongue: (x) => x }, w) }; };

test("each word stands where it belongs", () => {
  const m = (o: Record<string, [number, number | null]>) => new Map(Object.entries(o).map(([k, [value, place]]) => [k, { value, place }]));
  const rows = qySides(m({ rye: [900, 5], cake: [100, 2], mine: [50, 1], open: [40, 3] }), new Map([["a", m({ rye: [900, 1], cake: [100, 4], all: [700, 3], one: [800, 9], open: [40, null] })], ["b", m({ rye: [900, 4], cake: [120, 9], all: [700, 2], open: [40, 7] })]]));
  const of = (k: QySideKind): string[] => rows.filter((r) => qySideIs(r, k, 2)).map((r) => r.name);
  assert.deepEqual([of("some"), of("missing"), of("weak"), of("strong"), of("shared"), of("unique")], [["one", "all"], ["all"], ["rye"], ["cake"], ["rye", "cake", "open"], ["mine"]]); assert.equal(rows.find((r) => r.name === "cake")!.value, 120, "the higher of the two"); assert.equal(qySideIs(rows[0]!, "missing", 0), false);
});
test("where visits begin and end, and a way a person chooses", () => {
  const f = { views: 100, visits: 40, pages: [["/", 50, 30, 45], ["/a", 30, 5, 10], ["/b", 20, 5, 25]] as [string, number, number, number][] };
  assert.deepEqual(qyEnds(f).map((x) => [x.page, x.ended]), [["/", 5], ["/a", 20], ["/b", 0]]); assert.equal(qyChosenWay("/"), null); assert.equal(qyChosenWay("/\n/"), null); assert.equal(qyChosenWay("/\na"), null); assert.equal(qyChosenWay("/\n/a?x=1"), null); assert.deepEqual(qyChosenWay(" /\n\n/a "), ["/", "/a"]); assert.equal(qyChosenWay("/\n/1\n/2\n/3\n/4\n/5\n/6"), null);
  assert.deepEqual(qyWayOn(["/", "/a", "/z", "/b"], f, [{ from: "/", to: "/a", n: 20 }]), [{ from: "/", to: "/a", of: 50, n: 20 }, { from: "/a", to: "/z", of: 30, n: null }, { from: "/z", to: "/b", of: null, n: null }]);
});
test("on the screens", () => {
  const { v, w } = make(); v.act("go:words"); let h = v.draw(); assert.ok(h.includes(W["qy_sd"]!.replace("'", "&#39;")) || h.includes(W["qy_sd"]!)); for (const k of ["missing", "weak", "strong", "shared", "unique", "some"]) { v.f["sdkind"] = k; assert.doesNotMatch(v.draw(), /MISSING:|undefined|NaN/); }
  v.act("go:links"); h = v.draw(); assert.ok(h.includes(W["qy_sk"]!)); v.act("onerival:good-oven.example"); assert.ok(v.draw().includes("Position now: 1. Before: 4."));
  v.act("go:visitors"); assert.ok(v.draw().includes(W["qy_fw"]!)); v.act("wayon"); assert.equal(v.note?.text, W["qy_yw_why"]); v.f["ywin"] = "/\n/rye\n/order\n/none"; v.act("wayon"); h = v.draw(); assert.match(h, /Went straight on: 210 of 402[^<]*52/); assert.match(h, /Went straight on: 140 of 292/); assert.ok(h.includes("Fewer than 5")); assert.ok(!w.live.changes.some((c) => JSON.stringify(c.data).includes("ywin")));
  v.act("go:tools"); v.f["tbin"] = "good-oven.example"; w.table = [{ line: "good-oven.example", kind: "site", site: "good-oven.example", band: 100_000, links: 0 }, { line: "x.example", kind: "site", site: "x.example", band: null, links: null }]; h = v.draw(); assert.ok(h.includes("Links to you: 0")); assert.doesNotMatch(h, /MISSING:/);
});
