/** LynkSupport's ten automations (build section 6) on the real support, help and status engines. Every figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { LiveHelp } from "../src/helplive.js";
import { LiveStatus } from "../src/statuslive.js";
import { SupportAutomations } from "../src/supportauto.js";
const MON = Date.UTC(2026, 11, 21) / 60_000, D = 1440; // Monday 21 December 2026, 00:00 UTC
const at = (day, h, m = 0) => MON + day * D + h * 60 + m;
const ask = (x = {}) => ({ account: "ama", topic: "general", side: "internal", asks: "person", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "How do I refund a card payment?", at: at(0, 9), ...x });
const mail = (x = {}) => ({ sender: "ref:1", subject: "Printer", text: "It stopped", lang: "fr", country: "CI", level: "help", automatic: false, at: at(0, 9), ...x });
function all() {
    const H = new LiveHelp({ wren: "writer", eda: "editor", cal: "claims_reviewer" }, {});
    H.write("wren", { id: "refund_card", kind: "money", service: "pos", audience: "signed_in", title: "Refunding a card payment", summary: "A refund is confirmed only when the provider confirms it.", body: ["Open the sale and choose Refund."] });
    H.write("wren", { id: "paper_jam", kind: "how_to", service: "pos", audience: "everyone", title: "The printer has a paper jam", summary: "Open the printer and take the paper out.", body: ["Close the printer and print a test page."] });
    for (const id of ["refund_card", "paper_jam"]) {
        H.submit("wren", id);
        H.approve("eda", id);
        if (id === "refund_card")
            H.approve("cal", id);
        assert.ok(H.publish("eda", id, "2026-12-01").ok, id);
    }
    const S = new LiveSupport([{ id: "ana", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 }, { id: "lea", desk: "technical", langs: ["en"], lead: true, online: false, last: 0 }, { id: "pat", desk: "payments", langs: ["en"], lead: true, online: true, last: 0 }, { id: "gus", desk: "general", langs: ["fr"], lead: false, online: true, last: 0 }]);
    const T = new LiveStatus({ eng: "engineer_on_call", probe: "signal" }, at(0, 0));
    return { S, H, T, A: new SupportAutomations(S, H, T, (account) => ({ account, signedIn: account !== "", businessStaff: false, partner: false, staff: false })) };
}
test("first line: the article's own words, or a person at once; never for the fast lane", () => {
    const { S, A } = all(), id = S.open(ask()).id, r = A.firstLine(id, at(0, 9));
    assert.equal(r.answer.id, "refund_card");
    assert.equal(r.person, false);
    assert.deepEqual(S.find(id).tried, ["refund_card"]);
    assert.ok(S.find(id).messages[1].text.split(". ").every((x) => ["A refund is confirmed only when the provider confirms it", "Open the sale and choose Refund.", "A refund is confirmed only when the provider confirms it."].includes(x)));
    assert.equal(A.firstLine(id, at(0, 9)), null); // once
    const odd = S.open(ask({ text: "Zebra umbrella" })).id;
    assert.deepEqual(A.firstLine(odd, at(0, 9)), { answer: null, person: true });
    assert.equal(S.find(odd).step, "waiting");
    assert.equal(A.firstLine(S.open(ask({ topic: "fraud" })).id, at(0, 9)), null);
});
test("sorting: the topic from the article, the highest level, and a promise that only becomes earlier", () => {
    const { S, A } = all(), id = S.open(ask()).id;
    S.person(id, at(0, 9));
    assert.equal(S.find(id).promise, at(0, 17)); // help: 480 minutes from 09:00
    assert.equal(A.triage(id, ["help", "higher", "priority"], at(0, 9)), true);
    const c = S.find(id);
    assert.equal(c.topic, "payments");
    assert.equal(c.desk, "payments");
    assert.equal(c.level, "higher");
    assert.equal(c.promise, at(0, 11)); // higher: 120
    const low = S.open(ask({ level: "dedicated", topic: "billing" })).id;
    S.person(low, at(0, 9));
    assert.equal(A.triage(low, ["help"], at(0, 9)), false);
    assert.equal(S.find(low).promise, at(0, 10));
    const fast = S.open(ask({ topic: "safety" })).id;
    assert.equal(A.triage(fast, ["dedicated"], at(0, 9)), false);
    assert.equal(S.find(fast).desk, "safety");
    const t = S.open(ask({ topic: "technical" })).id;
    S.person(t, at(0, 9));
    S.assign(at(0, 9));
    assert.equal(A.triage(t, ["dedicated"], at(0, 9)), false); // a helper has it
});
test("the promise is told once, and not after a person answered", () => {
    const { S, A } = all(), id = S.open(ask({ topic: "technical" })).id;
    assert.equal(A.promise(id, at(0, 9)), null);
    S.person(id, at(0, 9));
    assert.deepEqual(A.promise(id, at(0, 9)), { due: at(0, 17), lang: "en" });
    assert.equal(A.promise(id, at(0, 9)), null);
});
test("email: one reply with the number; automatic mail never; someone else's number is not confirmed", () => {
    const { S, A } = all(), r = A.mail(mail());
    assert.deepEqual(r, { case: "case1", promise: at(0, 17), lang: "fr", fresh: true });
    assert.equal(S.find("case1").written, true);
    assert.equal(A.mail(mail({ automatic: true })), null);
    assert.equal(A.mail(mail({ subject: "Re: case1", text: "Still broken", at: at(0, 10) })), null);
    assert.equal(S.cases.length, 1);
    assert.equal(S.find("case1").messages.length, 2);
    const other = A.mail(mail({ sender: "ref:2", subject: "Re: case1" }));
    assert.equal(other.case, "case2");
    assert.equal(S.find("case1").messages.length, 2);
    for (let i = 0; i < 25; i += 1)
        A.mail(mail({ sender: "ref:3", at: at(0, 11, i) }));
    assert.equal(S.cases.filter((c) => c.account === "ref:3").length, 20);
    assert.deepEqual(A.tooMany, [{ sender: "ref:3", day: "2026-12-21" }]);
    assert.ok(A.mail(mail({ sender: "ref:3", at: at(1, 11, 5) }))); // a day later there is room again
    S.assign(at(0, 12));
    const h = S.find("case1").helper;
    S.say(h, "case1", "Fixed", at(0, 12));
    S.resolve(h, "case1", at(0, 12));
    const late = A.mail(mail({ subject: "case1 again", at: at(15, 12) }));
    assert.equal(S.find(late.case).after, "case1"); // after 14 days: a new linked case with its own number
});
test("suggested replies are a draft for the helper of the case, and never repeat what did not help", () => {
    const { S, A } = all(), id = S.open(ask({ topic: "technical", text: "The printer has a paper jam" })).id;
    S.person(id, at(0, 9));
    S.assign(at(0, 9));
    const n = S.find(id).messages.length;
    const d = A.suggest("ana", id, at(0, 9, 7));
    assert.equal(d.answer.id, "paper_jam");
    assert.equal(d.waiting, 7);
    assert.equal(d.messages, 1);
    assert.equal(S.find(id).messages.length, n);
    assert.equal(A.suggest("pat", id, at(0, 9)), null);
    S.find(id).tried.push("paper_jam");
    assert.equal(A.suggest("ana", id, at(0, 9, 8)).answer, null);
});
test("an incident: only confirmed, a draft first, and a person links; plan families and status ids meet", () => {
    const { S, A, T } = all(), one = S.open(ask({ topic: "technical" })).id, ke = S.open(ask({ topic: "technical", country: "KE", account: "obi" })).id, acc = S.open(ask({ topic: "technical", service: "lynkacc", account: "eve" })).id;
    for (const i of [one, ke, acc])
        S.person(i, at(0, 9));
    const inc = T.suggest("probe", { kind: "payments_waiting", services: ["pos"], countries: ["GH"], partner: "", state: "partly_down", at: at(0, 9) }).id;
    assert.equal(A.incident(inc, at(0, 9, 5)), null);
    T.confirm("eng", inc, at(0, 9, 10));
    assert.deepEqual(A.incident(inc, at(0, 9, 11)), { incident: inc, cases: [one], services: ["pos"], countries: ["GH"], state: "partly_down", step: "investigating" });
    assert.equal(A.incident(inc, at(0, 9, 12)), null);
    assert.equal(S.find(one).incident, null);
    assert.deepEqual(A.confirmIncident("pat", inc, at(0, 9, 13)), []);
    assert.deepEqual(A.confirmIncident("ana", inc, at(0, 9, 13)), [one]);
    assert.equal(S.find(one).incident, inc);
    const next = S.open(ask({ topic: "technical", account: "new" })).id;
    S.person(next, at(0, 9, 20));
    assert.deepEqual(A.incident(inc, at(0, 9, 21)).cases, [next]); // a new case is found later
});
test("the timer raises a case at three quarters of its time, once, before it is missed", () => {
    const { S, A } = all(), id = S.open(ask({ topic: "technical" })).id;
    S.person(id, at(0, 9));
    assert.deepEqual(A.timer(at(0, 14, 59)), []);
    assert.deepEqual(A.timer(at(0, 15)), [{ case: id, lead: "lea" }]);
    assert.deepEqual(A.timer(at(0, 15, 1)), []); // 75% of 480 is 360 minutes: 15:00
});
test("questions without an article: from 5 up, once, and not when an article has come since", () => {
    const { H, A } = all(), r = { account: "x", signedIn: true, businessStaff: false, partner: false, staff: false };
    for (let i = 0; i < 6; i += 1)
        H.search(r, "loyalty stamps", "2026-12-21", "en");
    for (let i = 0; i < 4; i += 1)
        H.search(r, "gift wrap", "2026-12-21", "en");
    for (let i = 0; i < 7; i += 1)
        H.search(r, "moon base", "2026-12-21", "fr");
    assert.deepEqual(A.gaps(["en", "fr"], at(0, 9)), [{ words: "base moon", n: 7, lang: "fr" }, { words: "loyalty stamps", n: 6, lang: "en" }]);
    assert.deepEqual(A.gaps(["en"], at(1, 9)), []);
    assert.deepEqual(A.gaps(["en", "fr"], at(9, 9)), []);
    assert.equal(H.gaps("en")[0].n, 6); // checking an article never counts as a search
    for (let i = 0; i < 5; i += 1)
        H.search(r, "stamp album", "2026-12-21", "en");
    H.write("wren", { id: "stamps", kind: "how_to", service: "pos", audience: "everyone", title: "A stamp album for loyal customers", summary: "Give stamps.", body: ["Open Rewards."] });
    H.submit("wren", "stamps");
    H.approve("eda", "stamps");
    H.publish("eda", "stamps", "2026-12-21");
    assert.deepEqual(A.gaps(["en"], at(16, 9)), []);
});
test("one rating question, only with a yes, never after the fast lane, and a rest of 30 days; the survey never doubles it", () => {
    const { S, A } = all();
    const done = (account, t, topic = "technical") => { const id = S.open(ask({ account, topic, at: t })).id; if (topic === "technical") {
        S.person(id, t);
        S.assign(t);
        S.say("ana", id, "Done", t);
        S.resolve("ana", id, t);
    } return id; };
    const a = done("ama", at(0, 9));
    assert.equal(A.rateAsk(a, at(0, 9)), false);
    A.optIn("ama", true);
    assert.equal(A.rateAsk(a, at(0, 10)), true);
    assert.equal(A.rateAsk(a, at(0, 10)), false);
    assert.equal(A.rateAsk(done("ama", at(8, 9)), at(8, 9)), false);
    assert.equal(A.rateAsk(done("ama", at(30, 10)), at(30, 10)), true);
    A.optIn("zed", true);
    assert.equal(A.rateAsk(done("zed", at(0, 9), "fraud"), at(0, 9)), false);
    const b = done("bo", at(0, 9));
    assert.equal(A.surveyAsk(b, at(1, 9)), false);
    S.closeOld(at(15, 9));
    assert.equal(A.surveyAsk(b, at(15, 9)), true);
    assert.equal(A.surveyAsk(b, at(15, 9)), false);
    assert.equal(A.surveyAsk(a, at(15, 9)), false);
    assert.equal(A.rate("bo", a, 5).why, "not_asked");
    assert.equal(A.rate("ama", a, 6).why, "stars");
    assert.ok(A.rate("ama", a, 5).ok);
    assert.equal(A.rate("ama", a, 1).why, "twice");
    assert.equal(A.ratings(), null);
    for (const [i, n] of [4, 4, 3, 1].entries()) {
        const who = `p${i}`;
        A.optIn(who, true);
        const id = done(who, at(0, 11));
        A.rateAsk(id, at(0, 11));
        A.rate(who, id, n);
    }
    assert.deepEqual(A.ratings(), { n: 5, average100: 340, stars: { 1: 1, 2: 0, 3: 1, 4: 2, 5: 1 } }); // 5+4+4+3+1 = 17; 17 / 5 = 3.40
});
test("each can be switched off, a promise stays, and the record of a run holds no words", () => {
    const { S, A } = all();
    A.switch("sla-timer", false);
    A.switch("support-first-line", false);
    const id = S.open(ask({ topic: "technical" })).id;
    assert.equal(A.firstLine(id, at(0, 9)), null);
    S.person(id, at(0, 9));
    assert.deepEqual(A.timer(at(0, 16)), []);
    assert.equal(S.find(id).promise, at(0, 17));
    A.switch("sla-timer", true);
    assert.equal(A.timer(at(0, 16)).length, 1);
    A.mail(mail({ sender: "ref:secret", text: "My private words" }));
    const log = JSON.stringify(A.runs);
    assert.ok(!log.includes("secret") && !log.includes("private"));
    assert.ok(A.runs.every((r) => r.why !== ""));
});
test("still stuck: the article goes with the person and is not suggested again", () => {
    const { S, A } = all(), id = A.fromHelp(ask({ topic: "technical", text: "The printer has a paper jam" }), "paper_jam").id, c = S.find(id);
    assert.deepEqual(c.tried, ["paper_jam"]);
    assert.equal(c.step, "waiting");
    assert.deepEqual(S.handover(id), { question: "The printer has a paper jam", tried: ["paper_jam"], answers: [] });
    S.assign(at(0, 9));
    assert.equal(A.suggest("ana", id, at(0, 9)).answer, null);
    assert.deepEqual(S.find(A.fromHelp(ask({ topic: "technical" }), "no_such").id).tried, []);
});
