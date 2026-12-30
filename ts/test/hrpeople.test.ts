/** LynkHR's people pages (EVERY OPTION, piece 1): what each person may see, who may answer, and what is never kept. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay } from "../src/paylive.js";
import { LivePeople, hlIban } from "../src/hrpeoplelive.js";
import { WorkView } from "../src/workview.js";

const setup = () => {
  let day = "2026-11-25"; const w = new LiveWorkforce(() => day); w.users = [{ id: "owner", role: "owner" }, { id: "hr", role: "hr" }, { id: "hr2", role: "hr" }, { id: "hr-ie", role: "hr", countries: ["IE"] }];
  w.addUnit({ id: "CO", name: "Company", kind: "company", parent: null }, "owner"); w.addUnit({ id: "T", name: "Team", kind: "team", parent: "CO" }, "owner");
  w.addPosition({ id: "M", title: "Manager", unit: "T", reportsTo: null, budget: 1, currency: "EUR" }, "owner"); for (const p of ["A", "B", "C"]) w.addPosition({ id: p, title: `Job ${p}`, unit: "T", reportsTo: "M", budget: 1, currency: "EUR" }, "owner");
  const hire = (name: string, position: string, from = "2026-11-02"): string => { const r = w.hire({ ref: "", name, kind: "permanent", day: from, position, country: "DE", reason: "x" }, "owner"); assert.ok(r.ok, r.why); return r.id!; };
  const m = hire("Mona Berg", "M", "2024-01-01"), a = hire("Ali Demir", "A"), b = hire("Bea Zoë", "B"), box = new Map<string, string>(); let n = 0; const leaving: Record<string, string[]> = {};
  const p = new LivePeople(w, { put: (v) => { box.set(`v${++n}`, v); return `v${n}`; }, get: (r) => box.get(r) ?? "", drop: (r) => { box.delete(r); } }, { done: (x) => leaving[x] ?? [], mark: (x, s) => { (leaving[x] ??= []).push(s); return { ok: true }; } });
  return { w, p, m, a, b, box, leaving, at: (d: string) => { day = d; w.renamed(); } };
};

test("everybody finds everybody, but a record opens only for those who may see it", () => {
  const { p, a, b, m } = setup(); assert.equal(p.directory(a).length, 3); assert.deepEqual(p.directory(a, "zoe").map((x) => x.id), [b]); assert.equal(p.directory(a, "", "T", "volunteer").length, 0); assert.equal(p.directory("stranger").length, 0);
  assert.equal(p.eyes(a, b), ""); assert.equal(p.eyes(m, b), "manager"); assert.equal(p.eyes("hr-ie", b), ""); assert.equal(p.eyes("hr", b), "hr"); assert.equal(p.sees(m, b, "salary"), false); assert.equal(p.sees(b, b, "salary"), true);
  assert.deepEqual(p.chart(a).map((x) => [x.depth, x.below]), [[0, 2], [1, 0], [1, 0]]);
});
test("private details stay in the vault, and a new account is used only once the owner says yes", () => {
  const { p, a, m, box } = setup(); assert.equal(p.setContact(a, { name: "Eda", phone: "123" }, a).why, "lr_why_phone"); assert.ok(p.setContact(a, { name: "Eda", phone: "+4915112345678" }, a).ok); assert.ok(!JSON.stringify(p).includes("Eda")); assert.equal(p.contact(m, a)!.name, "Eda"); assert.equal(p.setContact(a, { name: "X", phone: "+4915112345678" }, m).why, "wf_why_own_only");
  assert.equal(p.askBank(a, "DE89370400440532013001", a).why, "lr_why_iban"); assert.ok(hlIban("DE89370400440532013000")); assert.equal(p.askBank(a, "DE89370400440532013000", "hr").why, "lr_why_self");
  const id = p.askBank(a, "DE89 3704 0044 0532 0130 00", a).id!; assert.equal(p.bank(a, a), null); assert.equal(p.answerBank(id, true, a).why, "wf_why_own"); assert.equal(p.answerBank(id, true, "hr").why, "lr_why_owner"); assert.equal(p.bankWaiting("hr").length, 0); assert.ok(p.answerBank(id, true, "owner").ok); assert.equal(p.bank("owner", a)!.last4, "3000"); assert.equal(p.bank(m, a), null);
  const two = p.askBank(a, "12345678", a).id!; assert.equal(p.answerBank(two, false, "owner").why, "wf_why_reason"); assert.ok(p.answerBank(two, false, "owner", "not theirs").ok); assert.equal(p.bank("owner", a)!.last4, "3000"); assert.equal([...box.values()].includes("12345678"), false);
  p.setIdNumber(a, "C01X00T47", a); assert.equal(p.idNumber("hr", a), "0T47"); assert.equal(p.idNumber(m, a), ""); assert.deepEqual(p.told.map((x) => x.word), ["lr_told_bank", "lr_told_bank_no"]);
});
test("a correction is asked by the person and answered by somebody else", () => {
  const { p, w, a, m } = setup(); assert.equal(p.askFix(a, "name_ref", "Demirci", m).why, "lr_why_self"); const id = p.askFix(a, "name_ref", "Demirci", a).id!; assert.equal(p.askFix(a, "name_ref", "again", a).why, "wf_why_twice"); assert.equal(p.answerFix(id, true, a, "", "Boss").why, "wf_why_own"); assert.equal(p.answerFix(id, true, "hr").why, "crl_why_name"); assert.ok(p.answerFix(id, true, "hr", "", "Ali Demirci").ok); assert.equal(p.directory(a, "demirci").length, 1); assert.equal(w.person(a)!.name, "Ali Demirci");
  const two = p.askFix(a, "role", "Chief", a).id!; assert.equal(p.answerFix(two, false, "hr").why, "wf_why_reason"); assert.deepEqual(p.fixesFor(m), []);
});
test("every step has somebody and a day, own steps included, and final pay waits only for the steps that must be done", () => {
  const { p, w, a, m } = setup(); assert.ok(p.addOwnStep({ which: "joining", text: "Meet the team", who: "person", days: 3, kinds: ["permanent"] }, "hr").ok); assert.equal(p.addOwnStep({ which: "joining", text: "meet the TEAM", who: "hr", days: 0, kinds: [] }, "hr").why, "wf_why_twice"); assert.equal(p.addOwnStep({ which: "joining", text: "x", who: "hr", days: 0, kinds: [] }, m).why, "wf_why_role");
  const s = p.steps(a, "joining"), own = s.find((x) => x.own)!; assert.equal(own.due, "2026-11-05"); assert.ok(own.late); assert.equal(p.tick(a, "joining", own.id, m).why, "lr_why_tick"); assert.ok(p.tick(a, "joining", own.id, a).ok); assert.equal(p.tick(a, "joining", "accounts", m).why, "lr_why_tick"); assert.ok(p.tick(a, "joining", "equipment", m).ok); assert.ok(p.tick(a, "joining", "accounts", "hr").ok);
  assert.equal(p.moving("hr", "joining").length, 2); assert.equal(p.moving(m, "joining").length, 2); assert.equal(p.moving(a, "joining").length, 1); assert.equal(p.moving("hr", "leaving").length, 0);
  const c = w.change({ person: a, kind: "end", day: "2026-11-30" }, "hr").id!; w.decideChange(c, true, "hr2"); assert.equal(p.moving("hr", "leaving")[0]!.day, "2026-11-30"); for (const x of ["notice_recorded", "equipment_back"]) assert.ok(p.tick(a, "leaving", x, "hr").ok); assert.equal(p.payReady(a), false); p.tick(a, "leaving", "access_closed", "hr"); assert.equal(p.payReady(a), true);
});
test("trial time ends on its day and only a person answers it", () => {
  const { p, a, m, w, at } = setup(); assert.equal(p.trial(a)!.end, "2027-02-02"); assert.equal(p.answerTrial(a, "passed", a).why, "wf_why_own"); assert.equal(p.answerTrial(a, "extended", m, "more time", "2028-02-02").why, "lr_why_trial_day"); assert.ok(p.answerTrial(a, "extended", m, "more time", "2027-04-01").ok); at("2027-03-25"); assert.equal(p.trialsFor("hr").find((x) => x.person === a)!.left, 7);
  assert.ok(p.answerTrial(a, "ended", "hr", "did not fit").ok); assert.equal(p.trialsFor("hr").some((x) => x.person === a), false); assert.ok(w.placed(a), "an answer never ends a job by itself");
});
test("documents are seen by HR and the person, never by the manager", () => {
  const { p, a, m } = setup(); assert.equal(p.addDoc({ person: a, kind: "licence", until: "2026-12-10" }, m).why, "wf_why_role"); assert.ok(p.addDoc({ person: a, kind: "licence", until: "2026-12-10" }, "hr").ok); assert.equal(p.docsFor("hr")[0]!.stage, 30); assert.equal(p.docsFor(a).length, 1); assert.equal(p.docsFor(m).length, 0); assert.equal(p.addDoc({ person: a, kind: "licence", until: "2026-12-01" }, "hr").why, "lr_why_newer"); assert.ok(p.addDoc({ person: a, kind: "licence", until: "2027-12-10" }, "hr").ok); assert.equal(p.docs.length, 1);
});
test("a concern keeps nobody's name, and nobody handles a case they are part of", () => {
  const { p, a, b, m, at } = setup(); p.openCase({ kind: "concern", words: "Locked door" }, a); assert.ok(!JSON.stringify(p.cases).includes(a)); assert.deepEqual(p.myCases(a), []); assert.equal(p.casesFor("owner").length, 0, "the owner only when named"); assert.equal(p.casesFor("hr-ie").length, 0);
  assert.equal(p.openCase({ kind: "discipline", about: b, words: "x" }, m).why, "wf_why_role"); const id = p.openCase({ kind: "grievance", about: b, words: "Shouting" }, a).id!; assert.equal(p.casesFor(b).length + p.casesFor(a).length + p.myCases(b).length, 0); assert.equal(p.name(id, b, "hr").why, "lr_why_named"); assert.ok(p.name(id, m, "hr").ok); assert.equal(p.casesFor(m)[0]!.due, "2026-11-30");
  p.moveCase(id, m, "Start"); p.moveCase(id, m, "Talked"); assert.equal(p.moveCase(id, m, "Yes").why, "lr_why_empty"); assert.ok(p.moveCase(id, m, "Two people heard it", "upheld").ok); assert.equal(p.myCases(b)[0]!.appeal, true); assert.equal(p.moveCase(id, m, "done").why, "lr_why_appeal_time"); assert.ok(p.appeal(id, b, "I was not there").ok); assert.equal(p.moveCase(id, m, "no", "upheld").why, "lr_why_decided"); assert.ok(p.moveCase(id, "hr", "Heard again", "not_upheld").ok); assert.equal(p.cases[1]!.outcome, "not_upheld"); assert.equal(p.myCases(b)[0]!.step, "closed");
  at("2027-03-01"); assert.ok(p.casesFor("hr")[0]!.late);
});
test("who is away shows the day and the name, never why", () => {
  const { p, w, a, b } = setup(); w.setPolicy({ id: "P", country: "DE", week: ["mon", "tue", "wed", "thu", "fri"], holidays: ["2026-12-25"], kinds: { sick: { perYear: null, accrual: "upfront", carryCap: 0, waitingMonths: 0 } } }, "owner");
  for (const [x, h] of [[a, false], [b, true]] as const) { const r = w.requestLeave({ person: x, kind: "sick", from: "2026-12-04", to: "2026-12-07", halfEnd: h }, x); assert.ok(r.ok, r.why); w.decideLeave(r.id!, true, "hr"); }
  const l = p.away(a, "2026-11-25"); assert.deepEqual(l.map((d) => d.day), ["2026-12-04", "2026-12-07"]); assert.ok(l[0]!.many); assert.deepEqual(l[1]!.names.map((x) => x.half), [false, true]); assert.ok(!JSON.stringify(l).includes("sick")); assert.equal(p.away("hr-ie", "2026-11-25").length, 0);
});
test("every page draws from the working records, before and after the sample, with every word there", () => {
  const read = (d: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${d}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN: Record<string, string> = { ...read("office"), ...read("shell"), ...read("fields"), ...read("work") };
  const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(v[x] ?? "")); };
  const v = new WorkView({ t, money: (n) => String(n), icon: () => "", chip: (s) => s, nav: {} as never, today: "2026-11-25", country: () => "DE", phone: { html: () => "<i>phone</i>", value: (_, d) => ({ international: `+49 ${d}`, valid: d.length > 5 }) } });
  const pages = ["hr_people", "hr_record", "hr_leave", "hr_joining", "hr_cases", "hr_expiry"]; for (const p of pages) assert.ok(v.draw("lynkhr", p).includes("wk:wf:sample"), p);
  v.act("wk:wf:sample"); const L = v.people.P, mia = L.w.person("E-DE-S1")!.id, boss = L.w.person("E-DE-M1")!.id;
  const as = (who: string): void => { v.input("wk:wf:who", who); v.draw("lynkhr", "hr_people"); };
  for (const who of ["owner", "hr", "hr-de", mia, boss]) { v.input("wk:wf:who", who); for (const p of pages) { const h = v.draw("lynkhr", p); assert.ok(h.length > 400 && !h.includes("undefined"), `${who} ${p}`); } }
  as("owner"); v.input("wk:lr:f:q", "mia"); assert.ok(v.draw("lynkhr", "hr_people").includes("People: 1")); v.act(`wk:lr:rec:${mia}`); assert.equal(v.takeJump(), "hr_record"); assert.equal(v.takeJump(), ""); assert.ok(v.draw("lynkhr", "hr_record").includes("Mia Schulz"));
  v.input("wk:lr:f:cname", "Eda"); v.phoneTyped("lrCPhone", "DE", "15112345678"); v.act(`wk:lr:contact:${mia}`); assert.ok(v.draw("lynkhr", "hr_record").includes("+4915112345678")); as("hr"); v.act(`wk:lr:cs:${L.cases[0]!.id}`); assert.ok(v.draw("lynkhr", "hr_cases").includes(EN["lr_no_name"]!));
});
void LivePay;
