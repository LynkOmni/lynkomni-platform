/** The port of the no-network sending rules agrees with the reference to the byte (contract/vectors/location-sending.v1.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LsOutbox, lsLetGo, lsPack, lsRightTime, lsToText, lsUnpack, lsWays } from "../src/locsend.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/location-sending.v1.json", import.meta.url), "utf8"));
const un = (h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
test("every small message is the same, byte for byte, and reads back", () => {
    for (const c of V.packs) {
        const b = lsPack(un(V.key), c.device, c.kind, c.points, c.battery);
        assert.equal(hex(b), c.blob);
        const m = lsUnpack(b, () => un(V.key));
        assert.deepEqual([m.kind, m.battery, m.points], [c.kind, c.battery, c.read]);
        b[12] ^= 1;
        assert.throws(() => lsUnpack(b, () => un(V.key)), /not from this device/);
    }
});
test("ways, times, texts and room on the device agree", () => {
    for (const c of V.ways)
        assert.deepEqual(lsWays(c.kind, c.within), c.out);
    for (const k of V.never)
        assert.throws(() => lsWays(k, ["network"]));
    for (const c of V.times)
        assert.equal(lsRightTime(c.t, c.clock, c.sent, c.got, c.way), c.out);
    for (const c of V.texts)
        assert.equal(lsToText(un(c.hex)), c.text);
    for (const c of V.let_go) {
        const o = lsLetGo(c.list, c.limit);
        assert.deepEqual([o.stay.map((x) => x.seq), o.gone], [c.stay, c.gone]);
    }
});
test("the queue keeps everything until the cloud has settled it, in order", () => {
    const q = new LsOutbox(1, 1000);
    for (let i = 0; i < 450; i++)
        q.add({ t: i * 10, lat: i, lon: 0, acc_m: 5 });
    assert.deepEqual([q.batch().length, q.batch()[0].seq, q.batch().at(-1).seq], [200, 1, 200]);
    assert.equal(q.batch()[0].seq, 1, "a lost answer: the same ones go again");
    q.settled(q.batch().map((x) => x.seq));
    assert.deepEqual([q.waiting.length, q.batch()[0].seq], [250, 201]);
    const s = q.add({ t: 9_999, kind: "sos" });
    assert.deepEqual(q.small("sos").map((x) => x.seq), [s.seq, 450], "the call for help with the last known place");
});
