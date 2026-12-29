/** Johnny's tasks SFT-01 to SFT-20 (catalog/leaders.v1.json, LynkSafety): keeping a worldwide marketplace safe and fair, with sample
 *  staff and people. Every expected figure is worked out beside it (TST-001). LynkSafety is proven on its own. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSafety, saDue, saReasons } from "../src/safetylive.js";
const H = 60, D = 1440, T0 = Date.UTC(2027, 0, 4, 9) / 60_000; // Monday 4 January 2027, 09:00 UTC
const make = () => { let n = 0; return new LiveSafety([{ id: "ines", desk: "safety" }, { id: "omar", desk: "safety" }, { id: "li", desk: "safety" }, { id: "sam", desk: "security" }, { id: "kim", desk: "security" }, { id: "leo", desk: "legal" }], () => `LORPT-${++n}`, (c) => `LO${c}-`); };
const offer = (n, owner = "kofi") => ({ kind: "offer", ref: `LOLST-${n}`, label: `Item ${n}`, owner, lang: "en" });
const rep = (s, who, target, reason, at = T0, text = "") => s.report({ reporter: who, target, reason, text, at });
/** One report, looked at and decided. */
const done = (s, target, decision, at = T0, reason = "counterfeit") => { rep(s, "", target, reason, at); const c = s.cases[s.cases.length - 1]; s.take("ines", c.id, at); s.decide("ines", c.id, { decision, rule: reason, facts: decision === "no_action" ? "" : "A copy" }, at + H); return c.id; };
test("SFT-01: a thousand reports about one offer are one piece of work, not a thousand", () => {
    const s = make();
    for (let k = 0; k < 1000; k++)
        assert.ok(rep(s, `p${k}`, offer(1), "counterfeit", T0 + k).ok);
    assert.equal(s.cases.length, 1);
    assert.equal(s.reports.length, 1000);
    assert.equal(s.queue("safety").length, 1);
    assert.equal(s.cases[0].due, T0 + 3 * D); // the first report sets the time
});
test("SFT-02: a report of danger at 03:00 on a Sunday is due within the hour and passes everything waiting", () => {
    const s = make(), sun = T0 + 5 * D + 18 * H;
    for (let k = 0; k < 200; k++)
        rep(s, "", offer(k), "spam", sun - 5 * H);
    rep(s, "", { kind: "message", ref: "LOCNV-1", label: "", owner: "x", lang: "en" }, "danger", sun);
    assert.equal(new Date(sun * 60_000).toISOString(), "2027-01-10T03:00:00.000Z");
    assert.equal(s.queue("safety")[0].reason, "danger");
    assert.equal(s.queue("safety")[0].due, sun + 60);
});
test("SFT-03: the person reported never finds out who reported them, in any view", () => {
    const s = make();
    rep(s, "ama.owusu", offer(1), "counterfeit", T0, "I am Ama and I live next door");
    s.take("ines", "case1", T0);
    const why = (facts) => s.decide("ines", "case1", { decision: "remove", rule: "counterfeit", facts }, T0).why;
    for (const f of ["ama.owusu told us", "Told by @Ama.Owusu", "see LORPT-1"])
        assert.equal(why(f), "names_reporter", f);
    assert.equal(why("The maker confirmed it"), undefined);
    const seen = JSON.stringify(s.about("kofi", T0 + 1));
    for (const w of ["ama", "next door", "LORPT"])
        assert.ok(!seen.toLowerCase().includes(w.toLowerCase()), w);
});
test("SFT-04: closing an account takes two people, and the appeal a third", () => {
    const s = make();
    rep(s, "", offer(1), "threat");
    s.take("ines", "case1", T0);
    s.decide("ines", "case1", { decision: "close_account", rule: "threat", facts: "Three threats" }, T0);
    assert.equal(s.inForce("case1", T0), false);
    assert.equal(s.second("ines", "case1", true, T0).why, "same_person");
    s.second("omar", "case1", true, T0 + 9);
    assert.equal(s.inForce("case1", T0 + 9), true);
    s.appeal("kofi", "case1", "Not me", T0 + D);
    for (const w of ["ines", "omar"])
        assert.equal(s.answerAppeal(w, "case1", true, "x", T0 + D).why, "same_person");
    assert.equal(s.answerAppeal("sam", "case1", true, "x", T0 + D).why, "desk");
    assert.ok(s.answerAppeal("li", "case1", true, "The account was taken over", T0 + D).ok);
    assert.equal(s.inForce("case1", T0 + D), false);
});
test("SFT-05: a shop is paused only for a serious reason, is told at once and is free again after seven days at the latest", () => {
    const s = make(), shop = { kind: "shop", ref: "kofi-shop", label: "Kofi Shop", owner: "kofi", lang: "en" };
    rep(s, "", shop, "scam");
    rep(s, "", shop, "untrue");
    s.take("sam", "case1", T0);
    s.take("ines", "case2", T0);
    assert.equal(s.hold("ines", "case2", "pause_orders", T0).why, "measure");
    assert.ok(s.hold("sam", "case1", "pause_orders", T0).ok);
    assert.equal(s.about("kofi", T0)[0].held, "pause_orders");
    assert.equal(s.held("case1", T0 + 10_079), "pause_orders");
    assert.equal(s.held("case1", T0 + 10_080), null); // 7 x 1,440
});
test("SFT-06: a wrong decision is put right: everything comes back, and the record says why", () => {
    const s = make(), id = done(s, offer(1), "remove");
    assert.equal(s.inForce(id, T0 + 2 * H), true);
    s.appeal("kofi", id, "I have the receipt", T0 + D);
    s.answerAppeal("omar", id, true, "The receipt is genuine", T0 + 2 * D);
    assert.equal(s.inForce(id, T0 + 2 * D), false);
    assert.equal(s.about("kofi", T0 + 2 * D)[0].appeal.why, "The receipt is genuine");
    assert.deepEqual(s.find(id).log.map((l) => l.what), ["reported", "looked", "remove", "appealed", "restored"]);
});
test("SFT-07: the last day to appeal is day 183, to the minute, and there is one appeal per decision", () => {
    const s = make(), a = done(s, offer(1), "hide"), b = done(s, offer(2), "hide"), end = T0 + H + 183 * D;
    assert.ok(s.appeal("kofi", a, "x", end).ok);
    assert.equal(s.appeal("kofi", a, "x", end).why, "once");
    assert.equal(s.appeal("kofi", b, "x", end + 1).why, "late");
});
test("SFT-08: a selling limit of 7, 30 or 90 days ends by itself", () => {
    const s = make();
    for (const [k, days] of [7, 30, 90].entries()) {
        rep(s, "", offer(k), "untrue");
        const c = `case${k + 1}`;
        s.take("ines", c, T0);
        assert.equal(s.decide("ines", c, { decision: "limit", rule: "untrue", facts: "x", days: 14 }, T0).why, "days");
        s.decide("ines", c, { decision: "limit", rule: "untrue", facts: "x", days }, T0);
        assert.equal(s.inForce(c, T0 + days * D - 1), true);
        assert.equal(s.inForce(c, T0 + days * D), false);
    }
});
test("SFT-09: a rival who files false reports every week is stopped, but may still report a child in danger", () => {
    const s = make();
    for (let k = 0; k < 5; k++) {
        const r = rep(s, "rival", offer(k), "counterfeit", T0 + k * 7 * D).id;
        s.take("ines", `case${k + 1}`, T0 + k * 7 * D);
        s.decide("ines", `case${k + 1}`, { decision: "no_action", rule: "counterfeit", facts: "" }, T0 + k * 7 * D);
        s.faith("ines", r, false);
    }
    assert.equal(rep(s, "rival", offer(9), "scam", T0 + 29 * D).why, "wait");
    assert.ok(rep(s, "rival", offer(9), "child", T0 + 29 * D).ok);
    assert.ok(rep(s, "rival", offer(9), "scam", T0 + 58 * D).ok); // the last was day 28: 28 + 30 = day 58
});
test("SFT-10: an honest person who was wrong four times and right once is never limited", () => {
    const s = make();
    for (let k = 0; k < 5; k++) {
        const r = rep(s, "ama", offer(k), "counterfeit", T0 + k * D).id;
        s.take("ines", `case${k + 1}`, T0 + k * D);
        s.decide("ines", `case${k + 1}`, { decision: "no_action", rule: "counterfeit", facts: "" }, T0 + k * D);
        s.faith("ines", r, k === 2);
    }
    assert.equal(s.waits("ama", T0 + 5 * D), null);
});
test("SFT-11: a fake LynkOmni email and a fake voting page reach security, with nobody to tell and nothing to hide", () => {
    const s = make();
    for (const [k, t] of ["email", "page"].entries()) {
        rep(s, "", { kind: t, ref: `x${k}`, label: "", owner: "", lang: "" }, "fake");
        const c = `case${k + 1}`;
        assert.equal(s.find(c).desk, "security");
        s.take("sam", c, T0);
        assert.equal(s.hold("sam", c, "hide_from_search", T0).why, "measure");
        assert.equal(s.decide("sam", c, { decision: "warn", rule: "fake", facts: "x" }, T0).why, "outside");
        assert.ok(s.decide("sam", c, { decision: "no_action", rule: "fake", facts: "" }, T0).ok);
    }
});
test("SFT-12: each kind of thing asks only what can be wrong with it", () => {
    assert.ok(saReasons("job").includes("job_fee") && !saReasons("review").includes("job_fee"));
    assert.ok(saReasons("shop").includes("counterfeit") && !saReasons("profile").includes("counterfeit"));
    assert.ok(!saReasons("message").includes("copying"));
    for (const t of ["offer", "shop", "advert", "message", "review", "job", "property", "profile", "email", "page"])
        for (const r of ["danger", "child", "threat", "other"])
            assert.ok(saReasons(t).includes(r), `${t} ${r}`);
});
test("SFT-13: our own check finds five hundred copies: it opens work, decides nothing and tells nobody yet", () => {
    const s = make();
    for (let k = 0; k < 500; k++)
        s.ownCheck(offer(k), "counterfeit", T0);
    assert.equal(s.queue("safety").length, 500);
    assert.ok(s.cases.every((c) => c.decided === null && c.statement === null));
    assert.deepEqual(s.about("kofi", T0), []);
    s.take("ines", "case7", T0);
    s.decide("ines", "case7", { decision: "remove", rule: "counterfeit", facts: "x" }, T0);
    assert.equal(s.about("kofi", T0)[0].statement.foundBy, "own_check");
});
test("SFT-14: the reporter follows the report by its number and learns only that LynkOmni acted", () => {
    const s = make(), r = rep(s, "", offer(1), "scam").id;
    assert.deepEqual(s.status(r), { id: r, step: "received", acted: null, due: T0 + D });
    s.take("sam", "case1", T0 + 5);
    assert.equal(s.status(r).step, "in_progress");
    s.decide("sam", "case1", { decision: "remove", rule: "scam", facts: "Money was asked for first" }, T0 + 9);
    assert.deepEqual(Object.keys(s.status(r)).sort(), ["acted", "due", "id", "step"]);
    assert.equal(s.status(r).acted, true);
    assert.equal(s.status("LORPT-404"), null);
});
test("SFT-15: a new report about something already decided is looked at again as a new case", () => {
    const s = make();
    done(s, offer(1), "no_action");
    rep(s, "obi", offer(1), "counterfeit", T0 + 9 * D);
    assert.equal(s.cases.length, 2);
    assert.equal(s.cases[1].due, T0 + 12 * D);
});
test("SFT-16: work past its time is listed, and stops being late the moment someone looks", () => {
    const s = make();
    rep(s, "", offer(1), "danger");
    rep(s, "", offer(2), "scam");
    rep(s, "", offer(3), "spam");
    const late = (t) => s.late(T0 + t);
    assert.deepEqual(late(60), []);
    assert.deepEqual(late(61), ["case1"]);
    assert.deepEqual(late(D + 1), ["case1", "case2"]);
    s.take("ines", "case1", T0 + D);
    assert.deepEqual(late(3 * D + 1), ["case2", "case3"]);
    assert.equal(saDue("danger", 0), 60);
});
test("SFT-17: a second person who disagrees sends the closing back, and nothing has happened to the account", () => {
    const s = make();
    rep(s, "", offer(1), "threat");
    s.take("ines", "case1", T0);
    s.decide("ines", "case1", { decision: "close_account", rule: "threat", facts: "x" }, T0);
    s.second("omar", "case1", false, T0 + 1);
    assert.deepEqual(s.about("kofi", T0 + 1), []);
    assert.ok(s.decide("ines", "case1", { decision: "warn", rule: "threat", facts: "One rude message" }, T0 + 2).ok);
    assert.equal(s.about("kofi", T0 + 3)[0].statement.decision, "warn");
});
test("SFT-18: nobody reports their own offer, and a report with a wrong number is refused before it is work", () => {
    const s = make();
    assert.equal(rep(s, "kofi", offer(1), "scam").why, "own");
    assert.equal(rep(s, "ama", { ...offer(1), ref: "LOREV-1" }, "scam").why, "ref");
    assert.equal(rep(s, "ama", offer(1), "scam", T0, "x".repeat(2001)).why, "long");
    assert.equal(rep(s, "ama", offer(1), "job_fee").why, "reason");
    assert.equal(s.cases.length, 0);
    assert.equal(s.reports.length, 0);
});
test("SFT-19: the yearly report counts what happened and hides what is too small to show", () => {
    const s = make();
    for (let k = 0; k < 9; k++)
        done(s, offer(k), k < 6 ? "remove" : "no_action", T0 + k * D);
    for (let k = 0; k < 4; k++)
        done(s, offer(`u${k}`), "warn", T0 + k * D, "untrue");
    for (let k = 0; k < 6; k++) {
        s.appeal("kofi", `case${k + 1}`, "x", T0 + 20 * D);
        s.answerAppeal("omar", `case${k + 1}`, k < 5, "x", T0 + 21 * D);
    }
    assert.deepEqual(s.totals(T0, T0 + 365 * D), { reports: 13, byReason: { counterfeit: 9 }, decisions: { remove: 6 }, medianHours: 1, appeals: 6, restored: 5 }); // 4 untrue, 3 no action and 4 warnings are under 5 and hidden
});
test("SFT-20: a year of a busy marketplace: ten thousand reports, every one with a time and none lost", () => {
    const s = make(), R = ["danger", "scam", "counterfeit", "copying"];
    for (let k = 0; k < 10_000; k++)
        assert.ok(rep(s, `p${k}`, offer(k % 2500), R[k % 4], T0 + k * 52).ok);
    assert.equal(s.cases.length, 2500); // offer n always has the same reason, n mod 4, and four reports
    assert.equal(s.queue("safety").length, 1250);
    assert.equal(s.queue("security").length, 625);
    assert.equal(s.queue("legal").length, 625);
    assert.ok(s.queue("safety").slice(0, 625).every((c) => c.reason === "danger"));
    assert.ok(s.cases.every((c) => c.due > c.opened));
});
