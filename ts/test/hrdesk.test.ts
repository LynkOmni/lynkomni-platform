/** LynkHR's desk (EVERY OPTION, piece 3). Every figure is worked out by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay } from "../src/paylive.js";
import { LiveHrDesk } from "../src/hrdesklive.js";
import { WorkView } from "../src/workview.js";
import { WORKFORCE } from "../src/workforce.generated.js";

const words = { kind: (k: string): string => k };
/** One manager over A to F in one unit, and N over G in another; everybody since 1 January 2020 in DE, except G in IE. */
const setup = () => {
  let day = "2026-11-02"; const w = new LiveWorkforce(() => day); w.users = [{ id: "owner", role: "owner" }, { id: "hr", role: "hr" }, { id: "hr-ie", role: "hr", countries: ["IE"] }];
  w.addUnit({ id: "CO", name: "Harbour", kind: "company", parent: null }, "owner"); w.addUnit({ id: "T1", name: "One", kind: "team", parent: "CO" }, "owner"); w.addUnit({ id: "T2", name: "Two", kind: "team", parent: "CO" }, "owner");
  const pos = (id: string, unit: string, up: string | null): void => { w.addPosition({ id, title: `Job ${id}`, unit, reportsTo: up, budget: 1, currency: "EUR" }, "owner"); }; pos("M", "T1", null); for (const p of ["A", "B", "C", "D", "E", "F"]) pos(p, "T1", "M"); pos("N", "T2", null); pos("G", "T2", "N");
  const who: Record<string, string> = {}; for (const p of ["M", "A", "B", "C", "D", "E", "N", "G"]) who[p] = w.hire({ ref: "", name: `Person ${p}`, kind: "permanent", day: "2020-01-01", position: p, country: p === "G" ? "IE" : "DE", reason: "x" }, "owner").id!;
  for (const c of ["DE", "IE"]) w.setPolicy({ id: c, country: c, since: 2020, week: ["mon", "tue", "wed", "thu", "fri"], holidays: [], kinds: { annual: { perYear: 48, accrual: "upfront", carryCap: 0, waitingMonths: 0 }, sick: { perYear: 48, accrual: "upfront", carryCap: 0, waitingMonths: 0 } } }, "owner");
  const vault = new Map<string, string>(); let n = 0;
  const d = new LiveHrDesk(w, { put: (v) => { vault.set(`R${++n}`, v); return `R${n}`; }, get: (r) => vault.get(r) ?? "", drop: (r) => { vault.delete(r); } }, (p) => (p === who["A"] ? "EUR 40,000" : ""));
  return { w, d, who, vault, at: (x: string) => { day = x; w.renamed(); } };
};

