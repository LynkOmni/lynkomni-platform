/** LynkAttend's section 6 leader gaps (catalog/leaders.v1.json lynkattend: shift_swaps, demand_scheduling, country_time_rules) on
 *  LynkHR's pay engine (ts/src/paylive.ts, rules in catalog/payroll.v1.json rosters). Sample people and figures only; every
 *  expected number is worked out by hand in the comment beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay } from "../src/paylive.js";
import { pyNeeds } from "../src/payview.js";
function setup() {
    const clock = { day: "2027-03-01" };
    const w = new LiveWorkforce(() => clock.day);
    w.users = [{ id: "owner", role: "owner" }, { id: "hr", role: "hr" }];
    w.addUnit({ id: "SHOP", name: "Shop (sample)", kind: "company", parent: null }, "owner");
    w.addPosition({ id: "MGR", title: "Manager", unit: "SHOP", reportsTo: null, budget: 0, currency: "EUR" }, "owner");
    for (const n of [1, 2, 3, 4])
        w.addPosition({ id: `S${n}`, title: "Sales", unit: "SHOP", reportsTo: "MGR", budget: 0, currency: "EUR" }, "owner");
    const hire = (ref, pos, country = "IE") => { const r = w.hire({ ref, name: `${ref} (sample)`, kind: "permanent", day: "2027-03-01", position: pos, country }, "hr"); assert.ok(r.ok, r.why); return r.id; };
    const mgr = hire("MGR", "MGR"), a = hire("A", "S1"), b = hire("B", "S2"), c = hire("C", "S3"), d = hire("D", "S4");
    return { w, pay: new LivePay(w), mgr, a, b, c, d };
}
test("open shifts: claimed by someone on staff, approved by their manager, never by themselves, rules checked", () => {
    const { pay, mgr, a, b } = setup();
    assert.equal(pay.postOpenShift({ day: "2027-03-02", start: 540, end: 1020 }, a).why, "wf_why_scope", "staff who manage nobody cannot post");
    const o = pay.postOpenShift({ day: "2027-03-02", start: 540, end: 1020, breakMinutes: 30 }, mgr);
    assert.ok(o.ok);
    assert.ok(pay.planShift({ person: b, day: "2027-03-02", start: 600, end: 900 }, mgr).ok);
    assert.equal(pay.claimOpenShift(o.id, b).why, "pay_why_overlap", "B already works 10:00 to 15:00");
    assert.ok(pay.claimOpenShift(o.id, a).ok);
    assert.equal(pay.claimOpenShift(o.id, b).why, "wf_why_state", "one claim at a time");
    assert.equal(pay.decideClaim(o.id, true, a).why, "wf_why_own");
    assert.equal(pay.decideClaim(o.id, true, b).why, "wf_why_scope", "a colleague is not A's manager");
    const r = pay.decideClaim(o.id, true, mgr);
    assert.ok(r.ok);
    const s = pay.shifts.find((x) => x.id === r.id);
    assert.deepEqual([s.person, s.start, s.end, s.breakMinutes], [a, 540, 1020, 30]);
    assert.equal(pay.openShifts[0].state, "filled");
    // a refused claim goes back on offer
    const o2 = pay.postOpenShift({ day: "2027-03-03", start: 480, end: 960 }, mgr);
    assert.ok(pay.claimOpenShift(o2.id, b).ok);
    assert.ok(pay.decideClaim(o2.id, false, mgr).ok);
    assert.deepEqual([pay.openShifts[1].state, pay.openShifts[1].claimant], ["open", null]);
    assert.equal(pay.withdrawOpenShift(o2.id, a).why, "wf_why_scope");
    assert.ok(pay.withdrawOpenShift(o2.id, mgr).ok);
});
test("swaps: only your own shift, the person asked accepts, a manager of both approves, rules checked for the taker", () => {
    const { pay, mgr, a, b, c } = setup();
    const sa = pay.planShift({ person: a, day: "2027-03-04", start: 480, end: 960 }, mgr).id;
    // C finishes at 23:00 the night before: 08:00 the next day leaves 9 hours, less than the 11 hours of rest (660 minutes)
    assert.ok(pay.planShift({ person: c, day: "2027-03-03", start: 900, end: 1380 }, mgr).ok);
    assert.equal(pay.askSwap(sa, b, b).why, "wf_why_own_only");
    const w1 = pay.askSwap(sa, c, a);
    assert.ok(w1.ok);
    assert.equal(pay.askSwap(sa, b, a).why, "pay_why_swap", "one offer at a time");
    assert.equal(pay.answerSwap(w1.id, true, b).why, "wf_why_own_only");
    assert.equal(pay.answerSwap(w1.id, true, c).why, "pay_why_rest", "C would get only 9 hours of rest");
    assert.ok(pay.answerSwap(w1.id, false, c).ok);
    const w2 = pay.askSwap(sa, b, a);
    assert.ok(pay.answerSwap(w2.id, true, b).ok);
    assert.equal(pay.approveSwap(w2.id, true, a).why, "wf_why_own");
    assert.equal(pay.approveSwap(w2.id, true, b).why, "wf_why_own");
    assert.equal(pay.approveSwap(w2.id, false, mgr).why, "wf_why_reason", "a refusal carries its reason");
    assert.ok(pay.approveSwap(w2.id, true, mgr).ok);
    assert.equal(pay.shifts.find((x) => x.id === sa).person, b, "the shift moved to B");
    assert.equal(pay.swaps.find((x) => x.id === w2.id).state, "approved");
});
test("working-time rules: the organisation's own, a country's only once confirmed, the stricter wins", () => {
    const { pay, mgr, a } = setup();
    assert.equal(pay.setTimeRules("IE", { daily_max_minutes: 600, weekly_max_minutes: 2400, break_after_minutes: 360, break_minutes: 30 }, mgr).why, "wf_why_role");
    assert.ok(pay.setTimeRules("IE", { daily_max_minutes: 600, weekly_max_minutes: 2400, break_after_minutes: 360, break_minutes: 30 }, "hr").ok);
    // an unconfirmed country pack never applies
    pay.countryTime["IE"] = { daily_max_minutes: 480, weekly_max_minutes: 2880, break_after_minutes: 360, break_minutes: 45, confirmed: false };
    assert.deepEqual(pay.timeRules("IE").rules, { daily_max_minutes: 600, weekly_max_minutes: 2400, break_after_minutes: 360, break_minutes: 30 });
    pay.countryTime["IE"].confirmed = true;
    const { rules, from } = pay.timeRules("IE");
    // daily: min(600, 480) = 480 (country); weekly: min(2400, 2880) = 2400 (organisation); break after: 360 both; break: max(30, 45) = 45 (country)
    assert.deepEqual(rules, { daily_max_minutes: 480, weekly_max_minutes: 2400, break_after_minutes: 360, break_minutes: 45 });
    assert.deepEqual([from.daily_max_minutes, from.weekly_max_minutes, from.break_minutes], ["country", "organisation", "country"]);
    // a 7-hour shift (420 > 360) needs a 45-minute break
    assert.equal(pay.planShift({ person: a, day: "2027-03-01", start: 540, end: 960, breakMinutes: 30 }, mgr).why, "pay_why_break");
    // 9 hours with 45 minutes' break is 495 worked minutes, over the 480 a day
    assert.equal(pay.planShift({ person: a, day: "2027-03-01", start: 480, end: 1020, breakMinutes: 45 }, mgr).why, "pay_why_daily_max");
    // Monday to Friday 08:00-16:15 with 45 minutes' break = 450 worked minutes a day: four days = 1,800, the fifth = 2,250 (≤ 2,400)
    for (const d of ["01", "02", "03", "04", "05"])
        assert.ok(pay.planShift({ person: a, day: `2027-03-${d}`, start: 480, end: 975, breakMinutes: 45 }, mgr).ok, d);
    // Saturday: 2,250 + 450 = 2,700 > 2,400
    assert.equal(pay.planShift({ person: a, day: "2027-03-06", start: 480, end: 975, breakMinutes: 45 }, mgr).why, "pay_why_weekly_max");
    // the next Monday starts a new week
    assert.ok(pay.planShift({ person: a, day: "2027-03-08", start: 480, end: 975, breakMinutes: 45 }, mgr).ok);
});
test("suggested roster: covers each hour's need fairly, keeps the rules, lists what nobody can cover, plans nothing by itself", () => {
    const { pay, mgr, a, b, c, d } = setup();
    // shop visits per hour 08:00-20:00; one person handles 20 visits an hour; ceil(v / 20)
    const visits = new Array(24).fill(0);
    [10, 25, 40, 60, 60, 40, 30, 30, 50, 55, 20, 10].forEach((v, i) => { visits[8 + i] = v; });
    const need = LivePay.demandFromVisits(visits, 20);
    assert.deepEqual(need.slice(8, 20), [1, 2, 2, 3, 3, 2, 2, 2, 3, 3, 1, 1]);
    assert.deepEqual(need, pyNeeds("08-09:1, 09-11:2, 11-13:3, 13-16:2, 16-18:3, 18-20:1"), "the typed form reads the same needs");
    // A already worked 480 minutes on Monday 1 March, so the others come first for Tuesday
    assert.ok(pay.planShift({ person: a, day: "2027-03-01", start: 480, end: 960 }, mgr).ok);
    const r = pay.suggestRoster({ day: "2027-03-02", need, people: [a, b, c, d] }, mgr);
    assert.ok(r.ok);
    const got = r.suggestions.map((s) => [s.person, s.start, s.end]);
    // 08:00 needs 1: B (0 minutes, first of B, C and D in the order given) 08:00-16:00 (480 minutes)
    // 09:00 needs 2, covered 1: C 09:00-17:00; 11:00 needs 3, covered 2: D 11:00-19:00
    // 16:00 needs 3, covered by C and D: A has 480 minutes, B 480 too but B overlaps; A (480 minutes, before B in the order given) 16:00-20:00 (shift trimmed to the
    //   last hour needed, 20:00, 240 minutes, the shortest suggested shift)
    // 17:00 needs 3, covered by D and A: B worked until 16:00, 17:00 would leave 1 hour of rest; C overlaps until 17:00 and then has no
    //   rest; nobody else: 17:00 cannot be covered; 18:00 needs 1, covered by D and A
    assert.deepEqual(got, [[b, 480, 960], [c, 540, 1020], [d, 660, 1140], [a, 960, 1200]]);
    assert.deepEqual(r.unmet, [17]);
    assert.equal(pay.shifts.length, 1, "nothing is planned by a suggestion");
    assert.equal(pay.suggestRoster({ day: "2027-03-02", need, people: [b] }, a).why, "wf_why_scope");
    assert.equal(pay.suggestRoster({ day: "2027-03-02", need: [1, 2], people: [b] }, mgr).why, "pay_why_needs");
    const planned = pay.planSuggested(r.suggestions, mgr);
    assert.equal(planned.value, 4);
    assert.equal(pay.shifts.length, 5);
    assert.equal(pay.planSuggested(r.suggestions, mgr).failed.length, 4, "planned twice, every shift would overlap itself");
});
