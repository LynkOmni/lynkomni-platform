/** LynkSchool for children who sleep, eat or stay at the school: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolCare } from "../src/schoolcare.js";
import { LiveSchoolLife } from "../src/schoollife.js";

const make = () => {
  const c = { day: "2026-09-07", t: 1 }, s = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "ben", name: "Ben", role: "teacher" }, { id: "nia", name: "Nia", role: "nurse" }, { id: "bea", name: "Bea", role: "bursar" }], () => c.day, () => ++c.t);
  s.addTerm("ama", "Term 1", "2026-09-07", "2026-12-18"); const cls = s.addClass("omar", "Stars", "tia", []).id!, zoe = s.enrol("omar", { name: "Zoe", adult: false, cls }).id!, kai = s.enrol("omar", { name: "Kai", adult: false, cls }).id!; s.addGuardian("omar", zoe, "nadia", "h1", ""); s.addGuardian("omar", zoe, "marc", "h2", ""); s.addGuardian("omar", kai, "peter", "h3", "");
  const care = new LiveSchoolCare(s), L = new LiveSchoolLife(s, care); return { c, s, care, L, cls, zoe, kai };
};

test("a small child's day: meals, sleep added up, a wrong line replaced and never lost, and only for its own family", () => {
  const { s, L, zoe, kai } = make(), w = (kind: "meal" | "sleep" | "care" | "milestone", at: number, text: string, minutes?: number, old = "") => L.write("tia", { learner: zoe, kind, at, text, ...(minutes === undefined ? {} : { minutes }) }, old);
  assert.equal(L.write("ben", { learner: zoe, kind: "meal", at: 720, text: "Rice" }).why, "not_allowed"); assert.equal(w("sleep", 780, "", 0).why, "minutes"); assert.equal(w("meal", 720, " ").why, "text_missing"); assert.equal(w("meal", 1440, "Rice").why, "time");
  w("sleep", 780, "", 95); const m = w("meal", 720, "Ate half her rice").id!; w("sleep", 570, "", 25); assert.ok(w("meal", 720, "Ate all her rice", undefined, m).ok); assert.equal(w("meal", 720, "Again", undefined, m).why, "state"); w("milestone", 900, "First steps");
  const d = L.dayOf("nadia", zoe)!; assert.deepEqual(d.notes.map((x) => [x.at, x.kind]), [[570, "sleep"], [720, "meal"], [780, "sleep"], [900, "milestone"]]); assert.equal(d.sleep, 120, "95 + 25"); assert.equal(d.notes[1]!.text, "Ate all her rice"); assert.equal(L.notes.length, 5, "the first line stays in the record");
  assert.equal(L.dayOf("nadia", kai), null); assert.equal(L.dayOf("peter", zoe), null); s.limit("ama", zoe, "marc", "no_contact", "Court order 12"); assert.equal(L.dayOf("marc", zoe), null); assert.equal(L.milestones("nadia", zoe)!.length, 1);
});

test("brought and fetched: only by somebody who may, and who is still here is a list, never a bill", () => {
  const { s, L, zoe, kai } = make(); assert.equal(L.setHours("tia", zoe, 480, 960).why, "not_allowed"); L.setHours("omar", zoe, 480, 960); L.setHours("omar", kai, 480, 1020); assert.ok(L.bring("tia", zoe, 485, "nadia").ok); assert.equal(L.bring("tia", zoe, 486, "nadia").why, "already_in"); L.bring("tia", kai, 490, "peter");
  assert.deepEqual(L.stillHere(960), []); assert.deepEqual(L.stillHere(1035), [{ learner: zoe, late: 75 }, { learner: kai, late: 15 }], "17:15 is 75 minutes after 16:00 and 15 after 17:00");
  s.limit("ama", zoe, "marc", "no_contact", "Court order 12"); assert.equal(L.fetched("tia", zoe, 1040, "marc").why, "may_not_collect"); assert.equal(L.fetched("tia", zoe, 480, "nadia").why, "time"); assert.ok(L.fetched("tia", zoe, 1040, "nadia").ok); assert.equal(L.fetched("tia", zoe, 1041, "nadia").why, "not_in"); assert.equal(L.stillHere(1040).length, 1);
});

test("a guardian says a learner is away before the day, the register takes it once, and no mark is overwritten", () => {
  const { c, s, L, cls, zoe, kai } = make(); assert.equal(L.sayAway("peter", zoe, "2026-09-08", "2026-09-08", "Ill").why, "not_allowed"); assert.equal(L.sayAway("nadia", zoe, "2026-09-06", "2026-09-08", "Ill").why, "days"); assert.equal(L.sayAway("nadia", zoe, "2026-09-08", "2026-09-09", "").why, "reason_missing");
  assert.ok(L.sayAway("nadia", zoe, "2026-09-08", "2026-09-09", "At the dentist").ok); L.sayAway("peter", kai, "2026-09-08", "2026-09-08", "Ill"); c.day = "2026-09-08"; s.tick("tia", cls, c.day, kai, "present"); assert.deepEqual(L.awayOn(cls, c.day), [zoe, kai]); assert.equal(L.fillAway("ben", cls, c.day), 0); assert.equal(L.fillAway("tia", cls, c.day), 1, "Kai came after all"); assert.equal(L.fillAway("tia", cls, c.day), 0);
  assert.equal(s.session(cls, c.day)!.ticks[zoe]!.at(-1)!.mark, "excused"); assert.equal(s.session(cls, c.day)!.ticks[kai]!.at(-1)!.mark, "present"); assert.equal(L.whyAway("ben", zoe, c.day), null); assert.equal(L.whyAway("tia", zoe, c.day), "At the dentist"); assert.deepEqual(L.awayOn(cls, "2026-09-10"), []);
});

test("a boarding house: a bed for one, a pass signed by a guardian and allowed by a head, and a night that ends with everybody", () => {
  const { c, s, L, zoe, kai } = make(); assert.equal(L.addBeds("tia", "East", ["1"]).why, "not_allowed"); assert.ok(L.addBeds("omar", "East", ["1", "2", "3"]).ok); assert.equal(L.addBeds("omar", "East", ["3", "4"]).why, "bed_there"); L.give("omar", "East", "1", zoe); assert.equal(L.give("omar", "East", "1", kai).why, "bed_taken"); L.give("omar", "East", "2", kai); assert.deepEqual(L.sleepers("East"), [zoe, kai]);
  const p = L.askPass("omar", zoe, "2026-09-11", "2026-09-13", "marc").id!; assert.equal(L.askPass("omar", zoe, "2026-09-13", "2026-09-14", "marc").why, "pass_there"); assert.equal(L.askPass("omar", kai, "2026-09-11", "2026-09-13", "marc").why, "may_not_collect"); assert.equal(L.allow("ama", p).why, "not_signed"); assert.equal(L.sign("peter", p).why, "not_allowed"); assert.ok(L.sign("nadia", p).ok); assert.equal(L.allow("omar", p).why, "not_allowed"); assert.ok(L.allow("ama", p).ok); assert.equal(L.goOut("omar", p, "marc").why, "days");
  c.day = "2026-09-11"; assert.equal(L.goOut("omar", p, "nadia").why, "may_not_collect", "not the person on the pass"); assert.ok(L.goOut("omar", p, "marc").ok); assert.ok(L.startNight("omar", "East").ok); assert.deepEqual(L.notSeen("East"), [kai], "Zoe is out on her pass"); assert.equal(L.endNight("omar", "East").why, "not_allowed"); assert.equal(L.endNight("ama", "East").why, "night_missing"); L.seenIn("omar", "East", kai); assert.ok(L.endNight("omar", "East").ok); assert.equal(L.startNight("omar", "East").why, "state");
  c.day = "2026-09-14"; assert.deepEqual(L.overdue().map((x) => x.learner), [zoe]); L.startNight("omar", "East"); assert.deepEqual(L.notSeen("East"), [zoe, kai], "her pass ended yesterday"); L.comeBack("omar", p); assert.deepEqual(L.overdue(), []);
  const q = L.askPass("nadia", zoe, "2026-09-18", "2026-09-20", "marc").id!; L.allow("ama", q); s.limit("ama", zoe, "marc", "no_contact", "Court order 12"); c.day = "2026-09-18"; assert.equal(L.goOut("omar", q, "marc").why, "may_not_collect", "the court spoke after the pass was allowed"); assert.ok(L.endPass("ama", q, "Court order").ok); assert.equal(L.askPass("nadia", zoe, "2026-09-18", "2026-10-20", "nadia").why, "days");
});

test("money paid ahead: only the provider's answer adds to it, a day's limit holds, and the counter hears only yes or no", () => {
  const { c, L, zoe } = make(); assert.equal(L.payIn("peter", zoe, 5000).why, "not_allowed"); const a = L.payIn("nadia", zoe, 5000).id!; assert.equal(L.left(zoe), 0, "sent is not paid"); L.answer(a, true); L.answer(a, true); L.answer(a, false); assert.equal(L.left(zoe), 5000); const b = L.payIn("nadia", zoe, 900).id!; L.answer(b, false); assert.equal(L.left(zoe), 5000);
  assert.equal(L.spend("omar", zoe, 300, "Juice").why, "not_today", "no limit is set yet"); assert.equal(L.setLimit("omar", zoe, 1000).why, "not_allowed"); L.setLimit("nadia", zoe, 1000); assert.ok(L.spend("omar", zoe, 700, "Lunch box").ok); assert.deepEqual(L.spend("omar", zoe, 301, "Juice"), { ok: false, why: "not_today" }, "700 + 301 is more than 1,000; nothing about what is left"); const x = L.spend("omar", zoe, 300, "Juice").id!; assert.equal(L.left(zoe), 4000);
  assert.equal(L.undo("omar", x).why, "not_allowed"); assert.ok(L.undo("bea", x).ok); assert.equal(L.undo("bea", x).why, "state"); assert.equal(L.left(zoe), 4300); assert.equal(L.today(zoe), 700); c.day = "2026-09-08"; for (let i = 0; i < 4; i++) { c.day = `2026-09-0${8 + (i > 1 ? 1 : 0)}`; L.spend("omar", zoe, 500, "Lunch box"); } assert.equal(L.left(zoe), 2300, "two days of 1,000");
  const g = L.giveBack("bea", zoe).id!; assert.equal(L.left(zoe), 0, "on its way back"); assert.equal(L.spend("omar", zoe, 1, "Sweet").why, "not_today"); L.answer(g, false); assert.equal(L.left(zoe), 2300, "the provider said no, so it is still here"); assert.equal(L.wallet("peter", zoe), null); assert.equal(L.wallet("nadia", zoe)!.moves.length, 10, "2 in, 2 sales, 1 undone, 4 sales, 1 back");
});
