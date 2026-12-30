import { test } from "node:test";
import assert from "node:assert/strict";
import { LivePortfolio, PfList } from "../src/portlive.js";
import { LiveTasks, tkMonthOn, tkNext } from "../src/tasklive.js";

/** A small project: Priya (pm) plans it, Ana and Ben work on it, Olga owns the business. Monday 4 January 2027. */
function world(): { P: LivePortfolio; T: LiveTasks; p: string; q: string; t1: string; t2: string } {
  const people = new PfList(); people.list = ["own", "pm", "ana", "ben", "zoe"].map((id) => ({ id, name: id }));
  const P = new LivePortfolio({ today: "2027-01-04", people });
  P.setRole("own", "owner", "own"); P.setRole("pm", "project_manager", "own"); P.setRole("ana", "team_member", "own"); P.setRole("ben", "team_member", "own"); P.setRole("zoe", "team_member", "own");
  const pf = P.addPortfolio("Work", "own", "own").id!;
  P.addResource({ name: "Ana", kind: "person", capacity: 480, costRate: 6000, billRate: 12000, person: "ana" }, "own"); P.addResource({ name: "Ben", kind: "person", capacity: 480, costRate: 4500, billRate: 9000, person: "ben" }, "own");
  const p = P.addProject({ code: "P-1", name: "Shop", portfolio: pf, pm: "pm", start: "2027-01-04", billing: "time_materials" }, "pm").id!;
  P.addWbs(p, "1", "Build", "percent", "pm");
  const t1 = P.addTask({ project: p, wbs: "1", name: "Design", days: 3 }, "pm").id!, t2 = P.addTask({ project: p, wbs: "1", name: "Build", days: 5 }, "pm").id!; P.link(t2, t1, "finish_start", 0, "pm");
  P.assign(t1, P.resources[0]!.id, 480, "pm"); P.assign(t2, P.resources[1]!.id, 480, "pm");
  const q = P.addProject({ code: "P-2", name: "Other", portfolio: pf, pm: "own", start: "2027-01-04" }, "own").id!;
  const T = new LiveTasks(P); T.sync(); return { P, T, p, q, t1, t2 };
}

test("the plan's tasks are in the list once, with the plan's days, owner and links", () => {
  const { P, T, t1, t2 } = world(); T.sync(); assert.equal(T.cards.length, 2);
  // Design runs 3 working days from Monday 4 January: 4, 5, 6. Build then takes 5: 7, 8, 11, 12, 13.
  const a = T.card(t1)!, b = T.card(t2)!; assert.deepEqual([a.start, a.due, a.owner], ["2027-01-04", "2027-01-06", "ana"]); assert.deepEqual([b.start, b.due, b.owner, b.waits], ["2027-01-07", "2027-01-13", "ben", [t1]]);
  assert.equal(T.edit(t1, { due: "2027-02-01" }, "pm").why, "tv_why_plan_days"); assert.equal(T.move(t1, "cancelled", "pm").why, "tv_why_plan_days");
  assert.equal(T.move(t2, "done", "ben").why, "tv_why_waits"); assert.ok(T.move(t1, "done", "ana").ok); assert.equal(P.task(t1)!.done, true);
  assert.ok(T.move(t2, "done", "ben").ok); assert.ok(T.move(t2, "doing", "ben").ok); assert.equal(P.task(t2)!.done, false); T.sync(); assert.equal(T.card(t2)!.state, "doing");
  P.setDays(t1, 4, "pm"); T.sync(); assert.equal(T.card(t2)!.start, "2027-01-08");
});

test("who sees, adds, gives and changes a task", () => {
  const { T, p, q } = world();
  assert.equal(T.sees(p, "ana"), true); assert.equal(T.sees(p, "zoe"), false); assert.equal(T.sees(q, "ana"), false); assert.equal(T.sees(q, "own"), true); assert.equal(T.sees(p, "nobody"), false);
  assert.equal(T.add({ project: p, title: "X" }, "zoe").why, "project"); assert.ok(T.addToTeam(p, "zoe", "pm").ok); assert.equal(T.addToTeam(p, "zoe", "ana").why, "role");
  const x = T.add({ project: p, title: " Order paint " }, "zoe").id!; assert.equal(T.card(x)!.title, "Order paint");
  assert.ok(T.edit(x, { owner: "ana" }, "zoe").ok);                                  // the one who made it may give it
  assert.equal(T.edit(x, { priority: "high" }, "ben").why, "role");                  // it is Ana's now
  assert.ok(T.edit(x, { priority: "high", helpers: ["ben"] }, "ana").ok); assert.ok(T.edit(x, { text: "Two tins" }, "ben").ok);
  assert.equal(T.edit(x, { owner: "zoe" }, "ben").why, "tv_why_give"); assert.equal(T.add({ project: p, title: "" }, "pm").why, "name");
  assert.deepEqual(T.changes.filter((c) => c.card === x).map((c) => [c.what, c.was, c.now]), [["added", "", "Order paint"], ["owner", "", "ana"], ["priority", "normal", "high"], ["helpers", "", "ben"], ["text", "", "…"]]);
});

