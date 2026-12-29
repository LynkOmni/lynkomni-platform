/** A health device and the cloud (MED, section 121). The cloud here is a small stand-in with the same answers as services/health.py, whose
 *  own tests take in the day this file checks (contract/vectors/health-cloud.v1.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { LiveMed } from "../src/medcare.js";
import { LiveMedDesk, LiveMedNames, LiveMedSync, MedSandCloud, medNewAllergies } from "../src/medcloud.js";
const TEAM = [{ id: "rex", role: "reception" }, { id: "nia", role: "nurse" }];
const cloud = () => {
    const log = [], c = { online: true, dropAnswer: false, calls: 0, most: 500, log, refuse: (_) => null,
        async take(l) { c.calls++; if (!c.online)
            throw new Error("no internet"); const got = [], aside = []; for (const o of l) {
            const w = c.refuse(o);
            if (w)
                aside.push({ id: o.id, why: w });
            else {
                if (!log.some((x) => x.id === o.id))
                    log.push(o);
                got.push(o.id);
            }
        } if (c.dropAnswer) {
            c.dropAnswer = false;
            throw new Error("lost on the way back");
        } return { got, aside, clock_ahead: false }; },
        async give(after) { if (!c.online)
            throw new Error("no internet"); const entries = log.slice(after, after + c.most); return { entries, at: after + entries.length, more: after + entries.length < log.length }; } };
    return c;
};
const pair = () => { const t = { n: 1000 }, C = cloud(), mk = (d) => { const M = new LiveMed(d, TEAM, () => t.n++); return { M, S: new LiveMedSync(M, C, () => t.n) }; }; return { t, C, a: mk("d1"), b: mk("d2") }; };
const reg = (M) => { const r = M.register("rex", { ref: "v" }); assert.ok(r.ok); return r.p; };
test("two devices that never meet end with the same record", async () => {
    const { C, a, b } = pair();
    C.most = 3;
    const p = reg(a.M);
    for (let i = 0; i < 5; i++)
        assert.ok(a.M.allergy("nia", p, `x${i}`).ok);
    reg(b.M);
    assert.equal(a.S.queue().length, 6);
    assert.equal(a.S.state("d1:1"), "queued");
    assert.equal(await a.S.round(), true);
    assert.equal(await b.S.round(), true);
    assert.equal(await a.S.round(), true);
    assert.deepEqual(a.M.log.all(), b.M.log.all());
    assert.equal(C.log.length, 7);
    assert.equal(a.S.queue().length + b.S.queue().length, 0);
    assert.equal(a.S.state("d1:1"), "accepted");
    const n = C.calls;
    await a.S.round();
    assert.equal(C.calls, n, "nothing new, nothing is sent");
});
test("an answer that is lost on the way sends again and writes nothing twice; without internet it waits longer each time", async () => {
    const { t, C, a } = pair();
    reg(a.M);
    C.dropAnswer = true;
    assert.equal(await a.S.round(), false);
    assert.equal(a.S.state("d1:1"), "queued");
    assert.equal(a.S.due(), false);
    t.n += 5_000;
    assert.equal(a.S.due(), true);
    C.online = false;
    assert.equal(await a.S.round(), false);
    t.n += 5_000;
    assert.equal(a.S.due(), false, "ten seconds after the second time");
    t.n += 5_000;
    assert.equal(a.S.due(), true);
    C.online = true;
    assert.equal(await a.S.round(), true);
    assert.equal(C.log.length, 1);
    assert.equal(a.S.due(), true);
});
test("what the cloud sets aside is shown with its reason, does not hold up the rest, and comes back once it is taken in", async () => {
    const { C, a } = pair(), p = reg(a.M);
    a.M.put("rex", p, "note", { text: "x" });
    a.M.arrive("rex", p);
    C.refuse = (o) => (o.kind === "note" ? "role" : null);
    assert.equal(await a.S.round(), true);
    assert.deepEqual(a.S.setAside(), [{ id: "d1:2", why: "role" }]);
    assert.equal(a.S.state("d1:2"), "failed");
    assert.equal(a.M.log.size, 3, "it stays on the device");
    assert.equal(C.log.length, 2);
    C.log.push(a.M.log.all().find((o) => o.id === "d1:2"));
    await a.S.round();
    assert.equal(a.S.state("d1:2"), "accepted");
    assert.equal(a.S.setAside().length, 0);
});
test("a restart goes on where it was, and two rounds never run at once", async () => {
    const { t, C, a } = pair();
    reg(a.M);
    await a.S.round();
    const S = new LiveMedSync(a.M, C, () => t.n, JSON.parse(JSON.stringify(a.S.keep())));
    assert.equal(S.queue().length, 0);
    reg(a.M);
    const n = C.calls;
    await Promise.all([S.round(), S.round()]);
    assert.equal(C.calls, n + 1);
    assert.equal(C.log.length, 2);
});
test("an entry a colleague's device carried here goes to the cloud too", async () => { const { C, a, b } = pair(); reg(b.M); a.M.join(b.M.log.all()); await a.S.round(); assert.deepEqual(C.log.map((o) => o.id), ["d2:1"]); await b.S.round(); assert.equal(C.log.length, 1); });
test("the day the Python cloud is tested with is the one the engines write today", () => { const tool = ["../tools/health_day.mjs", "tools/health_day.mjs"].find((f) => existsSync(f)); assert.ok(tool); const r = spawnSync(process.execPath, [tool, "--check"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); });
const TEAM2 = [...TEAM, { id: "cleo", role: "clinical_lead" }, { id: "own", role: "owner" }];
const deskDay = () => { const t = { n: 1000 }, net = { on: true }, M = new LiveMed("tab", TEAM2, () => t.n++), C = new MedSandCloud(() => "K7P2M9QRTW", () => net.on), S = new LiveMedSync(M, C, () => t.n), D = new LiveMedDesk(M, C, () => net.on, () => S.round()); const p = reg(M); return { net, M, C, S, D, p }; };
test("what did not fit: only the clinical lead takes it in, and a changed entry never goes over the first", async () => {
    const { M, C, D, p } = deskDay(), e = (n, kind, d) => ({ id: `lake:${n}`, at: 900, by: "rex", p, kind, d });
    C.aside = [{ ref: "A1", why: "role", entry: e(1, "allergy", { to: "latex" }) }, { ref: "A2", why: "changed", entry: e(2, "allergy", { to: "nuts" }) }];
    assert.deepEqual(await D.load("nia"), { ok: false, why: "role" });
    assert.deepEqual(await D.load("own"), { ok: true });
    assert.equal(D.list.length, 2);
    assert.deepEqual(await D.settle("own", "A1", true), { ok: false, why: "role" });
    assert.deepEqual(await D.settle("cleo", "A2", true), { ok: false, why: "unknown" });
    assert.deepEqual(M.allergies(p), []);
    assert.deepEqual(await D.settle("cleo", "A1", true), { ok: true });
    assert.deepEqual(M.allergies(p), ["latex"], "it comes down to the tablet by itself");
    assert.deepEqual(await D.settle("cleo", "A2", false), { ok: true });
    assert.deepEqual([D.list.length, C.aside.length, M.allergies(p).length], [0, 0, 1]);
});
test("what is asked is for one person, for one moment, and never written down on the tablet", async () => {
    const { net, M, C, D, p } = deskDay(), n = M.log.size;
    C.shared.set(p, [{ place: "Lake", entries: [{ id: "l:1", at: 1, by: "x", p: "q", kind: "allergy", d: { to: "Ibuprofen" } }, { id: "l:2", at: 1, by: "x", p: "q", kind: "allergy", d: { to: "penicillin" } }] }]);
    assert.deepEqual(await D.elsewhere("nia", p), { ok: true });
    const x = D.shown("nia", p);
    assert.ok(x?.kind === "elsewhere");
    assert.deepEqual(medNewAllergies(x.places, ["Penicillin"]), ["ibuprofen"]);
    assert.equal(D.shown("rex", p), null, "not for the next person");
    assert.equal(D.shown("nia", "other"), null);
    D.clear();
    assert.equal(D.shown("nia", p), null);
    assert.deepEqual(await D.elsewhere("nia", "tab-P9"), { ok: false, why: "not_shared" });
    assert.deepEqual(await D.code("rex", p), { ok: true });
    assert.equal(D.shown("rex", p)?.kind, "code");
    net.on = false;
    assert.deepEqual(await D.code("rex", p), { ok: false, why: "offline" });
    net.on = true;
    const late = D.elsewhere("nia", p);
    D.clear();
    await late;
    assert.equal(D.shown("nia", p), null, "an answer that comes after Lock is dropped");
    assert.equal(M.log.size, n);
});
test("the emergency card needs a right and a reason, and the reason goes with the look", async () => {
    const { C, D } = deskDay();
    C.cards.set("K7P2M9QRT4WXH3VA", { allergies: ["penicillin"], medicines: [] });
    assert.deepEqual(await D.card("rex", "K7P2M9QRT4WXH3VA", "x"), { ok: false, why: "role" });
    assert.deepEqual(await D.card("nia", "K7P2M9QRT4WXH3VA", " "), { ok: false, why: "reason" });
    assert.deepEqual(await D.card("nia", "ZZZZ", "x"), { ok: false, why: "unknown" });
    assert.equal(C.looks.length, 0);
    assert.deepEqual(await D.card("nia", "k7p2 m9qr-t4wx h3va", " Unconscious "), { ok: true });
    assert.equal(D.shown("nia")?.kind, "card");
    assert.deepEqual(C.looks, [{ by: "nia", why: "Unconscious" }]);
});
test("a kiosk hands a name in only once the cloud has the arrival, and then forgets it", async () => {
    const { M, S, p } = deskDay(), got = [], net = { on: false }, N = new LiveMedNames(S, M, { async handName(x, n) { if (!net.on)
            throw new Error("offline"); got.push(`${x}:${n}`); }, async names() { return {}; } });
    N.hand(p, " Alma ", "1990");
    assert.equal(await N.flush(), true);
    assert.deepEqual([got.length, N.waiting().length], [0, 1], "the arrival has not gone up yet");
    await S.round();
    assert.equal(await N.flush(), false);
    assert.equal(N.waiting().length, 1, "nothing is lost with no internet");
    net.on = true;
    await N.flush();
    await N.flush();
    assert.deepEqual([got, N.waiting().length], [[`${p}:Alma`], 0]);
});
test("two records joined by mistake become two again: every entry gets its person, and both ask for a check", () => {
    const t = { n: 1000 }, M = new LiveMed("d", [...TEAM2, { id: "ama", role: "doctor" }], () => t.n++), a = reg(M), b = reg(M), yes = (x) => assert.ok(x.ok, JSON.stringify(x)), no = (x, w) => assert.equal(x.why, w);
    yes(M.allergy("nia", b, "nuts"));
    yes(M.joinPatients("rex", a, b, "check_in"));
    assert.deepEqual(M.allergies(a), ["nuts"]);
    yes(M.allergy("nia", a, "latex"));
    yes(M.note("ama", a, "Of b"));
    assert.equal(M.patients().length, 1);
    const l = M.unsorted(b);
    assert.deepEqual(l.map((o) => o.kind), ["allergy", "note"]);
    assert.equal(M.joins(a)[0].gone, b);
    no(M.part("rex", b, "x", {}), "role");
    no(M.part("ama", a, "x", {}), "unknown");
    no(M.part("ama", b, " ", {}), "reason");
    no(M.part("ama", b, "x", { [l[0].id]: "keep" }), "not_sorted");
    yes(M.part("ama", b, "Two people", { [l[0].id]: "keep", [l[1].id]: "gone" }));
    assert.deepEqual([M.patients().length, M.allergies(a), M.allergies(b)], [2, ["latex"], ["nuts"]]);
    assert.deepEqual([M.of(a, "note").length, M.of(b, "note").length], [0, 1]);
    assert.deepEqual(M.partNews(a).map((x) => [x.other, x.allergies]), [[b, ["nuts"]]]);
    assert.deepEqual(M.partNews(b)[0].allergies, ["latex"]);
    const id = M.partNews(a)[0].id;
    no(M.partSeen("rex", a, id), "role");
    yes(M.partSeen("nia", a, id));
    assert.deepEqual([M.partNews(a).length, M.partNews(b).length], [0, 1]);
    assert.deepEqual([M.joins(a), M.partedFrom(a)], [[], [b]]);
    yes(M.joinPatients("cleo", a, b, "They are one after all"));
    assert.equal(M.patients().length, 1);
    assert.equal(M.of(a, "note").length, 1);
});
