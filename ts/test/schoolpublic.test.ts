/** A school's public page: what anyone sees, what nobody sees, and who may change it; figures worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveAdmissions } from "../src/schooladmit.js";
import { LiveFees } from "../src/schoolfees.js";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolPublic } from "../src/schoolpublic.js";
import { LiveSchoolWide } from "../src/schoolwide.js";

const make = () => {
  const c = { day: "2026-09-07", t: 1000 }, s = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "olu", name: "Olu", role: "owner" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "bea", name: "Bea", role: "bursar" }], () => c.day, () => c.t);
  const t1 = s.addTerm("ama", "Term 1", "2026-09-07", "2026-12-18").id!, t2 = s.addTerm("ama", "Term 2", "2027-01-11", "2027-03-26").id!, a = s.addClass("omar", "4A", "tia", [{ subject: "Maths", teacher: "tia" }]).id!, zoe = s.enrol("omar", { name: "Zoe", adult: false, cls: a, since: "2026-09-07" }).id!; s.addGuardian("omar", zoe, "nadia", "h1", "");
  const A = new LiveAdmissions(s), F = new LiveFees(s, "XAF"), W = new LiveSchoolWide(s, () => "LTR-7K2M"), told: string[] = [], P = new LiveSchoolPublic(s, A, F, [{ what: "letter", look: (x) => { const r = W.check(x); return r.real ? { valid: r.valid } : null; } }], (w) => { told.push(w); return "LORPT-1"; }); return { c, s, t1, t2, a, zoe, A, F, W, P, told };
};
const words = { about: "A school by the river", kinds: ["primary"], languages: ["en", "fr"], phone: "" };

test("the page is written by the office, approved by a head, and says a whole year's cost", () => {
  const { t1, t2, a, F, P, c } = make(); assert.equal(P.page(), null); assert.equal(P.write("tia", words).why, "not_allowed"); assert.equal(P.write("omar", { ...words, kinds: ["castle"] }).why, "kind"); P.write("omar", words); assert.equal(P.page(), null, "not before a head approved it"); assert.equal(P.approve("omar").why, "not_allowed"); assert.ok(P.approve("ama").ok); assert.equal(P.page()!.checked, null);
  F.setPlan("bea", { cls: a, term: t1, items: [{ name: "Lessons", amount: 90_000 }, { name: "Books", amount: 15_000 }], due: "2026-09-30" }); F.setPlan("bea", { cls: a, term: t2, items: [{ name: "Lessons", amount: 90_000 }], due: "2027-01-31" }); assert.deepEqual(P.costs().map((x) => [x.name, x.terms.map((y) => y.total), x.year]), [["4A", [105_000, 90_000], 195_000]]); c.day = "2026-12-19"; assert.equal(P.costs()[0]!.year, 90_000, "a term that ended is not asked for again");
  P.write("ama", { ...words, about: "New" }); assert.equal(P.approve("ama").why, "own_work"); assert.equal(P.page()!.about, "A school by the river", "the old words stay until the new ones are approved"); assert.ok(P.takeDown("ama").ok); assert.deepEqual([P.page(), P.costs(), P.rounds()], [null, [], []]);
});

test("the checked badge comes only from the check and ends after a year", () => { const { c, P } = make(); P.write("omar", words); P.approve("ama"); P.checked(true); assert.equal(P.page()!.checked, "2027-09-07"); c.day = "2027-09-08"; assert.equal(P.page()!.checked, null); P.checked(false); assert.equal(P.badge, null); });

test("a family applies on the page, sees its own place in the line and nobody else's", () => {
  const { s, a, A, P, c } = make(); P.write("omar", words); P.approve("ama"); const r = A.open("ama", { name: "Next year", cls: a, places: 1, from: "2026-09-01", to: "2026-10-31", order: ["sibling", "date_applied"] }).id!; assert.deepEqual(Object.keys(P.rounds()[0]!).sort(), ["cls", "from", "id", "name", "order", "places", "to"], "never how many applied"); assert.equal(P.apply(null, r, [{ name: "Kai" }]).why, "sign_in");
  assert.ok(P.apply("bo", r, [{ name: "Kai" }]).ok); c.t++; assert.ok(P.apply("nadia", r, [{ name: "Leo", sibling: true }, { name: "Mia" }]).ok); assert.equal(P.apply("nadia", r, [{ name: "leo" }]).why, "already_applied"); for (const x of A.children) A.wait("ama", x.id); assert.deepEqual(P.mine("nadia").map((x) => [x.name, x.number]), [["Leo", 1], ["Mia", 3]], "a brother or sister first, then who came first"); assert.deepEqual(P.mine("bo").map((x) => x.number), [2]);
  const leo = P.mine("nadia")[0]!.id; A.offer("ama", leo, 7); assert.equal(P.mine("nadia")[0]!.until, "2026-09-14"); assert.equal(P.answer("bo", leo, true).ok, false); assert.ok(P.answer("nadia", leo, true).ok); assert.equal(s.learners.length, 2); assert.ok(P.withdraw("nadia", P.mine("nadia")[1]!.id).ok); assert.equal(P.mine("bo")[0]!.number, 1); c.day = "2026-11-01"; assert.deepEqual(P.rounds(), []); assert.equal(P.apply("bo", r, [{ name: "Ann" }]).why, "not_open");
});

test("a code tells real and valid only, and five wrong ones make the page wait", () => {
  const { c, zoe, W, P, told } = make(); const l = W.letter("omar", { learner: zoe, kind: "visa", langs: ["en"], asked: "nadia" }); W.approveLetter("ama", l.id!); assert.deepEqual(P.check("ltr 7k2m"), { ok: true, found: { what: "letter", valid: true } }); assert.equal((P.check("ab") as { why: string }).why, "code"); W.stopLetter("ama", l.id!, "Wrong day"); assert.deepEqual(P.check("LTR-7K2M"), { ok: true, found: { what: "letter", valid: false } });
  for (let i = 0; i < 5; i++) assert.deepEqual(P.check(`WRONG-${i}`), { ok: true, found: null }); assert.deepEqual(P.check("LTR-7K2M"), { ok: false, why: "wait" }); assert.equal(P.waitFor(), 300); c.t += 300; assert.equal(P.check("LTR-7K2M").ok, true);
  assert.equal(P.report(null, "unsafe").why, "sign_in"); assert.equal(P.report("bo", "unsafe").id, "LORPT-1"); assert.equal(P.report("bo", "not_real").id, undefined); assert.deepEqual(told, ["unsafe"], "once for each person");
});
