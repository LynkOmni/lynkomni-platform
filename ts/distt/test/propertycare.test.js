/** LynkProperty's upkeep and associations, on real days. Every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveTogether, LiveUpkeep } from "../src/propertycare.js";
import { LiveProperty } from "../src/propertylive.js";
const make = () => {
    const c = { day: "2026-01-10", t: 1_000_000 }, h = new LiveProperty([["own", "owner"], ["man", "manager"], ["acc", "accountant"], ["car", "caretaker"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => c.day);
    const place = h.addPlace("man", { name: "River House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01", cost_limit: 20000 }).id, u = (name, area) => h.addUnit("man", { place, name, kind: "home", area }).id, a = u("A1", 5000), b = u("A2", 3000), e = u("A3", 2000);
    const let1 = (unit, tenant, to) => { const id = h.write("man", { unit, tenants: [tenant], kind: "home", from: "2026-01-01", to, rent: 90000, every: "month", align: "start", due_in: 0, extras: [], steps: [], free: [], deposit: 50000, notice_days: 30, rise: null, late: null, words: "x" }).id; h.agree(id, "own"); h.sign(id, tenant, h.hash(h.lease(id))); return id; };
    return { c, h, place, a, b, e, la: let1(a, "tom", "2026-06-30"), lb: let1(b, "una", null), k: new LiveUpkeep(h, () => c.t) };
};
test("a gas smell is urgent at once, and nobody lowers danger without a reason", () => {
    const { c, k, place, a, b } = make();
    assert.equal(k.report("tom", { place, unit: b, kind: "gas", what: "Smell" }).why, "not_allowed");
    const j = k.report("tom", { place, unit: a, kind: "gas", what: "Smell in the kitchen" }).id, n = k.report("tom", { place, kind: "shared_area", what: "Lamp on the stairs" }).id;
    assert.equal(k.jobs[0].haste, "urgent");
    assert.equal(k.setHaste(j, "car", "normal").why, "reason");
    assert.ok(k.setHaste(n, "car", "soon").ok);
    c.t += 5 * 3600;
    assert.deepEqual(k.late(), [{ id: j, haste: "urgent", over: 3600 }]);
    assert.deepEqual(k.tenantJobs("una").map((x) => x.id), []);
});
test("an outside worker needs papers in date, and nobody walks in without a yes", () => {
    const { k, h, place, a } = make(), j = k.report("tom", { place, unit: a, kind: "plumbing", what: "Tap drips" }).id, old = k.addWorker("car", { name: "Old", does: ["plumbing"], insured_to: "2026-01-09", licence_to: null }).id, w = k.addWorker("car", { name: "Pia", does: ["plumbing"], insured_to: "2026-12-31", licence_to: "2026-12-31" }).id, q = k.addWorker("car", { name: "Pest", does: ["pest"], insured_to: "2026-12-31", licence_to: null }).id;
    assert.equal(k.give(j, "car", old).why, "insurance_ended");
    assert.equal(k.give(j, "car", q).why, "not_their_work");
    assert.ok(k.give(j, "car", w).ok);
    k.visit(j, w, 1_003_600, 1_007_200);
    assert.equal(k.finish(j, w, { note: "New washer" }).why, "no_yes_to_enter");
    assert.equal(k.sayYes(j, "una").why, "not_allowed");
    k.sayYes(j, "tom");
    k.quote(j, w, 25000);
    assert.equal(k.finish(j, w, { note: "New tap" }).why, "quote_waiting");
    assert.ok(k.okQuote(j, "man").ok);
    assert.ok(k.finish(j, w, { note: "New tap", cost: 25000 }).ok);
    assert.equal(k.fixed(j, "tom", false).why, "what");
    k.fixed(j, "tom", false, { note: "Still drips" });
    assert.equal(k.jobs[0].state, "given");
    k.visit(j, w, 1_003_600, 1_007_200);
    k.sayYes(j, "tom");
    k.finish(j, w, { note: "Seal", cost: 25000 });
    k.fixed(j, "tom", true, { stars: 4 });
    assert.ok(k.toCosts(j, "acc").ok);
    assert.equal(k.toCosts(j, "acc").why, "already");
    assert.equal(h.costs[0].ok, null);
});
test("a finished job closes by itself only once the tenant was told", () => {
    const { c, k, place } = make(), j = k.report("car", { place, kind: "shared_area", what: "Gate" }).id;
    k.give(j, "car", "car");
    k.finish(j, "car", { note: "Oiled" });
    c.t += 7 * 86400 - 1;
    assert.deepEqual(k.closeQuiet(() => true), []);
    c.t++;
    assert.deepEqual(k.closeQuiet(() => false), []);
    assert.deepEqual(k.closeQuiet(() => true), [j]);
});
test("planned upkeep comes round from the day it was due, and papers warn in time", () => {
    const { c, k, place } = make();
    k.plan("car", { place, kind: "heating", what: "Boiler service", months: 12, first: "2026-01-20", law: true });
    assert.equal(k.bringUp("car").length, 1);
    assert.equal(k.bringUp("car").length, 0);
    assert.equal(k.plans[0].next, "2027-01-20");
    assert.equal(k.jobs[0].haste, "soon");
    c.day = "2027-01-06";
    assert.equal(k.bringUp("car").length, 1);
    const p = { place, unit: null, what: "Fire safety", ref: "F-1" };
    k.paper("car", { ...p, ends: "2027-01-01" });
    assert.equal(k.papersDue()[0].left, -5);
    k.paper("car", { ...p, ref: "F-2", ends: "2028-01-01" });
    assert.deepEqual(k.papersDue(), []);
});
test("moving out beside moving in shows damage, and wear apart", () => {
    const { c, k, a, la } = make(), i = (item, found, note = "") => ({ room: "Kitchen", item, found: found, note, photos: [] });
    assert.equal(k.compare(la), null);
    const m = k.look("car", { unit: a, kind: "move_in", items: [i("Door", "good"), i("Floor", "good"), i("Lamp", "damaged", "Cracked"), i("Key", "good")] }).id;
    assert.equal(k.signLook(m, "una").why, "not_allowed");
    assert.ok(k.signLook(m, "tom", "The floor has a mark").ok);
    c.day = "2026-06-30";
    k.look("car", { unit: a, kind: "move_out", items: [i("Door", "damaged", "Broken lock"), i("Floor", "worn", "Light marks"), i("Lamp", "damaged", "Cracked"), i("Key", "missing", "One of two")] });
    assert.deepEqual(k.compare(la).map((x) => [x.item, x.wear]), [["Door", false], ["Floor", true], ["Key", false]]);
});
test("a shared meter adds up exactly, goes round, and a new one is never guessed across", () => {
    const { c, h, k, place, a, b, e, la, lb } = make(), m = k.addMeter("car", { place, units: [a, b, e], kind: "water", digits: 3 }).id;
    k.read(m, "car", "2026-01-01", 990_000);
    assert.equal(k.read(m, "tom", "2026-01-10", 23_457).why, "lower_than_last");
    assert.ok(k.read(m, "tom", "2026-01-10", 23_457, { round: true }).ok);
    assert.equal(k.used(m, "2026-01-01", "2026-01-10"), 33_457);
    const r = k.chargeUse(m, "acc", { from: "2026-01-01", to: "2026-01-10", price: 299, share: "area", due: "2026-02-01" });
    // 33.457 at 2.99 = 100.036, so 100.04: half 50.02, three tenths 30.012, two tenths 20.008; the last cent to A3, which is empty
    assert.equal(r.total, 10004);
    assert.deepEqual(r.rows.map((x) => [x.amount, x.bill !== null]), [[5002, true], [3001, true], [2001, false]]);
    assert.equal(h.bills.filter((x) => x.lease === la || x.lease === lb).reduce((n, x) => n + x.amount, 0), 8003);
    assert.ok(k.chargeUse(m, "acc", { from: "2026-01-01", to: "2026-01-10", price: 299, share: "area", due: "2026-02-01" }).rows.every((x) => x.bill === null));
    c.day = "2026-02-01";
    k.read(m, "car", "2026-02-01", 0, { new_meter: true });
    assert.equal(k.used(m, "2026-01-01", "2026-02-01"), null);
});
test("a unit opens again only when someone else has checked it", () => {
    const { h, k, e } = make();
    assert.ok(k.startReady("car", e).ok);
    assert.equal(h.status(e), "off");
    assert.equal(k.step("car", e, "cleaned").why, "step_before");
    for (const s of ["empty", "repaired", "cleaned"])
        assert.ok(k.step("car", e, s).ok);
    assert.equal(k.step("car", e, "checked").why, "own_work");
    assert.ok(k.step("man", e, "checked").ok);
    assert.equal(h.status(e), "empty");
    const q = k.addKey("car", e, "Front door").id;
    k.keyOut(q, "car", "Pia");
    assert.equal(k.keyOut(q, "car", "tom").why, "already_out");
    assert.deepEqual(k.keysWith("Pia"), [q]);
    k.keyBack(q, "car");
    assert.deepEqual(k.keysWith("Pia"), []);
});
test("an association shares by weight, needs its quorum, and never books a room twice", () => {
    const { c, h, place, a, b, e } = make(), g = new LiveTogether(h, place, () => c.t);
    g.setWeights("man", { [a]: 50, [b]: 30, [e]: 20 }, { [a]: "ann", [b]: "bob", [e]: "eve" });
    const m = g.propose("ann", { what: "New roof", kind: "special", closes: "2026-01-20", quorum_bp: 5000 }).id, o = g.propose("man", { what: "Paint the hall", kind: "ordinary", closes: "2026-01-20", quorum_bp: 5000 }).id, z = g.propose("man", { what: "Bins", kind: "ordinary", closes: "2026-01-20", quorum_bp: 5000 }).id;
    assert.equal(g.vote(m, a, "bob", true).why, "not_allowed");
    g.vote(m, a, "ann", true);
    g.vote(m, e, "eve", true);
    g.vote(o, a, "ann", null);
    g.vote(o, b, "bob", true);
    g.vote(o, e, "eve", false);
    g.vote(z, b, "bob", true);
    assert.equal(g.close(m).why, "not_ended");
    assert.equal(g.budget("man", "Roof", 100001, m).why, "not_carried");
    c.day = "2026-01-21";
    for (const x of [m, o, z])
        g.close(x);
    assert.deepEqual(g.motions.map((x) => x.result.why), ["not_enough", "carried", "no_quorum"]); // 70 of 100 is under 75; 30 against 20; 30 of 100 took part
    g.budget("man", "Hall", 100001, o);
    assert.deepEqual(g.budgets[0].parts.map((x) => x.amount), [50001, 30000, 20000]); // 50,000.5 / 30,000.3 / 20,000.2: the last one to the largest part left
    const s = g.addSpace("man", "Hall", 4, 1).id, t = c.t;
    assert.equal(g.book(s, a, "una", t, t + 3600).why, "not_allowed");
    assert.equal(g.book(s, a, "tom", t, t + 5 * 3600).why, "too_long");
    assert.ok(g.book(s, a, "tom", t, t + 3600).ok);
    assert.equal(g.book(s, b, "una", t + 1800, t + 5400).why, "taken");
    assert.ok(g.book(s, b, "una", t + 3600, t + 5400).ok);
    assert.equal(g.book(s, a, "tom", t + 9000, t + 9900).why, "limit");
});
