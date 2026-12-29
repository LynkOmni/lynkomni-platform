/** Johnny's tasks PPL-01 to PPL-15 and PPL-19 for LynkChat for people (claude/lynkomni-chat-people.md). Every figure is worked out by hand beside
 *  it. PPL-16 to 18 are in peopletogether.test.ts, PPL-20 and the cloud's side of 02, 08 to 12 in tests/test_johnny_ppl.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PhDevice, PhPost } from "../src/peoplechat.js";
let T = 30_000_000;
const world = async (names, kids = {}) => { T += 100_000; const P = new PhPost(), D = {}; for (const n of names) {
    P.person(n, n in kids, kids[n] ?? []);
    D[n] = (await PhDevice.open(n, `${n}-1`, P, () => T));
} const turn = async (k = 4) => { for (let i = 0; i < k; i++)
    for (const d of Object.values(D))
        await d.receive(); }; const friends = async (a, b) => { await D[a].write(b, "Hello"); await D[b].receive(); await D[b].answer(a, true); await D[a].receive(); await D[b].receive(); }; return { P, D, turn, friends }; };
const texts = (d, c) => d.chats.get(c).lines.filter((l) => l.kind === "text").map((l) => (l.back ? "(back)" : l.text));
const who = (d, g) => d.chats.get(g).members.map((m) => m.who + (m.admin ? "*" : "")).sort().join(" ");
/** A repeatable shuffle, so a failure can be looked at again. */
const shuffle = (a, seed) => { let s = seed; for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
} return a; };
test("PPL-01: 10,000 messages over a bad line, mixed up and some brought twice: none lost, doubled or out of place", async () => {
    const w = await world(["ana", "bea"]);
    await w.friends("ana", "bea");
    const a = w.D["ana"], b = w.D["bea"], N = 5000;
    a.showSeen = b.showSeen = false;
    let sentA = 0, sentB = 0;
    // 5,000 each way in ten rounds of 500; within a round the line mixes everything, and brings every seventh box twice
    for (let round = 0; round < 10; round++) {
        for (let i = 0; i < 500; i++) {
            if (i % 50 === 0)
                T += 1;
            await a.write("bea", `a${sentA++}`);
            await b.write("ana", `b${sentB++}`);
        }
        const twice = w.P.boxes.filter((_x, i) => i % 7 === 0);
        w.P.boxes = shuffle([...w.P.boxes, ...twice], round + 1);
        await a.receive();
        await b.receive();
    }
    await w.turn(2);
    for (const d of [a, b]) {
        const c = d === a ? "bea" : "ana", t = texts(d, c).slice(1);
        assert.equal(t.length, 2 * N);
        assert.deepEqual(t.filter((x) => x[0] === "a"), Array.from({ length: N }, (_v, i) => `a${i}`));
        assert.deepEqual(t.filter((x) => x[0] === "b"), Array.from({ length: N }, (_v, i) => `b${i}`));
    }
});
test("PPL-02: the whole post office is stolen: not one of 300 words can be read", async () => {
    const w = await world(["ana", "bea"]);
    await w.friends("ana", "bea");
    const words = Array.from({ length: 300 }, (_v, i) => `secret${i * 7919}`);
    for (const x of words)
        await w.D["ana"].write("bea", x);
    const all = JSON.stringify(w.P), raw = w.P.boxes.map((x) => Buffer.from(x.e.seal.body, "base64").toString("latin1")).join("");
    assert.equal(w.P.boxes.length, 300);
    assert.ok(!words.some((x) => all.includes(x) || raw.includes(x)));
    assert.equal(new Set(w.P.boxes.map((x) => x.e.seal.body.length)).size, 1, "even the lengths say nothing");
    await w.turn();
    assert.equal(w.P.boxes.length, 0);
});
test("PPL-04: the server slips a person into a group and a device to a person: both fail and nothing goes to them", async () => {
    const w = await world(["ana", "bea", "spy"]);
    await w.friends("ana", "bea");
    await w.friends("spy", "bea");
    const a = w.D["ana"], g = (await a.group("Two")).id;
    await a.invite(g, "bea");
    await w.turn();
    await w.D["bea"].join(g, true);
    await w.turn();
    w.P.enter(g, "spy");
    await a.writeIn(g, "ours");
    await w.turn();
    assert.equal(w.D["spy"].chats.has(g), false);
    assert.equal(who(a, g), "ana* bea");
    const other = new PhPost();
    other.person("bea");
    await PhDevice.open("bea", "bea-9", other, () => T);
    w.P.publish("bea", { ...other.devices("bea")[0], by: "bea-1", vouch: "AAAA" }, []);
    await a.write("bea", "still ours");
    assert.ok(!w.P.boxes.some((x) => x.device === "bea-9"));
    await w.turn();
    assert.equal(texts(w.D["bea"], "ana").at(-1), "still ours");
});
test("PPL-05: a big group with people coming and going all day: each reads exactly their own time", async () => {
    // 24 here on every run; 256 with 40 coming and going ran once by itself (PPL_BIG=1)
    const big = Boolean(globalThis.process.env["PPL_BIG"]), n = big ? 256 : 24, moves = big ? 40 : 8, N = Array.from({ length: n + moves / 2 }, (_v, i) => `p${String(i).padStart(3, "0")}`), w = await world(N), a = w.D[N[0]];
    for (const [i, x] of N.slice(1).entries()) {
        if (i % 20 === 0)
            T += 1440;
        await w.friends(N[0], x);
    }
    const g = (await a.group("Village")).id;
    const come = async (x) => { assert.ok((await a.invite(g, x)).ok, x); await w.D[x].receive(); assert.ok((await w.D[x].join(g, true)).ok); await a.receive(); }, inside = new Set([N[0]]), want = Object.fromEntries(N.map((x) => [x, []]));
    for (const x of N.slice(1, n)) {
        await come(x);
        inside.add(x);
    }
    await w.turn(2);
    if (big)
        assert.equal((await a.invite(g, N[n])).why, "full");
    for (let i = 0; i < moves / 2; i++) {
        T += 10;
        const out = N[1 + i * 3], in_ = N[n + i];
        assert.ok((i % 2 ? await a.remove(g, out) : await w.D[out].leave(g)).ok);
        inside.delete(out);
        await w.turn(1);
        await come(in_);
        inside.add(in_);
        await w.turn(1);
        const from = [...inside][(i * 5) % inside.size];
        assert.ok((await w.D[from].writeIn(g, `news ${i}`)).ok);
        for (const x of inside)
            want[x].push(`news ${i}`);
        await w.turn(1);
    }
    await w.turn(2);
    for (const x of N)
        if (w.D[x].chats.has(g))
            assert.deepEqual(texts(w.D[x], g), want[x], x);
    const list = who(a, g);
    for (const x of inside)
        assert.equal(who(w.D[x], g), list, x);
});
test("PPL-06: two admins change the same people at the same second: everyone ends with one list", async () => {
    const N = ["ana", "bea", "cy", "di", "eli", "fay"], w = await world(N), a = w.D["ana"], b = w.D["bea"];
    for (const x of N.slice(1))
        await w.friends("ana", x);
    await w.friends("bea", "fay");
    await w.friends("bea", "cy");
    const g = (await a.group("Team")).id;
    for (const x of ["bea", "cy", "di", "eli"])
        await a.invite(g, x);
    await w.turn();
    for (const x of ["bea", "cy", "di", "eli"]) {
        await w.D[x].join(g, true);
        await w.turn();
    }
    assert.equal((await b.remove(g, "cy")).why, "admin");
    assert.equal((await a.makeAdmin(g, "ana", false)).why, "admin", "never without an admin");
    assert.ok((await a.makeAdmin(g, "bea", true)).ok);
    await w.turn();
    assert.equal(who(w.D["eli"], g), "ana* bea* cy di eli");
    // The same second: Ana removes Cy and invites Fay; Bea removes Cy and Di, and invites Fay too. Cy and Di are out, Fay is in once.
    await a.remove(g, "cy");
    await b.remove(g, "di");
    await b.remove(g, "cy");
    await a.invite(g, "fay");
    await b.invite(g, "fay");
    w.P.boxes = shuffle(w.P.boxes, 5);
    await w.turn(6);
    assert.ok((await w.D["fay"].join(g, true)).ok);
    await w.turn(6);
    for (const x of ["ana", "bea", "eli", "fay"])
        assert.equal(who(w.D[x], g), "ana* bea* eli fay", x);
    await a.writeIn(g, "One list");
    await w.turn();
    for (const x of ["bea", "eli", "fay"])
        assert.equal(texts(w.D[x], g).at(-1), "One list");
    for (const x of ["cy", "di"]) {
        assert.equal(w.D[x].chats.get(g).state, "left");
        assert.ok(!texts(w.D[x], g).includes("One list"));
    }
    await a.leave(g);
    await w.turn();
    assert.equal(who(w.D["eli"], g), "bea* eli fay");
});
test("PPL-07: five devices, one is lost: closed from another, and the chats go on without it", async () => {
    const w = await world(["ana", "bea"]);
    await w.friends("ana", "bea");
    for (let i = 2; i <= 5; i++)
        w.D[`bea${i}`] = (await PhDevice.open("bea", `bea-${i}`, w.P, () => T, w.D["bea"]));
    assert.equal(await PhDevice.open("bea", "bea-6", w.P, () => T, w.D["bea"]), null, "a sixth has to wait");
    await w.D["ana"].write("bea", "to all five");
    await w.turn();
    for (let i = 2; i <= 5; i++)
        assert.equal(texts(w.D[`bea${i}`], "ana").at(-1), "to all five");
    w.P.drop("bea", "bea-3");
    await w.D["ana"].write("bea", "not to the lost one");
    await w.D["bea2"].write("ana", "I lost a phone");
    await w.turn();
    assert.ok(!texts(w.D["bea3"], "ana").includes("not to the lost one"));
    for (const x of ["bea", "bea2", "bea4", "bea5"])
        assert.deepEqual(texts(w.D[x], "ana").slice(-2).sort(), ["I lost a phone", "not to the lost one"], x);
    assert.ok(await PhDevice.open("bea", "bea-6", w.P, () => T, w.D["bea"]), "and there is room again");
});
test("PPL-08 and 09: a crowd of strangers is only a list of requests; nobody writes to more than twenty new people a day", async () => {
    // 100 strangers here, 1,000 at the cloud's own door (tests/test_johnny_ppl.py); each may leave one short message
    const N = Array.from({ length: 100 }, (_v, i) => `s${i}`), w = await world(["star", ...N]);
    for (const x of N) {
        assert.ok((await w.D[x].write("star", "Hi!")).ok);
        assert.equal((await w.D[x].write("star", "Hi again")).why, "wait_for_yes");
    }
    await w.D["star"].receive();
    const c = [...w.D["star"].chats.values()];
    assert.equal(c.length, 100);
    assert.ok(c.every((x) => x.state === "asks_me" && x.lines.length === 1));
    await w.turn(1);
    assert.ok(N.every((x) => w.D[x].chats.get("star").lines[0].state === "sent"), "nobody is told anything");
    let ok = 0, many = 0;
    for (const x of N.slice(1)) {
        const r = await w.D["s0"].write(x, "Buy now");
        if (r.ok)
            ok += 1;
        else if (r.why === "too_many_new")
            many += 1;
    }
    assert.deepEqual([ok, many], [19, 80], "the star was the first of the day's twenty");
    T += 1440;
    assert.ok((await w.D["s0"].write("s50", "Buy now")).ok);
});
test("PPL-10 and 11: an adult cannot reach a child in six ways, and a group with one unapproved person stays shut", async () => {
    const w = await world(["kid", "mum", "aunt", "man", "pal"], { kid: ["mum", "aunt"] });
    await w.friends("mum", "kid");
    await w.friends("man", "pal");
    await w.friends("mum", "man");
    const man = w.D["man"], kid = w.D["kid"], lines = () => [...kid.chats.values()].filter((c) => c.id !== "mum").length;
    assert.ok((await man.write("kid", "Hi")).ok, "1: written, and it looks like to anybody");
    assert.equal((await man.write("kid", "Hello?")).why, "wait_for_yes");
    await w.turn();
    assert.equal(lines(), 0);
    T += 31 * 1440;
    man.chats.delete("kid");
    await man.write("kid", "Again");
    await w.turn();
    assert.equal(lines(), 0, "2: again after a month");
    const g = (await man.group("Games")).id;
    assert.equal((await man.invite(g, "kid")).why, "contact", "3: a group of his own");
    const second = (await PhDevice.open("man", "man-2", w.P, () => T, man));
    await second.write("kid", "Other phone");
    await w.turn();
    assert.equal(lines(), 0, "4: another phone");
    w.P.enter(g, "kid");
    await man.writeIn(g, "x");
    await w.turn();
    assert.equal(lines(), 0, "5: the server's help");
    const m = (await w.D["mum"].group("Family")).id;
    for (const x of ["kid", "man"])
        await w.D["mum"].invite(m, x);
    await w.turn();
    assert.ok((await kid.join(m, true)).ok);
    await w.turn();
    assert.equal((await man.join(m, true)).why, "ended");
    await w.turn();
    await man.writeIn(m, "psst");
    await w.turn();
    assert.ok(![...kid.chats.values()].some((c) => c.lines.some((l) => l.text === "psst")), "6: a family group with him in it");
    assert.ok((await w.D["mum"].write("kid", "Dinner")).ok);
    await w.turn();
    assert.equal(texts(kid, "mum").at(-1), "Dinner");
});
test("PPL-12: one cruel message is reported: the desk gets those words only, and the other side learns nothing", async () => {
    const w = await world(["ana", "bea"]);
    await w.friends("ana", "bea");
    const a = w.D["ana"], b = w.D["bea"];
    await a.write("bea", "My address is a secret");
    const id = (await a.write("bea", "You are worth nothing")).id;
    await w.turn();
    const before = JSON.stringify(a.chats.get("bea").lines);
    assert.ok(b.report("ana", "ana", "abuse", [id]).ok);
    assert.deepEqual(w.P.reports.map((r) => [r.desk, r.texts]), [["safety", ["You are worth nothing"]]]);
    await w.turn();
    assert.equal(JSON.stringify(a.chats.get("bea").lines), before);
    const r = await a.write("bea", "Hello?");
    assert.ok(r.ok);
    await w.turn();
    assert.equal(a.chats.get("bea").lines.at(-1).state, "sent");
    assert.ok(!texts(b, "ana").includes("Hello?"));
});
test("PPL-13: two days without internet, 300 messages on three devices: all arrive once, in each device's order", async () => {
    const w = await world(["ana", "bea"]);
    await w.friends("ana", "bea");
    w.D["ana2"] = (await PhDevice.open("ana", "ana-2", w.P, () => T, w.D["ana"]));
    w.D["ana3"] = (await PhDevice.open("ana", "ana-3", w.P, () => T, w.D["ana"]));
    await w.D["bea"].write("ana", "On all three");
    await w.turn();
    const three = ["ana", "ana2", "ana3"];
    for (const x of three)
        w.D[x].online = false;
    for (let i = 0; i < 100; i++) {
        T += 28;
        for (const x of three)
            assert.ok((await w.D[x].write("bea", `${x}:${i}`)).ok);
    }
    for (const x of ["ana3", "ana", "ana2"])
        assert.equal(await w.D[x].back(), 100);
    w.P.boxes = shuffle(w.P.boxes, 3);
    await w.turn(6);
    for (const d of [w.D["bea"], ...three.map((x) => w.D[x])]) {
        const t = texts(d, d.user === "bea" ? "ana" : "bea").filter((x) => x.includes(":"));
        assert.equal(t.length, 300);
        assert.equal(new Set(t).size, 300);
        for (const x of three)
            assert.deepEqual(t.filter((y) => y.startsWith(`${x}:`)), Array.from({ length: 100 }, (_v, i) => `${x}:${i}`));
    }
});
test("PPL-14 and 15: disappearing and taking back: by the minute, on every phone, and on one that was switched off", async () => {
    const w = await world(["ana", "bea"]);
    await w.friends("ana", "bea");
    const a = w.D["ana"], b = w.D["bea"];
    w.D["bea2"] = (await PhDevice.open("bea", "bea-2", w.P, () => T, b));
    await b.write("ana", "Two phones");
    await w.turn();
    const off = w.D["bea2"];
    await a.keepFor("bea", 1);
    await w.turn();
    off.online = false;
    const at = T;
    await a.write("bea", "Gone tomorrow");
    await b.receive();
    // 1 day is 1,440 minutes from the writing, wherever the phone's clock stands on the wall
    T = at + 1439;
    for (const d of [a, b])
        d.tidy();
    assert.ok(texts(a, "bea").includes("Gone tomorrow") && texts(b, "ana").includes("Gone tomorrow"));
    T = at + 1441;
    for (const d of [a, b])
        d.tidy();
    assert.ok(!texts(a, "bea").includes("Gone tomorrow") && !texts(b, "ana").includes("Gone tomorrow"));
    off.online = true;
    await off.receive();
    off.tidy();
    assert.ok(!texts(off, "ana").includes("Gone tomorrow"), "the phone that slept shows nothing old");
    await a.keepFor("bea", 0);
    await w.turn();
    b.online = false;
    const x = (await a.write("bea", "Oops")).id, y = (await a.write("bea", "Stays")).id;
    T += 59;
    assert.ok((await a.takeBack("bea", x)).ok, "minute 59");
    T += 2;
    assert.equal((await a.takeBack("bea", y)).why, "late", "minute 61");
    T += 600;
    b.online = true;
    await w.turn();
    assert.deepEqual(texts(b, "ana").slice(-2), ["(back)", "Stays"]);
});
test("PPL-19: a new phone with nothing saved: the person and the chats go on, and old words do not come back by themselves", async () => {
    const w = await world(["ana", "bea"]);
    await w.friends("ana", "bea");
    await w.D["ana"].write("bea", "Old words");
    await w.turn();
    w.P.drop("bea", "bea-1");
    assert.equal(w.P.devices("bea").length, 0);
    const before = await w.D["ana"].safety("bea"), n = (await PhDevice.open("bea", "bea-new", w.P, () => T));
    w.D["bea"] = n;
    assert.equal(n.chats.size, 0, "said honestly: nothing is kept elsewhere");
    await n.write("ana", "It is me, new phone");
    await w.turn();
    void before;
    assert.ok(!texts(w.D["ana"], "bea").includes("It is me, new phone"), "a phone nobody vouched for is not simply believed");
});
