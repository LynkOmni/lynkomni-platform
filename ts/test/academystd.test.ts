import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { writeFileSync } from "node:fs";
import { ACADEMY_RULES } from "../src/academy.generated.js";
import { acSample } from "../src/academylearn.js";
import { AcView } from "../src/academyview.js";
import { asCloud, asPackage, asQuestionsIn, asQuestionsOut, asStatements } from "../src/academystd.js";
import { zip } from "../src/outputs.js";
import { stUnzip } from "../src/statements.js";

const W = { next: "Next", back: "Back", send: "Hand in", yes: "Yes", no: "No", passed: "Passed", again: "Not yet", dir: "ltr" as const, lang: "x" };
const say = (s: string): string => ({ ac_s_fire: "Fire & <safety>", ac_s_q1: "Which one?", ac_s_q1a: "A", ac_s_q1b: "B", ac_s_q1c: "C" } as Record<string, string>)[s] ?? s;
interface El { tag: string; textContent: string; kids: El[]; disabled: boolean; checked: boolean; value: string; name: string; type: string; onclick?: () => void; onchange?: () => void; oninput?: () => void; setAttribute(): void; appendChild(x: El): void; focus(): void }

/** The package opened in another system: a page made of plain objects and the SCORM 1.2 calls written down. */
function run(files: [string, string][], was: Record<string, string> = {}) {
  const box: Record<string, string> = { ...was }, on: Record<string, () => void> = {}; let ended = false;
  const make = (tag: string): El => { let t = ""; const e: El = { tag, kids: [], disabled: false, checked: false, value: "", name: "", type: "", setAttribute() {}, appendChild(x) { this.kids.push(x); }, focus() {}, get textContent() { return t; }, set textContent(v) { t = v; this.kids = []; } }; return e; };
  const main = make("main"), win: Record<string, unknown> = { API: { LMSInitialize: () => "true", LMSSetValue: (k: string, v: string) => { box[k] = v; return "true"; }, LMSGetValue: (k: string) => box[k] ?? "", LMSCommit: () => "true", LMSFinish: () => { ended = true; return "true"; } }, addEventListener: (k: string, f: () => void) => { on[k] = f; } };
  win["window"] = win; win["parent"] = win; win["document"] = { createElement: make, getElementById: () => main }; win["BigInt"] = BigInt;
  const ctx = vm.createContext(win); for (const n of ["course.js", "run.js"]) vm.runInContext(files.find(([f]) => f === n)![1], ctx);
  const all = (e: El = main): El[] => [e, ...e.kids.flatMap(all)], press = (word: string): void => all().find((e) => e.tag === "button" && e.textContent === word)!.onclick!();
  return { box, press, all, inputs: () => all().filter((e) => e.tag === "input"), leave: () => { on["pagehide"]!(); return ended; } };
}

