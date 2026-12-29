/** Answers written without internet, kept through a restart of the device (CHT-22's last part): sealed, whole, once. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInbox } from "../src/inboxlive.js";
import { OfflineDesk } from "../src/chatreach.js";
import { newSealKey, openText, sealText } from "../src/storageseal.js";
const at = 30_000_000;
function shop() { const I = new LiveInbox(); I.addAgent({ id: "ana", name: "Ana" }); I.addAgent({ id: "ben", name: "Ben" }); return { I, conv: I.open("chat", "Aline", "kivu", "en", "", at).id }; }
test("a device that restarts before the internet returns sends each kept answer once, in order", () => {
    const { I, conv } = shop(), first = new OfflineDesk();
    I.fromCustomer(conv, "Do you have rice? (sample)", at, undefined, "q1");
    for (const n of [2, 0, 1])
        first.write({ ref: `off-${n}`, conv, person: "ana", text: `Part ${n} (sample)`, at: at + n, seen: "q1" });
    const kept = first.records().map((r) => r.text), again = new OfflineDesk();
    assert.equal(again.restore(kept), 3);
    assert.equal(again.restore(kept), 0, "read twice, kept once");
    assert.deepEqual(again.waiting.map((a) => a.ref), ["off-0", "off-1", "off-2"]);
    // the first answer settles the question, so the next two are held for their writer
    assert.deepEqual(OfflineDesk.settle(I, [again], at + 9), { messages: 0, sent: 1, held: 2 });
    // the device stops before it could note that the first one went: after the restart the old records come back, and nothing goes twice
    const third = new OfflineDesk();
    third.restore(kept);
    const r = OfflineDesk.settle(I, [third], at + 10);
    assert.equal(r.sent, 0);
    assert.deepEqual(I.of(conv).filter((m) => !m.fromCustomer).map((m) => m.text), ["Part 0 (sample)"]);
});
test("a held answer stays held after a restart, and goes or is thrown away only when its writer says so", () => {
    const { I, conv } = shop(), D = new OfflineDesk();
    I.fromCustomer(conv, "Open today? (sample)", at, undefined, "q1");
    for (const n of [1, 2])
        D.write({ ref: `off-${n}`, conv, person: "ana", text: `Yes ${n} (sample)`, at: at + n, seen: "q1" });
    I.write(conv, "ben", "public", "Until six (sample)", at + 3, true);
    assert.deepEqual(OfflineDesk.settle(I, [D], at + 5), { messages: 0, sent: 0, held: 2 });
    const back = new OfflineDesk();
    assert.equal(back.restore(D.records().map((x) => x.text)), 2);
    assert.deepEqual([back.waiting.length, back.held.length], [0, 2]);
    assert.equal(OfflineDesk.settle(I, [back], at + 6).sent, 0);
    assert.ok(back.release(I, "off-1", true, at + 7).ok);
    assert.ok(back.release(I, "off-2", false, at + 7).ok);
    assert.equal(back.release(I, "off-2", true, at + 8).why, "missing");
    assert.deepEqual(I.of(conv).map((m) => m.text), ["Open today? (sample)", "Until six (sample)", "Yes 1 (sample)"]);
    assert.deepEqual(back.records(), []);
});
test("a kept record that is not whole is left out", () => {
    const D = new OfflineDesk();
    assert.equal(D.restore(["", "{", "null", "[]", '{"ref":"a"}', '{"ref":"a","conv":"c","person":"p","text":"","at":1}', '{"ref":"a","conv":"c","person":"p","text":"x","at":1.5}']), 0);
});
test("kept words are sealed: unreadable in the store, to another person, on another device, and when changed", async () => {
    const key = await newSealKey(), text = "Your parcel is at the shop: ünïcode مرحبا (sample)", s = await sealText(key, "ana", text);
    assert.equal(key.extractable, false);
    assert.ok(!s.includes("parcel") && !Buffer.from(s, "base64").toString("latin1").includes("parcel"));
    assert.equal(await openText(key, "ana", s), text);
    assert.equal(await openText(key, "ben", s), null);
    assert.equal(await openText(await newSealKey(), "ana", s), null);
    assert.equal(await openText(key, "ana", (s[0] === "A" ? "B" : "A") + s.slice(1)), null);
    assert.equal(await openText(key, "ana", "not sealed"), null);
    assert.notEqual(await sealText(key, "ana", text), s, "the same words never look the same twice");
});