test("tasks below a task, circles and depth; done waits for them", () => {
  const { T, p } = world(); const a = T.add({ project: p, title: "A" }, "pm").id!, b = T.add({ project: p, title: "B", parent: a }, "pm").id!, c = T.add({ project: p, title: "C", parent: b }, "pm").id!, d = T.add({ project: p, title: "D", parent: c }, "pm").id!;
  assert.equal(T.add({ project: p, title: "E", parent: d }, "pm").why, "tv_why_limit"); assert.equal(T.edit(a, { parent: c }, "pm").why, "circle"); assert.equal(T.move(a, "done", "pm").why, "tv_why_waits");
  assert.ok(T.wait(a, d, "pm").ok); assert.equal(T.wait(d, a, "pm").why, "circle"); assert.equal(T.wait(a, d, "pm").why, "link_twice"); assert.ok(T.unwait(a, d, "pm").ok);
  assert.ok(T.remove(b, "pm").ok); assert.equal(T.card(c)!.parent, a);
});

test("a repeating task makes the next one with its steps open; months end where they end", () => {
  const { T, p } = world(); assert.equal(T.add({ project: p, title: "R", repeat: "weekly" }, "pm").why, "tv_why_repeat");
  const r = T.add({ project: p, title: "R", repeat: "weekly", start: "2027-01-05", due: "2027-01-07", owner: "ana" }, "pm").id!; T.step(r, { add: "one" }, "ana"); T.step(r, { turn: 0 }, "ana");
  const n = T.move(r, "done", "ana").id!; const c = T.card(n)!; assert.deepEqual([c.start, c.due, c.repeat, c.steps, c.state], ["2027-01-12", "2027-01-14", "weekly", [{ text: "one", done: false }], "todo"]);
  assert.equal(T.card(r)!.repeat, "");                                                // opening and finishing the first again makes no second one
  assert.equal(tkMonthOn("2027-01-31"), "2027-02-28"); assert.equal(tkMonthOn("2028-01-31"), "2028-02-29"); assert.equal(tkMonthOn("2027-12-15"), "2028-01-15"); assert.equal(tkMonthOn("2027-11-30"), "2027-12-30"); assert.equal(tkNext("2027-12-31", "daily"), "2028-01-01");
});

test("steps, turning one into a task, copying and removing", () => {
  const { T, p, t1 } = world(); const a = T.add({ project: p, title: "A", tags: ["paint", "paint", " "], estimate: 90 }, "pm").id!; assert.deepEqual(T.card(a)!.tags, ["paint"]);
  T.step(a, { add: "s1" }, "pm"); T.step(a, { add: "s2" }, "pm"); const k = T.stepToTask(a, 0, "pm").id!; assert.deepEqual([T.card(k)!.title, T.card(k)!.parent, T.card(a)!.steps.length], ["s1", a, 1]);
  const c = T.copy(a, "pm").id!; assert.deepEqual([T.card(c)!.estimate, T.card(c)!.steps[0]!.text], [90, "s2"]);
  assert.equal(T.remove(t1, "pm").why, "tv_why_plan_days"); assert.ok(T.log({ card: a, day: "2027-01-04", minutes: 30, billable: true }, "ana").ok); assert.equal(T.remove(a, "pm").why, "tv_why_has_time"); assert.ok(T.remove(c, "pm").ok);
});

