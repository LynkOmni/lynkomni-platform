import test from "node:test";
import assert from "node:assert/strict";
import { LiveArrivals, abAct, abBoardHtml, abNewForm, abProblem, abState, abStaffHtml, abTime, abVoice, abWall } from "../src/arriveboard.js";
import type { AbFact, AbLook } from "../src/arriveboard.js";

const M = 60_000, NOW = Date.UTC(2027, 0, 10, 10), L: AbLook = { t: (k, v = {}) => `${k}${Object.values(v).map((x) => ` ${x}`).join("")}`, locale: "en", clock: (ms) => new Date(ms).toISOString().slice(11, 16), icon: () => "" };
let n = 0; const id = (): string => `f${++n}`;
const board = (m = 10): LiveArrivals => { const b = new LiveArrivals(); b.plan({ id: "a", way: "in", line: "12", place: "Accra", bay: "3", planned: NOW + m * M }); return b; };
const f = (what: AbFact["what"], x: Partial<AbFact> = {}): AbFact => ({ id: id(), trip: "a", what, at: NOW, by: "motion", ...x });

test("the timetable alone shows the clock and says it is the timetable", () => { const r = board().row("a", NOW)!; assert.equal(r.state, "timetable"); assert.equal(abTime(r, NOW, L), "10:10"); });
test("a report makes minutes, and late is said with its minutes", () => {
  const b = board(); b.take(f("expected", { time: NOW + 11 * M }), NOW); let r = b.row("a", NOW)!; assert.deepEqual([r.state, abTime(r, NOW, L)], ["on_time", "11 min"]);
  b.take(f("expected", { at: NOW + 1000, time: NOW + 17 * M }), NOW); r = b.row("a", NOW + 1000)!; assert.deepEqual([r.state, r.late, abState(r, L)], ["late", 7, "ab_late 7 min"]);
});
test("an old report counts no more: the timetable shows again; a person's word stays", () => {
  const b = board(30); b.take(f("expected", { time: NOW + 40 * M }), NOW); assert.equal(b.row("a", NOW + 180_000)!.state, "late"); assert.equal(b.row("a", NOW + 181_000)!.state, "timetable");
  b.take(f("expected", { by: "staff", time: NOW + 45 * M }), NOW); assert.equal(b.row("a", NOW + 20 * M)!.late, 15);
});
test("nothing is made up: a time that passed without a word says so, then goes", () => { const b = board(0); assert.equal(b.row("a", NOW + 5 * M)!.state, "timetable"); assert.equal(b.row("a", NOW + 6 * M)!.state, "no_word"); assert.equal(b.row("a", NOW + 31 * M), null); });
test("facts twice or in the wrong order give the same board", () => {
  const all = [f("expected", { id: "1", at: NOW, time: NOW + 12 * M }), f("here", { id: "2", at: NOW + 2 * M }), f("not_here", { id: "3", at: NOW + 3 * M }), f("bay", { id: "4", at: NOW + 1 * M, bay: "5" }), f("here", { id: "5", at: NOW + 4 * M })], T = NOW + 5 * M;
  const a = board(), b = board(); for (const x of all) a.take(x, T); for (const x of [...all].reverse()) { b.take(x, T); assert.equal(b.take(x, T), false); } assert.deepEqual(a.row("a", T), b.row("a", T)); assert.deepEqual([a.row("a", T)!.state, a.row("a", T)!.bay, a.row("a", T)!.hereAt], ["here", "5", NOW + 4 * M]);
});
test("left goes after a minute and can be taken back; cancelled stays until ten minutes after its time", () => {
  const b = board(); b.take(f("here"), NOW); b.take(f("left", { at: NOW + M }), NOW + M); assert.equal(b.row("a", NOW + M)!.state, "left"); assert.equal(b.row("a", NOW + 2 * M + 1000), null); b.take(f("not_left", { at: NOW + 90_000 }), NOW + 2 * M); assert.equal(b.row("a", NOW + 3 * M)!.state, "here");
  const c = board(); c.take(f("cancelled", { by: "staff" }), NOW); assert.equal(c.row("a", NOW + 20 * M)!.state, "cancelled"); assert.equal(c.row("a", NOW + 21 * M), null);
});
test("what runs every day comes back tomorrow, without yesterday's words", () => {
  const b = new LiveArrivals((h, d) => Date.UTC(2027, 0, 10 + d, Number(h.slice(0, 2)), Number(h.slice(3)))); b.plan({ id: "a", way: "out", line: "7", place: "Oslo", bay: "", planned: 0, daily: "10:30" }); b.take(f("cancelled", { by: "staff" }), NOW);
  assert.equal(b.row("a", NOW)!.state, "cancelled"); const c = new LiveArrivals((h, d) => Date.UTC(2027, 0, 11 + d, Number(h.slice(0, 2)), Number(h.slice(3)))); c.plan({ id: "a", way: "out", line: "7", place: "Oslo", bay: "", planned: 0, daily: "10:30" }); c.take(f("cancelled", { by: "staff" }), NOW); assert.equal(c.row("a", NOW + 1440 * M)!.state, "timetable");
});
test("a wall time is the place's own, also on the day the clock changes", () => {
  assert.equal(abWall("08:30", 0, "Africa/Kigali", NOW), Date.UTC(2027, 0, 10, 6, 30)); assert.equal(abWall("08:30", 1, "America/New_York", Date.UTC(2027, 2, 13, 18)), Date.UTC(2027, 2, 14, 12, 30)); assert.equal(abWall("25:00", 0, "UTC", NOW), null);
});
test("a source that falls silent is said, and nothing is called from memory of a name", () => { const b = board(); assert.ok(b.fresh(NOW)); b.heard(NOW); assert.ok(b.fresh(NOW + 120_000)); assert.ok(!b.fresh(NOW + 121_000)); });
test("a phone number or an address never goes on the board", () => { assert.equal(abProblem({ line: "0788123456", place: "Accra", bay: "" }), "line"); assert.equal(abProblem({ line: "1", place: "ama@shop.com", bay: "" }), "place"); assert.equal(abProblem({ line: "1", place: "Accra", bay: "1234567" }), "bay"); });
test("staff add a time, make it five minutes later, and undo", () => {
  const b = new LiveArrivals(), form = abNewForm(), at = (h: string): number | null => (h === "10:20" ? NOW + 20 * M : null); Object.assign(form, { line: "9", place: "Lima" }); abAct("ab:add", b, NOW, id, form, at); assert.equal(form.bad, "time"); form.time = "10:20"; abAct("ab:add", b, NOW, id, form, at);
  const r = b.rows(NOW)[0]!; assert.equal(form.line, ""); abAct(`ab:later:${r.id}`, b, NOW, id); assert.equal(b.rows(NOW)[0]!.late, 5); abAct(`ab:here:${r.id}`, b, NOW, id); assert.match(abStaffHtml(b, NOW, L), /ab:not_here/); abAct(`ab:not_here:${r.id}`, b, NOW + 1, id); assert.equal(b.rows(NOW + 1)[0]!.state, "late");
});
test("the board escapes what was typed, pages its rows and says the gate aloud", () => {
  const b = new LiveArrivals(); for (let i = 0; i < 7; i++) b.plan({ id: `t${i}`, way: "in", line: `${i}`, place: "<b>", bay: "2", planned: NOW + i * M }); const v = b.view(NOW, "in", "upright"); assert.deepEqual([v.rows.length, v.pages], [4, 2]);
  const h = abBoardHtml(v, "in", { ...L, place: "Stop", now: NOW, flash: false, digits: String, footer: "" }); assert.ok(!h.includes("<b>")); assert.equal(abVoice(v.rows[0]!, L.t), `ab_say ${v.rows[0]!.line} <b> 2`);
});
test("how a port runs: only from five arrivals, on time and the time at the berth", () => {
  const b = new LiveArrivals(), late = [0, 1, 1, 5, -3, 30], stay = [40, 50, 60, 30, 20, null]; late.forEach((x, i) => {
    const t = `s${i}`, plan = NOW - (10 - i) * 60 * M; b.plan({ id: t, way: "in", line: `F${i}`, place: "Kribi", bay: "1", planned: plan }); if (i === 4) assert.equal(b.runs(NOW), null, "four arrivals show nothing"); if (i === 4) assert.match(abStaffHtml(b, NOW, L), /ab_runs_few 5/);
    b.take(f("here", { trip: t, at: plan + x * M }), NOW); const s = stay[i]; if (s != null) b.take(f("left", { trip: t, at: plan + (x + s) * M }), NOW);
  });
  assert.deepEqual(b.runs(NOW), { n: 6, onTimeBp: 6667, stay: 40 });                       // four of six less than 2 minutes late; (40 + 50 + 60 + 30 + 20) / 5
  const h = abStaffHtml(b, NOW, L); assert.match(h, /67%/); assert.match(h, /40 min/); assert.ok(!/F\d/.test(h.slice(h.indexOf("ab-runs"))));
});
test("a line that runs every day counts each day by itself", () => {
  const DAY = 1440 * M, b = new LiveArrivals((h, d) => (h === "09:00" ? NOW - 60 * M + d * DAY : null)); b.plan({ id: "d", way: "in", line: "7", place: "Lomé", bay: "", planned: 0, daily: "09:00" });
  for (let d = 0; d < 5; d++) { const p = NOW - 60 * M - d * DAY; b.take(f("here", { trip: "d", at: p + (d ? 0 : 9) * M }), NOW); b.take(f("left", { trip: "d", at: p + 10 * M }), NOW); } assert.deepEqual(b.runs(NOW), { n: 5, onTimeBp: 8000, stay: 8 });      // stays 1, 10, 10, 10, 10 = 41 / 5
});