test("a course opens in another system, is marked there by the same points and tells it how it went", () => {
  const X = acSample("2026-12-01"), id = X.courses[0]!.id, p = asPackage(X, "rita", id, W, say); assert.ok(p.ok); assert.equal(p.questions, 3); assert.deepEqual(p.left, []);
  const m = p.files[0]![1]; assert.match(m, /<schemaversion>1\.2</); assert.match(m, /Fire &amp; &lt;safety&gt;/); assert.match(m, /<adlcp:masteryscore>80</);
  const r = run(p.files); assert.equal(r.box["cmi.core.lesson_status"], "incomplete"); r.press("Next"); r.press("Next"); assert.equal(r.box["cmi.core.lesson_location"], "2");
  const pick = (n: number): void => { const i = r.inputs()[n]!; i.checked = true; i.onchange!(); }; pick(0); r.press("Hand in"); assert.equal(r.box["cmi.core.lesson_status"], "failed"); assert.equal(r.box["cmi.core.score.raw"], "0");
  pick(1); r.press("Hand in"); assert.equal(r.box["cmi.core.score.raw"], "33"); pick(4); const n = r.inputs()[5]!; n.value = "3,0"; n.oninput!(); r.press("Hand in"); assert.equal(r.box["cmi.core.score.raw"], "100"); assert.equal(r.box["cmi.core.lesson_status"], "passed");
  pick(0); r.press("Hand in"); assert.equal(r.box["cmi.core.lesson_status"], "passed", "a pass is never taken back"); assert.ok(r.leave());
});
test("lessons that need LynkAcademy are named, and a draft or a stranger gets nothing", () => {
  const X = acSample("2026-12-01"), care = X.courses[1]!.id, code = X.courses[2]!.id; assert.equal(asPackage(X, "rita", care, W).why, "nothing_fits"); assert.deepEqual(asPackage(X, "rita", code, W).left, ["ac_s_d2t"]);
  assert.equal(asPackage(X, "amina", code, W).why, "role"); X.revise("rita", code, "2026-12-01"); assert.ok(asPackage(X, "rita", code, W).ok, "the published version still leaves"); const d = X.build("rita", { title: "New", langs: ["x"], day: "2026-12-01" }).id!; assert.equal(asPackage(X, "rita", d, W).why, "not_published");
  const evil = asPackage(X, "rita", code, W, () => "</script><script>alert(1)</script>"); assert.ok(!evil.files.find(([n]) => n === "course.js")![1].includes("</script>")); assert.ok(!evil.files.find(([n]) => n === "index.html")![1].includes("alert(1)</script>"));
});
test("results name nobody, come once, and only for somebody who may see them", () => {
  const X = acSample("2026-12-01"), a = asStatements(X, "jean", "2026-10-01", "2026-12-01"), b = asStatements(X, "jean", "2026-10-01", "2026-12-01"); assert.ok(a.ok); assert.deepEqual(a, b); assert.equal(new Set(a.list.map((x) => x["id"])).size, a.list.length);
  for (const x of a.list) assert.match(String(x["id"]), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const text = JSON.stringify(a.list); for (const p of X.people.values()) { assert.ok(!text.includes(`"${p.name}"`)); assert.ok(!text.includes(`"${p.id}"`)); }
  const scores = a.list.filter((x) => (x["result"] as { score?: { scaled: number } }).score).map((x) => (x["result"] as { score: { scaled: number }; success: boolean })); assert.equal(scores.length, 5); assert.deepEqual(scores.map((x) => x.score.scaled).sort(), [0.6666, 1, 1, 1, 1]); assert.ok(scores.every((x) => x.success));
  assert.equal(asStatements(X, "tom", "2026-10-01", "2026-12-01").why, "role"); assert.equal(asStatements(X, "jean", "2026-12-02", "2026-12-01").why, "due"); assert.deepEqual(asStatements(X, "jean", "2020-01-01", "2020-01-02").list, []);
});
test("questions go out and come back the same", async () => {
  const X = acSample("2026-12-01"), c = X.courses[0]!, o = asQuestionsOut(X, "rita", c.id, "Yes", "No", say); assert.ok(o.ok); assert.equal(o.files.length, 4);
  const back = asQuestionsIn(await stUnzip(zip(o.files), (n) => n.endsWith(".xml"))); assert.deepEqual(back.left, []); assert.deepEqual(back.good.map((q) => [q.kind, q.text, q.right ?? q.number]), [["one", "Which one?", [1]], ["one", "ac_s_q2", [1]], ["number", "ac_s_q3", { is: "3", within: "0" }]]); assert.deepEqual(back.good[0]!.options, ["A", "B", "C"]);
});
test("the newer form is read, and what cannot be read exactly is left out with its reason", () => {
  const three = `<qti-assessment-item identifier="a" title="Many"><qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier"><qti-correct-response><qti-value>A</qti-value><qti-value>C</qti-value></qti-correct-response></qti-response-declaration><qti-item-body><p>Pick &lt;two&gt; &#38; go</p><qti-choice-interaction response-identifier="RESPONSE" max-choices="2"><qti-simple-choice identifier="A">x</qti-simple-choice><qti-simple-choice identifier="B">y</qti-simple-choice><qti-simple-choice identifier="C">z</qti-simple-choice></qti-choice-interaction></qti-item-body></qti-assessment-item>`;
  const item = (body: string, decl = "", max = ""): string => `<assessmentItem identifier="b" title="B"><responseDeclaration identifier="RESPONSE" cardinality="single" baseType="string">${decl}</responseDeclaration>${max}<itemBody>${body}</itemBody></assessmentItem>`, ans = "<correctResponse><value>ok</value></correctResponse>";
  const r = asQuestionsIn({ "1.xml": three, "2.xml": item("<p>Drag</p><gapMatchInteraction/>"), "3.xml": item('<p>See</p><img src="x"/><textEntryInteraction/>', ans), "4.xml": item("<p>Say</p><textEntryInteraction/>"), "5.xml": item("<p>Half</p><textEntryInteraction/>", ans, '<outcomeDeclaration identifier="MAXSCORE"><defaultValue><value>0.5</value></defaultValue></outcomeDeclaration>'), "6.xml": item("<script>alert(1)</script><p>One word</p><textEntryInteraction/>", `${ans}<mapping><mapEntry mapKey="fine" mappedValue="1"/><mapEntry mapKey="bad" mappedValue="0"/></mapping>`), "7.xml": item("<p>Tell us</p><extendedTextInteraction/>"), "8.xml": "not xml <" });
  assert.deepEqual(r.good.map((q) => [q.kind, q.text]), [["many", "Pick <two> & go"], ["short", "One word"], ["open", "Tell us"]]); assert.deepEqual(r.good[0]!.right, [0, 2]); assert.deepEqual(r.good[1]!.words, ["ok", "fine"]); assert.deepEqual(r.left.map((x) => x.why), ["kind", "picture", "no_answer", "points"]);
});
test("on the page: the course leaves, questions join the draft, and every refusal has its words", async () => {
  const words = (k: string, v?: Record<string, string | number>): string => `${k}${v ? JSON.stringify(v) : ""}`, V = new AcView({ t: words, icon: () => "", today: "2026-12-01", lang: () => "en", online: () => true, money: String, currency: () => "USD" }); V.loadSample();
  assert.ok(V.draw("ac_courses").includes('data-act="of:ac:std:pack"')); V.act("of:ac:std:pack"); assert.equal(V.note?.text, "ac_std_done"); V.input("of:ac:f:scourse", V.X.courses[2]!.id); V.act("of:ac:std:pack"); assert.ok(V.draw("ac_courses").includes("ac_std_left"));
  V.input("of:ac:f:scourse", V.X.courses[1]!.id); V.act("of:ac:std:pack"); assert.equal(V.note?.text, "ac_why_fits"); assert.ok(V.act("of:ac:std:results")); assert.equal(V.note?.text, "ac_std_done");
  const n = V.X.courses.length; V.act("of:ac:stdtake:in-sample"); assert.equal(V.note?.text, "ac_made"); assert.equal(V.X.courses.length, n + 1); assert.equal(V.X.courses.at(-1)!.state, "draft"); assert.equal(V.came.length, 0); V.X.archive("marie", V.X.courses.at(-1)!.id, "2026-12-01");
  const f = zip(asQuestionsOut(V.X, "marie", V.X.courses[0]!.id, "Yes", "No").files); await V.file("of:ac:std", "q.zip", f); assert.equal(V.note?.text, "ac_why_state", "a published course never changes");
  const d = V.X.build("marie", { title: "New", langs: ["x"], day: "2026-12-01" }).id!; assert.ok(V.draw("ac_courses").includes("acStdFile")); await V.file("of:ac:std", "q.zip", f); assert.equal(V.note?.text, 'ac_std_came{"n":3}'); assert.equal(V.X.course(d)!.bank.length, 3); await V.file("of:ac:std", "x.xml", new TextEncoder().encode("hello")); assert.equal(V.note?.text, "ac_why_file");
});

test("what devices send for other tools holds the register's fields and nobody's name", () => {
  const X = acSample("2026-12-01"), l = asCloud(X, 5); assert.deepEqual([...new Set(l.map((x) => x.kind))].sort(), ["certificate", "course", "enrol", "result"]); const R = ACADEMY_RULES.standards.cloud.records as Record<string, Record<string, string>>;
  for (const x of l) assert.deepEqual(Object.keys(x.fields).sort(), Object.keys(R[x.kind]!).sort()); const text = JSON.stringify(l); for (const p of X.people.values()) assert.ok(!text.includes(`"${p.name}"`) && !text.includes(`"${p.id}"`));
  if (process.env["AS_OUT"]) writeFileSync(process.env["AS_OUT"], text);
});
