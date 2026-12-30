/** LynkCRM's lists (ts/src/crmlists.ts): columns, sorting, filters, kept views, many at once and taking it back; and records taken off
 *  and brought back, a new owner, and a deal changed later. Every expected figure is worked by hand beside the list below. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveCrmLists } from "../src/crmlists.js";
import type { ClSource } from "../src/crmlists.js";
import { LiveDeals } from "../src/deallive.js";

const PEOPLE = [{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "s", role: "staff" }, { id: "s2", role: "staff" }];
function make() {
  const c = new LiveCRM(PEOPLE, () => "2026-12-30"), add = (name: string, country: string, lifecycle: string, owner: string, created: string): string => c.addAccount({ name, country, lifecycle: lifecycle as "customer", owner, created }, "o").id!;
  // five companies: 3 customers (2 in Rwanda, 1 in Kenya), 1 prospect in Kenya, 1 former without a country
  const ids = [add("Amber", "RW", "customer", "s", "2026-12-28"), add("Birch", "KE", "prospect", "s", "2026-12-01"), add("Cedar", "RW", "customer", "s2", "2026-11-01"), add("Dune", "KE", "customer", "s", "2026-12-29"), add("Elm", "", "former", "m", "2025-01-01")];
  const src: ClSource = { id: "companies", start: ["name", "country"], fields: [{ id: "name", label: "x", type: "text" }, { id: "country", label: "x", type: "text", change: true }, { id: "lifecycle", label: "x", type: "choice", change: true, options: () => [["prospect", "Zz"], ["customer", "Aa"], ["partner", "P"], ["former", "Mm"]] }, { id: "created", label: "x", type: "day" }, { id: "owner", label: "x", type: "choice", change: true, options: () => PEOPLE.map((p) => [p.id, p.id]) }, { id: "n", label: "x", type: "number" }],
    rows: () => c.liveAccounts().map((a) => ({ id: a.id, name: a.name, v: { name: a.name, country: a.country, lifecycle: a.lifecycle, created: a.created, owner: a.owner, n: a.name.length } })), set: (id, f, v, who) => (f === "owner" ? c.setOwner(id, v, who) : c.editAccount(id, f as "name", v, who)) };
  return { c, ids, L: new LiveCrmLists(c, () => "2026-12-30", () => [src]) };
}
const names = (L: LiveCrmLists, o: object): string => L.rows({ ...L.fresh("companies"), ...o }, "o").map((r) => r.name[0]).join("");

test("filters hold together or one by one, days count from today, and an empty value comes last", () => {
  const { L } = make();
  assert.equal(names(L, {}), "ABCDE"); assert.equal(names(L, { up: false }), "EDCBA");
  assert.equal(names(L, { sort: "country" }), "BDACE", "Kenya, Rwanda, then the one without"); assert.equal(names(L, { sort: "country", up: false }), "ACBDE", "without a country still last");
  assert.equal(names(L, { sort: "lifecycle" }), "ACDEB", "sorted by the words shown: Aa, Mm, Zz");
  const rw = { field: "country", op: "is", value: "rw" }, cu = { field: "lifecycle", op: "is", value: "customer" };
  assert.equal(names(L, { when: [rw, cu] }), "AC"); assert.equal(names(L, { when: [rw, cu], any: true }), "ACD");
  assert.equal(names(L, { when: [{ field: "created", op: "last", value: "7" }] }), "AD", "28 and 29 December"); assert.equal(names(L, { when: [{ field: "created", op: "before", value: "2026-12-01" }] }), "CE");
  assert.equal(names(L, { when: [{ field: "country", op: "empty", value: "" }] }), "E"); assert.equal(names(L, { when: [{ field: "country", op: "not", value: "KE" }] }), "ACE", "no country is not Kenya");
  assert.equal(names(L, { when: [{ field: "n", op: "less", value: "5" }] }), "DE", "Dune 4 and Elm 3 letters"); assert.equal(names(L, { words: "zz" }), "B", "the words shown are searched too");
  assert.equal(L.whenWhy("companies", { field: "created", op: "before", value: "2026-02-30" }), "crd_why_day"); assert.equal(L.whenWhy("companies", { field: "n", op: "more", value: "1.5" }), "crw_why_number"); assert.equal(L.whenWhy("companies", { field: "created", op: "last", value: "0" }), "crw_why_days"); assert.equal(L.whenWhy("companies", { field: "country", op: "before", value: "x" }), "crw_why_when");
});
test("a kept view fills itself; one's own is seen by nobody else, a shared one changes only by its maker, the owner or a manager", () => {
  const { c, L } = make(), shape = { ...L.fresh("companies"), when: [{ field: "lifecycle", op: "is", value: "customer" }] };
  const mine = L.keep({ name: "Mine", shared: false, shape }, "s").id!, all = L.keep({ name: "Customers", shared: true, shape }, "s").id!;
  assert.deepEqual(L.viewsFor("s2").map((v) => v.name), ["Customers"]); assert.equal(L.viewsFor("s").length, 2);
  assert.equal(L.keep({ id: all, name: "X", shared: true, shape }, "s2").why, "crw_why_view"); assert.equal(L.keep({ id: mine, name: "X", shared: true, shape }, "o").why, "crw_why_view", "not even the owner changes a private one"); assert.ok(L.keep({ id: all, name: "Our customers", shared: true, shape }, "m").ok);
  assert.equal(L.keep({ name: "our CUSTOMERS", shared: false, shape }, "s2").why, "crw_why_same"); assert.equal(L.keep({ name: " ", shared: false, shape }, "s").why, "crw_why_name"); assert.equal(L.keep({ name: "B", shared: false, shape: { ...shape, cols: [] } }, "s").why, "crw_why_cols"); assert.equal(L.keep({ name: "B", shared: false, shape: { ...shape, board: "country" } }, "s").why, "crw_why_cols");
  const v = L.views.find((x) => x.id === all)!; assert.equal(L.rows(v.shape, "o").length, 3); c.addAccount({ name: "Fir", lifecycle: "customer" }, "o"); assert.equal(L.rows(v.shape, "o").length, 4);
  shape.when.length = 0; assert.equal(L.rows(v.shape, "o").length, 4, "the kept view does not change with the page's own"); assert.equal(L.drop(all, "s2").why, "crw_why_view"); assert.ok(L.drop(all, "o").ok);
});
test("many records change at once through their own rules, and only untouched ones are taken back", () => {
  const { c, ids, L } = make(), r = L.many("companies", ids.slice(0, 4), "owner", "m", "o");
  assert.equal(r.done, 4); assert.ok(ids.slice(0, 4).every((x) => c.account(x)!.owner === "m" && c.account(x)!.team.includes("m")));
  c.setOwner(ids[1]!, "s2", "o"); const n = L.last("o")!.n; assert.equal(L.undo(n, "s").ok, false, "only the person who did it"); assert.deepEqual([L.undo(n, "o").done, c.account(ids[0]!)!.owner, c.account(ids[1]!)!.owner, c.account(ids[2]!)!.owner], [3, "s", "s2", "s2"]); assert.equal(L.last("o"), undefined);
  const bad = L.many("companies", ids, "country", "Rwanda", "o"); assert.equal(bad.ok, false); assert.equal(bad.refused.length, 5); assert.equal(bad.why, "crl_why_country");
  assert.equal(L.many("companies", ids, "lifecycle", "friend", "o").why, "crw_why_value"); assert.equal(L.many("companies", ids, "created", "2026-01-01", "o").why, "crw_why_field"); assert.equal(L.many("companies", [], "owner", "m", "o").why, "crw_why_none");
  const some = L.many("companies", ids, "country", "KE", "o"); assert.equal(some.done, 3, "Birch and Dune were in Kenya already");
});
test("a record taken off comes back whole; a deal is renamed, resized and handed over", () => {
  const { c, ids } = make(), who = c.addContact({ name: "Ama", accounts: [{ account: ids[0]!, role: "" }] }, "o").id!;
  assert.equal(c.takeOff(ids[0]!, "o").why, "crw_why_in_use"); assert.equal(c.takeOff(ids[1]!, "s").why, "crd_why_role"); assert.equal(c.takeOff(ids[1]!, "m", () => true).why, "crw_why_in_use"); assert.ok(c.takeOff(ids[1]!, "m").ok); assert.equal(c.account(ids[1]!), undefined); assert.equal(c.takenOff().length, 1); assert.equal(c.bringBack(ids[1]!, "s").why, "crd_why_role"); assert.ok(c.bringBack(ids[1]!, "o").ok); assert.equal(c.account(ids[1]!)!.name, "Birch");
  assert.ok(c.takeOff(who, "o").ok); assert.ok(c.eraseContact(who, "o").ok, "someone taken off can still ask to be erased"); assert.equal(c.takenOff().length, 0);
  const D = new LiveDeals(c, PEOPLE.map((p) => ({ ...p, team: "t" }))); D.savePipeline({ id: "p", name: "P", chances: {}, exit: {}, playbook: {} }, "o"); D.open({ name: "Roof", account: ids[2]!, pipeline: "p", amount: 1000, currency: "USD", close: "2027-01-10" }, "s");
  assert.equal(D.change(1, { name: "" }, "s").why, "dl_why_name"); assert.equal(D.change(1, { amount: 1.5 }, "s").why, "dl_why_amount"); assert.equal(D.change(1, { name: "x" }, "s2").why, "dl_why_access"); D.addMember(1, "s2", "finance", "s"); assert.equal(D.change(1, { owner: "s2" }, "s2").why, "dl_why_access", "a member does not take the deal");
  assert.ok(D.change(1, { name: "New roof", amount: 2500, owner: "s2" }, "s").ok); const d = D.deal(1)!; assert.deepEqual([d.name, d.amount, d.owner, d.team], ["New roof", 2500, "s2", [{ who: "s2", role: "owner" }]]); assert.equal(D.visible("s").length, 0);
});
