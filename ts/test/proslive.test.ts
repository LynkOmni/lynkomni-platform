import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveProfessionals, pflFor } from "../src/proslive.js";
import type { PflPart, PflRes } from "../src/proslive.js";
import { PROS } from "../src/pros.generated.js";

const C = { client: "northwind", clientName: "Northwind", by: "Olga", role: "owner", country: "GB" };
const PART: PflPart = { kind: "trial_balance", title: "Trial balance", lines: ["Cash 100.00", "Card 4111 1111 1111 1111"] };
const id = (r: PflRes): string => { assert.ok(r.ok, JSON.stringify(r)); return (r as { id: string }).id; };
function make() {
  const day = { now: "2027-01-10" }, licences: Record<string, { checked: string; until: string }> = { "adatum:lawyer:GB": { checked: "2027-01-02", until: "2027-03-31" } };
  const X = new LiveProfessionals(() => day.now, (p, k, c) => licences[`${p}:${k}:${c}`] ?? null, () => ["PIN"]);
  id(X.show("adatum", "owner", { name: "Adatum Law", professions: ["lawyer", "hr_adviser"], about: "Contracts and staff rules for small shops", countries: ["gb", "FR"], languages: ["English", "French"] }));
  id(X.show("tailspin", "owner", { name: "Tailspin Books", professions: ["bookkeeper", "accountant"], about: "Books for shops, contracts too", countries: ["GB"], languages: ["English"] }));
  return { X, day, licences };
}

