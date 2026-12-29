/** LynkGate's prices and codes agree with core/gate.py on every shared case (contract/vectors/gate.v1.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveGate } from "../src/gatelive.js";
import { LiveFreeFlow } from "../src/gateflowlive.js";
import { LiveGatePlace } from "../src/gateplacelive.js";
import { LiveMyGates } from "../src/gatemine.js";
import { gvSign } from "../src/gateview.js";
import { gtInHours, gtParkingPrice, gtParkingProblem, gtPassRead, gtPassShort, gtPassToken, gtPlateCode, gtPlateNear, gtPlateNorm, gtSplit, gtTollPrice, gtTooFast, gtZoneDue } from "../src/gate.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/gate.v1.json", import.meta.url).pathname, "utf8"));
test("parking prices and refused prices", () => {
    for (const c of V.parking)
        assert.equal(gtParkingPrice(V.plans[c.plan], c.came, c.left, c.given), c.price, JSON.stringify(c));
    for (const c of V.parking_problems)
        assert.equal(gtParkingProblem(c.plan), c.why);
});
test("tolls, hours, zones and shares", () => {
    for (const c of V.toll)
        assert.deepEqual(gtTollPrice(V.tolls[c.plan], c.x), c.out, JSON.stringify(c.x));
    for (const c of V.hours)
        assert.equal(gtInHours(c.h, c.t, c.offset), c.inside, JSON.stringify(c));
    for (const c of V.zone)
        assert.equal(gtZoneDue(c.hours, c.seen, c.t, c.offset), c.due, JSON.stringify(c));
    for (const c of V.splits) {
        assert.deepEqual(gtSplit(c.total, c.bp), c.out);
        assert.equal(c.out.reduce((a, b) => a + b, 0), c.total);
    }
});
test("plates in any script, passes and a tag in two places", () => {
    for (const c of V.plates) {
        assert.equal(gtPlateNorm(c.plate), c.norm);
        assert.equal(gtPlateCode(V.key, c.plate), c.code);
        assert.deepEqual(gtPlateNear(V.key, c.plate), c.near, c.plate);
    }
    assert.equal(gtPassToken(V.key, V.token.id, V.token.start, V.token.end), V.token.token);
    assert.equal(gtPassShort(V.key, V.token.id, V.token.start, V.token.end), V.token.short);
    assert.match(V.token.short, /^\d{8}$/);
    for (const c of V.reads)
        assert.deepEqual(gtPassRead(c.key, c.token), c.out, c.token);
    for (const c of V.fast)
        assert.equal(gtTooFast(c.metres, c.seconds), c.fast);
});
test("a kiosk takes a road charge: named bills, change, once, and paid only when the payment is", () => {
    let t = 1_800_000_000;
    const people = [{ id: "m1", role: "manager" }, { id: "kiosk", role: "cashier" }];
    const g = new LiveGate(people, "k", () => t), site = g.addSite({ name: "A", kind: "parking", currency: "USD", parking: { free_s: 0, steps: [{ up_to_s: 3600, price: 100 }], block_s: 3600, block: 100, day_max: 1000 } }, "m1").id;
    const f = new LiveFreeFlow([{ id: "a", at_m: 0 }, { id: "b", at_m: 12_000 }], { classes: { car: 0 }, per_km: { car: 25 } }, { single_m: 6000, pay_days: 21, remind_days: 10, late_fee: 100 }, "k", people, () => t);
    f.read({ id: "r1", point: "a", t: t - 9000, plate: "LK 440 C", sure: 99 });
    f.read({ id: "r2", point: "b", t: t - 8400, plate: "LK 440 C", sure: 99 });
    f.billTrips();
    t += 60;
    const b = f.bills[0];
    assert.equal(b.amount, 300); // 12 km at 25 a km
    assert.equal(g.payBills([b.id], 300, "cash", "kiosk", 500).why, "no_drawer");
    g.openDrawer(site, "kiosk", 1000);
    assert.equal(g.payBills([], 300, "cash", "kiosk", 500).why, "nothing_due");
    assert.equal(g.payBills(["gt1"], 300, "cash", "kiosk", 500).why, "nothing_due");
    const card = g.payBills([b.id], 300, "contactless", "kiosk");
    assert.equal(g.payBills([b.id], 300, "cash", "kiosk", 500).why, "already");
    g.answered(card.id, false);
    assert.equal(b.state, "due"); // refused: still due, and cash may pay it
    const r = g.payBills([b.id], 300, "cash", "kiosk", 500);
    assert.equal(r.change, 200);
    assert.ok(f.paid(b.id, 300).ok);
    assert.equal(b.state, "paid");
    assert.equal(g.payBills([b.id], 300, "cash", "kiosk", 300).why, "already");
    assert.equal(g.expected(g.drawers[0].id), 1300);
});
test("a lane's sign always has a word and a shape, and an emergency comes first", () => {
    const say = (s, urgent = false, dir = "in") => gvSign(s, { due: 700, urgent, dir }, (k, v) => k + (v?.["amount"] ?? ""), String);
    assert.deepEqual(say("pay"), { word: "ga_s_pay700", icon: "ui-float", tone: "calm" });
    assert.equal(say("full").word, "ga_s_full");
    assert.equal(say("closed").tone, "stop");
    assert.equal(say("go", true).word, "ga_s_clear");
    assert.equal(say("welcome", false, "out").word, "thanks");
});
test("my own gates: a person opens, invites, tops up and disputes only what is theirs", () => {
    let t = 1_800_000_000;
    const people = [{ id: "m1", role: "manager" }, { id: "ama", role: "resident" }, { id: "kofi", role: "resident" }];
    const g = new LiveGate(people, "k", () => t), h = new LiveGatePlace(g), home = g.addSite({ name: "Estate", kind: "private", currency: "USD" }, "m1").id, inn = g.addLane({ site: home, name: "1", dir: "in", types: ["plate", "qr"] }, "m1").id;
    const a = g.addAccount({ name: "Ama", kind: "allowed", site: home, plates: ["LK 1"] }, "m1").id, k = g.addAccount({ name: "Kofi", kind: "allowed", site: home, plates: ["LK 2"] }, "m1").id;
    const me = new LiveMyGates(g, h, "ama", [a]);
    assert.equal(me.open(k, inn).why, "not_yours");
    assert.ok(me.open(a, inn).ok);
    assert.equal(g.passed.at(-1).who, a);
    g.online = false;
    assert.equal(me.open(a, inn).why, "needs_internet");
    g.online = true;
    g.arrive(inn, { plate: "LK 2" });
    assert.equal(me.open(a, inn).why, "someone_there");
    g.turnBack(inn, "m1"); // never opens for somebody else at the barrier
    const v = me.invite(home, "Esi", t, t + 7200);
    assert.ok(v.ok);
    const code = g.shortCode(v.id);
    assert.match(code, /^\d{8}$/);
    const seen = g.arrive(inn, { qr: code });
    assert.ok("answer" in seen && seen.answer === "open");
    assert.ok(g.open(inn).ok); // the digits work like the QR
    const twice = g.arrive(inn, { qr: code });
    assert.ok("answer" in twice && twice.answer !== "open");
    g.turnBack(inn, "m1"); // and only once
    const wrong = g.arrive(inn, { qr: "00000000" });
    assert.ok("answer" in wrong && wrong.why === "pass_unknown");
    g.turnBack(inn, "m1");
    assert.equal(new LiveMyGates(g, h, "kofi", [k]).cancel(v.id).why, "not_yours");
    assert.equal(me.invited().length, 1);
});
test("my car, my trips and my permit: figures worked by hand", () => {
    let t = Date.UTC(2027, 0, 11, 8) / 1000;
    const people = [{ id: "m1", role: "manager" }, { id: "v1", role: "guard" }, { id: "ama", role: "resident" }];
    const g = new LiveGate(people, "k", () => t), h = new LiveGatePlace(g), s = g.addSite({ name: "Car park", kind: "parking", currency: "USD", spaces: 9, exit_s: 900, parking: { free_s: 0, steps: [{ up_to_s: 3600, price: 200 }], block_s: 3600, block: 100, day_max: 1500 } }, "m1").id;
    const inn = g.addLane({ site: s, name: "1", dir: "in", types: ["plate"] }, "m1").id, out = g.addLane({ site: s, name: "2", dir: "out", types: ["plate"] }, "m1").id;
    const a = g.addAccount({ name: "Ama", kind: "prepaid", site: s, plates: ["LK 1"], low: 500 }, "m1").id, me = new LiveMyGates(g, h, "ama", [a], [], "41");
    const p = me.topUp(a, "mobile_money", 1000);
    assert.equal(g.account(a).balance, 0);
    g.answered(p.id, true);
    assert.equal(g.account(a).balance, 1000); // only the provider adds it
    assert.equal(me.topUp(a, "cash", 1000).why, "way");
    assert.equal(me.spot(), "");
    g.arrive(inn, { plate: "LK 1" });
    g.open(inn);
    assert.ok(me.parked());
    me.leftAt("Level 2");
    assert.equal(me.spot(), "Level 2");
    t += 2 * 3600;
    g.arrive(out, { plate: "LK 1" });
    const o = g.open(out);
    assert.equal(g.account(a).balance, 700); // 1 hour 200 + 1 block 100 = 300
    assert.equal(me.parked(), null);
    assert.equal(me.spot(), ""); // the note goes with the car
    assert.equal(me.month(), 300);
    assert.ok(me.wrong(o.id, "I was not there").ok);
    g.settle(me.dispute(o.id).id, true, "Camera checked", "m1");
    assert.equal(me.month(), 0);
    assert.equal(g.account(a).balance, 1000);
    assert.equal(me.bring().why, "ticket_unknown");
    h.park({ site: s, code: "41", spot: "B4", before: ["1", "2", "3", "4"] }, "v1");
    assert.deepEqual(me.car(), { state: "parked", ahead: 0 });
    assert.equal(me.bring().ahead, 0);
    assert.equal(me.car().state, "asked");
    const area = h.addArea({ site: s, name: "Zone A", permits: 1, days: 30, price: 3000 }, "m1").id, other = h.ask(area, "x", "LK 8").id;
    assert.equal(h.ask(area, "ama", "LK 1").place, 1);
    assert.equal(me.permit(area).state, "waiting");
    h.stop(other, "m1");
    assert.equal(me.permit(area).state, "offered");
});
