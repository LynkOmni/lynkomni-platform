/** LynkCheck's review desk agrees with core/check_desk.py on every step of every run, and its screen keeps its rules. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CheckDesk } from "../src/checkdesk.js";
import { checkDeskAct, checkDeskHtml, checkDeskInput, newCrView } from "../src/checkdeskview.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/check-desk.v1.json", import.meta.url), "utf8"));
const L = { t: (k, v = {}) => `${k}${Object.keys(v).length ? `(${Object.values(v).join("|")})` : ""}`, esc: (s) => s, lang: "en", service: (s) => s, person: (p) => p, when: (m) => String(m) };
const T = 29_000_000, LESSONS = [{ topic: "fake", service: "lynkfiles", signs: { reported: 9 }, outcome: "not_fine" }];
const desk = (again = false) => { const d = new CheckDesk({ ada: "check_lead", ben: "check_reviewer", cyr: "check_reviewer", new: "check_reviewer", ola: "owner" }, () => again); for (const p of ["ada", "ben", "cyr"])
    for (let n = 0; n < 10; n++)
        d.train(p, true); return d; };
test("every step of every run", () => {
    let n = 0;
    for (const run of V.runs) {
        const d = new CheckDesk(V.people, (id) => Number(id.slice(1)) % 3 === 0);
        for (const p of ["ada", "ben", "cyr"])
            for (let k = 0; k < 10; k++)
                d.train(p, true);
        for (const s of run.steps) {
            const f = d[s.do];
            assert.deepEqual(f.apply(d, s.with), s.out, `${s.do} ${JSON.stringify(s.with)}`);
            n += 1;
        }
        assert.deepEqual([...d.cases.values()], run.end);
        assert.deepEqual(d.inTime(0, run.at + 1), run.in_time);
        assert.deepEqual(d.board(run.at), run.board);
    }
    assert.ok(n > 400);
});
test("one case at a time, with every step needed before a decision", () => {
    const d = desk(), st = newCrView(), go = (a, me = "ben", online = true) => { checkDeskAct(d, st, L.t, me, online, T, LESSONS, a); return st.msg?.text; }, html = (me = "ben", role = "check_reviewer") => checkDeskHtml(d, L, st, me, role, T, LESSONS);
    d.open("secret-id", "fake", "lynkfiles", { reported: 4 }, T);
    assert.doesNotMatch(html(), /crv_s_reported|secret-id/);
    assert.equal(go("crv:next", "ben", false), "offline");
    go("crv:next");
    assert.match(html(), /crv_s_reported\(4\)/);
    assert.doesNotMatch(html(), /secret-id/);
    assert.doesNotMatch(html(), /crv_waiting/);
    assert.equal(go("crv:decide"), "crv_choose");
    assert.equal(checkDeskInput(st, "crv:out", "fine"), "chosen");
    assert.equal(go("crv:decide"), "crv_before");
    checkDeskInput(st, "crv:tick:source", "on", true);
    assert.equal(go("crv:decide"), "crv_choose");
    checkDeskInput(st, "crv:reason", "match");
    assert.equal(go("crv:decide"), "aw_need");
    checkDeskInput(st, "crv:words", "The school said so");
    assert.equal(go("crv:decide"), "cc_ok");
    assert.equal(d.cases.get("secret-id").state, "closed");
    assert.equal(st.words, "");
    assert.equal(go("crv:next"), "crv_none");
});
test("the second person is never told it is a second look", () => {
    const d = desk(true), st = newCrView();
    d.open("a", "fake", "lynkfiles", { reported: 4 }, T);
    d.next("ben", T);
    const first = checkDeskHtml(d, L, st, "ben", "check_reviewer", T, LESSONS);
    d.decide("ben", "a", "fine", "match", "w", ["source"], T);
    d.next("cyr", T);
    const second = checkDeskHtml(d, L, st, "cyr", "check_reviewer", T, LESSONS);
    assert.equal(second.replace(/crv_due\(\d+\)/, ""), first.replace(/crv_due\(\d+\)/, ""));
});
test("training first, and the board only for the lead and the owner", () => {
    const d = desk(), st = newCrView();
    d.open("a", "issuer", "lynkacademy", { new_issuer: 1 }, T);
    const act = (a) => { checkDeskAct(d, st, L.t, "new", true, T, LESSONS, a); };
    assert.match(checkDeskHtml(d, L, st, "new", "check_reviewer", T, LESSONS), /crv_training/);
    act("crv:learn:fine");
    assert.match(checkDeskHtml(d, L, st, "new", "check_reviewer", T, LESSONS), /crv_l_wrong\(crv_o_not_fine\)/);
    for (let n = 0; n < 9; n++) {
        act("crv:lesson");
        act("crv:learn:not_fine");
    }
    assert.equal(st.msg?.text, "crv_l_done");
    act("crv:next");
    assert.equal(d.cases.get("a").holder, "new");
    assert.match(checkDeskHtml(d, L, st, "ola", "owner", T, LESSONS), /crv_waiting/);
    assert.equal(checkDeskHtml(d, L, st, "noor", "feedback_lead", T, LESSONS), "");
});