test("a licensed profession shows only where and while the register confirmed it; words order the rest, never money", () => {
  const { X, day } = make();
  assert.deepEqual(X.find({ country: "GB" }).map((p) => [p.pro, p.professions.map((x) => x.id)]), [["adatum", ["lawyer", "hr_adviser"]], ["tailspin", ["bookkeeper"]]]);
  assert.deepEqual(X.find({ country: "FR" }).map((p) => p.professions.map((x) => x.id)), [["hr_adviser"]]);
  assert.deepEqual(X.find({ country: "GB", words: "books shops" }).map((p) => p.pro), ["tailspin", "adatum"]);
  assert.deepEqual(X.find({ country: "GB", profession: "accountant" }), []); assert.deepEqual(X.find({ country: "GB", language: "french" }).map((p) => p.pro), ["adatum"]);
  assert.equal(X.find({ country: "GB", not: "adatum" }).length, 1);
  day.now = "2027-04-01"; assert.deepEqual(X.find({ country: "GB", profession: "lawyer" }), []);
  assert.deepEqual(X.hide("adatum", "manager"), { ok: false, why: "role" }); id(X.hide("adatum", "owner")); assert.equal(X.find({ country: "GB" }).length, 1);
  assert.deepEqual(X.show("x", "owner", { name: "X", professions: ["bookkeeper"], about: "Write to me@example.com", countries: ["GB"], languages: ["English"] }), { ok: false, why: "private" });
  assert.deepEqual(X.show("x", "owner", { name: "X", professions: ["doctor"], about: "Health", countries: ["GB"], languages: ["English"] }), { ok: false, why: "form" });
});
test("the parts open only after the price is agreed, close by themselves or at once, and every opening is written down", () => {
  const { X, day } = make(), a = id(X.send(C, { pro: "adatum", profession: "lawyer", question: "Is my lease fair? My PIN is 4821", parts: [PART], days: 7 }));
  const seen = X.forPro("adatum")[0]!; assert.deepEqual([seen.titles, seen.openNow, seen.question.includes("4821")], [["Trial balance"], false, false]); assert.equal(JSON.stringify(seen).includes("100.00"), false);
  assert.equal(X.open("adatum", "Ada", a), null); assert.deepEqual(X.answer("adatum", a, "Yes"), { ok: false, why: "state" });
  assert.deepEqual(X.price("tailspin", a, { minor: 1, currency: "GBP" }), { ok: false, why: "state" }); id(X.price("adatum", a, { minor: 12000, currency: "GBP" })); assert.equal(X.open("adatum", "Ada", a), null);
  assert.deepEqual(X.agree("northwind", "owner", a, { minor: 9000, currency: "GBP" }), { ok: false, why: "state" }); assert.deepEqual(X.agree("northwind", "staff", a, { minor: 12000, currency: "GBP" }), { ok: false, why: "role" });
  assert.deepEqual(X.agree("other", "owner", a, { minor: 12000, currency: "GBP" }), { ok: false, why: "state" }); id(X.agree("northwind", "manager", a, { minor: 12000, currency: "GBP" }));
  const parts = X.open("adatum", "Ada", a)!; assert.deepEqual([parts[0]!.lines[0], parts[0]!.lines[1]!.includes("4111 1111")], ["Cash 100.00", false]); assert.equal(X.open("tailspin", "Tom", a), null);
  id(X.answer("adatum", a, "The lease is fair.")); id(X.answer("adatum", a, "Ask for a break clause."));
  assert.deepEqual(X.mine("northwind")[0]!.looked, [{ day: "2027-01-10", who: "Ada" }]); assert.deepEqual(X.mine("other"), []);
  day.now = "2027-01-17"; assert.ok(X.open("adatum", "Ada", a), "the last day still counts"); day.now = "2027-01-18"; assert.equal(X.open("adatum", "Ada", a), null);
  const over = X.mine("northwind")[0]!; assert.deepEqual([over.state, over.parts[0]!.lines, over.answer], ["closed", [], "The lease is fair.\n\nAsk for a break clause."]);
  const b = id(X.send(C, { pro: "adatum", profession: "hr_adviser", question: "Shifts?", parts: [], days: 3 })); id(X.price("adatum", b, { minor: 0, currency: "GBP" })); id(X.agree("northwind", "owner", b, { minor: 0, currency: "GBP" })); id(X.close("northwind", "owner", b)); assert.equal(X.open("adatum", "Ada", b), null);
});
test("who may send, to whom, how many, and a question nobody answers ends", () => {
  const { X, day, licences } = make(), o = { pro: "adatum", profession: "lawyer", question: "Q", parts: [] as PflPart[], days: 7 };
  const why = (r: PflRes): string => (r.ok ? "" : r.why);
  assert.equal(why(X.send({ ...C, role: "accountant" }, o)), "role"); assert.equal(why(X.send({ ...C, client: "adatum" }, o)), "own"); assert.equal(why(X.send({ ...C, country: "FR" }, o)), "licence"); assert.equal(why(X.send(C, { ...o, days: 60 })), "form"); assert.equal(why(X.send(C, { ...o, question: " " })), "form");
  assert.equal(why(X.send(C, { ...o, parts: [PART, PART] })), "parts"); assert.equal(why(X.send(C, { ...o, parts: [{ ...PART, kind: "staff_pay" as never }] })), "parts"); assert.equal(why(X.send(C, { ...o, pro: "nobody" })), "hidden");
  const ids = Array.from({ length: PROS.open_most }, () => id(X.send(C, o))); assert.equal(why(X.send(C, o)), "many");
  id(X.price("adatum", ids[0]!, null)); id(X.send(C, o)); id(X.price("adatum", ids[1]!, { minor: 500, currency: "GBP" })); delete licences["adatum:lawyer:GB"];
  assert.equal(why(X.agree("northwind", "owner", ids[1]!, { minor: 500, currency: "GBP" })), "licence", "a licence that ended meanwhile opens nothing");
  day.now = "2027-01-18"; assert.deepEqual([...new Set(X.mine("northwind").map((c) => c.state))].sort(), ["declined", "expired"]);
  id(X.report("northwind", "adatum")); assert.equal(why(X.report("northwind", "adatum")), "state"); assert.equal(X.pages[0]!.shown, true);
  assert.deepEqual(pflFor("law"), ["lawyer", "notary"]); assert.deepEqual(pflFor("medical"), []);
});
