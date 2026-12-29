/** The feedback desk in the Control Center (FEEDBACK UPDATE 115, build section 12): every figure here is worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ccAlertsHtml, ccDeskAct, ccDeskHtml, ccDeskInput, ccDrops, newCcView } from "../src/ideasdesk.js";
import { LiveIdeas } from "../src/ideaslive.js";
const DAY = 86400000, HOUR = 3600000, NOW = 1000 * DAY;
const t = (k, v = {}) => `${k}${Object.values(v).length ? `(${Object.values(v).join("|")})` : ""}`;
const L = { t, esc: (s) => s, lang: "en", day: (at) => `d${Math.floor(at / DAY)}`, service: (s) => s, country: (c) => c, title: (i) => i.title };
const team = () => { const D = new LiveIdeas(); D.staff.set("noor", "feedback_lead"); D.staff.set("ben", "feedback_staff"); return D; };
const add = (D, who, title, at, pub = true) => { const r = D.suggest(who, { kind: "idea", service: "lynkpos", title, text: "", lang: "en", country: "RW", public: pub }, at); assert.ok(r.ok && "id" in r.value); return r.value.id; };
test("the lists: what waits for the check, what has no answer after 72 hours, a status, and never a copy that was joined", () => {
    const D = team(), old = add(D, "a", "Old idea", NOW - 4 * DAY), fresh = add(D, "b", "New idea", NOW - DAY), quiet = add(D, "c", "Private idea", NOW - 5 * DAY, false);
    const ids = (w) => { const r = D.deskList("ben", w, NOW); assert.ok(r.ok); return r.value.map((i) => i.id); };
    assert.deepEqual(ids("check"), [old, fresh]);
    assert.deepEqual(ids("reply"), [quiet, old]);
    assert.equal(ids("all").length, 3);
    D.merge("ben", fresh, old, NOW);
    assert.deepEqual(ids("check"), [old]);
    assert.equal(D.moderate("ben", fresh, true, NOW).ok, false);
    assert.equal(D.deskList("a", "all", NOW).ok, false);
});
test("the desk moves an idea: a note first, Done its version, Not planned its reason, and offline nothing is written", () => {
    const D = team(), id = add(D, "a", "Split a bill", NOW - DAY), st = newCcView("noor");
    st.open = id;
    assert.ok(ccDeskAct(D, st, t, false, NOW, `cc:move:${id}`));
    assert.equal(D.get(id).status, "under_review");
    assert.equal(st.msg.level, "error");
    ccDeskAct(D, st, t, true, NOW, `cc:move:${id}`);
    assert.equal(st.msg.text, "cc_need_note");
    assert.deepEqual(st.msg.fix.focus, "cc_note");
    assert.equal(ccDeskInput(D, st, NOW, "cc:to", "not_planned"), "chosen");
    assert.equal(ccDeskInput(D, st, NOW, "cc:note", "Thank you"), "typed");
    ccDeskAct(D, st, t, true, NOW, `cc:move:${id}`);
    assert.equal(st.msg.text, "cc_need_reason");
    assert.match(ccDeskHtml(D, L, st, NOW, null), /value="Thank you"/);
    st.to = "planned";
    ccDeskAct(D, st, t, true, NOW, `cc:move:${id}`);
    assert.equal(D.get(id).status, "planned");
    assert.equal(st.msg.text, "cc_ok_told");
    st.f["note"] = "Started";
    ccDeskAct(D, st, t, true, NOW, `cc:move:${id}`);
    assert.equal(D.get(id).status, "in_progress");
    st.f["note"] = "Here it is";
    ccDeskAct(D, st, t, true, NOW, `cc:move:${id}`);
    assert.equal(st.msg.text, "cc_need_version");
    st.f["version"] = "1.4.0";
    ccDeskAct(D, st, t, true, NOW, `cc:move:${id}`);
    assert.equal(D.get(id).status, "done");
    assert.doesNotMatch(ccDeskHtml(D, L, st, NOW, null), /cc:move:/);
});
test("labels go on and off, a leader's gap names it, and nobody outside the team sees or sets one", () => {
    const D = team(), id = add(D, "a", "Split a bill", NOW), st = newCcView("ben");
    st.open = id;
    ccDeskAct(D, st, t, true, NOW, "cc:label:leader_gap");
    assert.equal(st.msg.text, "cc_need_gap");
    st.f["gap"] = "Bill splitting";
    ccDeskAct(D, st, t, true, NOW, "cc:label:leader_gap");
    ccDeskAct(D, st, t, true, NOW, "cc:label:quick_win");
    assert.match(ccDeskHtml(D, L, st, NOW, null), /cc_l_leader_gap: Bill splitting/);
    ccDeskAct(D, st, t, true, NOW, "cc:label:quick_win");
    const now = D.labels("ben", id);
    assert.ok(now.ok);
    assert.deepEqual(now.value, [{ tag: "leader_gap", ref: "Bill splitting" }]);
    assert.equal(D.labels("a", id).ok, false);
    assert.equal(D.untag("a", id, "leader_gap").ok, false);
    assert.equal(ccDeskHtml(D, L, newCcView("a"), NOW, null).includes("Split a bill"), false);
});
test("joining a copy: the desk opens the idea it joined, with both votes", () => {
    const D = team(), a = add(D, "a", "Split a bill", NOW), b = add(D, "b", "Share the bill", NOW), st = newCcView("ben");
    st.open = b;
    ccDeskAct(D, st, t, true, NOW, `cc:join:${b}`);
    assert.equal(st.msg.text, "cc_choose_one");
    ccDeskInput(D, st, NOW, "cc:into", a);
    ccDeskAct(D, st, t, true, NOW, `cc:join:${b}`);
    assert.equal(st.open, a);
    assert.equal(D.get(a).votes.size, 2);
});
test("the recommend score: 11 at 9 or 10, 5 at 8, 4 at 5 is 35; once a year each; under 5 people nothing; it leaves with the person", () => {
    const D = team();
    for (let n = 0; n < 20; n++)
        assert.ok(D.recommend(`p${n}`, n < 11 ? 9 + (n % 2) : n < 16 ? 8 : 5, NOW - 10 * DAY).ok);
    assert.deepEqual(D.recommendScore("ben", NOW), { ok: true, value: { n: 20, score: 35 } });
    assert.equal(D.recommendScore("p1", NOW).ok, false);
    assert.equal(D.recommend("p0", 1, NOW).ok, false);
    assert.equal(D.recommend("q", 11, NOW).ok, false);
    assert.equal(D.recommend("q", 7.5, NOW).ok, false);
    assert.deepEqual(D.recommendScore("ben", NOW + 355 * DAY), { ok: true, value: null });
    assert.ok(D.recommend("p0", 0, NOW + 355 * DAY).ok);
    assert.equal(D.download("p1").recommend.score, 10);
    D.leave("p1");
    assert.equal(D.download("p1").recommend, undefined);
    const E = team();
    [0, 6, 6, 7, 9, 3].forEach((s, n) => E.recommend(`e${n}`, s, NOW));
    assert.deepEqual(E.recommendScore("noor", NOW), { ok: true, value: { n: 6, score: -50 } }); // (1 - 4) of 6
    assert.equal(E.mayAsk("e0", { now: NOW + DAY, accountSince: 0, uses: 99, screen: "home" }), false);
});
test("alerts: 20 low ratings in half an hour, and one line for each service whose ratings dropped", () => {
    const D = team();
    for (let n = 0; n < 6; n++) {
        D.rate(`o${n}`, "lynkpos", 5, { service: "lynkpos", country: "RW" }, NOW - 9 * DAY);
        D.rate(`n${n}`, "lynkpos", 3, { service: "lynkpos", country: "RW" }, NOW - 2 * HOUR);
    }
    assert.ok(D.ratingDrops(NOW).length > 1);
    assert.deepEqual(ccDrops(D, NOW).map((x) => [x.service, x.split, x.before100, x.now100]), [["lynkpos", "all", 500, 300]]);
    assert.doesNotMatch(ccAlertsHtml(D, L, NOW), /cc_alert_many\(/);
    for (let n = 0; n < 20; n++)
        D.rate(`z${n}`, "lynkpos", 1, { service: "lynkpos" }, NOW - n * 60000);
    assert.match(ccAlertsHtml(D, L, NOW), /cc_alert_many\(lynkpos\|20\|30\)/);
});
test("ratings are read once when the page is opened, each look logged, small groups never shown; the week only for the lead", () => {
    const D = team();
    for (let n = 0; n < 8; n++)
        D.rate(`p${n}`, "lynkpos", n < 4 ? 5 : 4, { service: "lynkpos", country: n < 6 ? "RW" : "KE" }, NOW - HOUR);
    const st = newCcView("ben");
    ccDeskAct(D, st, t, true, NOW, "cc:tab:ratings");
    const looks = D.views.length;
    assert.equal(looks, 3);
    const h = ccDeskHtml(D, L, st, NOW, { n: 38, average100: 442 });
    ccDeskHtml(D, L, st, NOW, null);
    assert.equal(D.views.length, looks);
    assert.match(h, /cc_avg\(4\.50\)/);
    assert.match(h, /cc_avg\(4\.42\)/);
    assert.match(h, /<span>RW<\/span>/);
    assert.doesNotMatch(h, /<span>KE<\/span>/);
    assert.doesNotMatch(h, /p0|p7/);
    assert.doesNotMatch(h, /cc:tab:week/);
    ccDeskAct(D, st, t, true, NOW, "cc:tab:week");
    assert.equal(st.tab, "ideas");
    const lead = newCcView("noor");
    ccDeskAct(D, lead, t, true, NOW, "cc:tab:week");
    assert.match(ccDeskHtml(D, L, lead, NOW, null), /cc_new\(0\)/);
});
