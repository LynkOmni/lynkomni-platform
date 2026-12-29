import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Interpreters, LiveCaptions, VoiceNotes, speechRead } from "../src/chatspeech.js";
import { CallDesk } from "../src/chatteam.js";
const FR = "Pouvez-vous venir le 12 mai 2027 ? La pièce coûte 25 euros.", EN = "Can you come on 12 May 2027? The part costs 25 euros.";
const turn = (t, from, to) => (from === "fr" && to === "en" ? (t === FR ? EN : t === "Il en faut 15." ? "It takes 50." : null) : null);
const w = (o) => ({ who: "ama", n: 1, rev: 1, text: FR, lang: "fr", final: true, sure: 9500, at: 10, ...o });
test("captions: said, finished once, in each reader's language, with the original beside them", () => {
    const c = new LiveCaptions(turn);
    assert.deepEqual(c.see("ben", "en"), [], "off until they ask");
    c.want("ben", true);
    c.want("ama", true);
    c.heard(w({ text: "Pouvez-vous", final: false }));
    assert.equal(c.see("ben", "en")[0].note, "live");
    assert.equal(c.see("ben", "en")[0].text, "Pouvez-vous", "not translated while it is still being said");
    assert.equal(c.heard(w({ rev: 3 })), true);
    assert.equal(c.heard(w({ rev: 2, text: "Pouvez", final: false })), false, "an older version comes late");
    assert.equal(c.heard(w({ rev: 9, text: "Autre chose." })), false, "a finished line never changes");
    assert.deepEqual(c.see("ben", "en")[0], { who: "ama", at: 10, text: EN, original: FR, lang: "en", from: "fr", note: "" });
    assert.equal(c.see("ama", "fr")[0].original, null);
});
test("captions: a wrong number, no translation and an unclear line are never passed off as right", () => {
    const c = new LiveCaptions(turn);
    c.want("ben", true);
    c.heard(w({ n: 1, text: "Il en faut 15." }));
    c.heard(w({ n: 2, text: "Bonjour.", at: 11 }));
    c.heard(w({ n: 3, sure: 4000, at: 12 }));
    c.heard(w({ who: "ben", n: 1, lang: "en", text: "My card is 4111 1111 1111 1111", at: 9 }));
    const s = c.see("ben", "en");
    assert.deepEqual(s.map((x) => x.note), ["", "original", "original", "unclear"], "in the order they were said");
    assert.equal(s[1].text, "Il en faut 15.");
    assert.ok(!s[0].text.includes("4111 1111"), "a card number is hidden");
    c.heard(w({ who: "ben", n: 2, lang: "en", text: "My PIN is 4821", at: 13 }));
    assert.ok(!c.see("ben", "en").at(-1).text.includes("4821"), "nor a code said beside its word");
    for (const bad of [{ n: -1 }, { sure: 10_001 }, { text: " " }, { text: "x".repeat(601) }, { at: 1.5 }])
        assert.equal(c.heard(w({ n: 8, ...bad })), false);
});
test("captions: kept only for the recorded time; everything else is gone with the call", () => {
    const c = new LiveCaptions(turn);
    c.want("ben", true);
    for (let i = 1; i <= 9; i++)
        c.heard(w({ n: i, at: i * 10, final: i !== 5 }));
    assert.equal(c.see("ben", "en").length, 6);
    assert.deepEqual(c.end([{ from: 30, to: 60 }], 100).map((x) => x.n), [3, 4]);
    assert.deepEqual(c.see("ben", "en"), []);
    assert.equal(c.heard(w({ n: 20 })), false);
    assert.deepEqual(c.end([{ from: 0, to: null }], 100), []);
    const none = new LiveCaptions(turn);
    none.heard(w({}));
    assert.deepEqual(none.end([], 100), [], "nobody said yes, so nothing is kept");
});
test("a voice message: its words once, read aloud in the listener's language, the voice always there", () => {
    const v = new VoiceNotes(turn), n = { id: "v1", conv: "c1", by: "ama", seconds: 24, voice: "file-1", at: 5 };
    assert.equal(v.leave(n).ok, true);
    assert.equal(v.leave({ ...n, id: "v2", seconds: 181 }).ok, false);
    assert.equal(v.see("v1", "en"), null);
    assert.equal(v.wrote("v1", FR, "fr", 9000), true);
    assert.equal(v.wrote("v1", "Autre", "fr", 9900), false);
    const s = v.see("v1", "en");
    assert.equal(s.aloud, EN);
    assert.equal(s.original, FR);
    assert.equal(s.voice, "file-1");
    assert.equal(v.see("v1", "de").note, "original");
    assert.equal(v.see("v1", "de").aloud, null, "never read aloud as if it were German");
    v.leave({ ...n, id: "v3" });
    v.wrote("v3", FR, "fr", 3000);
    assert.equal(v.see("v3", "en").note, "unclear");
    assert.equal(v.see("v3", "en").aloud, null);
});
test("an interpreter: price first, then on the call, and recording waits for their yes too", () => {
    const d = new CallDesk("max"), call = d.call("c1", "video", [{ id: "a", device: "phone", lang: "en" }, { id: "b", device: "computer", lang: "en" }], 0), H = new Interpreters(d);
    d.sayYes(call.id, "a", true, 1);
    d.sayYes(call.id, "b", true, 1);
    d.record(call.id, 1);
    const h = H.ask(call.id, "gse");
    assert.equal(H.ask(call.id, "gse").ok, false, "asked once");
    assert.equal(H.came(h.id, 2).ok, false);
    assert.equal(H.answer(h.id, { who: "int-7", price: 12.5, currency: "GHS" }), false);
    assert.equal(H.answer(h.id, { who: "int-7", price: 1250, currency: "GHS" }), true);
    assert.equal(H.came(h.id, 2).ok, false, "not before the price is agreed");
    assert.equal(H.agree(h.id, true), true);
    assert.equal(H.came(h.id, 3).ok, true);
    assert.equal(d.calls.get(call.id).recording.at(-1).to, 3);
    assert.equal(d.record(call.id, 3).ok, false);
    d.sayYes(call.id, "int-7", true, 4);
    assert.equal(d.record(call.id, 4).ok, true);
    const again = new Interpreters(d), x = again.ask(call.id, "gse");
    again.answer(x.id, null);
    assert.equal(again.all.get(x.id).state, "none");
    assert.equal(again.ask(call.id, "gse").ok, true, "nobody was free, so they may ask again");
});
test("the practice sentence passes the check in every language LynkOmni offers", () => {
    const dir = new URL("../../../web/office/i18n/", import.meta.url).pathname, bad = [];
    for (const f of readdirSync(dir)) {
        const lang = f.slice(0, -5), to = lang === "en" ? "" : JSON.parse(readFileSync(dir + f, "utf8")).texts["cw_sp_s1"];
        if (!to)
            continue;
        const from = lang === "fr" ? ["sw", "Je, mnaweza kuja Jumapili? Kipuri kinagharimu 25."] : ["fr", "Pouvez-vous venir dimanche ? La pièce coûte 25."];
        if (!speechRead(from[1], from[0], lang, () => to).safe)
            bad.push(lang);
    }
    assert.deepEqual(bad, []);
});