test("finding, sorting, one change to many", () => {
  const { T, p } = world(); const a = T.add({ project: p, title: "Paint wall", due: "2027-01-01", priority: "urgent", tags: ["wall"], owner: "ana" }, "pm").id!, b = T.add({ project: p, title: "Buy paint", due: "2027-01-08" }, "pm").id!, c = T.add({ project: p, title: "Clean" }, "pm").id!;
  assert.deepEqual(T.find({ text: "paint" }, "own").map((x) => x.id), [a, b]); assert.deepEqual(T.find({ when: "late" }, "own").map((x) => x.id), [a]); assert.deepEqual(T.find({ when: "none" }, "own").map((x) => x.id), [c]); assert.deepEqual(T.find({ tag: "wall" }, "own").map((x) => x.id), [a]);
  assert.equal(T.find({ when: "week" }, "own").length, 2);                             // Design (6 January) and Buy paint (8 January)
  assert.deepEqual(T.find({}, "zoe"), []); assert.deepEqual(T.find({ owner: "-" }, "own").map((x) => x.id), [b, c]);
  assert.equal(T.sort(T.find({}, "own"), "priority")[0]!.id, a); assert.equal(T.sort(T.find({}, "own"), "title")[0]!.title, "Build");
  assert.deepEqual(T.many([b, c], { patch: { owner: "ben" } }, "pm"), { ok: true, value: 2 }); assert.equal(T.many([a, b], { to: "doing" }, "ana").value, 1); assert.equal(T.many([], {}, "pm").why, "acl_why_choose_first");
  assert.ok(T.shift(c, true, [b, c], "pm").ok); assert.deepEqual(T.sort([T.card(b)!, T.card(c)!], "own").map((x) => x.id), [c, b]); assert.equal(T.shift(c, true, [c, b], "pm").why, "state");
});

test("what is new for a person, and read", () => {
  const { T, p } = world(); const a = T.add({ project: p, title: "A", owner: "ana" }, "pm").id!, b = T.add({ project: p, title: "B", owner: "ben" }, "pm").id!; T.wait(b, a, "pm");
  assert.deepEqual(T.news("ana").map((x) => [x.what, x.card]), [["given", a]]); assert.equal(T.note(a, "Look", ["zoe"], false, "pm").why, "dl_why_person");
  T.note(a, "Look", ["ben"], false, "pm"); T.move(a, "done", "ana"); assert.deepEqual(T.news("ben").map((x) => x.what).sort(), ["given", "mentioned", "ready"]); T.read("ben"); assert.equal(T.news("ben").length, 0);
  const n = T.notes[0]!; assert.equal(T.takeBack(n.id, "ana").why, "role"); assert.ok(T.takeBack(n.id, "pm").ok); assert.equal(n.text, "");
});

test("time on a task is the portfolio's time: approved by somebody else and billed once; the timer", () => {
  const { P, T, p } = world(); const a = T.add({ project: p, title: "A", owner: "ana" }, "pm").id!;
  assert.equal(T.log({ card: a, day: "2027-01-05", minutes: 60, billable: true }, "ana").why, "future"); const x = T.log({ card: a, day: "2027-01-04", minutes: 90, billable: true }, "ana").id!;
  assert.equal(P.approveActual(x, "ana").why, "own_work"); assert.ok(P.approveActual(x, "pm").ok); assert.equal(T.spent(a), 90); assert.equal(P.due(p, "2027-01-04")[0]!.amount, 18000);   // 90 minutes at 120.00 an hour is 180.00
  assert.ok(T.start(a, 1000, "ana").ok); assert.equal(T.start(a, 1001, "ana").why, "tv_why_timer"); assert.ok(T.stop(1025, false, "ana").ok); assert.equal(T.spent(a), 115); assert.equal(T.stop(1, false, "ana").why, "state");
  assert.equal(T.log({ card: a, day: "2027-01-04", minutes: 5, billable: true }, "own").why, "tv_why_no_rate");
  const s = T.sheet("ana", "2027-01-04"); assert.deepEqual([s.total, s.waiting, s.days[0]], [115, 1, 115]);
});

test("work of a week is shared out over a task's own days", () => {
  const { T, p } = world(); T.add({ project: p, title: "A", owner: "ana", start: "2027-01-08", due: "2027-01-13", estimate: 1000 }, "pm");
  // 6 days, 1,000 minutes: 166, 167, 167 on 8, 9 and 10 January, the rest the week after.
  assert.deepEqual(T.load("2027-01-04", "own"), [{ person: "ana", planned: 500, can: 2400, over: 0, cards: 1 }]); assert.equal(T.load("2027-01-11", "own")[0]!.planned, 500);
});