test("a colleague answers for a manager between two days, only for the people below, never for themself and never for pay", () => {
  const { w, who, at } = setup(), [M, A, B, G, N] = ["M", "A", "B", "G", "N"].map((x) => who[x]!) as [string, string, string, string, string];
  assert.equal(w.nameStandIn({ from: A, to: B, start: "2026-11-03", end: "2026-11-05" }, A).why, "lr_why_no_team"); assert.equal(w.nameStandIn({ from: M, to: B, start: "2026-11-03", end: "2026-11-05" }, A).why, "wf_why_own_only"); assert.equal(w.nameStandIn({ from: M, to: B, start: "2026-11-01", end: "2026-11-05" }, M).why, "lr_why_days");
  const id = w.nameStandIn({ from: M, to: B, start: "2026-11-03", end: "2026-11-05" }, M).id!; assert.equal(w.nameStandIn({ from: M, to: N, start: "2026-11-05", end: "2026-11-06" }, M).why, "wf_why_twice");
  const a = w.requestLeave({ person: A, kind: "annual", from: "2026-11-16", to: "2026-11-16" }, A).id!, b = w.requestLeave({ person: B, kind: "annual", from: "2026-11-17", to: "2026-11-17" }, B).id!, g = w.requestLeave({ person: G, kind: "annual", from: "2026-11-17", to: "2026-11-17" }, G).id!;
  assert.equal(w.mayDecideLeave(a, B), false, "not before the first day"); at("2026-11-03"); assert.ok(w.mayDecideLeave(a, B)); assert.equal(w.mayDecideLeave(b, B), false); assert.equal(w.mayDecideLeave(g, B), false);
  const pay = new LivePay(w); assert.ok(pay.mayAnswer(B, A, "2026-11-16")); assert.equal(pay.setPay({ person: A, from: "2027-01-01", yearly: 1, currency: "EUR" }, B).why, "wf_why_role"); assert.equal(w.inScope(B, A), false, "nothing else opens");
  at("2026-11-06"); assert.equal(w.mayDecideLeave(a, B), false, "it ends by itself"); at("2026-11-04"); assert.ok(w.stopStandIn(id, B).ok); assert.equal(w.mayDecideLeave(a, B), false);
});
test("leave grows from the first month after the anniversary", () => {
  const { w, who } = setup(), a = who["A"]!, kinds = (longer: { years: number; perYear: number }[]) => ({ annual: { perYear: 48, accrual: "upfront" as const, carryCap: 0, waitingMonths: 0, longer } });
  const x = w.hire({ ref: "", name: "Late", kind: "permanent", day: "2021-04-15", position: "F", country: "DE", reason: "x" }, "owner").id!;
  assert.equal(w.setPolicy({ id: "DE", country: "DE", week: ["mon"], holidays: [], kinds: kinds([{ years: 5, perYear: 60 }, { years: 5, perYear: 72 }]) }, "owner").why, "lr_why_longer"); assert.ok(w.setPolicy({ id: "DE", country: "DE", week: ["mon"], holidays: [], kinds: kinds([{ years: 5, perYear: 60 }, { years: 10, perYear: 72 }]) }, "owner").ok);
  assert.equal(w.earned(a, "annual", 2026), 60, "six years on staff");
  // five years on 15 April 2026: January to April at 48 / 12 = 4 each, May to December at 60 / 12 = 5 each: 16 + 40
  assert.equal(w.earned(x, "annual", 2026, "2026-12-31"), 56);
});
test("a question is answered from what everybody may read first, is seen by HR of the country and leaves by itself", () => {
  const { d, who, at } = setup(), a = who["A"]!, g = who["G"]!; assert.equal(d.addHelp("Staff card", "At reception.", a).why, "wf_why_role"); assert.ok(d.addHelp("New staff card", "Ask at reception.", "hr").ok); d.addHelp("Travel", "Book in time.", "hr");
  assert.deepEqual(d.fitting("How do I get a staff card?").map((h) => h.title), ["New staff card"]); assert.deepEqual(d.fitting("Hello"), []);
  const q = d.ask("When is my pay raised?", g).id!; d.ask("Mine", a); assert.deepEqual(d.toAnswer("hr-ie").map((x) => x.id), [q]); assert.deepEqual(d.toAnswer(who["N"]!), [], "never the manager"); assert.equal(d.toAnswer("hr").length, 2);
  assert.ok(d.answer(q, "In April.", "hr-ie").ok); assert.equal(d.mine(g)[0]!.answer, "In April."); assert.equal(d.dropQuestion(q, a).why, "wf_why_own_only");
  at("2027-05-01"); assert.equal(d.mine(g).length, 1); at("2027-05-02"); assert.equal(d.mine(g).length, 0);   // 2 November and 180 days is 1 May
});
test("news reaches its unit and country; reading is a total and never a name", () => {
  const { d, who, at } = setup(); assert.equal(d.tell({ title: "x", words: "y", from: "2026-11-02", until: "2026-11-01", unit: "" }, "hr").why, "wf_why_day");
  const one = d.tell({ title: "Heating", words: "Closed.", from: "2026-11-02", until: "2026-11-03", unit: "T1" }, "hr").id!, ie = d.tell({ title: "Dublin", words: "Party.", from: "2026-11-02", until: "2026-11-03", unit: "" }, "hr-ie").id!;
  assert.deepEqual(d.newsFor(who["A"]!).map((n) => n.id), [one]); assert.deepEqual(d.newsFor(who["G"]!).map((n) => n.id), [ie]); d.read(one, who["A"]!); d.read(one, who["B"]!); assert.equal(d.read(one, who["G"]!).ok, false);
  const s = d.newsSent("owner"); assert.deepEqual([s.find((n) => n.id === one)!.readBy, s.find((n) => n.id === one)!.reaches], [2, 6]); assert.equal(s.find((n) => n.id === ie)!.readBy, null, "one person in Ireland"); assert.deepEqual(d.newsSent("hr-ie").map((n) => n.id), [ie]); assert.equal(d.stopNews(one, "hr-ie").why, "wf_why_role");
  at("2026-11-04"); assert.equal(d.newsFor(who["A"]!).length, 0);
});
test("the name people use stands everywhere, the legal one only in letters and for HR", () => {
  const { d, w, who, vault } = setup(), a = who["A"]!; assert.equal(d.useName("a@b.example", a).why, "lr_why_shown_name"); assert.ok(d.useName("Alex", a).ok); assert.equal(w.placed(a)!.name, "Alex"); assert.equal(d.legalName(who["M"]!, a), ""); assert.equal(d.legalName("hr", a), "Person A"); assert.equal(d.legalName(a, a), "Person A");
  const l = d.makeLetter({ kind: "work", person: a, model: "{organisation}: {name}, {job}, {start}." }, "hr", words); assert.equal(d.letters.find((x) => x.id === l.id)!.text, "Harbour: Person A, Job A, 2020-01-01.");
  assert.ok(d.setLegal(a, "Person Alpha", "hr").ok); assert.equal(w.person(a)!.name, "Alex"); assert.ok(d.useName("Person Alpha", a).ok); assert.equal(d.legalName("hr", a), ""); assert.equal(vault.size, 0, "nothing is left behind");
});
test("a letter names what is missing and never changes once made", () => {
  const { d, w, who, at } = setup(), a = who["A"]!, b = who["B"]!; assert.equal(d.makeLetter({ kind: "salary", person: b, model: "{pay}" }, "hr", words).why, "pay_why_no_pay"); assert.equal(d.makeLetter({ kind: "service", person: a, model: "{end}" }, "hr", words).why, "lr_why_no_last_day"); assert.equal(d.makeLetter({ kind: "work", person: a, model: "x" }, who["M"]!, words).why, "wf_why_role");
  assert.equal(d.setModel("work", "{name} {bank}", "hr").why, "lr_why_letter_word"); d.askLetter("salary", a); assert.equal(d.askLetter("salary", a).why, "wf_why_twice"); assert.equal(d.askLetter("contract", a).why, "wf_why_kind");
  const id = d.makeLetter({ kind: "salary", person: a, model: "{name}: {pay}" }, "hr", words).id!; assert.equal(d.letters.length, 1, "it answers the request"); d.setModel("salary", "Other {name}", "hr"); assert.equal(d.letters[0]!.text, "Person A: EUR 40,000"); assert.deepEqual(d.lettersFor(a).map((l) => l.id), [id]); assert.deepEqual(d.lettersFor(who["M"]!), []);
  w.change({ person: a, kind: "end", day: "2026-11-30" }, "hr"); w.decideChange(w.changes[w.changes.length - 1]!.id, true, "owner"); at("2026-12-02"); assert.ok(d.makeLetter({ kind: "service", person: a, model: "{end}" }, "hr", words).ok, "after the last day too");
});
test("a thing is given, confirmed by the person and given back or written off with a reason", () => {
  const { d, who } = setup(), a = who["A"]!, m = who["M"]!, x = d.give({ name: "Laptop", number: "S-1", person: a, day: "2026-11-02" }, m).id!; assert.equal(d.give({ name: "laptop", number: "s-1", person: who["B"]!, day: "2026-11-02" }, m).why, "lr_why_thing_out"); assert.equal(d.give({ name: "Phone", number: "", person: who["G"]!, day: "2026-11-02" }, m).why, "wf_why_scope");
  assert.equal(d.gotThing(x, m).why, "wf_why_own_only"); assert.ok(d.gotThing(x, a).ok); assert.equal(d.out(a), 1); assert.equal(d.endThing(x, "lost", m).why, "wf_why_reason"); assert.ok(d.endThing(x, "back", m).ok); assert.equal(d.out(a), 0); assert.ok(d.give({ name: "Laptop", number: "S-1", person: who["B"]!, day: "2026-11-02" }, m).ok);
});
test("days at home are asked and answered, and colleagues of the unit see only the days", () => {
  const { d, who } = setup(), a = who["A"]!, id = d.askHome("2026-11-10", "2026-11-11", a).id!; assert.equal(d.askHome("2026-11-11", "2026-11-12", a).why, "wf_why_overlap"); assert.equal(d.askHome("2026-12-01", "2027-01-31", a).why, "lr_why_days"); assert.equal(d.homeFor(who["B"]!).length, 0, "not while it is only asked");
  assert.equal(d.answerHome(id, true, a).why, "wf_why_own"); assert.equal(d.answerHome(id, true, who["B"]!).why, "wf_why_approver"); assert.ok(d.answerHome(id, true, who["M"]!).ok); assert.equal(d.homeFor(who["B"]!).length, 1); assert.equal(d.homeFor(who["G"]!).length, 0);
});
test("joiners, leavers and absence are counted by hand and small groups stay hidden", () => {
  const { d, w, who } = setup(), yes = (person: string, kind: string, from: string, to: string): void => { const q = w.requestLeave({ person, kind, from, to }, person); assert.ok(q.ok, q.why); w.decideLeave(q.id!, true, "owner"); };
  yes(who["A"]!, "annual", "2026-11-02", "2026-11-03"); yes(who["B"]!, "sick", "2026-11-04", "2026-11-04"); w.change({ person: who["C"]!, kind: "end", day: "2026-11-05", reason: "x" }, "hr"); w.decideChange(w.changes[w.changes.length - 1]!.id, true, "owner");
  w.hire({ ref: "", name: "New", kind: "permanent", day: "2026-11-09", position: "F", country: "DE" }, "owner");
  const r = d.numbers("owner", "2026-11-02", "2026-11-13", "unit"); assert.ok("rows" in r); if (!("rows" in r)) return; const one = r.rows.find((x) => x.id === "T1")!, two = r.rows.find((x) => x.id === "T2")!, all = r.all!;
  // everybody: 8 at the start, C leaves after the 5th, one joins on the 9th: 8. Ten working days: 7 people all days (70), C four, the new one five: 79 days, 158 half days
  assert.deepEqual([all.start, all.joined, all.left, all.moved, all.end], [8, 1, 1, 0, 8]); assert.equal(all.turnover, 1250, "1 of 8 on average"); assert.equal(all.holiday, 253, "4 of 158 is 2.53 %"); assert.equal(all.other, 127, "2 of 158 is 1.27 %");
  assert.deepEqual([two.start, two.joined, two.turnover], [2, null, null]); assert.equal(one.joined, null, "One is hidden too, or the total would give Two away"); assert.equal(one.start, 6);
  assert.equal((d.numbers(who["B"]!, "2026-11-02", "2026-11-13", "unit") as { why?: string }).why, "wf_why_role"); assert.equal((d.numbers("owner", "2025-01-01", "2026-11-13", "unit") as { why?: string }).why, "lr_why_year");
});
test("every page draws for everybody, and an answer in the list is the same as on its own page", () => {
  const read = (d: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${d}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN: Record<string, string> = { ...read("office"), ...read("shell"), ...read("fields"), ...read("work") };
  assert.ok(EN["lr_ask_rule"]!.includes(String(WORKFORCE.desk.question_keep_days)) && EN["lr_rule_numbers"]!.includes(String(WORKFORCE.desk.absence.min_group)), "the words say what the register says");
  const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m)); };
  const pages = ["hr_waiting", "hr_news", "hr_letters", "hr_things", "hr_numbers", "hr_joining", "hr_leave", "hr_record", "hr_balances"], g = globalThis as { document?: unknown };
  const v = new WorkView({ t, money: (n) => String(n), icon: () => "", chip: (s) => s, nav: {} as never, today: "2026-11-25" }); for (const p of pages) assert.ok(v.draw("lynkhr", p).includes("wk:wf:sample")); v.act("wk:wf:sample"); v.act("wk:py:sample"); const id = (r: string): string => v.wf.E.person(r)!.id, as = (who: string): void => { v.input("wk:wf:who", who); v.draw("lynkhr", "hr_waiting"); };
  for (const who of ["owner", "hr", "hr-de", id("E-DE-S1"), id("E-DE-M1"), id("E-IE-S1")]) { v.input("wk:wf:who", who); for (const p of pages) { const h = v.draw("lynkhr", p); assert.ok(h.length > 400 && !h.includes("undefined"), `${who} ${p}`); } }
  as(id("E-IE-M1")); const q = v.wf.E.leave.find((x) => x.state === "asked")!; assert.ok(v.draw("lynkhr", "hr_waiting").includes(`wk:lh:yes:lv~${q.id}`)); v.act(`wk:lh:no:lv~${q.id}`); assert.equal(q.state, "asked", "a no needs a reason"); v.act(`wk:lh:yes:lv~${q.id}`); assert.equal(q.state, "approved");
  as("hr"); v.act(`wk:lh:make:work:${id("E-IE-S2")}`); const h = v.draw("lynkhr", "hr_letters"); assert.ok(h.includes("Sean Murphy") && h.includes("wk:lh:out:")); v.act("wk:lh:ask:lt~x"); v.act("wk:lh:go:hr_leave:x"); assert.equal(v.takeJump(), "hr_leave");
  as(id("E-DE-S1")); v.draw("lynkhr", "hr_leave"); v.act("wk:lh:home"); assert.ok(v.draw("lynkhr", "hr_leave").includes(EN["wf_why_day"]!), "a part's answer stands at the top of its page"); void g;
});
