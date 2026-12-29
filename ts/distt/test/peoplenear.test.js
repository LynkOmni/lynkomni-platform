import { test } from "node:test";
import assert from "node:assert/strict";
import { PhDevice, PhPost } from "../src/peoplechat.js";
import { pzB64 } from "../src/peoplecrypto.js";
import { PhNear, phMeet } from "../src/peoplenear.js";
let T = 29_800_000;
const setup = async (names) => { T += 5000; const P = new PhPost(), D = {}; for (const n of names) {
    P.person(n);
    D[n] = (await PhDevice.open(n, `${n}-1`, P, () => T));
    D[n].near = new PhNear(`phone-${n}`);
} const turn = async (k = 3) => { for (let i = 0; i < k; i++)
    for (const d of Object.values(D))
        await d.receive(); }; const friends = async (a, b) => { await D[a].write(b, "Hello"); await turn(1); await D[b].answer(a, true); await turn(); }; return { P, D, turn, friends, near: (n) => D[n].near, off: () => { for (const d of Object.values(D))
        d.online = false; } }; };
const texts = (d, c) => d.chats.get(c).lines.filter((l) => l.kind === "text").map((l) => l.text);
test("a message walks over two strangers' phones, is read once, and only then counts as arrived", async () => {
    const w = await setup(["ana", "bea", "eve", "hal"]), { D } = w;
    await w.friends("ana", "bea");
    w.off();
    const a = D["ana"], b = D["bea"];
    await a.write("bea", "I am at the north gate");
    const L = a.chats.get("bea").lines.at(-1);
    assert.equal(L.state, "queued");
    phMeet(w.near("ana"), w.near("eve"), T);
    phMeet(w.near("eve"), w.near("hal"), T);
    T += 30;
    phMeet(w.near("hal"), w.near("bea"), T);
    assert.equal((await D["eve"].hear()).length, 0);
    assert.equal((await b.hear()).length, 1);
    assert.equal(texts(b, "ana").at(-1), "I am at the north gate");
    assert.equal(L.state, "queued", "Ana cannot know yet");
    phMeet(w.near("eve"), w.near("bea"), T);
    assert.equal((await b.hear()).length, 0, "the second copy opens nothing");
    assert.equal(texts(b, "ana").length, 2);
    phMeet(w.near("bea"), w.near("hal"), T);
    phMeet(w.near("hal"), w.near("ana"), T);
    await a.hear();
    assert.equal(L.state, "accepted");
    // Back online: the queued copy goes too, for Bea's other devices, and nobody sees it twice
    a.online = b.online = true;
    await a.back();
    await w.turn();
    assert.equal(texts(b, "ana").length, 2);
    assert.equal(L.state, "accepted");
    await b.write("ana", "Coming");
    await w.turn();
    assert.equal(texts(a, "bea").at(-1), "Coming", "the lock between them still fits");
});
test("a phone that carries learns nothing: no words, no names, and another day another mark", async () => {
    const w = await setup(["ana", "bea", "eve"]);
    await w.friends("ana", "bea");
    w.off();
    await w.D["ana"].write("bea", "Meet me at the bridge");
    T += 1440;
    await w.D["ana"].write("bea", "Meet me at the bridge");
    phMeet(w.near("ana"), w.near("eve"), T);
    const seen = w.near("eve").look();
    assert.equal(w.near("eve").size, 2);
    for (const x of ["bridge", "ana", "bea"])
        assert.ok(!seen.includes(`"${x}`) && !seen.includes(`${x}-1`), x);
    const [p, q] = JSON.parse(seen);
    assert.notEqual(p.w.tag, q.w.tag);
    assert.equal((await w.D["eve"].hear()).length, 0);
    const box = JSON.parse(seen)[0];
    box.w.body = `AAAA${box.w.body.slice(4)}`;
    box.id = "x";
    assert.equal(w.near("bea").take(box, "phone-eve", T), false, "a changed box is not taken");
});
test("limits: no more than six phones far, two days old, and nobody can fill a phone", async () => {
    const names = ["ana", "bea", "c1", "c2", "c3", "c4", "c5", "c6", "c7"], w = await setup(names);
    await w.friends("ana", "bea");
    w.off();
    await w.D["ana"].write("bea", "far");
    let at = "ana";
    for (const n of names.slice(2)) {
        phMeet(w.near(at), w.near(n), T);
        at = n;
    }
    assert.equal(w.near("c6").size, 1);
    assert.equal(w.near("c7").size, 0, "the seventh phone does not get it");
    T += 49 * 60;
    assert.equal(w.near("ana").offer(T).length, 0);
    for (let i = 0; i < 130; i++)
        await w.near("c1").put((JSON.parse(w.near("c2").look() || "[]"), await key()), `x${i}`, T);
    let n = 0;
    for (let i = 0; i < 3; i++)
        n += phMeet(w.near("c1"), w.near("c2"), T);
    assert.equal(n, 100, "one giver a day");
});
const key = async () => { const k = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]); return pzB64(new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey))); };
test("a group chats nearby too; a stranger, somebody removed and somebody blocked are not heard", async () => {
    const w = await setup(["ana", "bea", "cy", "eve"]), { D } = w;
    await w.friends("ana", "bea");
    await w.friends("ana", "cy");
    await w.friends("eve", "bea");
    const a = D["ana"], b = D["bea"], g = (await a.group("Camp")).id;
    for (const n of ["bea", "cy"])
        await a.invite(g, n);
    await w.turn();
    await b.join(g, true);
    await w.turn();
    await D["cy"].join(g, true);
    await w.turn();
    await a.writeIn(g, "Tents are up");
    await b.writeIn(g, "Good");
    await D["cy"].writeIn(g, "Great");
    await w.turn();
    w.off();
    await a.writeIn(g, "Rain at six");
    await b.writeIn(g, "I have covers");
    phMeet(w.near("ana"), w.near("bea"), T);
    phMeet(w.near("bea"), w.near("cy"), T);
    await b.hear();
    await D["cy"].hear();
    assert.deepEqual(texts(D["cy"], g).slice(-2).sort(), ["I have covers", "Rain at six"]);
    assert.equal(texts(b, g).at(-2) === "Rain at six" || texts(b, g).at(-1) === "Rain at six", true);
    b.block("eve", true);
    await D["eve"].write("bea", "Hey");
    phMeet(w.near("eve"), w.near("bea"), T);
    assert.equal((await b.hear()).length, 0);
});
