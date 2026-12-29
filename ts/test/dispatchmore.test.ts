/** Jobs by hand, the plan beside what happened, and notes on a job. Every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveDispatch } from "../src/dispatchlive.js";
import type { DsPlan } from "../src/dispatchlive.js";
import { dmoContact, LiveDispatchDay } from "../src/dispatchmore.js";

const T = Date.UTC(2026, 10, 2) / 1000, H = 3600;
const make = (off = 0) => { const c = { t: T + 8 * H }, D = new LiveDispatch([{ id: "mia", role: "manager" }, { id: "dan", role: "driver" }, { id: "eve", role: "driver" }], () => c.t), X = new LiveDispatchDay(D, () => off); const go = (job: string, state: "on_the_way" | "arrived" | "done", t: number, who = "dan"): void => { c.t = Math.max(c.t, t); const r = D.mark({ job, driver: who, state, t, proof: { kind: "code", ok: true } }); assert.ok(r.ok, r.why); }; const take = (job: string, who = "dan"): void => { D.offer(job, who, "mia"); D.answer(job, who, true); }; return { c, D, X, go, take }; };
const plan = (stops: [string, number][]): DsPlan => ({ stops: stops.map(([job, arrive]) => ({ job, arrive, start: arrive, leave: arrive + 300, late_s: 0, metres: 1000 })), metres: 0, late_s: 0, ends: 0, left_out: [], tolls: [], estimate: true });

test("a job by hand: a place by name or by two figures, a time window in the business's own day", () => {
  const { X, D } = make(H), find = (n: string): [number, number] | null => (n === "Harbour" ? [4_050_000, 9_700_000] : null), r = { ref: "Order 7", place: "Harbour", from: "09:00", to: "10:30", load: "3" };
  // One hour ahead of UTC: the day starts at 23:00 UTC the day before, so 09:00 there is 08:00 UTC.
  assert.deepEqual(X.read(r, find), { ref: "Order 7", place: [4_050_000, 9_700_000], from: T + 8 * H, to: T + 9.5 * H, load: 3 }); assert.deepEqual((X.read({ ...r, place: "-1.28638, 36.8", from: "", to: "", load: "" }, find) as unknown as { place: number[] }).place, [-1_286_380, 36_800_000]);
  const why = (x: Partial<typeof r>): string => (X.read({ ...r, ...x }, find) as { why: string }).why; assert.deepEqual([why({ ref: " " }), why({ ref: "Call 0788 123 456" }), why({ place: "Nowhere" }), why({ place: "95, 10" }), why({ from: "9h" }), why({ to: "08:00" }), why({ load: "2.5" })], ["ref_missing", "contact", "place", "place", "time", "window", "not_whole"]);
  assert.equal(X.put("dan", X.read(r, find) as never).why, "not_allowed"); assert.ok(X.put("mia", X.read(r, find) as never).ok); assert.equal(X.put("mia", X.read(r, find) as never).why, "already_there"); assert.equal(D.jobs[0]!.state, "waiting");
});
test("pasted rows go in together or not at all", () => {
  const { X, D } = make(), find = (n: string): [number, number] | null => (n === "Harbour" ? [1, 2] : null), bad = X.paste("mia", "A1; Harbour; 09:00; 10:00; 2\nA2; Moon; ; ; \nA1; Harbour; ; ; ", find); assert.deepEqual(bad, { ok: false, put: [], bad: [{ row: 2, why: "place" }, { row: 3, why: "already_there" }] }); assert.equal(D.jobs.length, 0);
  assert.equal(X.paste("mia", "A1\tHarbour\t09:00\t10:00\t2\n\nA2\t1.5, 2.5", find).put.length, 2); assert.equal(X.paste("dan", "A3; Harbour", find).bad[0]!.why, "not_allowed"); assert.equal(X.paste("mia", " ", find).ok, false);
});
test("the plan beside what happened: later, earlier, in another order, not planned and not known", () => {
  const { X, D, go, take } = make(), id = ["a", "b", "c", "d"].map((r) => D.add({ ref: r, place: [0, 0], proof: "code", by: "mia" }).id!) as [string, string, string, string], [a, b, c, d] = id; id.forEach((x) => take(x));
  const p = plan([[a, T + 9 * H], [b, T + 10 * H], [c, T + 11 * H]]); assert.equal(X.agree("dan", "dan", p).why, "not_allowed"); assert.ok(X.agree("mia", "dan", p).ok); assert.ok(X.agree("mia", "dan", p).ok, "again, before the first stop"); assert.equal(X.kept.length, 1);
  go(b, "on_the_way", T + 8.5 * H); go(b, "arrived", T + 9 * H); go(d, "on_the_way", T + 9.1 * H); go(d, "arrived", T + 9.5 * H); go(a, "on_the_way", T + 9.6 * H); go(a, "arrived", T + 9 * H + 45 * 60);
  // a: 45 minutes late. b: 60 minutes early, reached first. c: no mark. d: not in the plan, second. Within 15 minutes or earlier: only b, of two known.
  const r = X.beside("mia", "dan")!; assert.deepEqual(r.rows.map((x) => [x.job, x.order, x.really, x.differs_s]), [[a, 1, 3, 2700], [b, 2, 1, -3600], [c, 3, null, null], [d, null, 2, null]]); assert.deepEqual([r.on_time, r.known], [1, 2]);
  assert.equal(X.agree("mia", "dan", p).why, "started"); assert.ok(X.beside("dan", "dan")); assert.equal(X.beside("eve", "dan"), null); assert.equal(X.beside("mia", "eve"), null);
});
test("notes on a job: only its driver and the office, ready words while driving, no contact, and gone after 30 days", () => {
  const { X, D, c, go, take } = make(), a = D.add({ ref: "a", place: [0, 0], proof: "code", by: "mia" }).id!; assert.equal(X.say("dan", a, { quick: "late" }).why, "not_allowed", "not the driver's yet"); take(a); assert.ok(X.say("mia", a, { text: "Use the back gate." }).ok); assert.ok(X.say("dan", a, { text: "Which floor?" }).ok);
  go(a, "on_the_way", T + 8 * H); assert.equal(X.say("dan", a, { text: "Stuck" }).why, "driving"); assert.ok(X.say("dan", a, { quick: "road_closed" }).ok); assert.equal(X.say("mia", a, { text: "Call +237 6 77 12 34 56" }).why, "contact"); assert.equal(X.say("mia", a, { text: "ask x@y.com" }).why, "contact"); assert.equal(X.say("mia", a, { text: "x".repeat(201) }).why, "too_long"); assert.equal(X.say("mia", a, {}).why, "text_missing"); assert.equal(dmoContact("Floor 12, door 3405"), false);
  assert.deepEqual(X.read_notes("dan", a).map((n) => n.quick ?? n.text), ["Use the back gate.", "Which floor?", "road_closed"]); assert.equal(X.read_notes("eve", a).length, 0);
  go(a, "arrived", T + 9 * H); go(a, "done", T + 9 * H + 60); c.t = T + 9 * H + 60 + 30 * 86_400; assert.equal(X.tidy(), 0); c.t += 1; assert.equal(X.tidy(), 3); assert.equal(X.notes.length, 0);
});
