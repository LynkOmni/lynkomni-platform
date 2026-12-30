/** LynkHR's Reviews and Pay pages (EVERY OPTION, piece 2). Every figure is worked out by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay } from "../src/paylive.js";
import { LivePayRounds } from "../src/payroundlive.js";
import { LiveHrGrowth } from "../src/hrgrowthlive.js";
import { WorkView } from "../src/workview.js";

const setup = () => {
  let day = "2026-11-25"; const w = new LiveWorkforce(() => day); w.users = [{ id: "owner", role: "owner" }, { id: "hr", role: "hr" }, { id: "hr2", role: "hr" }];
  w.addUnit({ id: "CO", name: "Company", kind: "company", parent: null }, "owner"); w.addPosition({ id: "M", title: "Manager", unit: "CO", reportsTo: null, budget: 1, currency: "EUR" }, "owner"); for (const p of ["A", "B", "C", "D"]) w.addPosition({ id: p, title: `Job ${p}`, unit: "CO", reportsTo: "M", budget: 1, currency: "EUR" }, "owner");
  const who = Object.fromEntries(["M", "A", "B", "C", "D"].map((p) => [p, w.hire({ ref: "", name: `Person ${p}`, kind: "permanent", day: "2026-01-01", position: p, country: "DE", reason: "x", ...(p === "B" ? { fte: 5000 } : {}) }, "owner").id!])) as Record<string, string>;
  const pay = new LivePay(w); for (const p of ["M", "A", "B", "C", "D"]) pay.setPay({ person: who[p]!, from: "2026-01-01", yearly: 6_240_000, currency: "EUR", reason: "x" }, "owner");
  return { w, pay, who, at: (d: string) => { day = d; w.renamed(); } };
};
const post = (pay: LivePay, id: string): void => { const r = pay.run(id)!; const books = { gl: { entity: { currency: "EUR" }, dims: {}, addDimValue: () => ({ ok: true }) }, sendKeyed: () => ({ ok: true, id: "J" }) }; r.state = "approved"; assert.ok(pay.post(id, books as never, "owner").ok); };

test("a one-time payment is approved by somebody else and taxed; an advance is not pay and comes back in equal parts", () => {
  const { pay, who } = setup(), a = who["A"]!, b = pay.askBonus({ person: a, period: "2026-10", amount: 100_000, reason: "Trade fair" }, "hr").id!;
  assert.equal(pay.askBonus({ person: a, period: "2026-10", amount: 1, reason: "" }, "hr").why, "wf_why_reason"); assert.equal(pay.askBonus({ person: a, period: "2026-10", amount: 1, reason: "x" }, who["M"]!).why, "wf_why_role"); assert.equal(pay.answerOnce(b, true, "hr").why, "wf_why_own"); assert.ok(pay.answerOnce(b, true, "owner").ok);
  const v = pay.askAdvance({ person: a, period: "2026-10", amount: 100_000, months: 3, reason: "Rent" }, "hr").id!; assert.equal(pay.askAdvance({ person: a, period: "2026-10", amount: 1, months: 1, reason: "x" }, "hr").why, "pay_why_one_advance"); pay.answerOnce(v, true, "owner");
  const r = pay.run(pay.calculate("2026-10", "hr").id!)!, s = r.slips.find((x) => x.person === a)!;
  // 6,240,000 / 12 = 520,000, with 100,000 one-time: 620,000 gross; the sandbox takes 10 % and 5 %: 527,000; the advance adds 100,000
  assert.equal(s.gross, 620_000); assert.equal(s.net, 627_000); assert.equal(s.advanced, 100_000);
  const j = pay.journalLines(r).lines; assert.equal(j.reduce((x, l) => x + l[1] - l[2], 0), 0); assert.deepEqual(j.find((l) => l[0] === "1330"), ["1330", 100_000, 0]);
  post(pay, r.id); assert.equal(pay.advanceLeft(v), 100_000); assert.equal(pay.askBonus({ person: a, period: "2026-10", amount: 1, reason: "x" }, "hr").why, "wf_why_state");
  const back: number[] = []; for (const p of ["2026-11", "2026-12", "2027-01", "2027-02"]) { const x = pay.run(pay.calculate(p, "hr").id!)!; back.push(x.slips.find((y) => y.person === a)!.advanced); assert.equal(pay.journalLines(x).lines.reduce((q, l) => q + l[1] - l[2], 0), 0); post(pay, x.id); }
  assert.deepEqual(back, [-33_334, -33_334, -33_332, 0]); assert.equal(pay.advanceLeft(v), 0);   // 100,000 / 3 rounded up, the last part takes what is left
});
test("overtime is pay or time off, as the person chooses before the run is approved", () => {
  const { pay, who, w } = setup(), a = who["A"]!, day = ["05", "06", "07", "08", "09"].map((d) => ({ day: `2026-10-${d}`, minutes: 576, project: "" })), t = pay.submitTimesheet({ person: a, week: "2026-10-05", lines: day }, a); assert.ok(pay.decideTimesheet(t.id!, true, who["M"]!).ok);
  // 5 × 576 = 2,880 minutes, 480 over the week's 2,400; at 150 % that is 720 minutes, three half days of 240
  assert.deepEqual(pay.overtimeOf(a, "2026-10"), { minutes: 480, half: 3, paid: 0, off: false }); assert.equal(pay.chooseOvertime(a, "2026-10", true, "hr").why, "wf_why_own_only"); assert.equal(pay.chooseOvertime(a, "2026-09", true, a).why, "pay_why_no_overtime");
  assert.ok(pay.run(pay.calculate("2026-10", "hr").id!)!.slips.find((x) => x.person === a)!.lines.some((l) => l.kind === "overtime")); assert.ok(pay.chooseOvertime(a, "2026-10", true, a).ok); assert.equal(pay.approveRun(pay.runs[0]!.id, "owner").why, "pay_why_changed");
  const r = pay.run(pay.calculate("2026-10", "hr").id!)!; assert.ok(!r.slips.find((x) => x.person === a)!.lines.some((l) => l.kind === "overtime")); post(pay, r.id); assert.equal(w.balance(a, "time_off_in_lieu").available, 3); assert.equal(pay.chooseOvertime(a, "2026-10", false, a).why, "wf_why_state");
  w.setPolicy({ id: "P", country: "DE", week: ["mon", "tue", "wed", "thu", "fri"], holidays: [], kinds: {} }, "owner"); assert.equal(w.requestLeave({ person: a, kind: "time_off_in_lieu", from: "2026-12-01", to: "2026-12-02" }, a).why, "wf_why_balance"); assert.ok(w.requestLeave({ person: a, kind: "time_off_in_lieu", from: "2026-12-01", to: "2026-12-01" }, a).ok);
  assert.equal(pay.run(pay.calculate("2026-11", "hr").id!)!.slips.find((x) => x.person === a)!.lines.some((l) => l.kind === "arrears"), false, "the time off is never paid as well");
});
test("a balance is corrected with a reason, never by the person", () => {
  const { w, who } = setup(), a = who["A"]!; w.setPolicy({ id: "P", country: "DE", week: ["mon"], holidays: [], kinds: { annual: { perYear: 24, accrual: "upfront", carryCap: 4, waitingMonths: 0 } } }, "owner"); assert.equal(w.balance(a, "annual").available, 24);
  assert.equal(w.correctBalance({ person: a, kind: "annual", half: 2, reason: "" }, "hr").why, "wf_why_reason"); assert.equal(w.correctBalance({ person: a, kind: "annual", half: 2, reason: "x" }, a).why, "wf_why_own"); assert.ok(w.correctBalance({ person: a, kind: "annual", half: -3, reason: "Counted twice" }, "hr").ok); assert.equal(w.balance(a, "annual").available, 21); assert.equal(w.balance(a, "annual", "2027-01-01").carried, 4);
});
test("an allowance ends on a day and what was paid before stays", () => {
  const { pay, who } = setup(), a = who["A"]!, x = pay.addExtra({ person: a, kind: "allowance", name: "Travel", monthly: 31_000, from: "2026-01-01" }, "hr").id!; assert.equal(pay.endExtra(x, "2025-12-31", "hr").why, "wf_why_day"); assert.ok(pay.endExtra(x, "2026-10-10", "hr").ok);
  assert.equal(pay.run(pay.calculate("2026-10", "hr").id!)!.slips.find((s) => s.person === a)!.lines.find((l) => l.kind === "allowance")!.amount, 10_000);   // 31,000 × 10 of 31 days
});
test("a pay round keeps to its budget or asks a second person, and never the one it concerns", () => {
  const { w, pay, who } = setup(), R = new LivePayRounds(w, pay), a = who["A"]!, b = who["B"]!, id = R.open({ name: "Yearly", from: "2027-01-01", budget: 300_000, currency: "EUR" }, "hr").id!;
  assert.equal(R.open({ name: "x", from: "2026-01-01", budget: 1, currency: "EUR" }, "hr").why, "lr_why_from"); assert.ok(R.setLine(id, { person: a, next: 6_440_000, reason: "Good year" }, "hr").ok); assert.ok(R.setLine(id, { person: b, next: 6_440_000, reason: "Good year" }, "hr").ok);
  assert.equal(R.cost(R.round(id)!), 300_000);   // 200,000 full time and 200,000 × 50 %
  R.send(id, "hr"); assert.equal(R.approve(id, "hr").why, "wf_why_own"); assert.equal(R.approve(id, who["M"]!).why, "wf_why_role"); assert.deepEqual(R.approve(id, "owner"), { ok: true, value: 0 }); assert.equal(pay.payOn(a, "2027-01-01")!.yearly, 6_440_000); assert.equal(pay.payOn(a, "2026-12-31")!.yearly, 6_240_000);
  const two = R.open({ name: "Extra", from: "2027-02-01", budget: 100_000, currency: "EUR" }, "hr").id!; R.setLine(two, { person: a, next: 6_640_000, reason: "x" }, "hr"); R.send(two, "hr"); assert.equal(R.approve(two, "owner").value, 1); assert.equal(R.approve(two, "owner").why, "wf_why_own"); assert.equal(pay.payOn(a, "2027-02-01")!.yearly, 6_440_000); assert.equal(R.approve(two, "hr2").value, 0); assert.equal(pay.payOn(a, "2027-02-01")!.yearly, 6_640_000);
  const three = R.open({ name: "Late", from: "2027-03-01", budget: 1_000_000, currency: "EUR" }, "hr").id!; R.setLine(three, { person: b, next: 6_500_000, reason: "x" }, "hr"); R.send(three, "hr"); pay.setPay({ person: b, from: "2027-02-15", yearly: 6_450_000, currency: "EUR" }, "hr"); pay.approvePay(pay.records[pay.records.length - 1]!.id, true, "owner"); assert.equal(R.approve(three, "owner").why, "lr_why_round_changed");
  R.setBand({ name: "Grade 1", low: 5_000_000, high: 6_000_000, currency: "EUR" }, "hr"); R.grade("A", R.bands[0]!.id, "hr"); assert.equal(R.against(a, 6_240_000, "EUR"), "above"); assert.equal(R.against(b, 1, "EUR"), "");
});
test("feedback never says who wrote it and shows only from three answers", () => {
  const { w, who } = setup(), G = new LiveHrGrowth(w), [m, a, b, c, d] = ["M", "A", "B", "C", "D"].map((x) => who[x]!) as [string, string, string, string, string];
  assert.equal(G.ask({ about: a, kind: "peer", question: "?", asked: [b, c] }, a).why, "lr_why_ask_more"); assert.equal(G.ask({ about: a, kind: "peer", question: "?", asked: [b, c, d] }, b).why, "wf_why_scope"); assert.equal(G.ask({ about: a, kind: "peer", question: "?", asked: [b, c, m] }, a).ok, false);
  const id = G.ask({ about: a, kind: "peer", question: "What should I do more?", asked: [b, c, d] }, a).id!; G.answer(id, "One", b); G.answer(id, "Two", c); assert.equal(G.read(a)[0]!.answers, null); assert.equal(G.answer(id, "Again", b).why, "wf_why_state"); assert.equal(G.answer(id, "Me", a).why, "wf_why_state"); G.answer(id, "Three", d);
  assert.deepEqual([...G.read(a)[0]!.answers!].sort(), ["One", "Three", "Two"]); assert.equal(G.read(m).length, 0, "asked for themself: only they read it"); assert.ok(G.feedback[0]!.answers.every((x) => typeof x === "string"));
  const up = G.ask({ about: m, kind: "upward", question: "?", asked: [a, b, c] }, "hr").id!; for (const x of [a, b, c]) G.answer(up, "ok", x); assert.equal(G.read("hr")[0]!.answers!.length, 3); assert.equal(G.read(m).length, 1);
});
test("goals, words beside a rating and thanks belong to the people they are about", () => {
  const { w, who } = setup(), G = new LiveHrGrowth(w), m = who["M"]!, a = who["A"]!, b = who["B"]!; const g = G.addGoal({ person: a, text: "Answer in a day", until: "2027-03-31" }, m).id!; assert.equal(G.addGoal({ person: a, text: "x", until: "2027-03-31" }, b).why, "wf_why_scope"); assert.equal(G.move(g, 50, m).why, "wf_why_own_only"); assert.ok(G.move(g, 100, a).ok); assert.equal(G.goals[0]!.end, "done"); assert.equal(G.goalsFor(b).length, 0);
  const c = w.createCycle("Year", "2026-01-01", "2026-12-31", "hr").id!; w.nextPhase(c, "hr"); assert.ok(G.write(c, a, "I learnt a lot", a).ok); w.nextPhase(c, "hr"); assert.equal(G.write(c, a, "late", a).why, "wf_why_phase"); assert.ok(G.write(c, a, "Very calm", m).ok); assert.equal(G.wordsFor(c, a, a).manager, ""); assert.equal(G.wordsFor(c, a, b).self, ""); w.cycle(c)!.phase = "released"; assert.equal(G.wordsFor(c, a, a).manager, "Very calm");
  const t = G.thank(a, "Thank you", b).id!; assert.equal(G.thanksFor(m).length, 0); assert.equal(G.show(t, true, b).why, "wf_why_own_only"); G.show(t, true, a); assert.equal(G.thanksFor(m).length, 1);
});
test("both pages draw for everybody from the working records, with every word there", () => {
  const read = (d: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${d}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN: Record<string, string> = { ...read("office"), ...read("shell"), ...read("fields"), ...read("work") };
  const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(v[x] ?? "")); };
  const v = new WorkView({ t, money: (n) => String(n), icon: () => "", chip: (s) => s, nav: {} as never, today: "2026-11-25" }); v.act("wk:wf:sample"); v.act("wk:py:sample"); const id = (r: string): string => v.wf.E.person(r)!.id;
  const as = (who: string): void => { v.input("wk:wf:who", who); v.draw("lynkhr", "hr_pay"); };
  for (const who of ["owner", "hr", id("E-DE-S1"), id("E-DE-M1")]) { v.input("wk:wf:who", who); for (const p of ["hr_reviews", "hr_pay", "hr_leave", "hr_comp"]) { const h = v.draw("lynkhr", p); assert.ok(h.length > 400 && !h.includes("undefined"), `${who} ${p}`); } }
  as("hr"); for (const [k, x] of [["rname", "Year"], ["rfrom", "2027-01-01"], ["rbud", "10000"]]) v.input(`wk:lg:f:${k}`, x!); v.act("wk:lg:ropen"); const r = v.grow.rounds.rounds[0]!; v.input("wk:lg:f:rnew", "99000"); v.input("wk:lg:f:rwhy", "Good"); v.act(`wk:lg:rline:${r.id}`); assert.equal(r.lines.length, 1); v.act(`wk:lg:rsend:${r.id}`); as("owner");  v.act(`wk:lg:rnd:${r.id}`); assert.ok(v.draw("lynkhr", "hr_pay").includes(`wk:lg:ryes:${r.id}`)); v.act(`wk:lg:ryes:${r.id}`); assert.equal(r.state, "approved");
  v.input("wk:lg:f:q", "typed by the owner"); assert.ok(v.draw("lynkhr", "hr_pay").includes(EN["wf_ok_saved"]!)); assert.ok(!v.draw("lynkhr", "hr_reviews").includes(EN["wf_ok_saved"]!), "a message stays on its page");
  as(id("E-DE-M1")); assert.ok(!v.draw("lynkhr", "hr_reviews").includes("typed by the owner"), "nothing typed stays for the next person"); assert.ok(!v.draw("lynkhr", "hr_pay").includes("lgRName"), "a manager never changes pay");
});
