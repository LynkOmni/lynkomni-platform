import test from "node:test";
import assert from "node:assert/strict";
import { ssBoardHtml, ScreenShow, ssAct, ssBandHtml, ssManageHtml, ssNewForm, ssProblems, ssToday } from "../src/screenshow.js";
import type { SsDraft } from "../src/screenshow.js";

const T = Date.UTC(2027, 0, 10, 12), D = "2027-01-10", OWNER = { id: "grace", role: "owner" }, STAFF = { id: "musa", role: "cashier" };
const d = (o: Partial<SsDraft> = {}): SsDraft => ({ kind: "news", title: "New hours", text: "", from: D, until: "", ...o });
const L = { t: (k: string, v: Record<string, string | number> = {}): string => `${k}${v["date"] ?? ""}${v["n"] ?? ""}`, day: (x: string): string => x, icon: (): string => "" };

test("every problem is named at once, and an offer always has a last day", () => {
  assert.deepEqual(ssProblems(d()), []); assert.deepEqual(ssProblems(d({ kind: "offer" })), ["end"]); assert.deepEqual(ssProblems(d({ kind: "offer", until: D })), [], "one day is enough");
  assert.deepEqual(ssProblems(d({ title: " ", text: "x".repeat(141), until: "2027-01-09" })), ["title", "text", "dates"]); assert.deepEqual(ssProblems(d({ title: "x".repeat(60), text: "😀".repeat(140) })), [], "a picture sign is one character");
  assert.deepEqual(ssProblems(d({ until: "2027-02-30" })), ["dates"], "no such day"); assert.deepEqual(ssProblems(d({ until: "2028-01-11" })), [], "366 days"); assert.deepEqual(ssProblems(d({ until: "2028-01-12" })), ["dates"]);
});
test("what staff write waits for the owner or a manager; the owner's own is on at once", () => {
  const s = new ScreenShow(), a = s.add(d(), STAFF, T, D) as { id: string }, b = s.add(d({ title: "Hi" }), OWNER, T, D) as { id: string };
  assert.deepEqual(s.items.map((x) => s.state(x, D)), ["waiting", "on"]); assert.equal(s.current(T, D, null)?.id, b.id); assert.throws(() => s.approve(a.id, STAFF, T)); assert.throws(() => s.turn(b.id, false, STAFF, T)); assert.throws(() => s.remove(b.id, STAFF, T));
  s.approve(a.id, { id: "eric", role: "manager" }, T); s.approve(a.id, OWNER, T); assert.equal(s.items[0]!.approvedBy, "eric", "said once"); s.turn(b.id, false, OWNER, T); assert.equal(s.current(T, D, null)?.id, a.id); s.remove(a.id, OWNER, T); assert.equal(s.current(T, D, null), null);
  assert.deepEqual(s.log.map((x) => `${x.who} ${x.what}`), ["grace removed", "grace off", "eric approved", "grace added", "musa added"]); const c = s.add(d(), STAFF, T, D) as { id: string }; s.remove(c.id, STAFF, T);
});
test("a call always comes first, and each message has the same time", () => {
  const s = new ScreenShow(); for (const t of ["a", "b", "c"]) s.add(d({ title: t }), OWNER, T, D);
  assert.equal(s.current(T, D, T - 24_999), null); assert.ok(s.current(T, D, T - 25_000)); const n: Record<string, number> = {}; for (let i = 0; i < 360; i++) { const x = s.current(T + i * 1000, D, null)!.title; n[x] = (n[x] ?? 0) + 1; } assert.deepEqual(n, { a: 120, b: 120, c: 120 });   // 6 minutes, 3 messages, 12 seconds a turn
});
test("a message starts and ends by the day at the place", () => {
  const s = new ScreenShow(); s.add(d({ kind: "offer", from: "2027-01-11", until: "2027-01-12" }), OWNER, T, D); assert.deepEqual([D, "2027-01-11", "2027-01-12", "2027-01-13"].map((x) => s.state(s.items[0]!, x)), ["soon", "on", "on", "ended"]);
  assert.equal(ssToday(Date.UTC(2027, 0, 10, 22, 30), "Africa/Kigali"), "2027-01-11"); assert.equal(ssToday(Date.UTC(2027, 0, 10, 22, 30), "America/Lima"), "2027-01-10");
});
test("twenty messages at most, and the ended ones do not count", () => {
  const s = new ScreenShow(); for (let i = 0; i < 20; i++) s.add(d({ until: i ? "" : D }), OWNER, T, D); assert.deepEqual(s.add(d(), OWNER, T, D), { why: ["full"] }); assert.ok("id" in s.add(d({ from: "2027-01-11" }), OWNER, T, "2027-01-11"));
});
test("the list and the form: nothing typed runs, staff see no switches", () => {
  const s = new ScreenShow(), f = ssNewForm(D); assert.ok(ssAct("ss:new", s, f, OWNER, T, D)); f.title = "<img src=x>"; f.kind = "offer"; ssAct("ss:save", s, f, OWNER, T, D); assert.deepEqual(f.why, ["end"]); assert.match(ssManageHtml(s, f, "owner", D, L), /ss_e_end/); f.until = D; ssAct("ss:save", s, f, OWNER, T, D); assert.equal(f.open, false);
  const h = ssManageHtml(s, f, "owner", D, L) + ssBandHtml(s.current(T, D, null), L); assert.doesNotMatch(h, /<img/); assert.match(h, /ss_until2027-01-10/); assert.doesNotMatch(ssManageHtml(s, f, "cashier", D, L), /ss:off|ss:del/); assert.equal(ssBandHtml(null, L), ""); assert.equal(ssAct("qu:x", s, f, OWNER, T, D), false);
});
test("the notice board puts the soonest first, news last, four at a time; an event is on its day and a job must end", () => {
  const s = new ScreenShow(), who = { id: "o", role: "owner" }, d = "2027-01-10", add = (kind: "news" | "event" | "job", title: string, until: string): unknown => s.add({ kind, title, text: "", from: d, until }, who, 0, d);
  assert.deepEqual(add("job", "Cook", ""), { why: ["end"] }); add("news", "N", ""); add("job", "Cook", "2027-01-20"); add("event", "Open day", "2027-01-12"); add("news", "Later", "2027-02-01"); add("job", "Rider", "2027-01-15");
  const v = s.board(0, d); assert.deepEqual([v.cards.map((x) => x.title), v.pages], [["Open day", "Rider", "Cook", "Later"], 2]); assert.deepEqual(s.board(15_000, d).cards.map((x) => x.title), ["N"]); assert.equal(s.board(0, "2027-01-13").cards[0]!.title, "Rider");
  const h = ssBoardHtml(v, { t: (k, x = {}) => `${k} ${x["date"] ?? ""}`, day: (x) => x, icon: () => "", place: "P", clock: "", jobs: "QR", digits: String, footer: "" }); assert.match(h, /ss_on_day 2027-01-12/); assert.match(h, /QR/); assert.match(h, /1 \/ 2/);
});
