/** The public scorecard (build section 6): counted from the engines, due promises only, missed months stay. Every figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { scCount, scMonthOf, scMonthSpan, scReview, scWorking, scorecard } from "../src/scorelive.js";
import type { ScPromise } from "../src/scorelive.js";
import { scSafety, scSupport, scWrong } from "../src/scorefeeds.js";
import { LiveStatus } from "../src/statuslive.js";
import type { LiveSafety } from "../src/safetylive.js";
import { LiveSupport } from "../src/supportlive.js";
import type { LiveWrongs } from "../src/wronglive.js";
import { statusAct, statusPageHtml } from "../src/statusview.js";
import type { StuLook, StuState } from "../src/statusview.js";
const M = (iso: string): number => Date.parse(iso) / 60_000, p = (id: string, due: string, kept: boolean | null): ScPromise => ({ id, due: M(due), kept });

test("a month begins and ends in UTC, over a new year and a leap day", () => {
  assert.equal(scMonthOf(M("2026-12-31T23:59:00Z")), "2026-12"); assert.equal(scMonthOf(M("2027-01-01T00:00:00Z")), "2027-01");
  const f = scMonthSpan("2028-02"); assert.equal(f.to - f.from, 29 * 1440);
});
test("only promises whose time has passed count; no answer is a miss; fewer than five show no figure", () => {
  const at = M("2026-12-20T12:00:00Z"), list = [p("a", "2026-12-01T10:00:00Z", true), p("b", "2026-12-02T10:00:00Z", true), p("c", "2026-12-03T10:00:00Z", false), p("d", "2026-12-04T10:00:00Z", null), p("e", "2026-12-30T10:00:00Z", true), p("f", "2026-11-30T23:59:00Z", false)];
  assert.deepEqual(scCount(list, "2026-12", at), { state: "few", kept: 0, due: 0, shareBp: 0 }, "four have passed: the early good answer due on the 30th waits");
  assert.deepEqual(scCount(list, "2026-12", M("2026-12-31T00:00:00Z")), { state: "counted", kept: 3, due: 5, shareBp: 6000 });   // a, b, e of a to e
  assert.equal(scCount(list, "2026-10", at).state, "none");
  const seven = Array.from({ length: 7 }, (_, i) => p(`${i}`, "2026-12-05T00:00:00Z", i < 6)); assert.equal(scCount(seven, "2026-12", at).shareBp, 8571, "6/7 is 85.714%, rounded down, never up");
});
test("the running share counts a partly down hour as half, across every service", () => {
  const S = new LiveStatus({ eng: "engineer_on_call" }, M("2026-12-01T00:00:00Z")), at = M("2026-12-11T00:00:00Z");      // 10 days = 14,400 minutes a service
  const id = S.suggest("eng", { kind: "sync_late", services: ["pos"], countries: [], partner: "", state: "partly_down", at: M("2026-12-03T00:00:00Z") }).id!; S.confirm("eng", id, M("2026-12-03T00:01:00Z")); S.update("eng", id, "resolved", M("2026-12-03T02:00:00Z"));
  assert.equal(scWorking(S, ["pos"], "2026-12", at), 9958);          // 120 minutes partly down lose 60 of 14,400: 99.583%
  assert.equal(scWorking(S, ["pos", "inv"], "2026-12", at), 9979);   // 60 of 28,800: 99.791%
  assert.equal(scWorking(S, ["pos"], "2026-11", at), null);
});
test("what happened is a promise too: five days after a long outage ends", () => {
  const S = new LiveStatus({ lead: "status_lead" }, M("2026-12-01T00:00:00Z")), t0 = M("2026-12-02T00:00:00Z");
  const id = S.suggest("lead", { kind: "sign_in", services: ["pos"], countries: [], partner: "", state: "down", at: t0 }).id!; S.confirm("lead", id, t0); S.update("lead", id, "resolved", t0 + 90);
  assert.deepEqual(scReview(S, t0 + 100), [{ id, due: t0 + 90 + 7200, kept: null }]);
  S.review("lead", id, { cause: "a", effect: "b", done: "c", changes: "d" }, t0 + 90 + 7201); assert.deepEqual(scReview(S, t0 + 9000), [{ id, due: t0 + 90 + 7200, kept: false }], "one minute late is late");
});
test("the desks hand over a number, a time and kept or not, never a person or a text", () => {
  const safe = { cases: [{ id: "1", due: 100, looked: 100, decided: null }, { id: "2", due: 100, looked: 101, decided: null }, { id: "3", due: 100, looked: null, decided: null }, { id: "4", due: 100, looked: null, decided: { at: 90 } }] } as unknown as LiveSafety;
  assert.deepEqual(scSafety(safe).map((x) => x.kept), [true, false, null, true]);
  assert.deepEqual(scWrong({ items: [{ id: "w", due: 60, closed: 61, questions: ["secret"] }] } as unknown as LiveWrongs), [{ id: "w", due: 60, kept: false }]);
  const H = new LiveSupport([{ id: "h", desk: "security", langs: ["en"], lead: false, online: true, last: 0 } as unknown as LiveSupport["helpers"][number]]), at = M("2026-12-07T10:00:00Z");
  const id = H.open({ account: "ama", topic: "security" as never, side: "internal", asks: "person" as never, service: "", level: "help" as never, lang: "en", country: "", text: "private words", at }).id!; H.person(id, at);
  const [x] = scSupport(H, at + 5); assert.equal(x!.kept, null); assert.equal(x!.due, at + 15, "security is always open: 15 minutes"); assert.ok(!JSON.stringify(x).includes("ama") && !JSON.stringify(x).includes("private"));
});
test("the page shows the newest month first and the missed ones on request", () => {
  const S = new LiveStatus({}, M("2026-10-15T00:00:00Z")), at = M("2026-12-20T00:00:00Z"), late = Array.from({ length: 5 }, (_, i) => p(`${i}`, "2026-11-10T00:00:00Z", i > 0));
  const months = scorecard({ support: late, safety: [], wrong: [], review: [] }, S, ["pos"], at); assert.deepEqual(months.map((m) => m.month), ["2026-12", "2026-11", "2026-10"]); assert.equal(months[1]!.figures.support.shareBp, 8000);
  const L: StuLook = { t: (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k), esc: (s) => s, icon: () => "", time: String, date: String, lang: "en", country: "", countryName: "", countryOf: (c) => c, ms: String };
  const st: StuState = { account: "r", open: "", asking: "", online: true, at, figures: [], score: months }; let h = statusPageHtml(S, L, st); assert.ok(h.includes('data-month="2026-12"') && !h.includes('data-month="2026-11"') && h.includes("stu_sc_none"));
  assert.ok(statusAct(S, st, "stu:months")); h = statusPageHtml(S, L, st); assert.ok(h.includes('data-month="2026-11"') && h.includes("stu_sc_kept(4,5,80.00)"));
});
