import { test } from "node:test";
import assert from "node:assert/strict";
import { pzAnswer, pzBundle, pzOpen, pzOpenGroup, pzSafety, pzSeal, pzSealGroup, pzSelf, pzSender, pzShare, pzStart, pzTake, PZ_MAX_SKIP } from "../src/peoplecrypto.js";
const two = async () => { const A = await pzSelf(2), B = await pzSelf(2), s = (await pzStart(A, pzBundle(B, 1))), r = (await pzAnswer(B, await pzSeal(s, "Hello Bea"))); assert.equal(r.text, "Hello Bea"); return { A, B, a: s, b: r.session }; };
test("two devices agree on keys, and every text opens once, in any order, on both sides", async () => {
    const { a, b, B } = await two();
    assert.equal(B.once.has(1), false, "a one-time key is gone after its use");
    const m = [];
    for (let i = 0; i < 6; i++)
        m.push(await pzSeal(a, `n${i}`));
    for (const i of [3, 0, 5, 1, 4, 2])
        assert.equal(await pzOpen(b, m[i]), `n${i}`);
    for (const x of m)
        assert.equal(await pzOpen(b, x), null, "the same message never opens twice");
    const late = await pzSeal(a, "late");
    assert.equal(await pzOpen(a, await pzSeal(b, "Hi Ana 🌍 مرحبا")), "Hi Ana 🌍 مرحبا");
    assert.equal(await pzOpen(b, await pzSeal(a, "new turn")), "new turn");
    assert.equal(await pzOpen(b, late), "late");
    assert.ok(!(await pzSeal(a, "x")).first);
});
test("a changed, swapped or invented message never opens, and the chat goes on afterwards", async () => {
    const { a, b, A, B } = await two(), m = await pzSeal(a, "Pay 100"), flip = (s) => (s[5] === "A" ? `${s.slice(0, 5)}B${s.slice(6)}` : `${s.slice(0, 5)}A${s.slice(6)}`);
    for (const bad of [{ ...m, body: flip(m.body) }, { ...m, head: { ...m.head, n: 7 } }, { ...m, head: { ...m.head, pn: 3 } }, { ...m, head: { ...m.head, dh: B.ik.pub } }, { ...m, head: { ...m.head, dh: "AAAA" } }, { ...m, head: { ...m.head, n: PZ_MAX_SKIP + 9 } }, { ...m, head: { ...m.head, n: -1 } }])
        assert.equal(await pzOpen(b, bad), null);
    assert.equal(await pzOpen(b, m), "Pay 100");
    const E = await pzSelf(1), wrong = pzBundle(B, null);
    assert.equal(await pzStart(A, { ...wrong, spk: E.spk.pub }), null, "keys that are not signed by their owner are refused");
    assert.equal(await pzAnswer(E, { ...m, first: { ik: A.ik.pub, sign: A.sign, ek: E.spk.pub, opk: 1 } }), null);
    assert.ok(E.once.has(1), "a false first message uses up nothing");
});
test("a stolen key opens neither what was before nor, after an answer, what comes later", async () => {
    const { a, b } = await two(), before = await pzSeal(a, "before");
    assert.equal(await pzOpen(b, before), "before");
    const stolen = { ...b, skipped: new Map(b.skipped) };
    assert.equal(await pzOpen({ ...stolen, skipped: new Map() }, before), null, "the past stays shut");
    await pzOpen(a, await pzSeal(b, "answer"));
    assert.equal(await pzOpen(b, await pzSeal(a, "one")), "one");
    await pzOpen(a, await pzSeal(b, "two"));
    const next = await pzSeal(a, "healed");
    assert.equal(await pzOpen(stolen, next), null, "a full round heals the chat");
    assert.equal(await pzOpen(b, next), "healed");
});
test("lengths are hidden in steps, and the same text never looks the same twice", async () => {
    const { a } = await two(), x = await pzSeal(a, "yes"), y = await pzSeal(a, "no, thank you very much"), z = await pzSeal(a, "yes");
    assert.equal(x.body.length, y.body.length);
    assert.notEqual(x.body, z.body);
});
test("a group: only who has the key reads, nobody writes in another's name, and a newcomer sees nothing older", async () => {
    const k = await pzSender(), bea = pzTake(pzShare(k)), one = await pzSealGroup(k, "g1", "one"), two2 = await pzSealGroup(k, "g1", "two"), late = pzTake(pzShare(k)), three = await pzSealGroup(k, "g1", "three");
    assert.equal(await pzOpenGroup(bea, "g1", three), "three");
    assert.equal(await pzOpenGroup(bea, "g1", one), "one");
    assert.equal(await pzOpenGroup(bea, "g1", one), null);
    assert.equal(await pzOpenGroup(bea, "g2", two2), null, "never in another group");
    assert.equal(await pzOpenGroup(late, "g1", one), null);
    assert.equal(await pzOpenGroup(late, "g1", three), "three");
    const forged = await pzSender();
    forged.id = k.id;
    forged.n = 3;
    assert.equal(await pzOpenGroup(bea, "g1", await pzSealGroup(forged, "g1", "I am Ana")), null);
    assert.equal(await pzSealGroup(bea, "g1", "as Ana").catch(() => null), null);
    assert.equal(pzTake("{}"), null);
    assert.equal(await pzOpenGroup(bea, "g1", two2), "two");
});
test("the safety number is the same for both and changes with any device", async () => {
    const A = await pzSelf(0), B = await pzSelf(0), C = await pzSelf(0), a = { name: "ana", keys: [A.ik.pub] }, b = { name: "bea", keys: [B.ik.pub] }, s = await pzSafety(a, b);
    assert.match(s, /^(\d{5} ){11}\d{5}$/);
    assert.equal(await pzSafety(b, a), s);
    assert.notEqual(await pzSafety(a, { name: "bea", keys: [B.ik.pub, C.ik.pub] }), s);
});
