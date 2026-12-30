/** LynkSaver, every option of its leaders (ts/src/savertool.ts and savertoolview.ts): which goods, results, comparing by turns, copying and the page. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSaver, stStart, stTurn, type StLine } from "../src/savertool.js";
import { SaverTool, type SxLook } from "../src/savertoolview.js";

const l = (id: string, price: number, cost: number): StLine => ({ id, price, cost }), A = [l("a", 2000, 1000), l("b", 2000, 1000)];
const make = (tier: "plus" | "pro" = "pro"): LiveSaver => new LiveSaver({ country: "RW", tier, practice: true, role: (p) => (p === "ana" ? "owner" : "cashier"), ceiling: 2500 });
const on = (e: LiveSaver, name: string, steps: readonly (readonly [number, number])[], more = {}): string => { const id = e.newId(); assert.deepEqual(e.keep("2027-01-01", "ana", { ...stStart("lynkpos.sale", id, name), steps, ...more }), []); e.effect("2027-01-01", "ana", id, []); assert.equal(e.switchOn("2027-01-01", "ana", id, e.fullRate("lynkpos.sale")), ""); return id; };

test("the results of a discount: orders, what was paid, given, the share and the profit", () => {
  const e = make(), id = on(e, "Two", [[2, 1000]]); e.sell("s1", "2027-01-10", "", A); e.sell("s2", "2027-02-10", "", A); e.sell("s3", "2027-02-11", "", [A[0]!]);
  assert.deepEqual(e.stat(id, "2027-01-01", "2027-01-31"), { orders: 1, paid: 3600, given: 400, cut: 0, profit: 1600 });                       // 4000 less 10%; the first 30 days are free of the share; 3600 - 2000
  assert.deepEqual(e.stat(id, "2027-01-01", "2027-02-28"), { orders: 2, paid: 7200, given: 800, cut: 18, profit: 3182 });                     // 1% of the 1800 beyond the dearest; the single thing had no discount
  e.sell("s4", "2027-02-12", "", [{ id: "a", price: 2000 }, A[1]!]); assert.equal(e.stat(id, "2027-02-12", "2027-02-12").profit, null, "a cost is not known");
});
test("two discounts take turns by day, and the profit of whole pairs of days decides nothing by itself", () => {
  const e = make(), x = on(e, "Small", [[2, 500]]), y = on(e, "Big", [[2, 1000]]); assert.equal(e.compare("2027-03-01", "cy", x, y, 14), "not_allowed"); assert.equal(e.compare("2027-03-01", "ana", x, x, 14), "two_on"); assert.equal(e.compare("2027-03-01", "ana", x, y, 15), "not_whole"); assert.equal(e.compare("2027-03-01", "ana", x, y, 14), ""); assert.equal(e.compare("2027-03-02", "ana", x, y, 14), "running");
  const T = e.trial!; assert.deepEqual(["2027-02-28", "2027-03-01", "2027-03-02", "2027-03-14", "2027-03-15"].map((d) => stTurn(T, d)), ["", "a", "b", "b", ""]);
  assert.deepEqual(["2027-02-28", "2027-03-01", "2027-03-02", "2027-03-15"].map((d) => e.quote(d, "", A).pay), [3600, 3800, 3600, 3600], "the better one, then one day each, then the better one again");
  for (let d = 1; d <= 14; d++) for (let k = 0; k < (d % 2 ? 2 : 3); k++) e.sell(`c${d}.${k}`, `2027-03-${String(d).padStart(2, "0")}`, "", A);
  const r = e.compared("2027-03-15")!; assert.deepEqual([r.a.orders, r.a.profit, r.b.orders, r.b.profit, r.better], [14, 14 * 1781, 21, 21 * 1582, "b"]);   // 3800 - 19 - 2000 and 3600 - 18 - 2000
  assert.equal(e.compared("2027-03-08")!.better, "few", "six whole days: 6 and 9 sales"); assert.deepEqual([e.rules[0]!.on, e.rules[1]!.on], [true, true]); assert.equal(e.endCompare("2027-03-15", "ana"), true); assert.equal(e.trial, null);
  const p = make("plus"), u = on(p, "S", [[2, 500]]), v = on(p, "B", [[2, 1000]]); assert.equal(p.compare("2027-03-01", "ana", u, v, 14), "plan_trials");
});
test("a second one like it starts off; one that is compared and removed ends the comparison", () => { const e = make(), x = on(e, "Small", [[2, 500]], { only: ["a", "b"] }), y = on(e, "Big", [[2, 1000]]); assert.deepEqual(e.copy("2027-03-01", "ana", x, "Small 2"), []); const c = e.rules[2]!; assert.deepEqual([c.name, c.on, c.only], ["Small 2", false, ["a", "b"]]); e.compare("2027-03-01", "ana", x, y, 14); e.remove("2027-03-02", "ana", y); assert.equal(e.trial, null); assert.deepEqual(e.copy("2027-03-01", "ana", "none", "x"), ["no_such_rule"]); });
test("told once a discount ran 60 days without bigger baskets", () => { const e = make(); for (let i = 1; i < 6; i++) e.sell(`o${i}`, `2026-12-1${i}`, "", A); const id = on(e, "Two", [[2, 1000]]); for (let i = 1; i < 4; i++) e.sell(`n${i}`, `2027-02-1${i}`, "", A); assert.equal(e.nudge(id, "2027-02-20"), null); assert.deepEqual(e.nudge(id, "2027-03-02"), { given: 1200, days: 60 }); });
test("on the page: which goods, branches, ready ones, finding and comparing", () => {
  const L: SxLook = { t: (k, v) => k + (v ? JSON.stringify(v) : ""), money: String, locale: "en", today: "2026-12-30", may: true, label: (x) => x, esc: (s) => s, per: 100 }, g = ["a", "b", "c", "d", "e"].map((id, i) => ({ id, name: id.toUpperCase(), price: 1000 + i, cost: 600, group: i < 3 ? "food" : "home", groupName: i < 3 ? "Food" : "Home" }));
  const S = new SaverTool(g, ["lynkpos.sale"], "max", [], "USD").sample("2026-10-15", "Weekend", "Pair"); S.branches = [{ id: "one", name: "One" }, { id: "two", name: "Two" }]; let h = S.page(L); assert.ok(h.includes("sx_worth{")); assert.ok(h.includes("c3_orders")); assert.ok(h.includes("sx_only: "));
  S.act("sx:ready:1", L); assert.equal(S.edit!.steps.length, 1); S.input("sx:which", "not"); S.input("sx:pick:a", "true"); S.input("sx:pick:a", "true"); S.input("sx:branch:two", "true"); h = S.page(L); assert.ok(h.includes('data-in="sx:pick:a" checked')); S.act("sx:save", L); const r = S.E.rules[2]!; assert.deepEqual([r.not, r.only, r.branches, r.on], [["a"], [], ["two"], false]);
  S.act(`sx:change:${r.id}`, L); S.input("sx:by", "group"); assert.deepEqual(S.edit!.picked, []); assert.ok(S.page(L).includes("sx:pick:home")); S.act("sx:cancel", L); S.act("sx:again:r1", L); assert.equal(S.edit!.text.name, "Weekend 2"); S.act("sx:cancel", L);
  assert.equal(S.input("sx:find", "pai"), true); h = S.page(L); assert.ok(h.includes(">Pair<") && !h.includes("<strong>Weekend</strong>")); S.input("sx:find", ""); S.input("sx:show", "off"); assert.ok(!S.page(L).includes("<strong>Pair</strong>")); S.input("sx:show", "");
  S.act("sx:compare:r1", L); assert.ok(S.E.trial); assert.ok(S.page(L).includes("sx_cmp_few")); S.act("sx:cmpend", L); assert.equal(S.E.trial, null);
});
