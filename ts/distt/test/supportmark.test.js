// LynkSupport's late tickets in the look of LIVE ALERTS: orange for late, red only for now, and nothing that is already over calls for anyone.
import test from "node:test";
import assert from "node:assert/strict";
import { supCountsHtml, supDangerHtml, supMarkHtml, supUrgentHtml } from "../src/supportmark.js";
const t = (k) => k, esc = (v) => v;
test("a late open ticket says Overdue and one near its time says At risk, both orange", () => {
    assert.match(supMarkHtml(t, esc, "missed"), /al-due.*al_overdue/s);
    assert.match(supMarkHtml(t, esc, "at_risk"), /al-due.*sud_c_at_risk/s);
    for (const s of ["missed", "at_risk"])
        assert.doesNotMatch(supMarkHtml(t, esc, s), /al-urgent/);
});
test("what is already over is a plain word, never an alert", () => {
    for (const s of ["missed", "at_risk", "met", "paused", "running"]) {
        const h = supMarkHtml(t, esc, s, true);
        assert.doesNotMatch(h, /al-tag/);
        assert.match(h, new RegExp(`sud_c_${s}`));
    }
});
test("the counts carry a colour only when there is something to answer", () => {
    assert.doesNotMatch(supCountsHtml(t, esc, 0, 0), /al-tag/);
    assert.match(supCountsHtml(t, esc, 2, 0), /al-due.*sud_c_at_risk: 2/s);
    assert.match(supCountsHtml(t, esc, 0, 3), /al-due.*al_overdue: 3/s);
});
test("red is for now: a topic that goes straight to a person, and someone in danger until the ticket is solved", () => {
    assert.match(supUrgentHtml(t), /al-urgent/);
    for (const step of ["waiting", "assigned", "waiting_for_person"])
        assert.match(supDangerHtml(t, { issue: "in_danger", step }), /al-l-urgent.*sup_is_in_danger/s);
    assert.equal(supDangerHtml(t, { issue: "in_danger", step: "resolved" }), "");
    assert.equal(supDangerHtml(t, { issue: "printer", step: "assigned" }), "");
});
