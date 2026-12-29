/** Did LynkOmni send me this? (build section 6): a copied address never proves a message; the person's own list does. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { newSme, sentMeHtml, smeAct, smeAddress, smeListed, smeOutcome } from "../src/sentme.js";
import { checkResult } from "../src/checks.js";
const DAY = 86_400_000, NOW = 100 * DAY, m = (id, channel, sender, days, state = "accepted") => ({ id, channel, sender, title: `T-${id}`, at: NOW - days * DAY, state });
const LIST = [m("a", "email", "no-reply@notify.lynkomni.com", 2), m("b", "email", "receipts@notify.lynkomni.com", 1), m("c", "text", "LynkOmni", 3), m("d", "email", "no-reply@notify.lynkomni.com", 91), m("e", "email", "no-reply@notify.lynkomni.com", 0, "queued")];
const look = { t: (k) => k, esc: (s) => s, when: String, emailField: (id) => `<input id="${id}">` };
test("the address is read from what was pasted, whatever its case", () => {
    assert.equal(smeAddress(" LynkOmni <No-Reply@Notify.LynkOmni.com> "), "no-reply@notify.lynkomni.com");
    assert.equal(smeAddress("mailto:a@b.co"), "a@b.co");
});
test("look-alike addresses are never ours; a real address alone proves nothing", () => {
    const s = newSme();
    smeAct(s, "sme:look");
    assert.equal(s.asked, false, "nothing to look for yet");
    for (const from of ["no-reply@notify.lynkomni.com.pay-now.co", "no-reply@notify-lynkomni.com", "no-reply@lynkomni.com", "LynkOmni <x@gmail.com>", "no-reply@notify.lynkomnі.com"]) {
        s.from = from;
        assert.equal(smeOutcome(LIST, s, NOW, true), "not_ours", from);
    }
    s.from = "no-reply@notify.lynkomni.com";
    assert.ok(smeAct(s, "sme:look"));
    assert.equal(smeOutcome(LIST, s, NOW, true), "choose");
    assert.deepEqual(smeListed(LIST, s, NOW).map((x) => x.id), ["a"], "not the queued one, and not the one older than the list is kept");
    smeAct(s, "sme:pick:a");
    assert.equal(smeOutcome(LIST, s, NOW, true), "sent");
    smeAct(s, "sme:pick:b");
    assert.equal(smeOutcome(LIST, s, NOW, true), "choose", "another sender's message is not a proof");
    smeAct(s, "sme:pick:none");
    assert.equal(smeOutcome(LIST, s, NOW, true), "not_listed");
    assert.equal(smeOutcome(LIST, s, NOW, false), "offline", "a missing message is never called fake while the list may be behind");
});
test("people at LynkOmni answer from known addresses; texts are compared with the texts sent", () => {
    const s = { ...newSme(), from: "support@lynkomni.com", asked: true };
    assert.equal(smeOutcome(LIST, s, NOW, true), "person");
    s.from = "marvin@cruxomni.com";
    assert.equal(smeOutcome(LIST, s, NOW, true), "not_ours", "a private address is never confirmed");
    const x = newSme();
    smeAct(x, "sme:way:text");
    smeAct(x, "sme:look");
    assert.deepEqual(smeListed(LIST, x, NOW).map((y) => y.id), ["c"]);
    assert.equal(smeOutcome([], x, NOW, true), "not_listed");
});
test("the meaning comes from LynkCheck's engine, and only a doubtful message offers Report it", () => {
    assert.deepEqual(["sent", "not_ours", "not_listed", "person", "choose", "offline"].map((o) => checkResult("account.sent_me", o)), ["passed", "not_passed", "please_check", "please_check", "waiting", "waiting"]);
    const s = { ...newSme(), from: "x@y.co", asked: true };
    let h = sentMeHtml(LIST, s, look, NOW, true);
    assert.ok(h.includes("sme_o_not_ours") && h.includes("sme_how_fake") && h.includes('href="/safety"'));
    Object.assign(s, { from: "receipts@notify.lynkomni.com", picked: "b" });
    h = sentMeHtml(LIST, s, look, NOW, true);
    assert.ok(h.includes("sme_sent") && !h.includes("/safety"));
    assert.ok(smeAct(s, "sme:again") && !s.asked);
    assert.equal(smeAct(s, "sme:report"), false);
    assert.equal(smeAct(s, "x"), false);
});