test("moving days takes what waits along; the kept plan shows how far it moved", () => {
  const { T, p, t1 } = world(); const a = T.add({ project: p, title: "A", due: "2027-01-08" }, "pm").id!, b = T.add({ project: p, title: "B", start: "2027-01-09", due: "2027-01-10" }, "pm").id!; T.wait(b, a, "pm"); T.keepPlan(p, "pm");
  assert.equal(T.slide(a, 3, "pm").value, 2); assert.deepEqual([T.card(a)!.due, T.card(b)!.start, T.card(b)!.due], ["2027-01-11", "2027-01-12", "2027-01-13"]); assert.equal(T.moved(T.card(b)!), 3); assert.equal(T.slide(t1, 1, "pm").why, "tv_why_plan_days");
});

test("an accepted change moves the plan and prepares the next budget for somebody else's yes", () => {
  const { P, T, p, t2 } = world(); P.prepareBudget(p, [{ wbs: "1", kind: "labour", amount: 100_000 }], "pm"); P.approveBudget(p, "own");
  const c = T.ask({ project: p, wbs: "1", title: "Second till", why: "The shop is bigger", cost: 25_000, days: 2, task: t2 }, "ana").id!;
  assert.equal(T.answer(c, true, "", "ana").why, "own_work"); assert.equal(T.answer(c, false, "", "pm").why, "reason"); assert.ok(T.answer(c, true, "", "pm").ok);
  assert.equal(P.task(t2)!.days, 7); assert.equal(P.bacOf(p), 100_000); assert.equal(P.approveBudget(p, "pm").ok, false); assert.ok(P.approveBudget(p, "own").ok); assert.equal(P.bacOf(p), 125_000); assert.equal(T.answer(c, true, "", "own").why, "done_already");
});

test("a guest sees only what is marked for guests, until the day", () => {
  const { P, T, p } = world(); const a = T.add({ project: p, title: "Shown", guests: true }, "pm").id!; T.add({ project: p, title: "Hidden" }, "pm"); T.note(a, "For you", [], true, "pm"); T.note(a, "Ours", [], false, "pm"); P.addTask({ project: p, wbs: "1", name: "Open", days: 0 }, "pm");
  assert.equal(T.invite({ project: p, name: "Kim", email: "kim@example.com", until: "2027-01-04" }, "pm").why, "tv_why_until"); assert.equal(T.invite({ project: p, name: "Kim", email: "kim@example.com", until: "2027-02-01" }, "ana").why, "role");
  const g = T.invite({ project: p, name: "Kim", email: "kim@example.com", until: "2027-02-01" }, "pm").id!; assert.equal(T.invite({ project: p, name: "Kim", email: "KIM@example.com", until: "2027-02-01" }, "pm").why, "prp_name_already_used_here");
  const v = T.guestView(g)!; assert.deepEqual(v.tasks.map((x) => [x.title, x.notes.map((n) => n.text)]), [["Shown", ["For you"]]]); assert.deepEqual(v.milestones.map((x) => x.title), ["Open"]);
  assert.ok(!/cost|budget|minutes|owner/i.test(JSON.stringify(Object.keys(v.tasks[0]!)))); T.stopGuest(g, "pm"); assert.equal(T.guestView(g), null);
  const h = T.invite({ project: p, name: "Kim", email: "kim@example.com", until: "2027-02-01" }, "pm").id!; P.today = "2027-02-02"; assert.equal(T.guestView(h), null);
});

test("the manager says how the project is going", () => { const { T, p } = world(); assert.equal(T.update(p, "green", "x", "ana").why, "role"); assert.equal(T.update(p, "green", " ", "pm").why, "dr_why_note"); T.update(p, "amber", "Paint is late", "pm"); assert.equal(T.lastUpdate(p)!.colour, "amber"); });

test("own fields, columns and limits; a task follows its column", () => {
  const { T, p } = world(); const f = T.addField(p, "Room", "choice", ["A", "B"], "pm").id!; assert.equal(T.addField(p, "room", "text", [], "pm").why, "prp_name_already_used_here"); assert.equal(T.addField(p, "X", "choice", ["A"], "pm").why, "tv_why_options"); assert.equal(T.addField(p, "X", "text", [], "ana").why, "role");
  const a = T.add({ project: p, title: "A", owner: "ana" }, "pm").id!; assert.equal(T.edit(a, { fields: { [f]: "C" } }, "ana").why, "tv_why_field"); assert.ok(T.edit(a, { fields: { [f]: "B" } }, "ana").ok); assert.equal(T.card(a)!.fields[f], "B"); T.dropField(p, f, "pm"); assert.deepEqual(T.card(a)!.fields, {});
  const c = T.addColumn(p, "Review", "doing", 1, "pm").id!; assert.deepEqual(T.columnsOf(p).map((x) => x.id), ["todo", "doing", c, "waiting", "done"]); assert.ok(T.putIn(a, c, "ana").ok); assert.deepEqual([T.card(a)!.state, T.colOf(T.card(a)!)], ["doing", c]); T.move(a, "waiting", "ana"); assert.equal(T.colOf(T.card(a)!), "waiting");
  T.move(a, "doing", "ana"); assert.equal(T.colOf(T.card(a)!), "doing"); assert.equal(T.dropColumn(p, "todo", "pm").why, "state"); assert.ok(T.dropColumn(p, c, "pm").ok); assert.equal(T.edit(a, { time: "25:00" }, "ana").why, "tv_why_field"); assert.equal(T.edit(a, { time: "14:30" }, "ana").why, "tv_why_repeat"); assert.ok(T.edit(a, { due: "2027-01-09", time: "14:30" }, "ana").ok);
});

