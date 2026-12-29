// Own apps on people's own devices: a person's device holds only what they may see, work done offline goes in once, and every device ends where the cloud is.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LiveStudio } from "../src/studiolive.js";
import { StDevice, SyCloud, syFeed } from "../src/studiosync.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/studio.v1.json", import.meta.url), "utf8"));
const PLAN = V.plans[0][0], door = { list: (k, who) => (k === "customer" ? [{ id: "c1", name: "Ama" }, ...(who === "lin" ? [] : [{ id: "c2", name: "Bo" }])] : []) };
function cloud() { const X = new LiveStudio(door); let c = 0; X.now = () => ++c; X.people = structuredClone(V.people); X.digits = 2; const m = X.make("ana", "Repairs", "", PLAN), app = m.ok ? m.app.id : ""; assert.ok(X.tryOut(app, "ana").ok && X.send(app, "ana").ok && X.approve(app, "grace").ok); return { C: new SyCloud(X), app }; }
let keys = 0;
const dev = (who) => new StDevice(who, door, () => `k${++keys}`), round = (C, d) => { while (d.waiting.length || !d.known) {
    const o = d.out();
    d.got(C.exchange(d.who, o.items, o.mark));
} const o = d.out(); d.got(C.exchange(d.who, [], o.mark)); };
const seen = (X, app, t, who) => X.list(app, t, who).map((x) => [x.row.id, x.row.no, x.row.step, x.row.rev, x.v]).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
test("a device holds only what its person may see: no hidden field, no record of others, not even their name", () => {
    const { C, app } = cloud();
    C.X.add(app, "jobs", "ana", { what: "Secret pump", rate: 7777, hours: 10 });
    C.X.add(app, "jobs", "lin", { what: "Fan", hours: 5 });
    const d = dev("lin");
    round(C, d);
    const held = d.save();
    for (const s of ["Secret pump", "7777", "\"rate\"", "\"labour\""])
        assert.ok(!held.includes(s), s);
    assert.equal(d.X.list(app, "jobs", "lin").length, 1);
    C.X.person("lin").role = "manager";
    round(C, d);
    assert.equal(d.X.list(app, "jobs", "lin").length, 2);
    C.X.person("lin").role = "staff";
    round(C, d);
    assert.ok(!d.save().includes("Secret pump"), "taken back with the role");
});
test("a job made offline, its part and its step go in once and in order, also after the line was lost and the phone restarted", () => {
    const { C, app } = cloud();
    let d = dev("lin");
    round(C, d);
    const j = d.do("add", { app, table: "jobs", values: { what: "Pump", hours: 10 } }), id = j.row.id;
    assert.ok(d.do("add", { app, table: "parts", values: { name: "Seal", job: id, cost: 1250 } }).ok);
    assert.ok(d.do("change", { record: id, values: { hours: 20 }, version: 1 }).ok);
    assert.ok(d.do("move", { record: id, to: "check" }).ok);
    assert.equal(d.do("move", { record: id, to: "done" }).ok, false);
    assert.deepEqual([d.waiting.length, d.stateOf(id), d.X.list(app, "jobs", "lin")[0].v["parts"]], [4, "queued", 1250]);
    const o = d.out();
    assert.equal(d.stateOf(id), "sent");
    C.exchange("lin", o.items, o.mark);
    d.lost();
    assert.equal(d.stateOf(id), "queued");
    const kept = d.save();
    d = dev("lin");
    d.load(kept);
    assert.equal(d.X.list(app, "jobs", "lin")[0].v["hours"], 20); // the answer never came
    round(C, d);
    assert.equal(C.X.rows.length, 2);
    assert.deepEqual([d.waiting.length, d.refused.length, d.stateOf(d.idOf(id))], [0, 0, ""]);
    assert.deepEqual(d.X.list(app, "jobs", "lin").map((x) => [x.row.id === d.idOf(id), x.row.step, x.v["hours"], x.v["parts"]]), [[true, "check", 20, 1250]]);
    assert.equal(C.X.clashes.length, 0, "a person never clashes with themselves");
});
test("what the cloud refuses is said with its reason, and the device shows what is true", () => {
    const { C, app } = cloud();
    const d = dev("lin");
    round(C, d);
    assert.ok(d.do("add", { app, table: "jobs", values: { what: "Pump", hours: 10 } }).ok);
    assert.ok(C.X.add(app, "jobs", "ana", { what: "pump" }).ok);
    round(C, d);
    assert.deepEqual(d.refused.map((r) => [r.do, r.name, r.why, r.field]), [["add", "Pump", "double", "what"]]);
    assert.equal(d.X.list(app, "jobs", "lin").length, 0);
    d.forget(d.refused[0].key);
    assert.equal(d.refused.length, 0);
});
test("the cloud's own words for what changed are the same here and there", () => {
    const X = new LiveStudio(door);
    let c = 0;
    X.now = () => ++c;
    X.people = structuredClone(V.people);
    X.digits = 2;
    const flat = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === "tried" ? !!v : v)));
    let n = 0;
    for (const [name, a] of V.feed_steps) {
        if (name === "feed") {
            const f = V.feeds[n++];
            assert.deepEqual(flat(syFeed(X, f.who, f.mark)), flat(f.feed), `feed ${n}`);
        }
        else
            X[{ try_out: "tryOut" }[name] ?? name](...a);
    }
    assert.ok(n > 20);
});
test("four people, forty rounds, lines that drop: every device ends exactly where the cloud is", () => {
    let seed = 5;
    const rnd = (k) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % k; };
    const { C, app } = cloud(), D = ["ana", "lin", "sam", "grace"].map(dev);
    D.forEach((d) => round(C, d));
    let did = 0, lost = 0;
    for (let n = 0; n < 40; n++)
        for (const d of D) {
            for (let k = rnd(6); k > 0; k--) {
                const jobs = d.X.rows.filter((r) => r.table === "jobs"), r = jobs[rnd(jobs.length || 1)], what = rnd(6), v = { hours: 5 + rnd(300), kind: rnd(2) ? "Pump" : "Fan" };
                if (!r || what === 0) {
                    if (d.do("add", { app, table: "jobs", values: { what: `J${rnd(400)}`, ...v } }).ok)
                        did++;
                    continue;
                }
                const x = what === 1 ? d.do("add", { app, table: "parts", values: { name: "Seal", job: r.id, cost: rnd(900) } }) : what < 4 ? d.do("change", { record: r.id, values: v, version: r.rev }) : what === 4 ? d.do("move", { record: r.id, to: r.step === "new" ? "check" : "done" }) : d.do(r.gone ? "restore" : "remove", { record: r.id });
                if (x.ok)
                    did++;
            }
            const o = d.out(), a = C.exchange(d.who, o.items, o.mark);
            if (rnd(4) === 0) {
                d.lost();
                lost++;
            }
            else
                d.got(a);
        }
    for (const d of D)
        round(C, d);
    for (const d of D)
        round(C, d);
    assert.ok(did > 200 && lost > 20, `${did} ${lost}`);
    for (const d of D)
        for (const t of ["jobs", "parts"])
            assert.deepEqual(seen(d.X, app, t, d.who), seen(C.X, app, t, d.who), `${d.who} ${t}`);
});
