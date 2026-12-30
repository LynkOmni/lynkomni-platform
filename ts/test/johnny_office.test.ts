/** Johnny's tasks for the organisation's side (LynkAcademy, every option on screen, piece 4). LynkAcademy alone; each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveAcademy } from "../src/academylive.js";
import { AcView } from "../src/academyview.js";

const DAY = "2026-12-30";
const view = (): AcView => { const V = new AcView({ t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, icon: () => "", today: DAY, lang: () => "en", online: () => true, money: (n, c) => `${c} ${n}`, currency: () => "USD" }); V.loadSample(); return V; };
const type = (V: AcView, x: Record<string, string>): void => { for (const [k, v] of Object.entries(x)) V.input(`of:ac:ce:${k}`, v); };
const as = (V: AcView, who: string): void => void V.input("of:ac:who", who);
/** A small academy: Jean leads, Paul runs a team with Amina and Ben, Rita writes; one course of one lesson that counts for 12 months. */
const mill = (): { A: LiveAcademy; c: string } => {
  const A = new LiveAcademy("Mill", "pro"); for (const [id, role, boss] of [["rita", "author", null], ["jean", "lead", null], ["paul", "manager", null], ["amina", "learner", "paul"], ["ben", "learner", "paul"]] as const) A.addPerson({ id, name: id, role, boss, from: "2025-01-01" });
  const c = A.build("rita", { title: "First aid", langs: ["en"], day: "2025-01-02", months: 12, open: true }).id!; A.addLesson("rita", c, { title: "Bleeding", kind: "text", text: { en: "Press." } }); A.send("rita", c, "2025-01-02"); assert.ok(A.decide("jean", c, true, "2025-01-02").ok); return { A, c };
};