test("a template keeps the order in days and never who; a project is filled from it", () => {
  const { P, T, p } = world(); const q = P.addProject({ code: "P-3", name: "Next", portfolio: P.portfolios[0]!.id, pm: "pm", start: "2027-03-01" }, "pm").id!; P.addWbs(q, "1", "Work", "percent", "pm");
  const a = T.add({ project: p, title: "Sub", owner: "ana", due: "2027-01-08" }, "pm").id!; T.edit(a, { parent: T.add({ project: p, title: "Up" }, "pm").id! }, "pm"); const t = T.toTemplate(p, "Shop", "pm").id!; assert.equal(T.toTemplate(p, "shop", "pm").why, "prp_name_already_used_here"); assert.ok(!JSON.stringify(T.templates).includes("ana"));
  assert.equal(T.fill(q, T.templates.find((x) => x.id === t)!.tasks, "2027-03-01", "pm").value, 4); const l = T.cards.filter((c) => c.project === q);
  // Design ran 4 to 6 January (days 0 to 2), Build 7 to 13 (days 3 to 9); from 1 March that is 1 to 3 and 4 to 10 March.
  assert.deepEqual(l.map((c) => [c.title, c.start, c.due]), [["Design", "2027-03-01", "2027-03-03"], ["Build", "2027-03-04", "2027-03-10"], ["Sub", "2027-03-05", "2027-03-05"], ["Up", null, null]]); assert.deepEqual(l[1]!.waits, [l[0]!.id]); assert.equal(l[2]!.parent, l[3]!.id); assert.equal(l[0]!.owner, null);
});

test("removed and brought back; moved to another project; private; saved filters; open tasks by day", () => {
  const { P, T, p, q } = world(); P.addWbs(q, "1", "Work", "percent", "own"); const a = T.add({ project: p, title: "A" }, "pm").id!, b = T.add({ project: p, title: "B", parent: a }, "pm").id!; T.note(a, "Hi", [], false, "pm");
  assert.equal(T.moveTo(a, q, "pm").why, "role"); assert.equal(T.moveTo(a, q, "own").value, 2); assert.deepEqual([T.card(b)!.project, T.card(b)!.parent], [q, a]); T.remove(a, "own"); assert.equal(T.card(a), undefined); assert.equal(T.restore(a, "ana").why, "task"); assert.ok(T.restore(a, "own").ok); assert.equal(T.notes.length, 1);
  const m = T.add({ project: "", title: "Mine" }, "ana").id!; assert.equal(T.find({}, "own").some((c) => c.id === m), false); assert.equal(T.find({}, "ana").some((c) => c.id === m), true); assert.equal(T.edit(m, { owner: "ben" }, "ana").why, "role"); assert.equal(T.edit(m, { title: "X" }, "own").why, "role"); assert.ok(T.mine("ana")["no_date"]!.some((c) => c.id === m)); assert.ok(T.move(m, "done", "ana").ok);
  assert.ok(T.save("Late", { fw: "late" }, "ana").ok); assert.equal(T.save("late", {}, "ana").why, "prp_name_already_used_here"); assert.ok(T.save("Late", {}, "ben").ok); T.unsave(T.saved[0]!.id, "ben"); assert.equal(T.saved.length, 2);
  P.today = "2027-01-06"; const c = T.add({ project: p, title: "C" }, "pm").id!; T.move(c, "done", "pm"); assert.deepEqual(T.burn(p, 3), [{ day: "2027-01-04", open: 2 }, { day: "2027-01-05", open: 2 }, { day: "2027-01-06", open: 2 }]);
});
