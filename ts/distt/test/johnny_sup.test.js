/** Johnny's tasks SUP-01 to SUP-20 (catalog/leaders.v1.json, LynkSupport): LynkOmni's own support at the scale of a large company,
 *  with sample helpers and sample people. Every expected figure is worked out beside it (TST-001). LynkSupport is proven on its own. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport, suDesk, suNever, suPack, suPromise } from "../src/supportlive.js";
import { SupportAutomations } from "../src/supportauto.js";
import { LiveHelp } from "../src/helplive.js";
import { LiveStatus } from "../src/statuslive.js";
import { SUPPORT_RULES } from "../src/support.generated.js";
const MON = Date.UTC(2027, 0, 4) / 60_000; // Monday 4 January 2027, 00:00 UTC; the desks open 06:00 to 20:00, Monday to Saturday
const at = (day, h, m = 0) => MON + day * 1440 + h * 60 + m;
const ask = (x = {}) => ({ account: "ama", topic: "technical", side: "internal", asks: "business", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "The till stopped", at: at(0, 9), ...x });
const helper = (id, x = {}) => ({ id, desk: "technical", langs: ["en"], lead: false, online: true, last: 0, ...x });
const asked = (S, x = {}) => { const id = S.open(ask(x)).id, c = S.find(id); if (c.step === "assistant")
    S.person(id, c.at); return id; };
const LEVELS = ["help", "priority", "higher", "dedicated"];
test("SUP-01: sixty requests waiting on Monday morning are given in the fair order, and no helper gets more than five", () => {
    const S = new LiveSupport([helper("h1"), helper("h2"), helper("h3")]);
    for (let k = 0; k < 60; k++)
        asked(S, { account: `p${k}`, level: LEVELS[k % 4], at: at(-1, 10, k) }); // Sunday, closed: 15 of each level
    assert.deepEqual(S.assign(at(0, 5, 59)), []); // one minute before opening
    const g = S.assign(at(0, 6));
    assert.equal(g.length, 15); // 3 helpers x 5
    assert.deepEqual(g.map((x) => S.find(x.case).account), Array.from({ length: 15 }, (_, i) => `p${i * 4 + 3}`)); // the 15 dedicated ones, oldest first
    for (const h of ["h1", "h2", "h3"])
        assert.equal(g.filter((x) => x.helper === h).length, 5);
    assert.equal(S.line("technical").length, 45);
    assert.equal(S.find(S.line("technical")[0].id).account, "p2"); // then the first of the higher level
});
test("SUP-02: promises made on Saturday evening count only open minutes, and fraud never waits for Monday", () => {
    //   Saturday 19:30 leaves 30 open minutes; Sunday is closed; the rest starts Monday 06:00
    const due = (level) => suPromise(ask({ level }), at(5, 19, 30)).due;
    assert.equal(due("help"), at(7, 13, 30)); // 480 - 30 = 450 minutes: 7 h 30
    assert.equal(due("priority"), at(7, 9, 30)); // 240 - 30 = 210
    assert.equal(due("higher"), at(7, 7, 30)); // 120 - 30 = 90
    assert.equal(due("dedicated"), at(7, 6, 30)); // 60 - 30 = 30
    assert.deepEqual(suPromise(ask({ topic: "fraud" }), at(6, 3)), { desk: "security", minutes: 15, due: at(6, 3, 15), open: true });
});
test("SUP-03: two days of waiting for the customer never count against the time to resolve", () => {
    const S = new LiveSupport([helper("h1")]), id = asked(S);
    S.assign(at(0, 9));
    S.say("h1", id, "Please send a photo", at(0, 10), true);
    S.write(id, "Here it is", at(2, 10));
    S.say("h1", id, "Replaced", at(2, 12));
    S.resolve("h1", id, at(2, 12));
    const k = S.clocks(id, at(3, 9));
    assert.equal(k.reply.elapsed, 60);
    assert.equal(k.reply.state, "met");
    assert.equal(k.resolve.elapsed, 180);
    assert.equal(k.resolve.state, "met"); // Monday 09:00 to 10:00, then Wednesday 10:00 to 12:00
});
test("SUP-04: a case reopened after ten days keeps its helper and its clock; after fourteen it is a new, linked one", () => {
    const S = new LiveSupport([helper("h1"), helper("h2")]), id = asked(S);
    S.assign(at(0, 9));
    const h = S.find(id).helper;
    S.say(h, id, "Done", at(0, 10));
    S.resolve(h, id, at(0, 10));
    assert.equal(S.write(id, "It is back", at(10, 9)).id, id);
    assert.equal(S.find(id).helper, h);
    assert.equal(S.clocks(id, at(10, 10)).resolve.elapsed, 120); // 60 minutes before, 60 after; the ten days between are not counted
    S.resolve(h, id, at(10, 11));
    const next = S.write(id, "Again", at(24, 11, 1)).id;
    assert.notEqual(next, id);
    assert.equal(S.find(next).after, id); // one minute past 14 days
});
test("SUP-05: three requests about the same till become one with the earliest promise and every message in order", () => {
    const S = new LiveSupport([helper("h1"), helper("x", { desk: "billing" })]), a = asked(S, { at: at(0, 11), text: "first" }), b = asked(S, { at: at(0, 9), text: "second", level: "higher" }), c = asked(S, { at: at(0, 10), text: "third" });
    assert.equal(S.join("x", a, b, "same till", at(0, 12)).why, "desk");
    assert.equal(S.join("h1", a, b, " ", at(0, 12)).why, "reason");
    S.join("h1", a, b, "same till", at(0, 12));
    S.join("h1", a, c, "same till", at(0, 12));
    const k = S.find(a);
    assert.equal(k.promise, at(0, 11));
    assert.deepEqual(k.messages.map((m) => m.text), ["second", "third", "first"]); // b: higher, 09:00 + 120 minutes
    assert.equal(S.forPerson("ama", b).id, a);
    assert.equal(S.join("h1", a, asked(S, { account: "obi" }), "same", at(0, 12)).why, "person");
});
test("SUP-06: an outage touching a hundred requests in four countries is told once per person and closed in one step", () => {
    const S = new LiveSupport([helper("h1")]), C = ["GH", "KE", "RW", "NG"];
    for (let k = 0; k < 100; k++)
        asked(S, { account: `p${k % 10}`, country: C[k % 4], service: k % 5 === 0 ? "lynkacc" : "lynkpos", lang: k % 2 ? "fr" : "en", at: at(0, 9, k % 60) });
    S.incident("inc1", ["lynkpos"], ["GH", "KE"], true);
    const like = S.looksLike("inc1");
    assert.equal(like.length, 40); // k mod 4 is 0 or 1: 50; of those k mod 5 is 0: 10 (0 5 20 25 40 45 60 65 80 85)
    for (const id of like)
        assert.ok(S.link("h1", id, "inc1", at(0, 11)).ok);
    assert.equal(S.incidentStep("inc1", "fixing", at(0, 11)).length, 8); // ten people; p0 and p5 only ever asked about LynkAcc assert.deepEqual(S.incidentStep("inc1", "fixing", at(0, 11, 5)), []);
    assert.equal(S.incidentStep("inc1", "resolved", at(0, 12)).length, 8);
    assert.equal(S.cases.filter((c) => c.step === "resolved").length, 40);
    assert.equal(S.cases.filter((c) => c.step === "waiting").length, 60);
});
test("SUP-07: what LynkAssist tried goes with the person, and its answers never count as LynkOmni's reply", () => {
    const S = new LiveSupport([helper("h1")]), id = S.open(ask()).id;
    S.assistSays(id, "Turn it off and on.", "restart", at(0, 9));
    S.assistSays(id, "Check the cable.", "cable", at(0, 9, 1));
    S.assistSays(id, "Check the cable.", "cable", at(0, 9, 2));
    assert.equal(S.clocks(id, at(0, 9, 3)), null);
    S.person(id, at(0, 9, 5));
    assert.deepEqual(S.handover(id), { question: "The till stopped", tried: ["restart", "cable"], answers: ["Turn it off and on.", "Check the cable.", "Check the cable."] });
    assert.equal(S.clocks(id, at(0, 10, 5)).reply.elapsed, 60);
    assert.equal(S.assistSays(id, "x", "y", at(0, 9, 6)).why, "step");
});
test("SUP-08: the waiting time shown is the middle half of real waits, and unknown when there were too few", () => {
    const S = new LiveSupport(Array.from({ length: 4 }, (_, i) => helper(`h${i}`))), done = (wait, k) => { const id = asked(S, { account: `w${k}`, at: at(0, 10, 0) - wait }); S.assign(at(0, 10)); S.say(S.find(id).helper, id, "ok", at(0, 10)); S.resolve(S.find(id).helper, id, at(0, 10)); };
    for (const [k, w] of [2, 30, 4, 12].entries())
        done(w, k);
    for (const h of S.helpers)
        h.online = false;
    const me = asked(S, { account: "me", at: at(0, 10, 1) });
    assert.deepEqual(S.place(me, at(0, 10, 5)), { position: 1, low: null, high: null });
    S.find(me).step = "closed";
    for (const h of S.helpers)
        h.online = true;
    for (const [k, w] of [6, 8, 10, 20].entries())
        done(w, k + 10);
    for (const h of S.helpers)
        h.online = false;
    const you = asked(S, { account: "you", at: at(0, 10, 2) });
    assert.deepEqual(S.place(you, at(0, 10, 5)), { position: 1, low: 4, high: 12 }); // 2 4 6 8 10 12 20 30: the 2nd (25% of 8) and the 6th (75%)
    assert.deepEqual(S.place(you, at(0, 11, 1)), { position: 1, low: null, high: null }); // an hour later those waits say nothing
});
test("SUP-09: a helper sees one thing, for one case, for the minutes agreed, and a second helper sees nothing", () => {
    const S = new LiveSupport([helper("h1"), helper("h2")]), id = asked(S);
    S.assign(at(0, 9));
    const h = S.find(id).helper, o = h === "h1" ? "h2" : "h1";
    assert.equal(S.askConsent(h, id, "records", 20, "To see the sale").why, "minutes");
    assert.equal(S.askConsent(o, id, "records", 15, "x").why, "not_yours");
    const k = S.askConsent(h, id, "records", 15, "To see the sale").id;
    assert.equal(S.maySee(h, id, "records", at(0, 9)), false);
    assert.equal(S.answerConsent("obi", k, true, at(0, 9)).why, "unknown");
    S.answerConsent("ama", k, true, at(0, 9, 5));
    assert.equal(S.maySee(h, id, "records", at(0, 9, 19)), true);
    assert.equal(S.maySee(h, id, "records", at(0, 9, 20)), false);
    assert.equal(S.maySee(h, id, "account_status", at(0, 9, 6)), false);
    assert.equal(S.maySee(o, id, "records", at(0, 9, 6)), false);
});
test("SUP-10: a screen is viewed only with a fresh yes, never on a payment, PIN or vote, and either side ends it", () => {
    const S = new LiveSupport([helper("h1")]), id = asked(S);
    S.assign(at(0, 9));
    assert.equal(S.askConsent("h1", id, "screen", 60, "To look").why, "minutes");
    S.answerConsent("ama", S.askConsent("h1", id, "screen", 30, "To look").id, true, at(0, 9));
    const v = S.startView("h1", id, at(0, 9, 1)).id;
    assert.equal(S.sees(v, "settings", at(0, 9, 2)), true);
    for (const s of ["payment", "pin", "password", "vote", "cash_count", "card_details", "recovery"])
        assert.equal(S.sees(v, s, at(0, 9, 2)), false, s);
    assert.equal(S.endView("obi", v, at(0, 9, 3)).why, "not_yours");
    S.endView("ama", v, at(0, 9, 3));
    assert.equal(S.sees(v, "settings", at(0, 9, 4)), false);
    assert.equal(S.startView("h1", id, at(0, 9, 5)).why, "ask_again");
});
test("SUP-11: a safety case is closed to every other desk, whoever asks", () => {
    const S = new LiveSupport([helper("h1", { lead: true }), helper("s1", { desk: "safety" })]), id = asked(S, { topic: "safety", at: at(6, 2) });
    assert.deepEqual(S.assign(at(6, 2)), [{ case: id, helper: "s1" }]); // Sunday at 02:00: the fast lane is open
    assert.equal(S.forHelper("h1", id), null);
    assert.equal(S.note("h1", id, "x", at(6, 3)).why, "desk");
    assert.ok(S.forHelper("s1", id));
    S.incident("i", ["lynkpos"], [], true);
    assert.deepEqual(S.looksLike("i"), []);
});
test("SUP-12: a helper who leaves loses nobody: five people go back to their old places", () => {
    const S = new LiveSupport([helper("h1")]);
    for (let k = 0; k < 8; k++)
        asked(S, { account: `p${k}`, at: at(0, 9, k) });
    S.assign(at(0, 9, 30));
    assert.deepEqual(S.line("technical").map((c) => c.account), ["p5", "p6", "p7"]);
    assert.equal(S.offline("h1", at(0, 10)).length, 5);
    assert.deepEqual(S.line("technical").map((c) => c.account), Array.from({ length: 8 }, (_, k) => `p${k}`));
    S.helpers.push(helper("h2"));
    assert.equal(S.assign(at(0, 10, 1))[0].case, "case1");
    assert.ok(S.cases.every((c) => c.promise === c.asked + 480)); // no promise moved: each is 480 minutes, inside the day
});
test("SUP-13: the same helper within three days, the least busy one after that", () => {
    const S = new LiveSupport([helper("h1"), helper("h2", { online: false })]), a = asked(S);
    S.assign(at(0, 9));
    S.say("h1", a, "Done", at(0, 10));
    S.resolve("h1", a, at(0, 10));
    S.helpers[1].online = true;
    for (const k of [1, 2]) {
        const x = asked(S, { account: `b${k}`, at: at(0, 11) });
        S.find(x).helper = "h1";
        S.find(x).step = "assigned";
    }
    const b = asked(S, { at: at(3, 9, 59) });
    S.assign(at(3, 9, 59));
    assert.equal(S.find(b).helper, "h1"); // busier, but knows the story; one minute inside three days
    const c = asked(S, { account: "ama", at: at(3, 10, 1) });
    S.find(b).helper = null;
    S.find(b).step = "closed";
    S.assign(at(3, 10, 1));
    assert.equal(S.find(c).helper, "h2");
});
test("SUP-14: people are matched by language first, and nobody waits for a language no one speaks", () => {
    const S = new LiveSupport([helper("en1"), helper("sw1", { langs: ["sw", "en"] }), helper("fr1", { langs: ["fr"] })]), sw = asked(S, { account: "a", lang: "sw" }), fr = asked(S, { account: "b", lang: "fr" }), ta = asked(S, { account: "c", lang: "ta" });
    S.assign(at(0, 9));
    assert.equal(S.find(sw).helper, "sw1");
    assert.equal(S.find(fr).helper, "fr1");
    assert.equal(S.find(ta).helper, "en1"); // Tamil: the only one with nothing yet
});
test("SUP-15: forty promises are watched by the minute; each goes up once, at three quarters of its time", () => {
    const S = new LiveSupport([helper("lea", { lead: true, online: false })]);
    for (let k = 0; k < 40; k++)
        asked(S, { account: `p${k}`, level: LEVELS[k % 4], at: at(0, 9) });
    const n = (h, m) => S.raise(at(0, h, m)).length;
    assert.equal(n(9, 44), 0);
    assert.equal(n(9, 45), 10);
    assert.equal(n(10, 29), 0);
    assert.equal(n(10, 30), 10);
    assert.equal(n(12, 0), 10);
    assert.equal(n(15, 0), 10);
    assert.equal(n(19, 0), 0); // 75% of 60, 120, 240 and 480: 45, 90, 180 and 360 minutes
});
test("SUP-16: a mail loop and a flood of email open no storm of cases", () => {
    const S = new LiveSupport([helper("g", { desk: "general" })]), T = new LiveStatus({}, MON), A = new SupportAutomations(S, new LiveHelp({}, {}), T, (account) => ({ account, signedIn: true, businessStaff: false, partner: false, staff: false }));
    const m = (sender, x = {}) => A.mail({ sender, subject: "Help", text: "Hi", lang: "en", country: "GH", level: "help", automatic: false, at: at(0, 9), ...x });
    for (let k = 0; k < 500; k++)
        assert.equal(m("loop", { automatic: true }), null);
    assert.equal(S.cases.length, 0);
    let replies = 0;
    for (let k = 0; k < 100; k++)
        if (m("flood", { at: at(0, 9) + k }))
            replies++;
    assert.equal(replies, 20);
    assert.equal(S.cases.length, 20);
    assert.equal(A.tooMany.length, 1);
    assert.ok(m("someone"));
});
test("SUP-17: the facts sent with a request are the nine on the list and never what a person typed", () => {
    const p = suPack({ app_version: "0.262.0", typed_text: "my secret", contact: "x", position: "1,2", online: false, queued: 3, language: "rw" });
    assert.deepEqual(p, [{ field: "app_version", value: "0.262.0" }, { field: "language", value: "rw" }, { field: "online", value: "false" }, { field: "queued", value: "3" }]);
    assert.equal(SUPPORT_RULES.diagnostics.fields.length, 9);
});
test("SUP-18: no helper, lead or assistant can change how someone signs in or where they are paid", () => {
    for (const a of ["reset_credentials", "change_pin", "change_email", "change_phone", "complete_recovery", "disable_2fa", "reveal_recovery_code", "change_payout"])
        assert.equal(suNever(a), true, a);
    const S = new LiveSupport([]);
    for (const a of SUPPORT_RULES.never)
        assert.equal(S[a], undefined);
});
test("SUP-19: help is offered before anyone asks, once for each record, and a no is remembered", () => {
    const S = new LiveSupport([]);
    assert.equal(S.offer("ama", "payout_failed", "p1"), true);
    assert.equal(S.offer("ama", "payout_failed", "p1"), false);
    S.answerOffer("ama", "payout_failed", "p1", false);
    assert.equal(S.offer("ama", "payout_failed", "p1"), false);
    assert.equal(S.answerOffer("ama", "payout_failed", "p1", true).why, "unknown");
    assert.equal(S.offer("ama", "payout_failed", "p2"), true);
    assert.equal(S.offer("obi", "payout_failed", "p1"), true);
    assert.equal(S.offer("ama", "buy_more", "p1"), false);
});
test("SUP-20: every kind of customer reaches the right desk: shops, sellers, advertisers, large organisations, trackers", () => {
    const T = [[{ topic: "billing" }, "billing"], [{ topic: "privacy" }, "account"], [{ side: "external" }, "storefront"], [{ side: "external", topic: "fraud" }, "security"], [{ asks: "advertiser" }, "advertisers"], [{ topic: "ads" }, "ads_report"], [{ asks: "organisation", side: "external" }, "organisations"], [{ service: "lynkmotion_sea" }, "motion"], [{ service: "lynkmotion_sea", topic: "payments" }, "payments"], [{ service: "lynksentry", topic: "general" }, "sentry"], [{ service: "lynktrace" }, "trace"], [{ topic: "safety", asks: "organisation" }, "safety"]];
    for (const [x, d] of T)
        assert.equal(suDesk(ask(x)), d, JSON.stringify(x));
});
