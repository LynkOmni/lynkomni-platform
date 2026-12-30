/** The school's own fields, reports, shop and lockers; every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveFees } from "../src/schoolfees.js";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolOwn } from "../src/schoolown.js";

function set() {
  const c = { d: "2026-11-02" }, E = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "omar", name: "Omar", role: "office" }, { id: "olu", name: "Olu", role: "bursar" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "eve", name: "Eve", role: "teacher" }, { id: "dan", name: "Dan", role: "driver" }], () => c.d, () => 1_793_600_000);
  E.addTerm("ama", "Term 1", "2026-09-01", "2026-12-18"); const a = E.addClass("omar", "4A", "tia", [{ subject: "Maths", teacher: "tia" }]).id!, b = E.addClass("omar", "4B", "eve", [{ subject: "Maths", teacher: "eve" }]).id!;
  const kid = (name: string, cls: string): string => { const id = E.enrol("omar", { name, adult: false, cls }).id!; E.addGuardian("omar", id, `g${name}`, `g${name}`, ""); return id; }; const F = new LiveFees(E, "USD"); return { c, E, F, O: new LiveSchoolOwn(E, F), a, b, zoe: kid("Zoe", a), kai: kid("Kai", a), ida: kid("Ida", b) };
}
test("own fields: who sees, who fills, and what is refused", () => {
  const { O, zoe, ida } = set(), add = (name: string, more: object = {}) => O.addField("ama", { name, kind: "text", choices: [], see: ["office"], fill: ["teacher"], ...more });
  assert.equal(O.addField("tia", { name: "x", kind: "text", choices: [], see: ["office"], fill: [] }).why, "not_allowed"); const bus = add("Bus stop").id!; assert.equal(add("bus stop").why, "name"); assert.equal(add("House", { kind: "choice", choices: ["Red", " red2 ", "Red"] }).ok, true); assert.equal(add("Two", { kind: "choice", choices: ["Red", "Red"] }).why, "own_choices"); assert.equal(add("None", { see: [] }).why, "own_see");
  assert.equal(O.fill("tia", bus, zoe, "Mill Road").ok, true); assert.equal(O.fill("tia", bus, ida, "x").why, "not_allowed", "not her class"); assert.equal(O.fill("omar", bus, zoe, "x").why, "not_allowed", "the office only looks"); assert.equal(O.fill("tia", bus, zoe, "4111 1111 1111 1111").why, "own_card");
  assert.equal(O.value("omar", bus, zoe)?.value, "Mill Road"); assert.equal(O.value("olu", bus, zoe), null, "the bursar was not named"); assert.equal(O.value("eve", bus, zoe), null);
  const num = add("Seats", { kind: "number" }).id!; assert.equal(O.fill("tia", num, zoe, "1.5").why, "figure"); assert.equal(O.fill("tia", num, zoe, "3").ok, true); assert.equal(O.fill("tia", num, zoe, "").ok, true); assert.equal(O.value("tia", num, zoe), null);
  O.dropField("ama", bus); assert.equal(O.values.size, 0);
});
test("own reports show each person only what they may see", () => {
  const { O, F, E, a, zoe, kai, ida } = set(), diet = O.addField("ama", { name: "Choir", kind: "yes_no", choices: [], see: ["head", "bursar"], fill: ["head"] }).id!; O.fill("ama", diet, zoe, "yes"); O.fill("ama", diet, ida, "yes");
  F.charge("olu", { learner: zoe, term: E.terms[0]!.id, name: "Trip", amount: 1_500, due: "2026-11-20" }); E.addWork("tia", { cls: a, subject: "Maths", term: E.terms[0]!.id, title: "Test", max: 10, weight: 5_000 });
  const id = O.addReport("ama", { name: "Choir", cls: "", where: null, columns: ["class", "missing", "owed", `own:${diet}`], weekday: 0 }).id!;
  assert.deepEqual(O.run("ama", id), { columns: ["class", "missing", "owed", `own:${diet}`], rows: [{ learner: ida, cells: ["4B", 0, 0, "yes"] }, { learner: kai, cells: ["4A", 1, 0, null] }, { learner: zoe, cells: ["4A", 1, 1_500, "yes"] }], left: 0 }, "by name: Ida, Kai, Zoe");
  assert.deepEqual(O.run("tia", id), { columns: ["class", "missing"], rows: [{ learner: kai, cells: ["4A", 1] }, { learner: zoe, cells: ["4A", 1] }], left: 2 }, "her own class, no money and no field she may not see"); assert.equal(O.run("dan", id), null);
  const only = O.addReport("ama", { name: "Only choir", cls: "", where: { field: diet, value: "yes" }, columns: ["class"], weekday: null }).id!; assert.deepEqual(O.run("ama", only)!.rows.map((r) => r.learner), [ida, zoe]); assert.deepEqual(O.run("tia", only)!.rows, [], "who is on the list would tell her the field");
  assert.equal(O.addReport("tia", { name: "Money", cls: "", where: null, columns: ["owed"], weekday: null }).why, "own_columns"); assert.deepEqual(O.ready("ama").map((r) => r.name), ["Choir"], "2 November 2026 is a Monday"); assert.equal(O.dropReport("tia", id).why, "not_allowed");
});
test("the shop: asked for, laid ready and billed, handed over, another size", () => {
  const { O, F, c, zoe } = set(), i = O.addItem("omar", { name: "Shirt", price: 1_200, used: false, sizes: [{ size: "S", stock: 2 }, { size: "M", stock: 1 }] }).id!;
  assert.equal(O.ask("gKai", zoe, i, "S", 1).why, "not_allowed"); assert.equal(O.ask("gZoe", zoe, i, "S", 3).why, "own_none"); const o = O.ask("gZoe", zoe, i, "S", 2).id!; assert.equal(O.items[0]!.sizes[0]!.stock, 0); assert.equal(F.bills.length, 0, "nothing to pay yet");
  assert.equal(O.callOff("gZoe", o).ok, true); assert.equal(O.items[0]!.sizes[0]!.stock, 2); const p = O.ask("gZoe", zoe, i, "S", 1).id!; O.items[0]!.price = 9_999;
  assert.equal(O.lay("tia", p).why, "not_allowed"); assert.equal(O.lay("omar", p).ok, true); assert.deepEqual(F.bills.map((b) => [b.total, b.lines[0]!.name]), [[1_200, "Shirt S"]], "the price the family saw"); assert.equal(O.callOff("gZoe", p).why, "own_ready"); O.hand("omar", p);
  assert.equal(O.swap("omar", p, "M").ok, true); assert.deepEqual(O.items[0]!.sizes.map((s) => s.stock), [2, 0]); assert.equal(F.bills.length, 1); c.d = "2026-12-03"; assert.equal(O.swap("omar", p, "S").why, "own_late", "31 days after 2 November"); c.d = "2026-12-02"; assert.equal(O.swap("omar", p, "S").ok, true, "the 30th day still counts");
});
test("lockers: a row at once, a class at once, and which to empty", () => {
  const { O, E, c, a, zoe, kai, ida } = set(); assert.deepEqual(O.addLockers("omar", "Hall", 9, 10), { ok: true, made: 2 }); assert.deepEqual(O.addLockers("omar", "Hall", 8, 10), { ok: true, made: 1 }); assert.deepEqual(O.lockers.map((l) => l.no), ["8", "9", "10"]);
  O.mend("omar", O.lockers[0]!.id, true); assert.equal(O.give("omar", O.lockers[0]!.id, ida, "2026-12-18").why, "own_locker"); O.give("omar", O.lockers[1]!.id, ida, "2026-11-10"); const g = O.giveClass("omar", a, "2026-12-18"); assert.equal(g.given, 1); assert.deepEqual(g.left, [zoe], "only number 10 was free, and Kai comes first by name"); assert.equal(O.lockerOf(kai)?.no, "10"); assert.equal(O.give("omar", O.lockers[1]!.id, kai, "2026-12-18").why, "own_locker");
  c.d = "2026-11-11"; assert.deepEqual(O.lockers.filter((l) => O.over(l)).map((l) => l.no), ["9"]); assert.equal(O.lockerOf(ida), undefined); O.back("omar", O.lockers[1]!.id); E.learner(kai)!.state = "left"; assert.deepEqual(O.lockers.filter((l) => O.over(l)).map((l) => l.no), ["10"]);
});
