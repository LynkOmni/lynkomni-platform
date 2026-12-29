// LynkStock's supplier finder (catalog/sourcing.v1.json finder): found only by choice, by words and never by money; asked, answered, closed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSourcing } from "../src/sourcelive.js";
import { LiveSupplierPortal } from "../src/supportal.js";
import { LiveFinder, fiList } from "../src/supfind.js";

function setup() {
  const clock = { day: "2026-12-01" }, s = new LiveSourcing(() => clock.day), P = new LiveSupplierPortal(s), D = new LiveFinder(P, () => clock.day);
  const co = (name: string, tax: string) => ({ name, legal_name: `${name} Ltd`, tax_id: tax, country: "GB", currency: "GBP", terms: 30, bank: { iban: "GB33 BUKB 2020 1555 5555 55", holder: `${name} Ltd` }, categories: [] });
  const a = P.signUp("acct-a", co("Fabrikam", "TX80001")).id!, b = P.signUp("acct-b", co("Contoso", "TX70001")).id!;
  return { clock, P, D, a, b, ra: P.supplierOf(a)!, rb: P.supplierOf(b)! };
}

test("hidden until shown, found by words and country, best match first and never with anything private", () => {
  const { D, a, b, ra, rb } = setup();
  assert.deepEqual(D.find("boxes"), [], "nobody is found before they choose it");
  for (const bad of [{ about: "", items: "Boxes", countries: "GB" }, { about: "Boxes", items: "", countries: "GB" }, { about: "Boxes", items: "Boxes", countries: "Britain" }, { about: "Write to me@x.example", items: "Boxes", countries: "GB" }, { about: "Call +44 20 7946 0000", items: "Boxes", countries: "GB" }]) assert.equal(D.show(a, ra, bad).why, "su_why_profile");
  assert.ok(D.show(a, ra, { about: "Boxes for shops", items: "Boxes, Tape", countries: "gb, fr" }).ok); assert.ok(D.show(b, rb, { about: "Packing", items: "Boxes", countries: "GB" }).ok);
  assert.equal(D.show(b, ra, { about: "x", items: "y", countries: "GB" }).ok, false, "nobody writes another supplier's profile");
  // "boxes tape": Fabrikam matches both words, Contoso one; the same words in another case or half typed still match.
  assert.deepEqual(D.find("boxes tape").map((p) => p.name), ["Fabrikam", "Contoso"]); assert.deepEqual(D.find("BOX").map((p) => p.name), ["Contoso", "Fabrikam"]);
  assert.deepEqual(D.find("boxes", "fr").map((p) => p.name), ["Fabrikam"]); assert.deepEqual(D.find("steel"), []);
  assert.ok(!/BUKB|TX80001|GBP/.test(JSON.stringify(D.find("")))); assert.ok(D.hide(a, ra).ok); assert.deepEqual(D.find("tape"), []);
});

test("a buyer asks, the supplier answers once or says no, and a question closes after 14 days", () => {
  const { clock, P, D, a, b, ra, rb } = setup();
  D.show(a, ra, { about: "Boxes for shops", items: "Boxes", countries: "GB" });
  const o = { what: "Boxes 40 cm", qty: "500", needed: "2026-12-20" };
  assert.equal(D.ask("Northwind", rb, o).why, "su_why_state", "only a supplier who can be found is asked");
  for (const bad of [{ ...o, what: "" }, { ...o, qty: " " }, { ...o, needed: "2026-12-01" }, { ...o, needed: "2026-12-32" }, { ...o, what: "Mail me@x.example" }]) assert.equal(D.ask("Northwind", ra, bad).why, "sa_why_ask");
  const q = D.ask("Northwind", ra, o).id!; assert.equal(D.ask("Northwind", ra, o).why, "sa_why_ask", "the same question once");
  assert.equal(D.answer(b, q, "Yes").ok, false, "another supplier cannot answer"); assert.equal(D.answer(a, q, " ").why, "su_why_answer");
  assert.equal(D.forSupplier(b, ra), null, "another supplier sees nothing"); assert.ok(D.answer(a, q, "Yes, 5 days").ok); assert.equal(D.answer(a, q, "No").ok, false);
  assert.deepEqual(D.asked("Northwind").map((x) => [x.state, x.answer]), [["answered", "Yes, 5 days"]]); assert.deepEqual(D.asked("Contoso"), []);
  const n = D.ask("Northwind", ra, { ...o, what: "Tape" }).id!; assert.ok(D.answer(a, n, null).ok); assert.equal(D.asked("Northwind")[0]!.state, "declined");
  D.ask("Northwind", ra, { ...o, what: "Bags" }); clock.day = "2026-12-15"; assert.equal(D.asked("Northwind")[0]!.state, "waiting", "the 14th day still counts");
  clock.day = "2026-12-16"; assert.equal(D.asked("Northwind")[0]!.state, "expired");
  // Ten may wait at once: ten different things are asked, the eleventh is refused.
  for (let i = 0; i < 10; i++) assert.ok(D.ask("Northwind", ra, { what: `Item ${i}`, qty: "1", needed: "2026-12-30" }).ok); assert.equal(D.ask("Northwind", ra, { what: "One more", qty: "1", needed: "2026-12-30" }).why, "sa_why_ask");
  assert.ok(D.report("u1", ra).ok); assert.equal(D.report("u1", ra).ok, false); assert.equal(D.find("").length, 1, "a report hides nothing by itself"); assert.ok(D.settle(ra, false).ok); assert.equal(D.find("").length, 0);
  assert.deepEqual(fiList("a, b،c;a"), ["a", "b", "c"]); assert.ok(P.log.some((l) => l.what === "answer" && !l.ok));
});