test("ACA-41: a path is put together on screen; courses in one step are a choice", () => {
  const V = view(), X = V.X, [a, b, d] = X.courses.map((c) => c.id) as [string, string, string], had = X.paths.length; as(V, "rita");
  type(V, { ptitle: "First month", pcourse: a }); V.act("of:ac:ce:stepadd"); type(V, { pcourse: b }); V.act("of:ac:ce:stepadd"); type(V, { pcourse: d, pstep: "1" }); V.act("of:ac:ce:stepadd"); V.act("of:ac:ce:path");
  assert.equal(X.paths.length, had + 1); const p = X.paths.at(-1)!; assert.deepEqual([p.title, p.steps], ["First month", [[a], [b, d]]], "two steps; the second is a choice of two");
  V.act("of:ac:ce:path"); assert.equal(V.note!.ok, false, "no name and no step: nothing is made"); assert.equal(X.paths.length, had + 1); V.act(`of:ac:ce:pathdrop:${p.id}`); assert.equal(X.paths.length, had); as(V, "amina"); assert.equal(X.dropPath("amina", X.paths[0]?.id ?? "x").why, "role");
});
test("ACA-42: a wrong right answer is put right on screen and every paper is marked again", () => {
  const V = view(), X = V.X, c = X.courses[0]!, q = c.bank.find((x) => x.kind === "number")!, passed = X.certs.length; as(V, "jean"); V.input("of:ac:f:course", c.id);
  const papers = [...X.enrols.values()].flat().filter((e) => e.course === c.id).flatMap((e) => e.tries).filter((t) => t.mark && t.bank.some((b) => b.id === q.id)), before = papers.map((t) => t.mark!.bp);
  V.act(`of:ac:ce:fix:${q.id}`); assert.match(V.draw("ac_build"), /ce_fix_rule/); type(V, { is: "abc" }); V.act("of:ac:ce:fixsave"); assert.equal(q.number!.is, "3", "no number: nothing changes"); assert.equal(V.note!.ok, false);
  type(V, { is: "4" }); V.act("of:ac:ce:fixsave"); assert.equal(q.number!.is, "4"); assert.match(V.note!.text, new RegExp(`"n":${papers.length},`), "every paper that had the question"); papers.forEach((t, i) => assert.ok(t.mark!.bp >= before[i]!, "nobody loses a mark")); assert.ok(X.certs.length >= passed);
  const one = c.bank.find((x) => x.kind === "one")!; V.act(`of:ac:ce:fix:${one.id}`); V.act("of:ac:ce:right:2"); V.act("of:ac:ce:fixsave"); assert.deepEqual(one.right, [2]); V.act(`of:ac:ce:fix:${one.id}`); V.act("of:ac:ce:fixout"); assert.equal(one.retired, true); as(V, "tom"); V.act(`of:ac:ce:fix:${q.id}`); type(V, { is: "9" }); V.act("of:ac:ce:fixsave"); assert.equal(q.number!.is, "4", "a teacher does not change a right answer");
});
test("ACA-43: one person's record on one page, and who may open it", () => {
  const { A, c } = mill(); A.start("amina", c, "2026-02-01"); A.finish("amina", c, `${c}.l1`, "2026-02-01"); const r = A.record("paul", "amina", DAY)!; assert.deepEqual(r, [{ course: c, elsewhere: false, started: "2026-02-01", done: "2026-02-01", until: "2027-02-01", state: "done", bp: null, code: A.certs[0]!.code }], "12 months from 1 February 2026");
  assert.equal(A.record("ben", "amina", DAY), null, "a colleague never"); assert.equal(A.log.filter((l) => l.what === "record").length, 2, "both tries are written down"); assert.ok(A.record("amina", "amina", DAY)); assert.equal(A.log.filter((l) => l.what === "record").length, 2, "one's own is not");
});
test("ACA-44: training done somewhere else counts once somebody else agrees", () => {
  const { A, c } = mill(), x = { person: "amina", course: c, day: "2026-06-30", where: "Red Cross" }; assert.ok(A.assign("jean", { courses: [c], to: { kind: "person", id: "amina" }, days: 10, day: "2026-12-01" }).ok); assert.equal(A.duties("amina", DAY)[0]!.state, "late", "due 11 December");
  assert.equal(A.addElsewhere("amina", { ...x, day: "2026-12-31" }, DAY).why, "due", "a day still to come"); assert.equal(A.addElsewhere("amina", { ...x, day: "2026-02-30" }, DAY).why, "due"); assert.equal(A.addElsewhere("ben", x, DAY).why, "team"); assert.equal(A.addElsewhere("amina", { ...x, file: { name: "a.exe", kind: "other", bytes: 10 } }, DAY).why, "file_kind");
  const id = A.addElsewhere("amina", { ...x, file: { name: "card.pdf", kind: "pdf", bytes: 90000 } }, DAY).id!; assert.equal(A.addElsewhere("amina", x, DAY).why, "state", "asked once"); assert.equal(A.duties("amina", DAY)[0]!.state, "late", "asking changes nothing"); assert.equal(A.agreeElsewhere("paul", id, true, DAY).why, "role"); assert.equal(A.agreeElsewhere("amina", id, true, DAY).why, "role");
  assert.ok(A.agreeElsewhere("jean", id, true, DAY).ok); assert.equal(A.duties("amina", DAY)[0]!.state, "done"); assert.equal(A.valid("amina", c, DAY), "2027-06-30", "12 months from the day it was done"); assert.equal(A.valid("amina", c, "2026-12-29"), null, "the day before, nobody knew"); assert.equal(A.valid("amina", c, "2027-07-01"), null);
  const r = A.record("paul", "amina", DAY)![0]!; assert.deepEqual([r.elsewhere, r.done, r.until, r.state, r.code], [true, "2026-06-30", "2027-06-30", "done", null]); const p = A.proof("jean", c, DAY)!.rows[0]!; assert.deepEqual([p.state, p.done, p.until], ["done", "2026-06-30", "2027-06-30"]);
  const no = A.addElsewhere("ben", { ...x, person: "ben" }, DAY).id!; assert.ok(A.agreeElsewhere("jean", no, false, DAY).ok); assert.equal(A.elsewhere.length, 1, "a no keeps nothing"); assert.equal(A.addElsewhere("jean", { ...x, person: "ben" }, DAY).ok, true); assert.equal(A.agreeElsewhere("jean", A.elsewhere[1]!.id, true, DAY).why, "own", "who asked never agrees");
});
test("ACA-45: what an organisation asks of its learners, each with its reason", () => {
  const V = view(), X = V.X; as(V, "jean"); type(V, { oname: "Shirt size", owhy: "" }); V.act("of:ac:ce:ownadd"); assert.equal(X.fields.length, 0, "no reason, no question"); type(V, { owhy: "To order work clothes" }); V.act("of:ac:ce:ownadd"); assert.equal(X.fields.length, 1); const f = X.fields[0]!.id;
  V.act("of:ac:ce:rec:amina"); type(V, { [`own-${f}`]: "M" }); V.act("of:ac:ce:own"); assert.deepEqual(X.own.get("amina"), { [f]: "M" }); assert.equal(X.setOwn("ben", "amina", f, "L").why, "team"); as(V, "amina"); assert.match(V.draw("ac_learn"), /Shirt size: M[\s\S]*To order work clothes/, "she reads what is kept, and why");
  for (let i = 2; i <= 5; i += 1) assert.ok(X.addField("jean", `F${i}`, "why").ok); assert.equal(X.addField("jean", "F6", "why").why, "fields", "five at most"); assert.ok(X.dropField("jean", f).ok); assert.deepEqual(X.own.get("amina"), {}, "its answers go with it");
});
test("ACA-46: certificates in the business's own look say the same", () => {
  const V = view(), X = V.X, x = X.certs.find((c) => !c.withdrawn)!, said = JSON.stringify(X.check(x.code, DAY)); as(V, "jean"); type(V, { frame: "band", line: "We never stop learning", signer: "Ama Owusu" }); V.act("of:ac:ce:look"); assert.deepEqual(X.look, { frame: "band", line: "We never stop learning", signer: "Ama Owusu", logo: "" }); assert.equal(JSON.stringify(X.check(x.code, DAY)), said, "state, day and code are untouched");
  as(V, x.person); V.act(`of:ac:l:cert:${x.id}`); const h = V.draw("ac_learn"); assert.match(h, /al-cert-band/); assert.match(h, /Ama Owusu/); assert.equal(X.setLook("rita", { frame: "plain" }).why, "role"); assert.equal(X.setLook("jean", { line: "x".repeat(121) }).why, "long", "120 letters at most");
});
test("ACA-47: the questions after a course are asked through LynkSurvey", () => {
  const V = view(), X = V.X, c = X.courses[0]!, at = "https://shop.lynkomni.com/mamas.kitchen/surveys/LOSRV-2026-1230-0007"; as(V, "jean"); V.input("of:ac:f:course", c.id); type(V, { survey: "https://example.com/form" }); V.act("of:ac:ce:survey"); assert.equal(c.about?.survey ?? "", "", "an outside address is refused"); type(V, { survey: at }); V.act("of:ac:ce:survey"); assert.equal(c.about!.survey, at); assert.equal(c.state, "published", "nothing people learn has changed");
  const done = [...X.enrols.entries()].find(([, es]) => es.some((e) => e.course === c.id && e.done))![0], not = [...X.people.keys()].find((p) => p !== done && X.people.get(p)!.role === "learner" && !X.enrol(p, c.id)?.done)!; as(V, done); V.act(`of:ac:l:look:${c.id}`); assert.match(V.draw("ac_learn"), /LOSRV-2026-1230-0007/); as(V, not); V.act(`of:ac:l:open:${c.id}`); assert.doesNotMatch(V.draw("ac_learn"), /LOSRV-2026/, "only who finished is asked");
});
test("ACA-48: a learner asks from their own page, with the paper, and somebody agrees on screen", () => {
  const V = view(), X = V.X; as(V, "amina"); const c = X.courses.find((x) => x.versions.length && x.months === null && X.mayLearn("amina", x.id, DAY))!; for (const [k, v] of [["aw-course", c.id], ["aw-day", "2026-11-05"], ["aw-where", "City college"]] as const) V.input(`of:ac:l:m:${k}`, v); V.act("of:ac:l:away"); assert.equal(X.elsewhere.length, 1); assert.match(V.draw("ac_learn"), /ce_away_waits/);
  as(V, "jean"); assert.match(V.draw("ac_people"), /City college/); V.act(`of:ac:ce:away:yes:${X.elsewhere[0]!.id}`); assert.equal(X.valid("amina", c.id, DAY), "ever", "this course never ends"); as(V, "amina"); assert.match(V.draw("ac_learn"), /ce_away/); assert.deepEqual(X.record("amina", "amina", DAY)!.find((r) => r.course === c.id)!.state, "done");
});
