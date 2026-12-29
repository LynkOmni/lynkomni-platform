import { test } from "node:test";
import assert from "node:assert/strict";
import { CG_SCREENS, CgVisit, CgVoice, cgSee } from "../src/chatscreens.js";
const M = [{ who: "Aline", text: "Old question", fresh: false }, { who: "Aline", text: "My card is 4111 1111 1111 1111", fresh: true }, { who: "Ben", text: "x".repeat(200), fresh: true }, { who: "Cy", text: "Please pay now", fresh: true, act: true }];
test("each screen shows only what is safe to look at there", () => {
    const w = cgSee("watch", M), c = cgSee("car", M), tv = cgSee("tv", M), k = cgSee("kiosk", M), kv = cgSee("kiosk", M, { visit: true }), pc = cgSee("computer", M);
    assert.equal(w.shown.length, 1);
    assert.equal(w.shown[0].who, "Cy");
    assert.ok(w.phone);
    assert.equal([...cgSee("watch", M.slice(0, 3)).shown[0].text].length, 120);
    assert.equal(c.shown.length, 0, "a driver reads nothing");
    assert.deepEqual(c.aloud.map((m) => m.who), ["Aline", "Ben", "Cy"]);
    assert.ok(!JSON.stringify(c).includes("4111 1111 1111 1111"), "a card number is never read out");
    assert.deepEqual([tv.shown.length, tv.aloud.length, tv.count, tv.quick, tv.voice, tv.phone], [0, 0, 3, 0, false, false]);
    assert.equal(k.shown.length, 0, "nobody's visit, nothing shown");
    assert.equal(kv.shown.length, 4);
    assert.equal(pc.shown.length, 4);
    assert.equal(pc.phone, false);
    for (const s of ["watch", "car"]) {
        const x = cgSee(s, M, { strict: true });
        assert.deepEqual([x.shown.length, x.aloud.length, x.quick, x.voice, x.count], [0, 0, 0, false, 3], "a clinic's words stay on the full screens");
    }
    assert.equal(cgSee("tablet", M, { strict: true }).shown.length, 4);
    for (const s of CG_SCREENS)
        assert.equal(cgSee(s, []).count, 0);
});
test("an answer by voice is read back and goes once, only on a yes; unclear twice is kept for later", () => {
    const v = new CgVoice();
    assert.equal(v.answer(true), null);
    assert.equal(v.hear("  I am   on my way "), "back");
    assert.equal(v.text, "I am on my way");
    assert.equal(v.answer(false), null);
    assert.equal(v.at, "listen");
    v.hear("See you at six");
    assert.equal(v.answer(true), "See you at six");
    assert.equal(v.answer(true), null, "never twice");
    assert.equal(v.hear("more"), "sent");
    const u = new CgVoice();
    assert.equal(u.hear(""), "listen");
    assert.equal(u.hear("4111 1111 1111 1111"), "kept", "a card number is not something to say aloud");
    assert.equal(u.hear("hello"), "kept");
    assert.equal(new CgVoice().hear("y".repeat(301)), "listen");
});
test("a shared screen forgets each visitor, by hand or after a minute without a touch", () => {
    const v = new CgVisit(0);
    assert.ok(v.add(M[0], 10));
    assert.ok(v.touch(69));
    assert.ok(v.tick(128));
    assert.equal(v.tick(129), false);
    assert.equal(v.msgs.length, 0);
    assert.equal(v.add(M[0], 130), false);
    const w = new CgVisit(0);
    w.add(M[0], 1);
    w.end();
    assert.equal(w.msgs.length + Number(w.open), 0);
});
