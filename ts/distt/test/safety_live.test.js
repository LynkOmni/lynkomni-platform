/** LynkSafety (build section 6): the engine keeps the promises of catalog/safety.v1.json. Every figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSafety, saDue, saMiddle, saReasons } from "../src/safetylive.js";
const D = 1440, T0 = 29_000_000;
const bag = { kind: "offer", ref: "LOLST-1", label: "Leather bag", owner: "kofi", lang: "en" };
const desk = () => { let n = 0; return new LiveSafety([{ id: "ines", desk: "safety" }, { id: "omar", desk: "safety" }, { id: "li", desk: "safety" }, { id: "sam", desk: "security" }], () => `LORPT-${++n}`, (c) => `LO${c}-`); };
const rep = (s, x = {}) => s.report({ reporter: "ama", target: bag, reason: "counterfeit", text: "The logo is wrong", at: T0, ...x });
test("what can be wrong depends on the thing; danger can always be reported", () => {
    assert.ok(saReasons("job").includes("job_fee"));
    assert.ok(!saReasons("offer").includes("job_fee"));
    assert.ok(!saReasons("email").includes("counterfeit"));
    for (const k of ["offer", "email", "page", "message"])
        assert.ok(saReasons(k).includes("danger") && saReasons(k).includes("other"));
    assert.equal(saDue("danger", 100), 160);
    assert.equal(saDue("scam", 100), 1540);
    assert.equal(saDue("spam", 100), 4420);
});
test("a report is checked, joined with others about the same thing, and never doubled by the same person", () => {
    const s = desk();
    assert.equal(rep(s, { target: { ...bag, ref: "LOREV-9" } }).why, "ref");
    assert.equal(rep(s, { target: { ...bag, ref: " " } }).why, "ref");
    assert.equal(rep(s, { reason: "job_fee" }).why, "reason");
    assert.equal(rep(s, { reporter: "kofi" }).why, "own");
    assert.equal(rep(s, { text: "x".repeat(2001) }).why, "long");
    const a = rep(s).id;
    assert.equal(a, "LORPT-1");
    assert.equal(rep(s, { text: "And the zip" }).id, a);
    assert.equal(s.reports[0].text, "The logo is wrong\nAnd the zip");
    assert.equal(rep(s, { reporter: "" }).id, "LORPT-2");
    assert.equal(rep(s, { reporter: "" }).id, "LORPT-3");
    assert.equal(s.cases.length, 1);
    rep(s, { reason: "scam" });
    assert.equal(s.cases.length, 2);
    assert.equal(s.cases[1].desk, "security");
});
test("danger goes first, then what is due soonest, then what most people reported", () => {
    const s = desk();
    rep(s);
    rep(s, { target: { ...bag, ref: "LOLST-2" } });
    rep(s, { target: { ...bag, ref: "LOLST-2" }, reporter: "obi" });
    rep(s, { target: { ...bag, ref: "LOLST-3" }, reason: "hate", at: T0 + 10 });
    rep(s, { target: { ...bag, ref: "LOLST-4" }, reason: "danger", at: T0 + 4000 });
    assert.deepEqual(s.queue("safety").map((c) => c.target.ref), ["LOLST-4", "LOLST-3", "LOLST-2", "LOLST-1"]);
    assert.deepEqual(s.late(T0 + 4060), ["case3"]);
    assert.deepEqual(s.late(T0 + 4061), ["case3", "case4"]);
});
test("only steps that can be undone before a decision, ended by it or after 7 days, and told at once", () => {
    const s = desk();
    rep(s, { reason: "illegal" });
    rep(s);
    assert.equal(s.hold("ines", "case1", "hide_from_search", T0).why, "not_yours");
    s.take("ines", "case1", T0 + 5);
    s.take("ines", "case2", T0 + 5);
    assert.equal(s.hold("ines", "case2", "hide_from_search", T0 + 5).why, "measure");
    assert.ok(s.hold("ines", "case1", "pause_orders", T0 + 6).ok);
    assert.equal(s.hold("ines", "case1", "hide_from_search", T0 + 6).why, "once");
    assert.equal(s.about("kofi", T0 + 7)[0].held, "pause_orders");
    assert.equal(s.held("case1", T0 + 6 + 7 * D - 1), "pause_orders");
    assert.equal(s.held("case1", T0 + 6 + 7 * D), null);
    s.decide("ines", "case1", { decision: "no_action", rule: "illegal", facts: "" }, T0 + 60);
    assert.equal(s.held("case1", T0 + 61), null);
    assert.deepEqual(s.about("kofi", T0 + 61), []);
});
test("a decision names the rule and the facts, never the reporter; the reporter learns only whether we acted", () => {
    const s = desk(), id = rep(s).id;
    assert.deepEqual(s.status(id), { id, step: "received", acted: null, due: T0 + 4320 });
    assert.equal(s.take("sam", "case1", T0).why, "desk");
    s.take("ines", "case1", T0 + 30);
    assert.equal(s.status(id).step, "in_progress");
    const d = (x) => s.decide("ines", "case1", { decision: "remove", rule: "counterfeit", facts: "The maker says it is a copy", ...x }, T0 + 90);
    assert.equal(s.decide("omar", "case1", { decision: "warn", rule: "counterfeit", facts: "x" }, T0).why, "not_yours");
    assert.equal(d({ facts: "" }).why, "facts");
    assert.equal(d({ facts: "Reported by @Ama." }).why, "names_reporter");
    assert.equal(d({ facts: "See lorpt-1" }).why, "names_reporter");
    assert.ok(!d({ days: 7 }).ok);
    assert.ok(d({ facts: "The Amara factory says it is a copy" }).ok); // "Amara" is not "ama"
    assert.deepEqual(s.about("kofi", T0 + 91)[0].statement, { decision: "remove", rule: "counterfeit", facts: "The Amara factory says it is a copy", days: 0, foundBy: "report", at: T0 + 90, until: T0 + 90 + 183 * D });
    assert.equal(s.status(id).acted, true);
    assert.ok(!JSON.stringify(s.about("kofi", T0 + 91)).includes("ama\""));
    assert.deepEqual(s.about("ama", T0), []);
});
test("closing an account needs two different people", () => {
    const s = desk();
    rep(s, { reason: "threat" });
    s.take("ines", "case1", T0);
    const x = { decision: "close_account", rule: "threat", facts: "Three written threats" };
    s.decide("ines", "case1", x, T0 + 1);
    assert.equal(s.find("case1").decided, null);
    assert.equal(s.second("ines", "case1", true, T0 + 2).why, "same_person");
    assert.equal(s.second("sam", "case1", true, T0 + 2).why, "desk");
    s.second("omar", "case1", false, T0 + 2);
    assert.equal(s.second("omar", "case1", true, T0 + 3).why, "step");
    s.decide("ines", "case1", x, T0 + 4);
    s.second("omar", "case1", true, T0 + 5);
    assert.deepEqual(s.find("case1").decided.by, ["ines", "omar"]);
    s.appeal("kofi", "case1", "It was not me", T0 + 6);
    assert.equal(s.answerAppeal("omar", "case1", true, "Checked", T0 + 7).why, "same_person");
    assert.ok(s.answerAppeal("li", "case1", true, "The account was taken over", T0 + 7).ok);
    assert.equal(s.inForce("case1", T0 + 8), false);
});
test("another look: once, in time, by someone else", () => {
    const s = desk();
    rep(s);
    s.take("ines", "case1", T0);
    s.decide("ines", "case1", { decision: "limit", rule: "counterfeit", facts: "A copy", days: 7 }, T0);
    const until = T0 + 183 * D;
    assert.equal(s.inForce("case1", T0 + 7 * D - 1), true);
    assert.equal(s.inForce("case1", T0 + 7 * D), false);
    assert.equal(s.appeal("ama", "case1", "x", T0).why, "unknown");
    assert.equal(s.appeal("kofi", "case1", " ", T0).why, "empty");
    assert.equal(s.appeal("kofi", "case1", "x", until + 1).why, "late");
    assert.ok(s.appeal("kofi", "case1", "It is real", until).ok);
    assert.equal(s.appeal("kofi", "case1", "x", until).why, "once");
    assert.equal(s.answerAppeal("ines", "case1", false, "x", until).why, "same_person");
    assert.equal(s.answerAppeal("li", "case1", false, "", until).why, "reason");
    s.answerAppeal("li", "case1", false, "The receipt is for another bag", until + 5);
    assert.equal(s.about("kofi", until + 6)[0].appeal.answer, "kept");
    assert.equal(s.about("kofi", until + 6)[0].appeal.by, "");
});
test("something outside LynkOmni goes to security and there is nobody to tell", () => {
    const s = desk(), mail = { kind: "email", ref: "no-reply@lynkomni.example", label: "", owner: "", lang: "" };
    rep(s, { target: mail, reason: "fake", reporter: "" });
    assert.equal(s.cases[0].desk, "security");
    rep(s, { target: mail, reason: "danger", reporter: "" });
    assert.equal(s.cases[1].desk, "safety");
    s.take("sam", "case1", T0);
    assert.equal(s.decide("sam", "case1", { decision: "remove", rule: "fake", facts: "x" }, T0).why, "outside");
    assert.ok(s.decide("sam", "case1", { decision: "no_action", rule: "fake", facts: "" }, T0).ok);
    assert.equal(s.appeal("", "case1", "x", T0).why, "unknown");
});
test("only repeated bad faith makes someone wait, and never for danger", () => {
    const s = desk();
    const go = (i, good) => { const id = rep(s, { target: { ...bag, ref: `LOLST-${i}` }, at: T0 + i * D }).id, c = s.reports.find((r) => r.id === id).case; assert.equal(s.faith("ines", id, good).why, "step"); s.take("ines", c, T0 + i * D); s.decide("ines", c, { decision: "no_action", rule: "spam", facts: "" }, T0 + i * D); s.faith("ines", id, good); };
    for (let i = 1; i <= 4; i += 1)
        go(i, false);
    assert.equal(s.waits("ama", T0 + 5 * D), null);
    go(5, false);
    assert.equal(s.waits("ama", T0 + 6 * D), T0 + 35 * D);
    assert.equal(rep(s, { target: { ...bag, ref: "LOLST-9" }, at: T0 + 6 * D }).why, "wait");
    assert.ok(rep(s, { target: { ...bag, ref: "LOLST-9" }, reason: "danger", at: T0 + 6 * D }).ok);
    assert.equal(s.waits("ama", T0 + 35 * D), null);
    assert.equal(s.waits("", T0), null);
});
test("the yearly report hides anything under 5 and estimates nothing; our own check only opens a case", () => {
    const s = desk();
    for (let i = 1; i <= 6; i += 1) {
        rep(s, { reporter: `p${i}`, target: { ...bag, ref: `LOLST-${i}` }, reason: i === 6 ? "spam" : "counterfeit" });
        s.take("ines", `case${i}`, T0 + 1);
        s.decide("ines", `case${i}`, { decision: i <= 5 ? "remove" : "no_action", rule: "counterfeit", facts: "A copy" }, T0 + i * 100);
    }
    // hours to decide: 100 200 300 400 500 600 minutes are 1 3 5 6 8 10; the lower middle is 5
    assert.deepEqual(s.totals(T0, T0 + D), { reports: 6, byReason: { counterfeit: 5 }, decisions: { remove: 5 }, medianHours: 5, appeals: null, restored: null });
    assert.deepEqual(s.totals(T0 + D, T0 + 2 * D), { reports: null, byReason: {}, decisions: {}, medianHours: null, appeals: null, restored: null });
    assert.equal(saMiddle([]), null);
    assert.equal(s.ownCheck({ ...bag, ref: "LOLST-8" }, "illegal", T0).id, "case7");
    assert.equal(s.find("case7").decided, null);
    assert.equal(s.find("case7").foundBy, "own_check");
});
