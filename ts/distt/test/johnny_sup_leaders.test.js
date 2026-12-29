/** Johnny's harder tasks for LynkSupport against its leaders (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-leader-tasks.md):
 *  an invented group of enterprise size, sample people. Every expected figure is worked out beside it (TST-001). SUP-22 is in
 *  support_route.test.ts. LynkSupport is proven here on its own. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport, suDesk } from "../src/supportlive.js";
import { SupportCare } from "../src/supportcare.js";
import { srIssue, srNeeds } from "../src/supportroute.js";
import { SUPPORT_RULES } from "../src/support.generated.js";
const MON = Date.UTC(2027, 0, 4) / 60_000; // Monday 4 January 2027, 00:00 UTC; the desks open 06:00 to 20:00, Monday to Saturday
const at = (day, h, m = 0) => MON + day * 1440 + h * 60 + m;
const R = SUPPORT_RULES.routing, SERVICES = Object.values(R.families).flat();
const ask = (x = {}) => ({ account: "ama", topic: "technical", side: "internal", asks: "business", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "The till stopped", at: at(0, 9), ...x });
const helper = (id, x = {}) => ({ id, desk: "technical", langs: ["en"], lead: false, online: true, last: 0, ...x });
const asked = (S, x = {}) => { const id = S.open(ask(x)).id, c = S.find(id); if (c.step === "assistant")
    S.person(id, c.at); return id; };
const said = (S, id) => S.forPerson(S.find(id).account, id).messages.map((m) => m.text);
test("SUP-21: 10,000 tickets for every service, from 40 countries in 25 languages, each reach the right desk and nobody holds more than five", () => {
    const S = new LiveSupport([]), C = Array.from({ length: 40 }, (_, i) => ["RW", "KE", "GH", "FR", "DE", "JO", "BR", "US", "IN", "JP"][i % 10]), n = 10_000;
    // the desk worked out without the engine: urgent and complaints by topic, then who asks, the Storefront, the service's own desk, the topic
    const own = { lynkmotion_land: "motion", lynkmotion_sea: "motion", lynkmotion_air: "motion", lynktrace: "trace", lynkguard: "guard", lynksentry: "sentry", lynkmedix: "health", lynkdev: "developers", hub: "developers", doc: "developers", api: "developers", sdk: "developers" };
    const topicDesk = { general: "general", account: "account", privacy: "account", billing: "billing", payments: "payments", technical: "technical", orders: "storefront", ads: "ads_report", complaint: "complaints", safety: "safety", access: "security", security: "security", fraud: "security" };
    const hand = (t, asks, side, s) => ["complaint", "safety", "access", "security", "fraud"].includes(t) ? topicDesk[t] : asks === "advertiser" ? "advertisers" : asks === "organisation" ? "organisations" : side === "external" ? "storefront" : (t === "general" || t === "technical") && own[s] ? own[s] : topicDesk[t];
    const T = SUPPORT_RULES.topics, seen = new Set();
    for (let k = 0; k < n; k++) {
        const topic = T[k % T.length], service = SERVICES[k % SERVICES.length], side = k % 7 === 0 ? "external" : "internal", asks = SUPPORT_RULES.asks[Math.floor(k / 3) % 4];
        const id = S.open(ask({ account: `p${k}`, topic, service, side, asks, country: C[k % 40], lang: `l${k % 25}` })).id;
        assert.equal(S.find(id).desk, hand(topic, asks, side, service));
        seen.add(service);
    }
    assert.equal(S.cases.length, n);
    assert.equal(seen.size, SERVICES.length);
    for (const d of SUPPORT_RULES.desks)
        for (let k = 0; k < 10; k++)
            S.helpers.push(helper(`${d.id}${k}`, { desk: d.id }));
    for (const c of S.cases)
        if (c.step === "assistant")
            S.person(c.id, at(0, 9));
    assert.equal(SUPPORT_RULES.desks.length, 18);
    const count = new Map();
    for (const c of S.cases)
        count.set(c.desk, (count.get(c.desk) ?? 0) + 1);
    const most = [...count.values()].reduce((m, x) => m + Math.min(50, x), 0); // ten people with five places each: 50 a desk, or all of them where fewer came
    assert.equal(S.assign(at(0, 9)).length, most);
    const held = new Map();
    for (const c of S.cases)
        if (c.helper)
            held.set(c.helper, (held.get(c.helper) ?? 0) + 1);
    assert.equal(Math.max(...held.values()), 5);
});
test("SUP-23: an Arabic payout from Chad at 19:50 goes to the one skilled person in Jordan, and never to someone who cannot solve it", () => {
    const pay = (id, country, langs, skills) => helper(id, { desk: "payments", country, langs, skills, rights: ["payout_view"] });
    const S = new LiveSupport([pay("ndjamena", "TD", ["ar"], ["billing"]), pay("kigali", "RW", ["fr"], ["payouts"]), pay("amman", "JO", ["ar"], ["payouts"])]), x = { topic: "payments", issue: "payout_missing", country: "TD", lang: "ar", at: at(0, 19, 50) };
    const id = asked(S, x);
    S.assign(at(0, 19, 50));
    assert.equal(S.find(id).helper, "amman");
    assert.equal(S.find(id).found, "any_country"); // not in Chad (no skill), nobody in Africa speaks Arabic with it
    assert.equal(S.canSolve("ndjamena", id), false);
    S.helpers[2].online = false;
    const b = asked(S, { ...x, account: "b" });
    S.assign(at(0, 19, 51));
    assert.equal(S.find(b).helper, "kigali");
    assert.equal(S.find(b).found, "translation");
    S.helpers[1].online = false;
    const c = asked(S, { ...x, account: "c" });
    assert.deepEqual(S.assign(at(0, 19, 52)), []);
    assert.equal(S.find(c).step, "waiting"); // one person is free and still not asked
});
test("SUP-24: twelve calendars, five holidays, one promise each, right to the minute", () => {
    // 08:00 to 18:00 local, Monday to Friday; asked Monday 09:00 UTC with 480 open minutes to answer
    const off = [0, 60, 120, 180, 240, 300, 330, 540, -180, -300, -360, -480], cal = new Map(off.map((o, i) => [`C${i}`, { id: `C${i}`, offset: o, days: [1, 2, 3, 4, 5], open: 480, close: 1080, holidays: i % 5 === 0 || i === 1 || i === 6 ? ["2027-01-04"] : [], ...(i === 2 ? { changes: [{ from: at(0, 23), offset: 180 }] } : i === 3 ? { changes: [{ from: at(0, 23), offset: 120 }] } : {}) }])); // two places change their clock that night: one forward, one back
    assert.equal([...cal.values()].filter((c) => c.holidays.length).length, 5);
    const S = new LiveSupport([], (c) => cal.get(c) ?? null);
    // open minutes left on Monday from 09:00 UTC (local 09:00 + offset, day ends 18:00), then Tuesday from 08:00 local
    const hand = off.map((o, i) => { const local = 540 + o, holiday = [0, 1, 5, 6, 10].includes(i), start = Math.max(local, 480), left = holiday ? 0 : Math.max(0, 1080 - start); return left >= 480 ? MON + start + 480 - o : MON + 1440 + 480 + (480 - left) - (i === 2 ? 180 : i === 3 ? 120 : o); });
    for (let k = 0; k < 600; k++) {
        const id = asked(S, { account: `p${k}`, country: `C${k % 12}` }), c = S.find(id);
        assert.equal(c.promise, hand[k % 12], `C${k % 12}`);
    }
    assert.equal(hand[2], at(1, 6));
    assert.equal(hand[3], at(1, 8)); // +2: 11:00 local, 420 minutes left; the other 60 end Tuesday 09:00 local, 06:00 UTC after the change; +3: 360 left, the other 120 end Tuesday 10:00 local, 08:00 UTC at +2
});
test("SUP-25: a connection dies for good after 14 messages: one new helper with the skill, the whole story, the promise kept", () => {
    const S = new LiveSupport([helper("ana", { skills: ["office"] }), helper("ben", { skills: ["office"], online: false }), helper("cy", { skills: ["selling"] })]), id = asked(S, { service: "lynkacc", at: at(0, 9) });
    S.assign(at(0, 9));
    for (let k = 0; k < 7; k++) {
        S.say("ana", id, `answer ${k}`, at(0, 9, 1 + 2 * k));
        S.write(id, `detail ${k}`, at(0, 9, 2 + 2 * k));
    }
    S.dropped("ana", at(0, 9, 15));
    S.helpers[1].online = true;
    assert.deepEqual(S.lostNow(at(0, 9, 16)), []);
    assert.equal(S.find(id).helper, "ana");
    assert.deepEqual(S.lostNow(at(0, 9, 17)), [id]); // one minute of grace
    S.assign(at(0, 9, 17));
    assert.equal(S.find(id).helper, "ben");
    assert.equal(S.find(id).messages.length, 15);
    assert.deepEqual(said(S, id).slice(-2), ["answer 6", "detail 6"]);
    assert.equal(S.clocks(id, at(0, 9, 18)).reply.state, "met");
    assert.equal(S.find(id).promise, at(0, 17));
});
test("SUP-26: 300 tickets of the highest plans arrive before one free one, and the free one's promise is kept with no paid one missed", () => {
    // 60 helpers each answer one ticket every 10 minutes from 09:00
    const S = new LiveSupport(Array.from({ length: 60 }, (_, i) => helper(`h${String(i).padStart(2, "0")}`, { limit: 1 })));
    for (let k = 0; k < 300; k++)
        asked(S, { account: `p${k}`, level: "dedicated" });
    const free = asked(S, { account: "free", level: "help" });
    for (let m = 0; m <= 60; m += 10) {
        for (const g of S.assign(at(0, 9, m))) {
            S.say(g.helper, g.case, "Here is the answer", at(0, 9, m));
            S.resolve(g.helper, g.case, at(0, 9, m));
        }
    }
    //   60 helpers, one each per round: rounds at 0, 10, 20, 30 and 40 answer 300; the free one is in the round at 50, long before 17:00
    assert.equal(S.cases.filter((c) => c.level === "dedicated" && S.clocks(c.id, at(0, 10)).reply.state === "met").length, 300);
    assert.equal(S.find(free).answered, at(0, 9, 50));
    assert.equal(S.clocks(free, at(0, 10)).reply.state, "met");
    // and with paid ones that never stop: at three quarters of 480 minutes (15:00) the free one goes before every fresh paid one
    const T = new LiveSupport([helper("one", { limit: 1 })]), f = asked(T, { account: "free", level: "help" });
    for (let m = 1; m < 400; m++)
        asked(T, { account: `q${m}`, level: "dedicated", at: at(0, 9) + m });
    for (const c of T.cases)
        if (c.id !== f)
            c.answered = c.asked;
    assert.notEqual(T.line("technical", at(0, 14, 59))[0].id, f);
    assert.equal(T.line("technical", at(0, 15))[0].id, f);
});
test("SUP-27: one fault behind 500 tickets in nine countries: 470 are told once and solved together, 30 about something else stay", () => {
    const S = new LiveSupport([helper("h1")]), C = ["RW", "KE", "GH", "UG", "TZ", "NG", "ZA", "EG", "MA"];
    for (let k = 0; k < 500; k++)
        asked(S, { account: `p${k}`, country: C[k % 9], lang: ["en", "fr", "ar"][k % 3], service: k < 470 ? "lynkpos" : "lynkacc", at: at(0, 9, k % 40) });
    S.incident("tax", ["lynkpos"], C, true);
    const like = S.looksLike("tax");
    assert.equal(like.length, 470);
    for (const id of like)
        assert.ok(S.link("h1", id, "tax", at(0, 10)).ok);
    const told = S.incidentStep("tax", "fixing", at(0, 10));
    assert.equal(told.length, 470);
    assert.equal(told.filter((t) => t.lang === "fr").length, 157); // k = 1, 4, ... 469: 157
    assert.equal(S.incidentStep("tax", "resolved", at(0, 11)).length, 470);
    assert.equal(S.cases.filter((c) => c.step === "resolved").length, 470);
    assert.equal(S.cases.filter((c) => c.step === "waiting").length, 30);
});
test("SUP-28: a complaint about a helper and that helper's lead reaches neither; someone else answers and the refund part goes to Payments", () => {
    const comp = (id, x = {}) => helper(id, { desk: "complaints", ...x }), S = new LiveSupport([helper("ana"), helper("lea", { lead: true }), comp("lea2", { lead: true }), comp("rio"), helper("pay", { desk: "payments" })]);
    const id = asked(S, { account: "hospital", topic: "complaint", asks: "organisation", about: ["ana", "lea", "lea2"], text: "The helper, the lead and a refund" });
    S.assign(at(0, 9));
    const c = S.find(id);
    assert.equal(c.desk, "complaints");
    assert.equal(c.helper, "rio");
    for (const who of ["ana", "lea", "lea2", "pay"]) {
        assert.equal(S.forHelper(who, id), null, who);
        assert.equal(S.note(who, id, "x", at(0, 9, 1)).ok, false, who);
    }
    assert.equal(S.board("lea2", at(0, 9)).waiting, 0);
    assert.deepEqual(S.passTo(id), { helpers: [], desks: [] });
    const part = S.split("rio", id, [{ topic: "payments", issue: "refund_waiting", text: "The refund" }], at(0, 9, 2)).made[0];
    assert.equal(S.find(part).desk, "payments");
    assert.equal(S.resolve("rio", id, at(0, 9, 3)).why, "no_answer");
    S.say("rio", id, "We are sorry", at(0, 9, 4));
    assert.equal(S.resolve("rio", id, at(0, 9, 5)).why, "linked_open");
});
test("SUP-29: locked out at 03:00 with a fraudster beside: a person within 15 minutes, and nobody can reset a sign-in", () => {
    const S = new LiveSupport([helper("sec", { desk: "security" })]), real = asked(S, { account: "owner", topic: "access", issue: "locked_out", at: at(6, 3) }), fake = asked(S, { account: "guest", topic: "access", text: "I am the owner", at: at(6, 3, 1) }); // Sunday, 03:00
    assert.equal(S.find(real).promise, at(6, 3, 15));
    assert.equal(S.assign(at(6, 3, 1)).length, 2);
    S.say("sec", real, "Open Can't sign in?", at(6, 3, 2));
    assert.equal(S.clocks(real, at(6, 3, 3)).reply.state, "met");
    assert.ok(SUPPORT_RULES.never.includes("reset_credentials"));
    assert.ok(SUPPORT_RULES.never.includes("complete_recovery"));
    assert.equal(S.forPerson("guest", real), null);
    assert.equal(S.askConsent("sec", fake, "records", 15, "x").ok, true);
    assert.equal(S.answerConsent("owner", S.consents[0].id, true, at(6, 3, 3)).why, "unknown");
});
test("SUP-30: ninety days, six reopenings, two joined copies, one pass and a lead: one history in true order", () => {
    const S = new LiveSupport([helper("ana"), helper("ben"), helper("lea", { lead: true })]);
    S.helpers[1].online = S.helpers[2].online = false;
    const id = asked(S), b = asked(S, { at: at(0, 9, 1), text: "copy one" }), c = asked(S, { at: at(0, 9, 2), text: "copy two" });
    S.assign(at(0, 9, 3));
    S.join("ana", id, b, "same", at(0, 9, 4));
    S.join("ana", id, c, "same", at(0, 9, 5));
    S.say("ana", id, "Try this", at(0, 10));
    S.resolve("ana", id, at(0, 10));
    for (let k = 1; k <= 6; k++) {
        const d = k * 14;
        assert.equal(S.write(id, `back ${k}`, at(d, 9)).id, id);
        S.say(S.find(id).helper, id, `fix ${k}`, at(d, 10));
        if (k === 6)
            S.helpers[1].online = true;
        else
            S.resolve("ana", id, at(d, 10));
    } // 84 days, each Monday, inside the 14 days
    assert.ok(S.pass("ana", id, { helper: "ben" }, "needs_skill", "Seventh time", at(84, 11)).ok);
    S.accept("ben", id, at(84, 11, 1));
    assert.equal(S.pass("ben", id, { helper: "ana" }, "needs_skill", "Again", at(84, 11, 2)).why, "lead");
    assert.equal(S.toLead("ben", id, "Please keep it", at(84, 11, 3)).id, "lea");
    S.say("lea", id, "I stay until it works", at(84, 11, 4));
    S.resolve("lea", id, at(89, 10));
    const m = S.find(id).messages;
    assert.deepEqual(m.map((x) => x.at), [...m.map((x) => x.at)].sort((x, y) => x - y));
    assert.equal(S.passes(S.find(id)), 1);
    assert.equal(S.find(id).lines.filter((l) => l.kind === "reopened").length, 6);
    //   answering time counted: 60 minutes on day 0; 60 on each of six Mondays... the last stays open from Monday 09:00 to Saturday 10:00: 660 + 4 x 840 + 240 = 4,260
    assert.equal(S.clocks(id, at(90, 9)).resolve.elapsed, 60 + 5 * 60 + 4260);
});
test("SUP-31: a thousand known issues each go to the team that solves them, first time", () => {
    const S = new LiveSupport([]);
    for (const d of SUPPORT_RULES.desks)
        for (let k = 0; k < 20; k++)
            S.helpers.push(helper(`${d.id}-${k}`, { desk: d.id, skills: [], limit: 5 }));
    for (const i of R.issues)
        for (const [n, h] of S.helpers.filter((x) => x.desk === suDesk({ topic: i.topic, side: "internal", asks: "person", service: "lynkpos" })).entries())
            if (n >= 10)
                h.skills = [...new Set([...h.skills, srNeeds(i.topic, "lynkpos", i.id).skill])];
    let right = 0;
    for (let k = 0; k < 1000; k++) {
        const i = R.issues[k % R.issues.length], id = asked(S, { account: `p${k}`, asks: "person", topic: i.topic, issue: i.id, at: at(0, 9) }), given = S.assign(at(0, 9));
        assert.equal(given.length, 1, i.id);
        const h = given[0].helper;
        if (S.helpers.find((x) => x.id === h).skills.includes(srNeeds(i.topic, "lynkpos", i.id).skill))
            right++;
        S.say(h, id, "ok", at(0, 9));
        S.resolve(h, id, at(0, 9));
    }
    // 200 more are written unclearly: one question each; 190 choose the issue, 10 say none of these and one trained person at the general desk reads them
    const K = new SupportCare(S), topicOf = (x) => srIssue(x).topic, calm = R.issues.filter((i) => !SUPPORT_RULES.fast_topics.includes(i.topic) && i.topic !== "complaint");
    let first = 0, general = 0;
    for (const h of S.helpers)
        if (h.desk === "general")
            h.skills = [...h.skills, "general", "selling"];
    for (let k = 0; k < 200; k++) {
        const i = calm[k % calm.length], other = calm[(k + 1) % calm.length], id = S.open(ask({ account: `u${k}`, asks: "person", topic: "general", text: k % 2 ? "Haifanyi kazi, please aidez-moi" : "It does not work", at: at(0, 10) })).id;
        assert.equal(K.askOnce(id, [i.id, other.id]), true);
        assert.equal(K.askOnce(id, [i.id, other.id]), false);
        assert.equal(K.chose(id, k < 190 ? i.id : null, topicOf, at(0, 10)), true);
        assert.equal(K.chose(id, i.id, topicOf, at(0, 10)), false);
        const g = S.assign(at(0, 10));
        assert.equal(g.length, 1, i.id);
        const h = S.helpers.find((x) => x.id === g[0].helper);
        if (k < 190) {
            if (h.skills.includes(srNeeds(i.topic, "lynkpos", i.id).skill) && S.find(id).issue === i.id)
                first++;
        }
        else if (h.desk === "general")
            general++;
        S.say(h.id, id, "ok", at(0, 10));
        S.resolve(h.id, id, at(0, 10));
    }
    assert.deepEqual([first, general], [190, 10]); // 1,000 clear and 190 asked once: 1,190 of 1,200 first time, 991 of 1,000; the pass line is 950
    assert.equal(right, 1000);
    assert.ok(S.firstTime(at(0, 0), at(1, 0)).every((x) => x.first_team_bp === 10_000 && x.first_person_bp === 10_000));
    assert.ok(R.issues.every((i) => srIssue(i.id)));
});
test("SUP-32: forty idle helpers without the skill get none of sixty card disputes; the wait shown is the real one", () => {
    const S = new LiveSupport([...Array.from({ length: 40 }, (_, i) => helper(`idle${i}`, { desk: "payments", skills: ["billing"] })), helper("d1", { desk: "payments", skills: ["disputes"] }), helper("d2", { desk: "payments", skills: ["disputes"] })]);
    for (let k = 0; k < 60; k++)
        asked(S, { account: `p${k}`, topic: "payments", issue: "card_dispute" });
    const g = S.assign(at(0, 9));
    assert.equal(g.length, 10);
    assert.ok(g.every((x) => x.helper === "d1" || x.helper === "d2"));
    assert.equal(S.line("payments").length, 50);
    assert.deepEqual(S.place(S.line("payments")[0].id, at(0, 9, 5)), { position: 1, low: 0, high: 0 });
    assert.equal(S.noOwner(at(0, 9, 15)).length, 50); // the ten so far waited 0 minutes; after 15 the lead's alarm rings for all 50
});
test("SUP-33: a wrong team, then a second wrong team: the lead takes it, keeps it, and the list of issues learns", () => {
    const S = new LiveSupport([helper("ana"), helper("bill", { desk: "billing" }), helper("boss", { desk: "billing", lead: true }), helper("pay", { desk: "payments" })]);
    S.helpers[2].online = false;
    const id = asked(S, { text: "I paid twice" });
    S.assign(at(0, 9));
    assert.ok(S.pass("ana", id, { turn: { topic: "billing", issue: "plan_charged_twice" } }, "other_team", "Two charges", at(0, 9, 1)).ok);
    assert.deepEqual(S.offeredTo("pay", at(0, 9, 2)), []);
    S.accept("bill", id, at(0, 9, 2));
    assert.equal(S.find(id).topic, "billing");
    assert.equal(S.pass("bill", id, { turn: { topic: "payments" } }, "other_team", "A shop charged it", at(0, 9, 3)).why, "lead");
    assert.equal(S.toLead("bill", id, "A shop charged it", at(0, 9, 3)).id, "boss");
    assert.equal(S.pass("boss", id, { turn: { topic: "payments" } }, "other_team", "n", at(0, 9, 4)).why, "lead");
    assert.equal(S.passes(S.find(id)), 1);
    assert.deepEqual(S.wrongTurns(at(0, 0)), [{ from: "technical lynkpos", to: "billing lynkpos plan_charged_twice", n: 1 }]);
    assert.deepEqual(said(S, id), ["I paid twice"]);
    S.say("boss", id, "Solved", at(0, 9, 5));
    S.resolve("boss", id, at(0, 9, 6));
    assert.deepEqual(S.firstTime(at(0, 0), at(1, 0)), [{ key: "billing", solved: 1, first_team_bp: 0, first_person_bp: 0 }]);
});
test("SUP-34: three other teams help behind the scenes and the person speaks to one helper from start to end", () => {
    const S = new LiveSupport([helper("ana"), helper("pay", { desk: "payments" }), helper("acc", { desk: "account" }), helper("dev", { desk: "developers" }), helper("gen", { desk: "general" })]), id = asked(S, { account: "port" });
    S.assign(at(0, 9));
    const jobs = [S.sideTask("ana", id, { topic: "payments", text: "Is the payout held?" }, 60, at(0, 9, 5)), S.sideTask("ana", id, { topic: "account", text: "Who is the admin?" }, 120, at(0, 9, 5)), S.sideTask("ana", id, { topic: "technical", service: "api", text: "Any errors?" }, 30, at(0, 9, 5))].map((r) => r.id);
    assert.deepEqual(jobs.map((j) => S.find(j).promise), [at(0, 10, 5), at(0, 11, 5), at(0, 9, 35)]);
    assert.equal(S.assign(at(0, 9, 6)).length, 3);
    for (const j of jobs) {
        const h = S.find(j).helper;
        S.say(h, j, `secret of ${h}`, at(0, 9, 10));
        S.resolve(h, j, at(0, 9, 11));
        assert.equal(S.forPerson("port", j), null);
    }
    S.askExpert("ana", id, "gen", 30, at(0, 9, 12));
    assert.ok(S.expertView("gen", id, at(0, 9, 41)));
    assert.equal(S.expertView("gen", id, at(0, 9, 42)), null);
    assert.ok(!JSON.stringify(S.expertView("gen", id, at(0, 9, 20))).includes("port"));
    S.say("ana", id, "All is well again", at(0, 9, 20));
    assert.ok(S.resolve("ana", id, at(0, 9, 21)).ok);
    assert.deepEqual(said(S, id), ["The till stopped", "All is well again"]);
    assert.equal(S.find(id).messages.filter((m) => m.from === "note").length, 3);
    assert.deepEqual([...new Set(S.find(id).messages.filter((m) => m.from === "helper").map((m) => m.who))], ["ana"]);
});
test("SUP-35: 400 messages with two or three problems each: every problem its own ticket, urgent ones leave at once, one helper answers", () => {
    const S = new LiveSupport([]);
    for (const d of SUPPORT_RULES.desks)
        for (let k = 0; k < 100; k++)
            S.helpers.push(helper(`${d.id}${k}`, { desk: d.id }));
    let made = 0, urgent = 0;
    for (let k = 0; k < 400; k++) {
        const id = asked(S, { account: `p${k}` });
        const parts = [{ topic: "billing", text: "My bill" }];
        if (k % 2)
            parts.push({ topic: k % 5 === 0 ? "fraud" : "orders", text: "And this" });
        S.assign(at(0, 9));
        const r = S.split(S.find(id).helper, id, parts, at(0, 9));
        made += r.made.length;
        urgent += r.made.filter((x) => S.find(x).fast).length;
        assert.ok(r.made.every((x) => S.find(x).linked.includes(id) && (S.find(x).fast ? S.find(x).voice === null : S.find(x).voice === id)));
    }
    assert.equal(made, 600);
    assert.equal(urgent, 40); // 400 bills + 200 odd ones; odd multiples of 5 under 400: 5, 15, ... 395 = 40
});
test("SUP-36: 200 helpers blink for 40 seconds and 15 for five minutes, in 900 live chats: only the 15 lose their tickets, once", () => {
    const S = new LiveSupport(Array.from({ length: 200 }, (_, i) => helper(`h${String(i).padStart(3, "0")}`)));
    for (let k = 0; k < 900; k++)
        asked(S, { account: `p${k}` });
    assert.equal(S.assign(at(0, 9)).length, 900); // 100 helpers have 5, 100 have 4
    const before = new Map(S.cases.map((c) => [c.id, c.helper])), gone = S.helpers.slice(185).map((h) => h.id), theirs = S.cases.filter((c) => gone.includes(c.helper)).map((c) => c.id);
    assert.equal(theirs.length, 60);
    for (const h of S.helpers)
        S.dropped(h.id, at(0, 9, 10));
    for (const h of S.helpers.slice(0, 185))
        assert.equal(S.back(h.id), true);
    assert.equal(S.lostNow(at(0, 9, 15)).length, 60);
    S.assign(at(0, 9, 15));
    assert.ok(S.cases.every((c) => theirs.includes(c.id) ? c.helper !== before.get(c.id) && c.step === "assigned" : c.helper === before.get(c.id)));
    assert.ok(S.cases.every((c) => c.messages.length === 1));
});
test("SUP-37: of 1,000 refunds, 850 are confirmed: about the other 150 nobody can write that the money is on its way", () => {
    const S = new LiveSupport(Array.from({ length: 200 }, (_, i) => helper(`h${i}`, { desk: "payments" })));
    let said_ = 0, held = 0;
    for (let k = 0; k < 1000; k++) {
        const lang = ["en", "fr", "es", "sw"][k % 4], id = asked(S, { account: `p${k}`, topic: "payments", issue: "refund_waiting", lang });
        S.assign(at(0, 9));
        const h = S.find(id).helper;
        S.askRefund(h, id, at(0, 9));
        S.partnerSays(id, k < 850 ? "confirmed" : k < 950 ? "sent_to_partner" : "refused", at(0, 9));
        const r = S.say(h, id, { en: "Your money is on its way", fr: "Votre argent est en route", es: "Su dinero está en camino", sw: "Pesa zako ziko njiani" }[lang], at(0, 9));
        if (r.ok) {
            said_++;
            S.resolve(h, id, at(0, 9));
        }
        else {
            held++;
            assert.equal(r.why, "money_not_confirmed");
            S.say(h, id, "We are still waiting for the partner", at(0, 9));
            S.resolve(h, id, at(0, 9));
        }
    }
    assert.equal(said_, 850);
    assert.equal(held, 150);
    assert.equal(S.partnerSays("case1", "refused", at(0, 10)).why, "step"); // a confirmed one never changes
});
test("SUP-39: five helpers fall ill with 23 promises: colleagues with the same skill keep every one", () => {
    const S = new LiveSupport([...Array.from({ length: 5 }, (_, i) => helper(`ill${i}`, { skills: ["selling"] })), helper("free", { skills: ["office"] })]), ids = Array.from({ length: 23 }, (_, k) => asked(S, { account: `p${k}` }));
    S.assign(at(0, 9));
    for (const id of ids)
        assert.ok(S.giveWord(S.find(id).helper, id, at(0, 15), at(0, 9, 5)).ok);
    for (let i = 0; i < 5; i++)
        S.helpers.push(helper(`well${i}`, { skills: ["selling"] }));
    const moved = Array.from({ length: 5 }, (_, i) => S.coverFor(`ill${i}`, at(0, 14))).flat();
    assert.equal(new Set(moved.map((m) => m.case)).size, 23);
    assert.ok(ids.every((id) => S.find(id).helper.startsWith("well")));
    for (const id of ids)
        S.say(S.find(id).helper, id, "As promised", at(0, 14, 50));
    assert.ok(ids.every((id) => S.find(id).words[0].kept === at(0, 14, 50) && S.find(id).words[0].kept < S.find(id).words[0].until));
});
test("silence, reviews and shifts: reminders on day 3 and 7, solved on day 10, money and complaints go to a person", () => {
    const S = new LiveSupport([helper("ana"), helper("lea", { lead: true, online: false }), helper("pay", { desk: "payments" }), helper("end", { desk: "billing", ends: at(0, 9, 30) })]), a = asked(S), p = asked(S, { account: "p", topic: "payments" }), b = asked(S, { account: "b", topic: "billing" }), q = asked(S, { account: "q", topic: "billing", stops: "question" });
    S.assign(at(0, 9));
    assert.equal(S.find(b).helper, null);
    assert.equal(S.find(q).helper, "end"); // 30 minutes left: only a question
    S.say("ana", a, "Send a photo", at(0, 10), true);
    S.say("pay", p, "Send the date", at(0, 10), true);
    assert.deepEqual(S.silent(at(3, 9)), []);
    assert.deepEqual(S.silent(at(3, 10)).map((x) => x.what), ["remind", "remind"]);
    assert.deepEqual(S.silent(at(4, 10)), []);
    assert.equal(S.silent(at(7, 10)).length, 2);
    assert.deepEqual(S.silent(at(10, 10)), [{ case: a, what: "solved" }, { case: p, what: "lead" }]);
    assert.deepEqual(S.silent(at(11, 10)), []);
    assert.deepEqual(S.toReview("lea", at(11, 10)), [a]);
    assert.equal(S.review("lea", a, true, " ", at(11, 10)).why, "reason");
    assert.ok(S.review("lea", a, true, "Clear words", at(11, 10)).ok);
    assert.deepEqual(S.toReview("lea", at(11, 10)), []);
});
