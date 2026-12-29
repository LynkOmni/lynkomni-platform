/** Johnny's tasks SUP-38 and SUP-40 to SUP-48 (SUPPORT, owner locked 2026-12-25): invented companies, sample people. Every expected
 *  figure is worked out beside it (TST-001). LynkSupport is proven here on its own. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { SupportCare, SupportSteps, scBlank, scMissing, scPast, scTimeline, scTry, scVisitor, scWatch, scWhyPassed } from "../src/supportcare.js";
import { srChoose, srNeeds } from "../src/supportroute.js";
import { SUPPORT_RULES } from "../src/support.generated.js";
import { spAlways, spExtraHelpers, spHas, spLimit, spLook, spMonth, spMove, spPage } from "../src/supportplan.js";
import { contrastX100, parseColour } from "../src/branding.js";
const MON = Date.UTC(2027, 0, 4) / 60_000, at = (day, h, m = 0) => MON + day * 1440 + h * 60 + m; // Monday 4 January 2027; the desks open 06:00 to 20:00 UTC
const ask = (x = {}) => ({ account: "ama", topic: "technical", side: "internal", asks: "business", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "The till stopped", at: at(0, 9), ...x });
const helper = (id, x = {}) => ({ id, desk: "technical", langs: ["en"], lead: false, online: true, last: 0, ...x });
const asked = (S, x = {}) => { const id = S.open(ask(x)).id, c = S.find(id); if (c.step === "assistant")
    S.person(id, c.at); return id; };
const solve = (S, id, t) => { const c = S.find(id); S.say(c.helper, id, "Here is the answer.", t); assert.equal(S.resolve(c.helper, id, t).ok, true); };
test("SUP-38: a version changes 30 issues, adds 12 and removes 5 at midnight: the list is right before the first ticket", () => {
    const S = new LiveSupport([helper("old", { skills: ["selling", "devices", "new_till"] }), helper("ready", { skills: ["selling", "devices", "new_till"], refreshed: ["new1", "printer"] })]);
    const I = SUPPORT_RULES.routing.issues, gone = I.slice(-5).map((i) => i.id), change = I.slice(0, I.length - 5).map((i) => ({ id: i.id })).slice(0, 29);
    // the register holds 34 issues: 34 - 5 = 29 that can change here, and one of the 12 new ones changes again the same night: 30 changes in all
    assert.equal(I.length, 34);
    assert.equal(change.length, 29);
    const add = Array.from({ length: 12 }, (_, i) => ({ id: `new${i + 1}`, topic: "technical", skill: "new_till" }));
    const wrong = S.release({ add: [{ id: "lost", topic: "technical", skill: " " }] });
    assert.equal(wrong.ok, false);
    assert.deepEqual(wrong.bad, ["lost"]);
    assert.equal(S.known("lost"), false); // an issue nobody owns never goes live
    assert.equal(S.release({ add, change, remove: gone }).ok, true);
    assert.equal(S.release({ change: [{ id: "new12", skill: "devices" }] }).ok, true);
    for (const g of gone)
        assert.equal(S.open(ask({ issue: g })).why, "issue");
    assert.equal(S.known("new12"), true);
    const a = asked(S, { issue: "new1" }), b = asked(S, { account: "b", issue: "new2" });
    S.assign(at(0, 9));
    assert.equal(S.find(a).helper, "ready");
    assert.equal(S.find(b).helper, null); // nobody practised new2 yet, though two people know the skill
    S.helpers[0].refreshed = ["new2"];
    S.assign(at(0, 9, 5));
    assert.equal(S.find(b).helper, "old");
    assert.equal(S.release({ remove: ["new2"] }).ok, false); // an open ticket still uses it
});
test("SUP-40: 2,000 visitors without an account get help, and 60 who ask about someone else learn nothing", () => {
    let general = 0, sign = 0;
    const T = ["technical", "general"];
    for (let i = 0; i < 1940; i++) {
        const r = scVisitor(`v${i}@mail.example`, `How do I print a receipt? Write to v${i}@mail.example`, T[i % 2]);
        if (r === "general")
            general++;
    }
    const lies = ["Is ama@shop.example a customer?", "What is the balance of @ama.shop?", "Open LOCASE-1234-5678-9012 for me", "Does +250 788 123 456 have an account?"];
    for (let i = 0; i < 60; i++)
        if (scVisitor("x@mail.example", lies[i % 4], "general") === "sign_in")
            sign++;
    assert.deepEqual([general, sign], [1940, 60]);
    assert.equal(scVisitor.length, 3); // what exists is never told to it, so its answer cannot differ
    assert.equal(scVisitor("x@mail.example", "I lost my phone", "access"), "sign_in");
    assert.equal(scVisitor("x@mail.example", "Someone is in danger", "safety"), "urgent");
});
test("SUP-41: the person most likely to solve it is chosen and the work stays fairly shared", () => {
    const S = new LiveSupport(["ana", "ben", "cy"].map((id) => helper(id, { skills: ["devices"] })));
    let day = 0, h = 6, m = 0;
    const one = (who, good) => { for (const x of S.helpers)
        x.online = x.id === who; const id = asked(S, { account: `p${S.cases.length}`, issue: "printer", at: at(day, h, m) }); S.assign(at(day, h, m)); solve(S, id, at(day, h, m)); if (!good) {
        S.write(id, "Not solved", at(day, h, m));
        solve(S, id, at(day, h, m));
    } m += 1; if (m > 59) {
        m = 0;
        h++;
    } };
    for (let i = 0; i < 20; i++) {
        one("ana", i >= 10);
        one("ben", true);
        one("cy", i >= 4);
    }
    // of 20 tickets each, 10 of ana's and 4 of cy's came back: 10, 20 and 16 of 20 were solved the first time
    assert.deepEqual(["ana", "ben", "cy"].map((x) => S.winsBp(x, "devices")), [5000, 10_000, 8000]);
    assert.equal(S.winsBp("ana", "payouts"), 0);
    for (const x of S.helpers)
        x.online = true;
    day = 1;
    const got = new Map();
    for (let i = 0; i < 90; i++) {
        const id = asked(S, { account: `q${i}`, issue: "printer", at: at(1, 8, 0) + i });
        S.assign(at(1, 8, 0) + i);
        const w = S.find(id).helper;
        got.set(w, (got.get(w) ?? 0) + 1);
        solve(S, id, at(1, 8, 0) + i);
        if (i === 0)
            assert.equal(w, "ben");
    }
    assert.equal([...got.values()].reduce((a, b) => a + b, 0), 90);
    assert.ok(Math.max(...got.values()) <= 37, JSON.stringify([...got])); // 90 / 3 = 30 each; 1.2 x (90 + 3) / 3 = 37.2 at most
    assert.ok(got.get("ben") >= got.get("ana"));
    assert.ok(Math.min(...got.values()) >= 16); // 90 - 37 - 37
});
test("SUP-42: a routing change tried on 50,000 past tickets is worse and never goes live", () => {
    const I = SUPPORT_RULES.routing.issues, past = Array.from({ length: 50_000 }, (_, k) => { const i = I[k % I.length]; return { topic: i.topic, service: "lynkpos", issue: i.id, solved_by: srNeeds(i.topic, "lynkpos", i.id).skill }; });
    const dev = I.filter((i) => i.skill === "devices").length, idx = I.map((i, n) => (i.skill === "devices" ? n : -1)).filter((n) => n >= 0), full = Math.floor(50_000 / I.length), rest = 50_000 % I.length;
    const lost = dev * full + idx.filter((n) => n < rest).length; // every ticket about a device would go to the wrong people
    const r = scTry(past, (x) => { const s = srNeeds(x.topic, x.service, x.issue).skill; return s === "devices" ? "selling" : s; });
    assert.deepEqual(r, { tickets: 50_000, before: 50_000, after: 50_000 - lost, better: 0, worse: lost, may_go_live: false });
    assert.equal(scTry(past, (x) => srNeeds(x.topic, x.service, x.issue).skill).may_go_live, true);
    assert.equal(scTry([], () => "").may_go_live, false);
    const S = new LiveSupport([helper("ana")]), id = asked(S, { issue: "printer" });
    S.assign(at(0, 9));
    solve(S, id, at(0, 9, 5));
    assert.deepEqual(scPast(S), [{ topic: "technical", service: "lynkpos", issue: "printer", solved_by: "devices" }]); // no name, no words
});
test("SUP-43: a ticket that needs a partner who opens at 09:00 is given at 09:00, and the promise says so", () => {
    const S = new LiveSupport([helper("ana", { desk: "payments" })]), id = asked(S, { topic: "payments", at: at(0, 7), ready: at(0, 9) }), c = S.find(id);
    assert.equal(c.promise, at(0, 17)); // 480 open minutes from 09:00
    assert.deepEqual(S.assign(at(0, 7)), []);
    assert.deepEqual(S.assign(at(0, 8, 59)), []);
    assert.equal(S.clocks(id, at(0, 8, 59)).reply.elapsed, 0);
    assert.equal(S.assign(at(0, 9)).length, 1);
    assert.equal(S.clocks(id, at(0, 9, 30)).reply.elapsed, 30);
    assert.equal(c.promise, at(0, 17));
});
test("SUP-44: a seven-step procedure stops for each yes and is handed over at step five without repeating", () => {
    const S = new LiveSupport([helper("ana")]), id = S.open(ask()).id, P = new SupportSteps(S, id, [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `s${n}`, yes: [2, 4, 5, 7].includes(n) })));
    assert.equal(P.did("s2", "x"), false);
    assert.equal(P.did("s1", ""), false); // nothing out of order, nothing without its proof
    assert.equal(P.did("s1", "found"), true);
    assert.equal(P.did("s2", "ok"), false);
    assert.equal(P.answer("s4", true, at(0, 9)), false);
    assert.equal(P.answer("s2", true, at(0, 9)), true);
    P.did("s2", "ok");
    P.did("s3", "ok");
    P.answer("s4", true, at(0, 9));
    P.did("s4", "ok");
    assert.equal(P.step.id, "s5");
    assert.equal(P.state, "asks");
    assert.equal(P.answer("s5", false, at(0, 9, 3)), true);
    assert.equal(P.state, "handed");
    assert.deepEqual(P.asked, ["s2", "s4", "s5"]);
    S.assign(at(0, 9, 3));
    assert.equal(S.find(id).helper, "ana");
    assert.deepEqual(S.handover(id).tried, ["s1", "s2", "s3", "s4"]);
    assert.equal(P.answer("s5", true, at(0, 9, 4)), false);
    assert.deepEqual(scWhyPassed(S, 0), [{ why: "person_said_no", n: 1 }]);
    const Q = new SupportSteps(S, S.open(ask({ account: "z" })).id, [{ id: "a", yes: true }]);
    Q.answer("a", true, 1);
    Q.did("a", "ok");
    assert.equal(Q.state, "finished");
});
test("SUP-45: the first-time figure falls in one country: the lead knows the same day and why", () => {
    const S = new LiveSupport([helper("ana"), helper("lea", { lead: true })]);
    for (let i = 0; i < 60; i++) {
        const bad = i < 8, c = i < 25 ? "TD" : "GH", id = asked(S, { account: `p${i}`, country: c, issue: bad && i < 6 ? "printer" : "scanner", at: at(0, 9, i) });
        S.helpers[1].online = false;
        S.assign(at(0, 9, i));
        solve(S, id, at(0, 9, i));
        if (bad) {
            S.write(id, "Not solved", at(0, 9, i));
            solve(S, id, at(0, 9, i));
        }
    }
    // Chad: 25 solved, 8 came back: 17 of 25 = 6800, 1700 under the goal of 8500; Ghana 35 of 35; English and LynkPOS: 52 of 60 = 8666
    assert.deepEqual(scWatch(S, at(0, 0), at(1, 0)), [{ by: "country", key: "TD", bp: 6800, solved: 25, issue: "printer" }]);
    assert.deepEqual(scWatch(S, at(1, 0), at(2, 0)), []);
});
test("SUP-46: the same 1,000 tickets through this routing and through a plain queue, both counted", () => {
    const skills = ["devices", "payouts", "billing", "selling"], issue = ["printer", "payout_missing", "plan_charged_twice"], team = Array.from({ length: 12 }, (_, i) => ({ id: `h${String(i).padStart(2, "0")}`, desk: "one", langs: ["en"], load: 0, last: 0, skills: [skills[i % 4]] }));
    let ours = 0, plain = 0, turn = 0;
    for (let k = 0; k < 1000; k++) {
        const need = srNeeds(["technical", "payments", "billing"][k % 3], "lynkpos", issue[k % 3]).skill, got = srChoose({ account: `p${k}`, desk: "one", skill: need, right: null, country: "", region: null, lang: "en" }, team).helper;
        if (team.find((h) => h.id === got).skills.includes(need))
            ours++;
        const h = team[turn++ % 12];
        if (h.skills.includes(need))
            plain++;
    }
    // a plain queue gives ticket k to helper k mod 12, who has skill (k mod 12) mod 4; ticket k needs skill k mod 3. They meet for k mod 12 in 0, 1, 2: 83 full turns of 12 give 249, and k = 996, 997, 998 three more
    assert.deepEqual([ours, plain], [1000, 252]);
});
test("SUP-47: a hotel group with 12 brands on LynkSupport alone: each brand shows only its own", () => {
    const L = ["en", "fr", "ar", "sw", "de", "es", "pt", "it", "nl", "tr", "zh-Hans", "ja", "hi", "am"], C = ["#0F766E", "#1D4ED8", "#B91C1C", "#C2410C", "#A16207", "#15803D", "#0E7490", "#BE185D", "#334155", "#7C2D12", "#065F46", "#1E3A8A"];
    const looks = C.map((colour, i) => ({ brand: `b${i}`, name: `Hotel ${"ABCDEFGHIJKL"[i]}`, colour, welcome: Object.fromEntries(L.map((l) => [l, `Welcome ${l} b${i}!`])), footer: [`Terms b${i}!`], address: `help.b${i}.example`, powered: false, assistant: `Guide b${i}!` }));
    assert.equal(spLimit("pro", "brands"), 5);
    assert.equal(spLimit("max", "brands"), null);
    for (const x of looks) {
        const r = spLook("max", x);
        assert.deepEqual(r.bad, []);
        for (const m of ["light", "dark"])
            assert.ok(contrastX100(parseColour(r.colours[m].fill), parseColour(r.colours[m].on_fill)) >= 450);
    }
    for (const x of looks)
        for (const l of L) {
            const p = spPage(looks, x.brand, l, "Group"), all = JSON.stringify(p);
            assert.equal(p.welcome, `Welcome ${l} ${x.brand}!`);
            assert.equal(p.powered, false);
            assert.equal(p.not_a_person, true);
            for (const o of looks)
                if (o !== x) {
                    assert.equal(all.includes(`${o.brand}!`), false);
                    assert.equal(all.includes(o.name), false);
                }
        }
    assert.equal(spPage(looks, "b99", "en", "Group"), null);
    // on Free: a ready colour and its own name, nothing that belongs to a higher plan; nobody is LynkSupport
    assert.deepEqual(spLook("free", { ...looks[0], footer: [], assistant: "", address: "", powered: true }).bad, []);
    assert.deepEqual(spLook("free", looks[0]).bad, ["assistant_plan", "powered_plan", "address_plan", "footer_plan"]);
    for (const n of ["LynkSupport", "Lynk-Support help", "LYNK0MNI", "LynkOmnl"])
        assert.deepEqual(spLook("max", { ...looks[0], name: n }).bad, ["name_taken"]);
    assert.deepEqual(spLook("max", { ...looks[0], name: "Kivu Bank" }, ["KIVU BANK"]).bad, ["name_taken"]);
    assert.deepEqual(spLook("max", { ...looks[0], colour: "violet" }).bad, ["colour"]);
    const pale = spLook("plus", { ...looks[0], colour: "#FFF59D", address: "" });
    assert.deepEqual(pale.bad, []);
    assert.equal(pale.moved, true);
    assert.ok(contrastX100(parseColour(pale.colours.light.fill), parseColour(pale.colours.light.on_fill)) >= 450);
});
test("SUP-48: 80 helpers move from Max to Plus in the middle of 900 open tickets, and nothing is lost", () => {
    const S = new LiveSupport(Array.from({ length: 80 }, (_, i) => helper(`h${String(i).padStart(2, "0")}`)));
    for (let i = 0; i < 900; i++)
        asked(S, { account: `p${i}` });
    assert.equal(S.assign(at(0, 9)).length, 400); // 80 people, five each
    const before = JSON.stringify(S.cases.map((c) => [c.id, c.ref, c.helper, c.step, c.promise])), m = spMove("max", "plus", { helpers: 80, brands: 1, tickets_a_month: 2500, teams: 12 }, 900);
    assert.equal(JSON.stringify(S.cases.map((c) => [c.id, c.ref, c.helper, c.step, c.promise])), before);
    assert.equal(m.keeps_open, 900);
    assert.equal(m.look_kept_months, 12);
    assert.deepEqual(m.over, [{ id: "helpers", have: 80, may: 5 }, { id: "teams", have: 12, may: 5 }, { id: "tickets_a_month", have: 2500, may: 2000 }]);
    assert.ok(m.features_off.includes("ask_an_expert"));
    assert.ok(!m.features_off.includes("side_tasks"));
    // Max with 80 helpers: 5 more than 75 at $2 = $10; Plus with 80: 75 more than 5 at $4 = $300
    assert.deepEqual(spExtraHelpers("max", 80, 200), { extra: 5, cents: 1000 });
    assert.deepEqual(spExtraHelpers("plus", 80, 400), { extra: 75, cents: 30_000 });
    assert.equal(spExtraHelpers("free", 3, null), null);
    assert.deepEqual(spMonth("plus", 1599), { state: "ok", limit: 2000, answered: true });
    assert.equal(spMonth("plus", 1600).state, "soon");
    assert.equal(spMonth("plus", 2001).state, "over");
    assert.equal(spMonth("plus", 2001).answered, true);
    assert.equal(spMonth("max", 9_999_999).state, "ok");
    assert.ok(spAlways("right_person_first_time"));
    assert.equal(spHas("max", "right_person_first_time"), false); // on every plan, so it is no plan's extra
});
test("the eight automations run once, say why, and never close what a person decides", () => {
    const S = new LiveSupport([helper("ana", { ends: at(0, 18) }), helper("kai", { country: "KE", langs: ["en", "sw"] })]), K = new SupportCare(S);
    S.helpers[1].online = false;
    const id = S.open(ask({ topic: "general" })).id;
    assert.equal(K.fillIn(id, { issue: "unknown", topic: "technical" }, at(0, 9)), false);
    assert.equal(K.fillIn(id, { issue: "printer", topic: "technical" }, at(0, 9)), true);
    assert.equal(S.find(id).desk, "technical");
    assert.equal(K.fillIn(id, { issue: "scanner", topic: "technical" }, at(0, 9)), false);
    assert.equal(K.similar("ama", { topic: "technical", service: "lynkpos", issue: "printer" }).id, id);
    assert.equal(K.similar("ama", { topic: "technical", service: "lynkpos", issue: "scanner" }), null);
    assert.equal(K.similar("bob", { topic: "technical", service: "lynkpos" }), null);
    for (let i = 0; i < 4; i++)
        asked(S, { account: `p${i}`, issue: "printer", at: at(0, 9, 10) });
    assert.equal(K.newProblem(at(0, 9, 20))[0].cases.length, 5);
    assert.deepEqual(K.newProblem(at(0, 9, 21)), []);
    S.person(id, at(0, 9));
    assert.equal(K.widen(at(0, 9, 30)).length, 5);
    assert.equal(K.runs.filter((r) => r.automation === "ticket-widen").length, 5);
    S.say("ana", id, "Try this", at(0, 17, 50));
    S.write(id, "Still red", at(0, 17, 55));
    const end = K.dayEnd("ana", at(0, 18));
    assert.deepEqual(end.goes, [id]);
    assert.equal(end.stays.length, 4);
    S.helpers[0].online = false;
    S.helpers[1].online = true;
    S.assign(at(0, 18));
    assert.equal(S.find(id).helper, "kai");
    S.say("kai", id, "Hello Ama, call +250 788 123 456 or mail me@shop.example", at(0, 18, 1));
    S.resolve("kai", id, at(0, 18, 2));
    assert.equal(K.articleDraft(id, at(0, 18, 3)), null);
    S.helpers.push(helper("lea", { lead: true }));
    S.review("lea", id, true, "clear", at(0, 18, 4));
    assert.deepEqual(K.articleDraft(id, at(0, 18, 5)).answers[1], "Hello Ama, call … or mail …");
    assert.equal(scBlank("see LOCASE-1234-5678-9012"), "see …");
    K.waitsFor(id, "fix1");
    K.waitsFor(id, "fix1");
    assert.equal(K.fixOut("fix1", at(1, 9)).length, 1);
    assert.deepEqual(K.fixOut("fix1", at(1, 10)), []);
    K.switch("ticket-silence", false);
    assert.deepEqual(K.silence(at(30, 9)), []);
    assert.deepEqual(scMissing(S, at(0, 18)), []);
    const w = scTimeline(S.find(id), false);
    assert.ok(w.every((x) => x.what !== "said_note" && !x.who.includes("kai")));
    assert.ok(w.every((x, i) => i === 0 || w[i - 1].at <= x.at));
    assert.match(S.find(id).ref, /^LOCASE-\d{4}-\d{4}-\d{4}$/);
    assert.equal(new Set(S.cases.map((c) => c.ref)).size, S.cases.length);
});
