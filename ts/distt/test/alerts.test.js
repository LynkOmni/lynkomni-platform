import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alertCalling, alertCards, alertMay, alertOften, alertOrder, alertPublic, alertSound, alertState } from "../src/alerts.js";
import { AlertBell, alertCardHtml, alertListHtml, alertNoteHtml, alertRead } from "../src/alertcard.js";
import { LiveSentry } from "../src/sentrylive.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/alerts.v1.json", import.meta.url), "utf8"));
const EN = JSON.parse(readFileSync(new URL("../../../web/alerts/strings.en.json", import.meta.url), "utf8"));
const t = (k, v = {}) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => String(v[x] ?? ""));
test("the alert rules agree with the Python reference", () => {
    for (const c of V.states)
        assert.deepEqual(alertState(c.rule, c.steps, c.line, c.now, c.everyone), c.expect);
    for (const c of V.may) {
        const s = V.states[c.state];
        assert.equal(alertMay(c.what, s.expect, c.by, c.o), c.expect);
    }
    for (const c of V.lists) {
        assert.deepEqual(alertOrder(c.alerts).map((a) => a.id), c.order);
        assert.deepEqual(alertCards(c.alerts).map((x) => ({ about: x.about, alerts: x.alerts.map((a) => a.id) })), c.cards);
    }
    assert.deepEqual(alertOften(V.often.past), V.often.expect);
    for (const c of V.public)
        assert.deepEqual(alertPublic(c.word, "1B"), c.expect);
    for (const c of V.sound)
        assert.equal(alertSound(c.word, c), c.expect);
});
test("looking never closes an alert, silence calls again, and nobody makes a wait longer", () => {
    const rule = alertCalling("urgent"), at = (now, ...more) => alertState(rule, [{ t: 0, by: "system", what: "raised" }, ...more], ["nia", "noa"], now);
    assert.deepEqual(at(0).call, ["nia"]);
    assert.deepEqual(at(120).call, ["noa"]);
    assert.deepEqual(at(240).call, ["nia"]);
    assert.equal(at(360, { t: 10, by: "nia", what: "seen" }).state, "open");
    const g = { t: 60, by: "nia", what: "going" };
    assert.deepEqual([at(300, g).state, at(300, g).call], ["going", []]);
    assert.deepEqual([at(660, g).again, at(660, g).call], [true, ["nia"]]);
    assert.deepEqual([at(1260, g).state, at(1260, g).who], ["open", null]);
    assert.equal(at(300, g, { t: 90, by: "nia", what: "done", text: "  " }).state, "going", "done needs words");
    assert.equal(alertCalling("urgent", { step: 9999 }).step, 120);
    assert.equal(alertCalling("urgent", { step: 60 }).step, 60);
});
test("LynkSentry's incidents and LIVE ALERTS call the same people at the same moments", () => {
    for (const level of ["urgent", "warning"]) {
        let now = 0;
        const told = [], s = new LiveSentry([{ id: "a", role: "owner" }, { id: "b", role: "manager" }, { id: "c", role: "operator" }], () => now, (to) => { told.push(to); });
        s.chain = ["c", "b", "a"];
        s.raise({ id: "x", about: "van", alarm: "tamper", level, t: 0 });
        const rule = alertCalling(level === "urgent" ? "urgent" : "due"), mine = ["c"];
        for (let i = 1; i <= 8; i++) {
            now = i * rule.step;
            s.tick();
            mine.push(alertState(rule, [{ t: 0, by: "system", what: "raised" }], s.chain, now).call[0]);
        }
        assert.deepEqual(told, mine);
    }
});
const card = (o = {}, steps = []) => ({ id: "7", word: "urgent", text: "1B Jean needs a nurse now", st: alertState(alertCalling("urgent"), [{ t: 0, by: "system", what: "raised" }, ...steps], ["nia"], 360), minutes: 6, me: "nia", name: (x) => ({ nia: "Nia", noa: "Noa" })[x] ?? x, answer: true, people: [{ id: "nia", name: "Nia" }, { id: "noa", name: "Noa" }], ...o });
test("the card says who, how long and who is called, and never Error or Warning", () => {
    const h = alertCardHtml(t, card());
    assert.match(h, /Urgent/);
    assert.match(h, /1B Jean needs a nurse now/);
    assert.match(h, /Waiting 6 min · Calling Nia/);
    assert.match(h, /al:going:7/);
    assert.match(h, /role="alert"/);
    for (const w of Object.keys({ sos: 1, urgent: 1, overdue: 1, check_due: 1, please_check: 1, allergy: 1, take_care: 1, note: 1 }))
        assert.doesNotMatch(alertNoteHtml(t, { word: w, text: "x" }), /error|warning/i, w);
    const g = alertCardHtml(t, card({}, [{ t: 300, by: "nia", what: "going" }]));
    assert.match(g, /al:done:7/);
    assert.match(g, /al:help:7/);
    assert.match(g, /al:pass:7/);
    assert.doesNotMatch(g, /role="alert"/);
    const other = alertCardHtml(t, card({ me: "noa" }, [{ t: 300, by: "nia", what: "going" }]));
    assert.match(other, /Nia is on the way/);
    assert.doesNotMatch(other, /al:done/);
    assert.doesNotMatch(alertCardHtml(t, card({ answer: false })), /<button/);
    assert.match(alertCardHtml(t, card({ text: "<b>" })), /&lt;b&gt;/);
    assert.match(alertListHtml(t, [card(), card({ id: "8" })]), /Urgent now: 2/);
    assert.deepEqual(alertRead("al:to:lab:3:noa"), { what: "to", id: "lab:3", to: "noa" });
    assert.deepEqual(alertRead("al:going:lab:3"), { what: "going", id: "lab:3", to: "" });
    assert.equal(alertRead("seen:3"), null);
});
test("it sounds when it comes and at each call, softly for the rest, and never where a silent alert was sent", () => {
    const b = new AlertBell(), at = (now, steps = []) => [{ id: "7", word: "urgent", st: alertState(alertCalling("urgent"), [{ t: 0, by: "system", what: "raised" }, ...steps], ["nia"], now) }];
    assert.equal(b.due(at(0)), "critical");
    assert.equal(b.due(at(60)), null);
    assert.equal(b.due(at(120)), "critical");
    assert.equal(b.due(at(240, [{ t: 200, by: "nia", what: "going" }])), null);
    assert.equal(new AlertBell().due(at(0), { silent: true }), null);
    const soft = [{ id: "8", word: "overdue", st: at(0)[0].st }];
    assert.equal(new AlertBell().due(soft), "normal");
    assert.equal(new AlertBell().due(soft, { night: true }), null);
});
