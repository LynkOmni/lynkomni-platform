/** WARNING's working cases (ts/src/standinglive.ts), with sample staff and people. Every expected day and hour is worked out beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveStanding } from "../src/standinglive.js";
import type { LsFound } from "../src/standinglive.js";

const H = 60, D = 1440, T0 = Date.UTC(2027, 0, 4, 9) / 60_000;                                   // Monday 4 January 2027, 09:00 UTC
const make = () => new LiveStanding([{ id: "ines", lead: true }, { id: "omar", lead: false }, { id: "li", lead: false }, { id: "sam", lead: false }, { id: "kim", lead: true }]);
const price = (at = T0, more: Partial<LsFound> = {}): LsFound => ({ account: "kofi", violation: "false_price", service: "storefront", label: "Blue Kettle", ref: "LOLST-1", at, joined: T0 - 200 * D, ...more });
const mine = (s: LiveStanding, at: number, k = 0) => s.mine("kofi", at)[k]!;

test("one mistake on 200 items is one warning, with every item in it", () => {
  const s = make(); for (let k = 0; k < 200; k++) s.found(price(T0 + k, { ref: `LOLST-${k}`, group: "import-7" })); assert.equal(s.cases.length, 1); s.give("omar", "st1", "warning", "The price at checkout was higher", T0 + D);
  assert.equal(mine(s, T0 + D).items, 200); assert.equal(s.marks("kofi").length, 1); s.found(price(T0 + 2 * D, { ref: "LOLST-900", group: "import-7" })); assert.equal(s.cases.length, 1); assert.equal(s.cases[0]!.refs.length, 201);
});
test("put right one minute before the end: the next time starts at the first step again", () => {
  const s = make(); s.found(price()); s.give("omar", "st1", "warning", "Two prices", T0); assert.equal(mine(s, T0).fixBy, T0 + 7 * D); assert.equal(mine(s, T0).next, "final_warning");
  assert.ok(s.putRight("kofi", "st1", T0 + 7 * D - 1).ok); assert.equal(s.standing("kofi", T0 + 7 * D), "good"); s.found(price(T0 + 20 * D, { ref: "LOLST-2" })); assert.equal(s.find("st2")!.proposal.step, "warning");
  const late = make(); late.found(price()); late.give("omar", "st1", "warning", "Two prices", T0); late.putRight("kofi", "st1", T0 + 7 * D + 1); late.found(price(T0 + 20 * D, { ref: "LOLST-2" })); assert.equal(late.find("st2")!.proposal.step, "final_warning");
});
test("more time once, without a reason; an item left wrong is hidden until it is right", () => {
  const s = make(); s.found(price()); s.give("omar", "st1", "warning", "Two prices", T0); assert.ok(s.moreTime("kofi", "st1", T0 + D).ok); assert.equal(mine(s, T0 + D).fixBy, T0 + 14 * D); assert.equal(s.moreTime("kofi", "st1", T0 + 2 * D).why, "once");
  assert.deepEqual(s.stopped("kofi", "storefront", T0 + 14 * D), []); assert.deepEqual(s.stopped("kofi", "storefront", T0 + 14 * D + 1), ["hide"]); s.putRight("kofi", "st1", T0 + 15 * D); assert.deepEqual(s.stopped("kofi", "storefront", T0 + 15 * D), []);
});
test("a warning is gone after 90 days, and one step has one person's name behind it, never shown", () => {
  const s = make(); s.found(price()); s.give("omar", "st1", "warning", "Two prices", T0); assert.equal(s.standing("kofi", T0 + 90 * D - 1), "attention"); assert.equal(s.standing("kofi", T0 + 90 * D), "good"); assert.ok(!JSON.stringify(s.mine("kofi", T0)).includes("omar"));
});
test("a higher step only by a lead with a reason, and never past the highest for the violation", () => {
  const s = make(); s.found(price()); assert.equal(s.give("omar", "st1", "limit", "x", T0).why, "lead"); assert.equal(s.give("ines", "st1", "limit", "x", T0).why, "reason"); assert.equal(s.give("ines", "st1", "closed", "x", T0, "bad").why, "highest"); assert.equal(s.give("omar", "st1", "warning", " ", T0).why, "facts"); assert.ok(s.give("omar", "st1", "reminder", "Look at this price", T0).ok); assert.equal(s.standing("kofi", T0), "good");
});
test("a limit stops only new items and orders in that service, and ends by itself after 7 days", () => {
  const s = make(); s.found(price(T0, { violation: "fake_goods" })); s.give("omar", "st1", "limit", "The maker confirmed a copy", T0); assert.deepEqual(s.stopped("kofi", "storefront", T0 + 7 * D - 1), ["hide", "limit_orders"]); assert.deepEqual(s.stopped("kofi", "lynkchat", T0), []);
  assert.equal(s.standing("kofi", T0), "limited"); assert.equal(mine(s, T0).ends, T0 + 7 * D); s.putRight("kofi", "st1", T0 + D); assert.deepEqual(s.stopped("kofi", "storefront", T0 + 7 * D), []);
});
test("a limit ends the day a person checked what was put right", () => {
  const s = make(); s.found(price(T0, { violation: "fake_goods" })); s.give("omar", "st1", "limit", "A copy", T0); s.putRight("kofi", "st1", T0 + D); assert.equal(s.standing("kofi", T0 + 2 * D), "limited"); s.checked("li", "st1", true, T0 + 2 * D); assert.equal(s.standing("kofi", T0 + 2 * D), "attention"); assert.deepEqual(s.stopped("kofi", "storefront", T0 + 2 * D), []);
});
test("an appeal at 03:00 is due by 03:00 the next day; missed, the limit is lifted until the answer", () => {
  const s = make(), night = T0 + 18 * H; s.found(price(T0, { violation: "fake_goods" })); s.give("omar", "st1", "limit", "A copy", T0); s.appeal("kofi", "st1", "I have the maker's invoice", night, ["LOFIL-1"]); assert.equal(new Date(night * 60_000).toISOString(), "2027-01-05T03:00:00.000Z"); assert.equal(mine(s, night).answerBy, night + 24 * H);
  assert.equal(s.standing("kofi", night + 24 * H), "limited"); assert.equal(s.standing("kofi", night + 24 * H + 1), "good"); assert.equal(mine(s, night + 24 * H + 1).lifted, true); assert.deepEqual(s.stopped("kofi", "storefront", night + 24 * H + 1), []);
  s.answer("li", "st1", false, "The invoice is for another item", night + 30 * H); assert.equal(s.standing("kofi", night + 30 * H), "limited");
});
test("severe danger is paused at once in every service, is late after an hour, and is never lifted for lateness", () => {
  const s = make(); s.found(price(T0, { violation: "fraud", ref: "acct" })); for (const v of ["storefront", "lynkchat", "lynkads" as "lynkchat"] as const) assert.ok(s.stopped("kofi", v, T0).includes("pause_account")); assert.equal(s.late(T0 + H).length, 0); assert.equal(s.late(T0 + H + 1).length, 1);
  s.give("omar", "st1", "suspended", "Forty false payments", T0 + 2 * H); assert.equal(s.late(T0 + 3 * H).length, 0); s.appeal("kofi", "st1", "Not me", T0 + 3 * H); assert.equal(s.standing("kofi", T0 + 40 * H), "suspended"); assert.equal(s.standing("kofi", T0 + 2 * H + 7 * D), "attention");
});
test("a pause nobody decided about ends after 7 days", () => { const s = make(); s.found(price(T0, { violation: "fraud", ref: "acct" })); assert.equal(s.standing("kofi", T0 + 7 * D - 1), "suspended"); assert.equal(s.standing("kofi", T0 + 7 * D), "good"); assert.deepEqual(s.stopped("kofi", "storefront", T0 + 7 * D), []); });
test("what a thief did, and a cry for help, are held against nobody", () => {
  const s = make(); s.found(price(T0, { violation: "fraud", ref: "a", because: "account_taken_over" })); assert.equal(s.standing("kofi", T0), "good"); assert.equal(s.give("ines", "st1", "suspended", "x", T0, "x").why, "account_taken_over"); assert.ok(s.give("ines", "st1", null, "", T0).ok);
  s.found({ ...price(), violation: "threat_to_life", service: "lynkchat", ref: "m", because: "cry_for_help" }); assert.equal(s.give("ines", "st2", "warning", "x", T0, "x").why, "cry_for_help"); assert.deepEqual(s.marks("kofi"), []);
});
const closed = (s: LiveStanding, violation: "fake_goods" | "fraud" = "fake_goods"): void => { for (let k = 1; k <= 4; k++) { s.found(price(T0 + k * D, { violation: "fake_goods", ref: `LOLST-${k}` })); s.give("omar", `st${k}`, s.find(`st${k}`)!.proposal.step, "A copy", T0 + k * D); } s.found(price(T0 + 9 * D, { violation, ref: "LOLST-9" })); s.give("omar", "st5", "closed", "The fifth", T0 + 9 * D); };
test("fake goods five times: limits of 7, 30 and 90 days, a suspension, then closing by two people", () => {
  const s = make(); closed(s); assert.deepEqual(s.marks("kofi").map((m) => [m.step, m.days]), [["limit", 7], ["limit", 30], ["limit", 90], ["suspended", 7]]); assert.equal(s.second("omar", "st5", true, T0 + 9 * D).why, "same_person"); assert.ok(s.second("li", "st5", true, T0 + 9 * D).ok); assert.equal(s.standing("kofi", T0 + 300 * D), "suspended");
});
test("two appeals, each to somebody new, the second within 15 days; then no third", () => {
  const s = make(), t = T0 + 9 * D; closed(s); s.second("li", "st5", true, t); assert.equal(s.appeal("kofi", "st5", "Please", t + 184 * D).why, "late"); s.appeal("kofi", "st5", "They are real", t + D); for (const w of ["omar", "li"]) assert.equal(s.answer(w, "st5", true, "x", t + D).why, "same_person"); s.answer("sam", "st5", false, "The maker said no", t + 2 * D);
  assert.equal(s.mine("kofi", t + 2 * D)[0]!.appeal, "again"); assert.equal(s.appeal("kofi", "st5", "Again", t + 17 * D + 1).why, "late"); assert.ok(s.appeal("kofi", "st5", "New paper", t + 17 * D).ok); assert.equal(s.answer("sam", "st5", true, "x", t + 18 * D).why, "same_person"); assert.deepEqual(s.appeals("kim").map((c) => c.id), ["st5"]); assert.deepEqual(s.appeals("sam"), []);
  s.answer("kim", "st5", false, "Still a copy", t + 18 * D); assert.equal(s.appeal("kofi", "st5", "Third", t + 19 * D).why, "twice"); assert.equal(s.mine("kofi", t + 19 * D)[0]!.appeal, "no");
});
test("a right appeal takes back the step and lowers what only rose because of it", () => {
  const s = make(); for (const k of [1, 2, 3]) { s.found(price(T0 + k * D, { ref: `LOLST-${k}` })); s.give("omar", `st${k}`, s.find(`st${k}`)!.proposal.step, "Two prices", T0 + k * D); } assert.deepEqual(s.marks("kofi").map((m) => m.step), ["warning", "final_warning", "limit"]); s.appeal("kofi", "st1", "The price was right", T0 + 4 * D);
  assert.deepEqual(s.answer("li", "st1", true, "It was right", T0 + 5 * D).again, ["st2", "st3"]); assert.deepEqual(s.marks("kofi").map((m) => [m.step, m.state]), [["warning", "overturned"], ["warning", "on"], ["final_warning", "on"]]); assert.equal(s.standing("kofi", T0 + 5 * D), "attention");
});
test("a rule read wrongly for 900 people: one right appeal names the other 899", () => {
  const s = make(); for (let k = 0; k < 900; k++) { s.found(price(T0, { account: `p${k}`, ref: `L${k}`, group: "rule-12" })); s.give("omar", `st${k + 1}`, "warning", "Rule 12", T0); } s.appeal("p0", "st1", "It is allowed", T0 + D); s.answer("li", "st1", true, "It is allowed", T0 + D); const others = s.sameWrong("st1"); assert.equal(others.length, 899);
  assert.equal(s.takeBack("omar", others[0]!, "Rule 12", T0 + D).why, "lead"); for (const id of others) s.takeBack("ines", id, "Rule 12", T0 + D); for (let k = 0; k < 900; k++) assert.equal(s.standing(`p${k}`, T0 + D), "good");
});
test("a lesson takes a first warning away, once in a year for each violation", () => {
  const s = make(); s.found(price()); s.give("omar", "st1", "warning", "Two prices", T0); assert.equal(s.lesson("kofi", "st1", false, T0 + D).why, "not_passed"); assert.ok(s.lesson("kofi", "st1", true, T0 + D).ok); assert.equal(s.standing("kofi", T0 + D), "good"); s.found(price(T0 + 30 * D, { ref: "LOLST-2" })); assert.equal(s.find("st2")!.proposal.step, "warning"); s.give("omar", "st2", "warning", "Two prices", T0 + 30 * D); assert.equal(s.lesson("kofi", "st2", true, T0 + 31 * D).why, "not_now");
});
test("a new start one year after closing, by two people who did not close it, and never after severe danger", () => {
  const s = make(), t = T0 + 9 * D; closed(s); s.second("li", "st5", true, t); assert.equal(s.startFrom("kofi"), t + 365 * D); assert.equal(s.askStart("kofi", t + 365 * D - 1).why, "early"); assert.ok(s.askStart("kofi", t + 365 * D).ok); assert.equal(s.answerStart("omar", "kofi", true, t + 366 * D).why, "same_person"); s.answerStart("sam", "kofi", true, t + 366 * D); assert.equal(s.standing("kofi", t + 366 * D), "suspended"); s.answerStart("kim", "kofi", true, t + 366 * D); assert.equal(s.standing("kofi", t + 366 * D), "good");
  const no = make(); closed(no); no.second("li", "st5", true, t); no.askStart("kofi", t + 400 * D); no.answerStart("sam", "kofi", false, t + 401 * D); assert.equal(no.startFrom("kofi"), t + 766 * D); const bad = make(); closed(bad, "fraud"); bad.second("li", "st5", true, t); assert.equal(bad.startFrom("kofi"), null); assert.equal(bad.askStart("kofi", t + 900 * D).why, "never");
});
test("the desk: severe first, then the oldest, with earlier decisions about the same thing beside it", () => {
  const s = make(); s.found(price(T0)); s.found(price(T0 + 1, { account: "ama" })); s.found(price(T0 + 2, { account: "lee", violation: "fraud" })); assert.deepEqual(s.queue().map((c) => c.account), ["lee", "kofi", "ama"]); s.give("omar", "st1", "warning", "Two prices", T0 + 3); assert.deepEqual(s.like("st2").map((c) => c.id), ["st1"]);
});
