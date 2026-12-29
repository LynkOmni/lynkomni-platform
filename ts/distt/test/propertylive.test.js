/** LynkProperty's records and money. Every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { letMonths, letRound, letShare, LiveProperty } from "../src/propertylive.js";
const make = (day = "2026-01-01", late = () => null) => {
    const c = { day }, h = new LiveProperty([["own", "owner"], ["man", "manager"], ["acc", "accountant"], ["let", "letting"], ["car", "caretaker"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => c.day, late);
    const place = h.addPlace("man", { name: "River House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 6000 }, { owner: "ben", bp: 4000 }], from: "2026-01-01", fee_bp: 800, keep: 50000, cost_limit: 20000 }).id;
    const u = (name, inside) => h.addUnit("man", { place, name, kind: inside ? "bed" : "home", area: 5000, ...(inside ? { inside } : {}) }).id;
    return { c, h, place, u, a1: u("A1"), a2: u("A2") };
};
const T = (unit, over = {}) => ({ unit, tenants: ["tom"], kind: "home", from: "2026-01-01", to: "2026-12-31", rent: 100000, every: "month", align: "start", due_in: 4, extras: [], steps: [], free: [], deposit: 100000, notice_days: 30, rise: { kinds: ["percent", "index"], told_days: 60, months_between: 12, cap_bp: 500 }, late: null, words: "Standard", ...over });
const sign = (h, d) => { const w = h.write("let", d); assert.ok(w.ok, w.why); const id = w.id; assert.ok(h.agree(id, "man").ok); for (const t of d.tenants)
    assert.ok(h.sign(id, t, h.hash(h.lease(id))).ok); return id; };
test("dates and shares are exact", () => {
    assert.equal(letMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(letMonths("2028-01-31", 1), "2028-02-29");
    assert.equal(letMonths("2026-11-15", 3), "2027-02-15");
    assert.equal(letMonths("2026-03-15", -3), "2025-12-15");
    assert.deepEqual([letRound(5n, 2n), letRound(-5n, 2n), letRound(4n, 3n)], [3, -3, 1]);
    // 100 in three shares of 33.33, 33.33 and 33.34 percent: 33.33, 33.33, 33.34, so 33 each and the last unit to the largest remainder
    assert.deepEqual(letShare(100, [{ owner: "a", bp: 3333 }, { owner: "b", bp: 3333 }, { owner: "c", bp: 3334 }]).map((x) => x.amount), [33, 33, 34]);
    assert.deepEqual(letShare(-7, [{ owner: "a", bp: 5000 }, { owner: "b", bp: 5000 }]).map((x) => x.amount), [-4, -3]);
});
test("two agreements never hold one unit, and beds are let one by one", () => {
    const { h, u, a1, a2 } = make();
    sign(h, T(a1));
    assert.equal(h.write("let", T(a1, { from: "2026-12-31", to: null })).why, "taken");
    assert.ok(h.write("let", T(a1, { from: "2027-01-01", to: null })).ok);
    const b1 = u("A2-1", a2), b2 = u("A2-2", a2);
    sign(h, T(b1, { tenants: ["zoe"], kind: "shared" }));
    assert.equal(h.write("let", T(a2)).why, "taken");
    assert.equal(h.status(a2, "2026-02-01"), "partly");
    assert.equal(h.status(b2, "2026-02-01"), "empty");
    assert.ok(h.write("let", T(b2, { kind: "shared" })).ok);
    assert.equal(h.offUse("man", b1, "repair", "2026-03-01").why, "let");
    assert.ok(h.offUse("man", b2, "repair", "2026-03-01", "2026-03-31").ok);
    assert.equal(h.status(b2, "2026-03-15"), "off");
});
test("nobody agrees to their own agreement and a tenant signs the version they saw", () => {
    const { h, a1 } = make(), id = h.write("man", T(a1)).id;
    assert.equal(h.agree(id, "man").why, "own_work");
    assert.equal(h.agree(id, "let").why, "not_allowed");
    assert.ok(h.agree(id, "own").ok);
    assert.equal(h.sign(id, "tom", "other").why, "changed");
    assert.equal(h.sign(id, "eve", h.hash(h.lease(id))).why, "not_allowed");
    assert.equal(h.state(h.lease(id)), "agreed");
    assert.ok(h.sign(id, "tom", h.hash(h.lease(id))).ok);
    assert.equal(h.state(h.lease(id)), "running");
});
test("a month begun in the middle is charged by its days, once", () => {
    const { c, h, a1 } = make("2026-01-20");
    const id = sign(h, T(a1, { from: "2026-01-20", to: "2026-03-10", align: "calendar", extras: [{ kind: "parking", name: "Bay 4", amount: 3100 }] }));
    c.day = "2026-03-01";
    assert.equal(h.billAll("acc").made.length, 6);
    assert.equal(h.billAll("acc").made.length, 0);
    // January: 12 of 31 days of 1,000.00 = 387.10; parking 12 of 31 days of 31.00 = 12.00. March: 10 of 31 = 322.58; 10.00
    assert.deepEqual(h.bills.filter((b) => b.kind === "rent").map((b) => b.amount), [38710, 100000, 32258]);
    assert.deepEqual(h.bills.filter((b) => b.kind === "parking").map((b) => b.amount), [1200, 3100, 1000]);
    assert.equal(h.owed(id, "2026-02-04"), 39910);
});
test("a step in the middle of a month and a free fortnight are worked day by day", () => {
    const { h, a1 } = make();
    const id = sign(h, T(a1, { steps: [{ from: "2026-02-15", rent: 114000 }], free: [{ from: "2026-01-01", to: "2026-01-14", bp: 10000 }, { from: "2026-03-01", to: "2026-03-31", bp: 5000 }] })), l = h.lease(id);
    assert.equal(h.rentFor(l, "2026-01-01", "2026-01-31"), 54839); // 17 of 31 days of 1,000.00 = 548.387
    assert.equal(h.rentFor(l, "2026-02-01", "2026-02-28"), 107000); // 14 days at 1,000.00 and 14 at 1,140.00 of 28
    assert.equal(h.rentFor(l, "2026-03-01", "2026-03-31"), 57000); // half of 1,140.00
});
test("a rise needs the agreement, a source, enough warning and someone else's yes", () => {
    const { c, h, a1 } = make();
    const id = sign(h, T(a1, { to: null }));
    c.day = "2026-10-01";
    assert.equal(h.prepareRise("let", id, { from: "2027-01-01", kind: "amount", amount: 100 }).why, "not_in_agreement");
    assert.equal(h.prepareRise("let", id, { from: "2026-12-31", kind: "percent", bp: 300 }).why, "too_soon");
    assert.equal(h.prepareRise("let", id, { from: "2027-01-01", kind: "index", index: { was: 1200, is: 1236, source: "" } }).why, "source");
    // 123.6 against 120.0 is 3 percent: 1,030.00. 129.0 against 120.0 would be 7.5 percent, held at the 5 percent the agreement allows
    let r = h.prepareRise("let", id, { from: "2027-01-01", kind: "index", index: { was: 1200, is: 1236, source: "Statistics office, September 2026" } }).id;
    assert.equal(h.lease(id).rises[0].rent, 103000);
    h.dropRise(id, r, "let");
    r = h.prepareRise("man", id, { from: "2027-01-01", kind: "index", index: { was: 1200, is: 1290, source: "Statistics office" } }).id;
    assert.equal(h.lease(id).rises[0].rent, 105000);
    assert.equal(h.approveRise(id, r, "man").why, "own_work");
    c.day = "2026-11-03";
    assert.equal(h.approveRise(id, r, "own").why, "told_too_late");
    c.day = "2026-11-02";
    assert.ok(h.approveRise(id, r, "own").ok);
    assert.deepEqual([h.rentOn(h.lease(id), "2026-12-31"), h.rentOn(h.lease(id), "2027-01-01")], [100000, 105000]);
});
test("money goes to the oldest bill, a card counts only once confirmed, and what is left is credit", () => {
    const { c, h, a1 } = make();
    const id = sign(h, T(a1));
    c.day = "2026-02-01";
    h.billAll("acc");
    assert.equal(h.pay("tom", id, 100, "cash").why, "not_allowed");
    const y = h.pay("tom", id, 130000, "link").id;
    assert.equal(h.owed(id, "2026-02-10"), 200000);
    h.answer(y, true);
    h.answer(y, false);
    assert.equal(h.owed(id, "2026-02-10"), 70000);
    h.pay("car", id, 90000, "cash");
    assert.equal(h.owed(id, "2026-02-10"), 0);
    assert.equal(h.credit(id), 20000);
    c.day = "2026-03-01";
    h.billAll("acc");
    assert.equal(h.credit(id), 0);
    assert.equal(h.owed(id, "2026-03-05"), 80000);
    assert.deepEqual(h.aged({ lease: id }, "2026-04-10"), { soon: 0, late: [0, 80000, 0, 0] }); // due 5 March, 36 days late
});
test("moving out takes off what was billed after the last day, and paid money comes back as credit", () => {
    const { c, h, a1, place } = make();
    const id = sign(h, T(a1));
    h.billAll("acc", "2026-02-01");
    h.pay("acc", id, 200000, "cash");
    c.day = "2026-01-10";
    assert.equal(h.notice(id, "tenant", "tom", "2026-01-10", "2026-02-07").why, "notice_days");
    assert.ok(h.notice(id, "tenant", "tom", "2026-01-10", "2026-02-14").ok);
    assert.equal(h.credit(id), 50000);
    assert.ok(h.proof(place).whole);
    assert.equal(h.state(h.lease(id), "2026-02-15"), "ended");
    assert.equal(h.status(a1, "2026-02-15"), "empty");
    assert.ok(h.write("let", T(a1, { from: "2026-02-15", tenants: ["una"] })).ok);
});
test("a late fee needs the country's rule, once a bill, never while a plan is kept", () => {
    const L = { late: { after_days: 5, amount: null, bp: 1000 } };
    let m = make("2026-02-01");
    let id = sign(m.h, T(m.a1, L));
    m.h.billAll("acc");
    assert.deepEqual(m.h.lateFees("acc", "2026-02-20").skipped, [{ lease: id, why: "country_not_confirmed" }]);
    m = make("2026-02-01", () => ({ max_bp: 500 }));
    id = sign(m.h, T(m.a1, L));
    m.h.billAll("acc");
    m.c.day = "2026-02-20";
    assert.equal(m.h.lateFees("acc").made.length, 2);
    assert.equal(m.h.lateFees("acc").made.length, 0);
    const f = m.h.bills.filter((b) => b.kind === "late");
    assert.deepEqual(f.map((b) => b.amount), [5000, 5000]); // 10 percent asked, the country allows 5
    m.h.askLetGo("acc", f[0].id, "Bank was closed");
    assert.equal(m.h.letItGo(f[0].id, "acc").why, "not_allowed");
    assert.ok(m.h.letItGo(f[0].id, "man").ok);
    assert.equal(m.h.owed(id), 205000);
    assert.ok(m.h.plan("acc", id, 3, "2026-03-15").ok);
    assert.deepEqual(m.h.plans[0].parts, [{ due: "2026-03-15", amount: 68334 }, { due: "2026-04-15", amount: 68333 }, { due: "2026-05-15", amount: 68333 }]);
    m.c.day = "2026-03-16";
    assert.equal(m.h.planOk(id, "2026-03-15"), true);
    assert.equal(m.h.planOk(id, "2026-03-16"), false);
    m.h.pay("acc", id, 68334, "cash");
    assert.equal(m.h.planOk(id, "2026-03-16"), true);
});
test("what nobody disagrees about goes back without waiting", () => {
    const { c, h, a1 } = make();
    const id = sign(h, T(a1, { to: "2026-02-28" }));
    assert.equal(h.takeDeposit("acc", id, 90000, "scheme", "S-1").why, "amount");
    h.takeDeposit("acc", id, 100000, "scheme", "S-1");
    assert.equal(h.keepBack("acc", id, { reason: "damage", amount: 1, was: "a", is: "b" }).why, "not_ended");
    c.day = "2026-03-01";
    h.keepBack("acc", id, { reason: "damage", amount: 30000, was: "Door whole", is: "Door broken" });
    h.keepBack("acc", id, { reason: "cleaning", amount: 8000, was: "Clean", is: "Oven dirty" });
    assert.equal(h.keepBack("acc", id, { reason: "missing", amount: 62001, was: "x", is: "y" }).why, "more_than_deposit");
    assert.equal(h.okKeep(id, 0, "acc").why, "not_allowed");
    h.okKeep(id, 0, "man");
    h.okKeep(id, 1, "man");
    assert.equal(h.toGiveBack(id), 62000);
    h.giveBack("man", id);
    assert.equal(h.toGiveBack(id), 0);
    h.says(id, 0, "tom", false);
    h.says(id, 1, "tom", true);
    assert.ok(h.decided(id, 0, "man", 12500).ok);
    assert.equal(h.toGiveBack(id), 17500);
    assert.equal(h.noKeep(id, 1, "man").why, "nothing_waiting");
});
test("each owner's statement adds up, and a payout is never more than is there", () => {
    const { c, h, a1, place } = make();
    const id = sign(h, T(a1));
    h.billAll("acc");
    c.day = "2026-01-05";
    h.pay("acc", id, 100000, "cash");
    h.takeDeposit("acc", id, 100000, "landlord_account", "Bank 2");
    assert.equal(h.cost("acc", { place, kind: "repair", what: "Roof", amount: 25001, day: "2026-01-20" }).ok, true);
    assert.equal(h.okCost(h.costs[0].id, "acc").why, "not_allowed");
    c.day = "2026-01-31";
    // rent 1,000.00: 600.00 and 400.00. Fee 8 percent 80.00: 48.00 and 32.00. The roof waits for a yes
    assert.deepEqual(h.statement(place, "2026-01-01", "2026-01-31").map((r) => [r.owner, r.income, r.fee, r.costs, r.closing]), [["ann", 60000, -4800, 0, 55200], ["ben", 40000, -3200, 0, 36800]]);
    h.okCost(h.costs[0].id, "man"); // 250.01: 150.006 and 100.004, so 150.01 and 100.00
    assert.deepEqual(h.statement(place, "2026-01-01", "2026-01-31").map((r) => [r.costs, r.closing]), [[-15001, 40199], [-10000, 26800]]);
    assert.equal(h.free(place, "ann"), 10199); // 401.99 less 60 percent of the 500.00 kept in hand
    assert.equal(h.preparePayout("acc", place, "ann", 10200).why, "not_there");
    const o = h.preparePayout("acc", place, "ann", 10199).id;
    assert.equal(h.free(place, "ann"), 0);
    h.approvePayout(o, "man");
    h.payoutAnswer(o, true);
    h.payoutAnswer(o, false);
    assert.deepEqual(h.proof(place), { came_in: 100000, owners: 56800, fees: 8000, costs: 25001, paid_out: 10199, credit: 0, whole: true });
    h.setShares("man", place, "2026-02-01", [{ owner: "ann", bp: 5000 }, { owner: "ben", bp: 5000 }]);
    c.day = "2026-02-02";
    h.billAll("acc");
    h.pay("acc", id, 100000, "cash");
    assert.deepEqual(h.statement(place, "2026-02-01", "2026-02-28").map((r) => [r.owner, r.opening, r.income, r.fee, r.closing]), [["ann", 30000, 50000, -4000, 76000], ["ben", 26800, 50000, -4000, 72800]]);
    assert.equal(h.setShares("man", place, "2026-01-15", [{ owner: "ann", bp: 10000 }]).why, "days");
    assert.deepEqual(h.ownerSees("eve"), []);
});
test("everybody who applies is asked the same, a person decides and may be asked to look again", () => {
    const { c, h, a1 } = make();
    assert.equal(h.setAsks("let", a1, ["income", "religion"]).why, "may_not_ask");
    h.setAsks("let", a1, ["income", "reference"]);
    const a = h.apply("tom", a1, { income: "Pay slips", reference: "Old landlord" }).id, b = h.apply("una", a1, { income: "Pay slips" }).id;
    assert.equal(h.setAsks("let", a1, []).why, "already_open");
    assert.equal(h.apply("vic", a1, { nationality: "x" }).why, "may_not_ask");
    assert.equal(h.decide(b, "man", true).why, "asks_not_met");
    assert.equal(h.decide(a, "man", false).why, "reason");
    assert.equal(h.decide(a, "man", false, "asks_not_met").why, "reason");
    assert.equal(h.screen(a, "man").why, "not_allowed");
    h.screen(a, "tom");
    assert.equal(h.decide(a, "man", true).why, "partner_waiting");
    h.screened(a, "fine", "No late rent found");
    assert.ok(h.decide(a, "man", true).ok);
    assert.ok(h.decide(b, "man", false, "let_to_another").ok);
    assert.ok(h.askAgain(b, "una").ok);
    assert.equal(h.decide(b, "man", false, "let_to_another").why, "own_work");
    assert.ok(h.decide(b, "own", false, "let_to_another").ok);
    c.day = "2026-07-01";
    assert.equal(h.tidy(), 1);
    assert.deepEqual(h.applied[1].gave, {});
    assert.equal(Object.keys(h.applied[0].gave).length, 2);
});
test("a tenant sees only their own", () => {
    const { h, a1, a2 } = make();
    const x = sign(h, T(a1));
    sign(h, T(a2, { tenants: ["una"] }));
    h.billAll("acc");
    const s = h.tenantSees("tom");
    assert.deepEqual(s.leases.map((l) => l.id), [x]);
    assert.ok(s.bills.every((b) => b.lease === x));
    assert.deepEqual(h.roll(h.places[0].id).map((r) => [r.status, r.rent]), [["let", 100000], ["let", 100000]]);
});
