import test from "node:test";
import assert from "node:assert/strict";
import { OwnRoles } from "../src/ownroles.js";
const t = (k: string): string => k;
test("a role is made only after the step-up card, and ticking a right also ticks seeing it", () => {
  const o = new OwnRoles(() => 0); o.act("or:new", true); o.input("or:name", "Shift leader"); o.input("or:p:inv:approve", "", true); assert.deepEqual(o.form!.perms["inv"], ["view", "approve"]);
  assert.equal(o.act("or:save", true), "ask"); assert.equal(o.roles.length, 0); o.done(); assert.deepEqual(o.roles.map((r) => [r.name, r.perms]), [["Shift leader", { inv: ["view", "approve"] }]]); assert.equal(o.form, null);
});
test("changing what it is built from takes away what that role may not do; taking away seeing takes the rest", () => {
  const o = new OwnRoles(() => 0); o.act("or:new", true); o.input("or:p:inv:approve", "", true); o.input("or:base", "staff"); assert.deepEqual(o.form!.perms["inv"], ["view"]); o.input("or:p:inv:prepare", "", true); o.input("or:p:inv:view", "", false); assert.deepEqual(o.form!.perms["inv"], []);
});
test("problems name their field; staff change nothing; a role somebody has is not removed", () => {
  let n = 2; const o = new OwnRoles(() => n); assert.equal(o.act("or:new", false), "drawn"); assert.equal(o.form, null); o.act("or:new", true); assert.equal(o.act("or:save", true), "drawn"); assert.deepEqual(o.form!.why, ["name", "nothing"]); assert.match(o.html(t, ["acc", "inv"], true, true), /or_e_nothing/);
  o.roles = [{ id: "own:a", name: "A", base: "staff", perms: { inv: ["view"] } }]; o.form = null; assert.equal(o.act("or:drop:own:a", true), "drawn"); assert.match(o.html(t, ["inv"], true, true), /or_used/); n = 0; assert.equal(o.act("or:drop:own:a", true), "ask"); o.done(); assert.equal(o.roles.length, 0);
  assert.match(o.html(t, ["inv"], true, false), /or_plan/);
});
