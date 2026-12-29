import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FLOW_BUILDER } from "../src/flows.generated.js";
import { FwView } from "../src/flowview.js";

const words = (f: string) => JSON.parse(readFileSync(new URL(`../../../web/${f}/strings.en.json`, import.meta.url), "utf8")) as Record<string, string>, EN = { ...words("office"), ...words("fields") };
const view = () => new FwView({ t: (k, v) => (EN[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (_m, n: string) => String(v?.[n] ?? "")), icon: () => "", today: "2026-12-29" });
test("every ready-made automation becomes a draft that nobody runs until it is tried, approved by someone else and published", () => {
  const v = view(), list = FLOW_BUILDER.recipes.list; assert.ok(v.draw("fw_recipes").split("data-recipe=").length - 1 === list.length);
  for (const r of list) {
    assert.ok(v.act(`of:fw:recipe:${r.id}`)); assert.equal(v.note?.ok, true, `${r.id}: ${v.note?.text}`); const f = v.X.flow(v.open)!; assert.equal(v.X.latest(f).state, "draft"); assert.equal(f.runAs, "ana");
    assert.equal(v.X.submit("ana", f.id).why, "simulate"); assert.ok(v.X.simulate("ana", f.id, []).ok); assert.ok(v.X.submit("ana", f.id).ok); assert.equal(v.X.approve("ana", f.id).why, "own"); assert.ok(v.X.approve("grace", f.id).ok); assert.ok(v.X.publish("ana", f.id).ok);
  }
  assert.doesNotMatch(v.draw("fw_recipes") + v.draw("fw_flows") + v.draw("fw_builder"), /MISSING:|undefined|NaN/); assert.match(v.draw("fw_recipes"), /Create a task · Order more/); assert.equal(new Set(v.X.flows.map((f) => f.name)).size, list.length, "each draft has a name of its own");
});
test("staff may look at the library and cannot make a draft from it; an unknown one does nothing", () => {
  const v = view(); v.input("of:fw:who", "johnny"); v.act(`of:fw:recipe:stock_tell`); assert.equal(v.note?.ok, false); v.act("of:fw:recipe:none"); assert.equal(v.X.flows.length, 0);
});
