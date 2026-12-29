/** Johnny's LynkExchange tasks EXC-01 to EXC-20 (master blueprint sections 65 and 112), for invented sample businesses with sample
 *  partners and sample rates, on LynkExchange alone. TST-001: every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveExchange } from "../src/xclive.js";
import { LiveRates } from "../src/xcratelive.js";
const H = 3_600, D = 86_400, T0 = Date.UTC(2026, 10, 9, 9) / 1000; // Monday 9 November 2026, 09:00
const PEOPLE = [{ id: "ola", role: "owner", name: "Ola Berg" }, { id: "mia", role: "manager", name: "Mia Koch" }, { id: "abe", role: "accountant", name: "Abe Lund" }, { id: "sam", role: "staff", name: "Sam Roy" }];
const must = (r) => { assert.ok(r.ok, r.why); return r; };
/** Sample world: 1 USD cent = 6 XAF, 100 USD cents = 90 EUR cents, 1 USD cent = 100 KES cents at mid-market. */
const MID = { "USD-XAF": [6, 1], "XAF-USD": [1, 6], "USD-EUR": [90, 100], "EUR-USD": [100, 90], "USD-KES": [100, 1], "EUR-XAF": [20, 3] };
function partner(id, bps, x = {}, rates = MID) {
    return { id, signed: true, page: { name: `Sample ${id}`, licence: "S-1", regulator: "Sample regulator", until: T0 + 400 * D, protects: "Kept apart" },
        quote: (f, t) => { const m = rates[`${f}-${t}`]; return m ? { rate: [m[0] * (10_000 - bps), m[1] * 10_000], mid: m, seconds: 60 } : null; },
        ways: (_c, to) => (to === "KES" ? [{ way: "bank", fee: 200, arrives_s: 2 * D, promised: false }, { way: "mobile_money", fee: 50, arrives_s: 600, promised: true }, { way: "counter", fee: 300, arrives_s: 3_600, promised: false }] : [{ way: "bank", fee: 0, arrives_s: D, promised: false }]),
        needs: (_c, p) => ({ least: 100, most: 500_000_000, papers: p === "school_fees" ? ["admission_letter", "fee_note"] : p === "supplier_invoice" ? ["invoice"] : [] }), ...x };
}
function world(plan = "Max", partners = [partner("A", 40)]) {
    let t = T0;
    const now = () => t, r = new LiveRates(now, () => null), seed = () => { for (const [pair, rate] of Object.entries(MID))
        r.put({ pair, rate, t, source: "Sample" }); };
    seed();
    const x = new LiveExchange(PEOPLE.map((p) => ({ ...p })), "key", now, plan, "USD", r, partners);
    if (plan !== "Free")
        for (const p of ["mia", "abe"])
            must(x.letIn(p, "ola"));
    if (plan === "Pro" || plan === "Max")
        must(x.letIn("sam", "ola"));
    const add = (s) => { t += s; seed(); }, pay = (name, currency = "XAF", country = "CM", own = false) => must(x.addPayee({ name, currency, country, own, details: `acc ${name}` }, "ola")).id;
    const go = (payee, amount, by = "ola", o = {}) => { const p = x.payee(payee), q = must(x.price({ from: o.from ?? "USD", to: p.currency, amount, country: p.country, purpose: o.purpose ?? "", kind: p.own ? "convert" : "send" }, by)); return x.place(q.id, { payee, checked: t, papers: o.papers ?? [] }, by); };
    const done = (id) => { assert.ok(x.paid(id, `P-${id}`)); assert.ok(x.settled(id, x.orders.find((k) => k.id === id).to_amount, `R-${id}`)); };
    return { x, r, now, add, pay, go, done, at: (n) => { t = n; } };
}
test("EXC-01: a trader sees one full price and exactly what it is made of", () => {
    const w = world("Free"), q = must(w.x.price({ from: "USD", to: "XAF", amount: 100_000, country: "CM" }, "ola")).quote;
    assert.deepEqual([q.part_bps, q.to_amount], [50, 594_612]); // 100 000 - 500 = 99 500 cents x 6 x 0.996 = 594 612
    assert.deepEqual(w.x.whyThis(q), { at_mid: 600_000, arrives: 594_612, part: 3_000, way: 0, partner: 2_388 }); // 500 x 6 = 3 000; 99 500 x 6 x 0.004 = 2 388
    assert.equal(q.above_mid_bps, 90); // 5 388 of 600 000 = 0.898%
    assert.equal(w.x.price({ from: "USD", to: "JPY", amount: 100, country: "JP" }, "ola").why, "no_price");
    assert.equal(w.x.price({ from: "USD", to: "XAF", amount: 1.5, country: "CM" }, "ola").why, "amount");
});
test("EXC-02: among three partners the one from which most arrives wins, and an ended licence is out", () => {
    const w = world("Max", [partner("A", 40), partner("B", 25), partner("C", 10)]), get = () => w.x.price({ from: "USD", to: "XAF", amount: 1_000_000, country: "CM" }, "ola");
    assert.equal(get().quote.partner, "C");
    assert.equal(get().others, 2);
    w.x.partners[2].page.until = w.now();
    assert.equal(get().quote.partner, "B");
    w.x.partners[1].signed = false;
    assert.equal(get().quote.partner, "A");
    w.x.partners[0].signed = false;
    assert.equal(get().why, "coming_soon");
    const p = w.x.price({ from: "USD", to: "XAF", amount: 1_000_000, country: "CM", practice: true }, "ola");
    assert.equal(p.quote.practice, true);
});
test("EXC-03: money for a brother in Nairobi, three ways side by side, and a fee given back when it is late", () => {
    const w = world("Free"), W = w.x.ways({ from: "USD", to: "KES", amount: 10_000, country: "KE" }, "ola"); // part 50; (10 000 - 50 - fee) x 99.6
    assert.deepEqual(W.map((q) => [q.way, q.to_amount]), [["mobile_money", 986_040], ["bank", 971_100], ["counter", 961_140]]);
    const bro = w.pay("Tom", "KES", "KE");
    w.add(D);
    const id = must(w.go(bro, 10_000)).id;
    assert.ok(w.x.paid(id, "P1"));
    assert.equal(w.x.orders[0].expects, w.now() + 600);
    w.add(600);
    assert.deepEqual(w.x.late(), []);
    w.add(1);
    assert.deepEqual(w.x.late(), [id]);
    assert.ok(w.x.settled(id, 986_040, "R1"));
    assert.equal(w.x.orders[0].fee_back, "owed");
    assert.ok(w.x.feeBack(id, "F1"));
    assert.equal(w.x.feeBack(id, "F1"), false);
});
test("EXC-04: a supplier must get exactly 10,000,000 francs, not one less", () => {
    const w = world("Max"), q = must(w.x.price({ from: "USD", to: "XAF", want: 10_000_000, country: "CM" }, "ola")).quote; // part 20 bps
    assert.equal(q.amount, 1_676_714);
    assert.ok(q.to_amount >= 10_000_000); // 10 000 000 / 5.976 = 1 673 360.1 -> 1 673 361 net; 1 676 714 - 3 353 = 1 673 361; one cent less leaves 1 673 360
    const one = w.x.price({ from: "USD", to: "XAF", amount: q.amount - 1, country: "CM" }, "ola").quote;
    assert.equal(one.to_amount >= 10_000_000, false);
});
test("EXC-05: a thief who adds a new account gets nothing", () => {
    const w = world(), good = w.pay("Mill");
    w.add(D);
    w.done(must(w.go(good, 50_000)).id);
    const thief = w.pay("Mill Ltd");
    assert.equal(w.go(thief, 50_000).why, "payee_waits");
    must(w.x.stopPayee(thief, "abe"));
    w.add(D);
    assert.equal(w.go(thief, 50_000).why, "no_payee");
    must(w.x.changePayee(good, "acc new", "abe"));
    assert.equal(w.go(good, 50_000).why, "payee_waits");
    w.add(D);
    must(w.x.setRules({ trusted_only: true }, "ola"));
    assert.equal(w.go(good, 50_000).why, "not_trusted");
    assert.equal(w.x.trust(good, true, "mia").why, "not_allowed");
    must(w.x.trust(good, true, "ola"));
    must(w.go(good, 50_000));
    must(w.x.changePayee(good, "acc third", "abe"));
    w.add(D);
    assert.equal(w.go(good, 50_000).why, "not_trusted");
    const twin = w.x.addPayee({ name: "Other name", currency: "XAF", country: "CM", details: "ACC-THIRD" }, "ola");
    assert.equal(twin.same_as, good);
    assert.ok(!JSON.stringify(w.x.payees).includes("acc"));
});
test("EXC-06: cutting a payment into small ones does not get past the second person", () => {
    const w = world(), p = w.pay("Mill");
    w.add(D);
    must(w.x.setRules({ approve_over: 100_000 }, "ola"));
    assert.equal(must(w.go(p, 60_000, "abe")).state, "placed");
    const b = must(w.go(p, 60_000, "abe"));
    assert.equal(b.state, "waiting"); // 600 + 600 = 1 200 over 1 000
    const q = () => must(w.x.price({ from: "USD", to: "XAF", amount: 60_000, country: "CM" }, "mia")).id;
    assert.equal(w.x.approve(b.id, { checked: w.now(), quote: q() }, "abe").why, "not_allowed");
    assert.equal(w.x.approve(b.id, { checked: w.now() - 301, quote: q() }, "mia").why, "check_first");
    must(w.x.approve(b.id, { checked: w.now(), quote: q() }, "mia"));
    const own = must(w.go(p, 200_000, "mia"));
    assert.equal(own.state, "waiting");
    assert.equal(w.x.approve(own.id, { checked: w.now(), quote: q() }, "mia").why, "needs_second");
});
test("EXC-07: the rate falls while the manager is at lunch, and nobody approves blind", () => {
    const rates = { ...MID }, w = world("Max", [partner("A", 0, {}, rates)]), p = w.pay("Mill");
    w.add(D);
    must(w.x.setRules({ approve_over: 0 }, "ola"));
    const id = must(w.go(p, 1_000_000, "abe")).id, q = () => must(w.x.price({ from: "USD", to: "XAF", amount: 1_000_000, country: "CM" }, "mia")).id;
    w.add(2 * H);
    assert.equal(w.x.approve(id, { checked: w.now() }, "mia").why, "price_over");
    rates["USD-XAF"] = [59, 10];
    const r = w.x.approve(id, { checked: w.now(), quote: q() }, "mia");
    assert.deepEqual([r.why, r.less], ["less_arrives", 99_800]); // 998 000 x 6 = 5 988 000 before; x 5.9 = 5 888 200 now
    must(w.x.approve(id, { checked: w.now(), quote: q(), less_ok: true }, "mia"));
    assert.equal(w.x.orders[0].to_amount, 5_888_200);
});
test("EXC-08: 1,000 salaries go out as one list, and one wrong line stops it with its reason", () => {
    const w = world("Pro"), L = Array.from({ length: 1_000 }, (_, i) => ({ payee: w.pay(`W${i}`), want: 150_000 + i }));
    assert.equal(w.x.prepareBatch({ name: "Nov", from: "USD", lines: [...L, L[0]], checked: w.now() }, "abe").why, "higher_plan");
    w.add(D);
    must(w.x.setRules({ approve_over: 100_000 }, "ola"));
    const bad = w.x.prepareBatch({ name: "Nov", from: "USD", lines: [{ payee: "none", want: 5 }, L[1], { payee: L[2].payee, want: 0 }], checked: w.now() }, "abe");
    assert.deepEqual(bad.wrong, [{ line: 1, why: "no_payee" }, { line: 3, why: "amount" }]);
    assert.equal(w.x.orders.length, 0);
    const b = must(w.x.prepareBatch({ name: "Nov", from: "USD", lines: L, checked: w.now() }, "abe"));
    assert.equal(w.x.orders.filter((o) => o.state === "waiting").length, 1_000);
    assert.equal(w.x.approveBatch(b.id, { checked: w.now() }, "abe").why, "not_allowed");
    must(w.x.approveBatch(b.id, { checked: w.now() }, "mia"));
    for (const o of w.x.orders)
        w.done(o.id);
    assert.ok(w.x.orders.every((o, i) => o.arrived >= 150_000 + i && o.arrived < 150_000 + i + 12));
    assert.equal(w.x.orders.reduce((s, o) => s + o.amount, 0), b.total); // each cent is worth just under 6 francs
});
test("EXC-09: the same salary line twice and the same invoice again are shown, not blocked", () => {
    const w = world(), p = w.pay("Mill"), q = w.pay("Farm");
    w.add(D);
    assert.deepEqual(must(w.x.prepareBatch({ name: "x", from: "USD", lines: [{ payee: p, want: 9_000 }, { payee: q, want: 9_000 }, { payee: p, want: 9_000 }], checked: w.now() }, "ola")).check, [3]);
    const a = must(w.go(p, 70_000));
    assert.deepEqual(a.check, []);
    w.add(5 * D);
    assert.deepEqual(must(w.go(p, 70_000)).check, [a.id]);
    w.add(31 * D);
    assert.deepEqual(must(w.go(p, 70_000)).check, []);
});
test("EXC-10: an importer holds a rate for 60 days and uses it in three parts", () => {
    const rates = { ...MID }, w = world("Pro", [partner("A", 40, { hold: () => ({ rate: [594, 100], fee_bps: 50 }) }, rates), partner("B", 10, { hold: () => ({ rate: [595, 100], fee_bps: 70 }) }, rates)]), p = w.pay("Mill");
    w.add(D);
    const h = must(w.x.holdRate({ from: "USD", to: "XAF", amount: 1_000_000, days: 60 }, "mia"));
    assert.equal(h.fee, 7_000);
    rates["USD-XAF"] = [5, 1]; // B holds the better rate; 0.70% of 1 000 000
    const use = (n) => w.x.useHold(h.id, n, "CM", "abe"), q = must(use(400_000));
    assert.equal(q.quote.to_amount, 2_372_860); // part 0.30% = 1 200; 398 800 x 5.95
    must(w.x.place(q.id, { payee: p, checked: w.now() }, "abe"));
    assert.equal(w.x.holds[0].left, 600_000);
    assert.equal(use(600_001).why, "amount");
    const c = must(use(600_000)), o = must(w.x.place(c.id, { payee: p, checked: w.now() }, "abe"));
    must(w.x.cancel(o.id, "abe"));
    assert.equal(w.x.holds[0].left, 600_000);
    w.add(59 * D);
    assert.ok(use(1_000).ok);
    w.add(D);
    w.x.tick();
    assert.equal(use(1_000).why, "hold_over");
    assert.equal(world("Plus").x.holdRate({ from: "USD", to: "XAF", amount: 1, days: 1 }, "mia").why, "higher_plan");
});
test("EXC-11: a standing instruction on the 31st, told a day before, never above its total", () => {
    const w = world(), p = w.pay("Rent");
    w.at(Date.UTC(2026, 11, 31, 9) / 1000 - 2 * D);
    w.add(0);
    const base = { kind: "schedule", from: "USD", to: "XAF", each: 40_000, cap: 100_000, payee: p, until: w.now() + 200 * D, every: "month", start: w.now() + 2 * D }, id = must(w.x.instruct({ ...base, checked: w.now() }, "ola")).id;
    w.add(D);
    assert.deepEqual(w.x.tick(), []);
    assert.ok(w.x.instructionLive(id));
    assert.deepEqual(w.x.tick(), [{ instruction: id, what: "soon" }]);
    assert.deepEqual(w.x.tick(), []);
    w.add(D);
    assert.equal(w.x.tick()[0].what, "made");
    assert.deepEqual(w.x.tick(), []);
    assert.deepEqual(w.x.dueTimes(w.x.instructions[0]).slice(0, 3).map((t) => new Date(t * 1000).toISOString().slice(0, 13)), ["2026-12-31T09", "2027-01-31T09", "2027-02-28T09"]);
    w.at(Date.UTC(2027, 0, 31, 10) / 1000);
    w.add(0);
    assert.equal(w.x.tick()[0].what, "made");
    w.at(Date.UTC(2027, 1, 28, 10) / 1000);
    w.add(0);
    assert.deepEqual(w.x.tick(), [{ instruction: id, what: "stopped", why: "total" }]);
    assert.equal(w.x.instructions[0].spent, 80_000); // 120 000 would pass 100 000
    must(w.x.setRules({ approve_over: 50_000 }, "ola"));
    assert.equal(w.x.instruct({ ...base, start: w.now(), until: w.now() + D * 90, checked: w.now() }, "ola").why, "needs_second");
    must(w.x.instruct({ ...base, start: w.now(), until: w.now() + D * 90, checked: w.now(), second: "mia" }, "ola"));
});
test("EXC-12: a target rate is reached for a moment, and a missed month is not made up twice", () => {
    const rates = { ...MID }, w = world("Free", [partner("A", 0, {}, rates)]), p = w.pay("Me", "XAF", "CM", true);
    w.add(D);
    const id = must(w.x.instruct({ kind: "target", from: "USD", to: "XAF", each: 50_000, cap: 50_000, payee: p, until: w.now() + 90 * D, target: [62, 10], checked: w.now() }, "ola")).id;
    w.x.instructionLive(id);
    assert.equal(w.x.instruct({ kind: "target", from: "USD", to: "XAF", each: 1, cap: 1, payee: p, until: w.now() + D, target: [7, 1], checked: w.now() }, "ola").why, "higher_plan");
    w.r.put({ pair: "USD-XAF", rate: [63, 10], t: w.now() - 0, source: "Other" });
    assert.deepEqual(w.x.tick(), []); // the market touched it, the partner's own rate did not
    rates["USD-XAF"] = [62, 10];
    assert.deepEqual(w.x.tick().map((x) => x.what), ["made", "stopped"]);
    assert.equal(w.x.orders[0].to_amount, 308_450);
    assert.equal(w.x.orders[0].kind, "convert"); // 50 000 - 250 = 49 750 x 6.2
    const m = world(), q = m.pay("Rent");
    m.add(D);
    const s = must(m.x.instruct({ kind: "schedule", from: "USD", to: "XAF", each: 100, cap: 10_000, payee: q, until: m.now() + 60 * D, every: "week", start: m.now(), checked: m.now() }, "ola")).id;
    m.x.instructionLive(s);
    must(m.x.pause(2, "ola"));
    assert.deepEqual(m.x.tick(), []);
    m.add(D + 1);
    assert.deepEqual(m.x.tick(), [{ instruction: s, what: "missed", why: "paused" }]);
    m.add(6 * D);
    assert.equal(m.x.tick()[0].what, "made");
    assert.equal(m.x.orders.length, 1);
});
test("EXC-13: forced at the door, the owner cannot send, and cannot end the pause", () => {
    const w = world(), p = w.pay("Mill");
    w.add(D);
    must(w.x.setRules({ approve_over: 0 }, "ola"));
    const o = must(w.go(p, 1_000, "abe")).id;
    must(w.x.pause(7, "ola"));
    must(w.x.pause(1, "ola"));
    assert.equal(w.x.pause(8, "ola").why, "days");
    assert.equal(w.go(p, 1_000).why, "paused");
    w.add(6 * D);
    const q = must(w.x.price({ from: "USD", to: "XAF", amount: 1_000, country: "CM" }, "mia")).id;
    assert.equal(w.x.approve(o, { checked: w.now(), quote: q }, "mia").why, "paused");
    w.add(D);
    const n = must(w.x.price({ from: "USD", to: "XAF", amount: 1_000, country: "CM" }, "mia")).id;
    must(w.x.approve(o, { checked: w.now(), quote: n }, "mia"));
    must(w.x.setWord("ola", "Blue heron"));
    assert.equal(w.x.setWord("ola", "123456").why, "word_number");
    assert.equal(w.x.setWord("ola", "berg").why, "word_name");
    assert.equal(w.x.setWord("ola", "abc").why, "word_length");
    assert.equal(w.x.words.ola, "Blue heron");
});
test("EXC-14: limits the owner sets hold per payment and per day, in any currency", () => {
    const w = world(), p = w.pay("Mill");
    w.add(D);
    must(w.x.setRules({ each: 100_000, day: 150_000 }, "ola"));
    assert.equal(w.go(p, 100_001).why, "over_your_limit");
    must(w.go(p, 90_000));
    assert.equal(w.go(p, 60_001).why, "over_your_day");
    must(w.go(p, 30_000));
    assert.equal(w.go(p, 27_001, "ola", { from: "EUR" }).why, "over_your_day"); // 27 001 euro cents = 30 001 US cents
    must(w.go(p, 27_000, "ola", { from: "EUR" }));
    w.add(D + 1);
    must(w.go(p, 90_000));
    w.at(w.now() + 2 * H);
    assert.equal(w.go(p, 1_000, "ola", { from: "EUR" }).why, "limit_unknown"); // no rate for 2 hours: euros cannot be valued, so no guess
});
test("EXC-15: paid but not delivered goes back in full, and the same answer twice changes nothing", () => {
    const w = world(), p = w.pay("Mill");
    w.add(D);
    const id = must(w.go(p, 250_000)).id;
    assert.equal(w.x.settled(id, 5, "x"), false);
    assert.ok(w.x.paid(id, "P1"));
    assert.equal(w.x.paid(id, "P1"), false);
    assert.equal(w.x.cancel(id, "ola").why, "too_late");
    assert.ok(w.x.checking(id));
    assert.equal(w.x.follow(w.x.followCode(id)).state, "being_checked");
    assert.ok(w.x.notDelivered(id, "account_closed"));
    assert.equal(w.x.settled(id, 5, "x"), false);
    assert.equal(w.x.refunded(id, 249_500, "B1").why, "not_all");
    must(w.x.refunded(id, 250_000, "B1"));
    assert.equal(w.x.refunded(id, 250_000, "B1").why, "no_order");
    const f = must(w.go(p, 1_000)).id;
    assert.ok(w.x.notDelivered(f, "no_money"));
    assert.equal(w.x.orders[1].state, "failed");
    assert.equal(w.x.volume(), 0);
    assert.equal(w.x.proof(id, "ola").why, "not_settled");
});
test("EXC-16: a designer asks a client abroad to pay, and the receiver of money sees no secrets", () => {
    const w = world("Free"), a = must(w.x.ask({ amount: 6_000_000, currency: "XAF", note: "Logo", days: 30 }, "ola")), s = w.x.askPrice(a.code, "USD", "CM");
    assert.deepEqual([s.want, s.pay], [6_000_000, 1_009_062]); // 6 000 000 / 5.976 = 1 004 016.1 -> 1 004 017 net; 1 009 062 - 5 045 = 1 004 017
    assert.equal(w.x.askPrice("wrong", "USD", "CM").why, "ask_over");
    assert.equal(w.x.askPaid(a.code, 5_999_999, "R").why, "other_amount");
    must(w.x.askPaid(a.code, 6_000_000, "R"));
    must(w.x.askPaid(a.code, 6_000_000, "R"));
    assert.equal(w.x.askPaid(a.code, 6_000_000, "S").why, "paid_twice");
    assert.ok(!JSON.stringify(w.x.asks).includes(a.code));
    const p = w.pay("Mill");
    w.add(D);
    const id = must(w.go(p, 10_000)).id, seen = w.x.follow(w.x.followCode(id));
    assert.deepEqual(Object.keys(seen).sort(), ["amount", "currency", "expects", "late", "state"]);
    assert.equal(w.x.follow(id), null);
});
test("EXC-17: one payment is shared between five heirs to the last franc", () => {
    const w = world(), L = [3_333, 3_333, 1_667, 1_000, 667].map((bp, i) => ({ payee: w.pay(`H${i}`), bp }));
    w.add(D);
    const q = () => must(w.x.price({ from: "USD", to: "XAF", amount: 1_000_003, country: "CM" }, "ola")).id;
    assert.equal(w.x.place(q(), { shares: L.slice(1), checked: w.now() }, "ola").why, "shares");
    const id = must(w.x.place(q(), { shares: L, checked: w.now() }, "ola")).id;
    w.done(id);
    const o = w.x.orders[0];
    assert.equal(o.arrived, 5_964_065);
    assert.equal(o.got.reduce((a, b) => a + b, 0), 5_964_065);
    assert.ok(o.got.every((g, i) => Math.abs(g - (5_964_065 * L[i].bp) / 10_000) < 1)); // 1 000 003 - 2 000 = 998 003 x 5.976 = 5 964 065.9, rounded down
    assert.equal(world("Free").x.has("several_receivers"), false);
});
test("EXC-18: a tax office checks a proof, and one changed figure fails it", () => {
    const w = world(), p = w.pay("Mill");
    w.add(D);
    const id = must(w.go(p, 100_000)).id;
    w.done(id);
    const c = must(w.x.proof(id, "abe")).code;
    assert.equal(w.x.proof(id, "abe").code, c);
    const v = w.x.checkProof(c);
    assert.deepEqual([v.result, v.amount, v.arrived, v.day], ["passed", 100_000, 596_404, "2026-11-10"]); // 99 800 x 5.976 = 596 404.8
    assert.ok(!JSON.stringify(v).includes("Mill"));
    assert.equal(w.x.checkProof("nothing").result, "not_passed");
    w.x.orders[0].arrived = 596_405;
    assert.equal(w.x.checkProof(c).result, "not_passed");
});
test("EXC-19: licensed sellers are compared by what arrives, an alert rings once, and crypto stays a referral", () => {
    const w = world(), S = (id, rate, fee, until = T0 + D) => { w.r.sellers.push({ id, name: id, country: "CM", home: "XAF", licence: "L", regulator: "R", until, counter: id === "b", sells: { "USD-XAF": { rate, fee, least: 100, most: 1_000_000, t: T0 } } }); };
    S("a", [6, 1], 500);
    S("b", [595, 100], 0);
    S("c", [7, 1], 0, T0);
    assert.deepEqual(w.r.compare("USD", "XAF", 10_000, "CM").map((x) => [x.seller, x.arrives, x.behind]), [["b", 59_500, 0], ["a", 57_000, 2_500]]);
    assert.equal(w.r.compare("USD", "XAF", 100_000, "CM")[0].seller, "a");
    assert.equal(w.r.board("a").length, 1);
    assert.equal(w.r.board("c").length, 0); // 99 500 x 6 = 597 000 beats 595 000
    must(w.r.alert("ola", "USD-XAF", [61, 10]));
    const put = (r) => { w.at(w.now() + 60); return w.r.put({ pair: "USD-XAF", rate: r, t: w.now(), source: "Live" }).alerts.length; };
    assert.deepEqual([put([605, 100]), put([61, 10]), put([612, 100]), put([6_097, 1_000]), put([61, 10]), put([609, 100]), put([62, 10])], [0, 1, 0, 0, 0, 0, 1]); // it rings again only after falling 0.1% below 6.1, that is under 6.0939
    assert.equal(w.r.put({ pair: "USD-XAF", rate: [6, 1], t: w.now(), source: "" }).why, "source");
    w.at(T0 + 2 * H);
    const old = w.r.rate("USD", "XAF");
    assert.equal(old.old, true);
    assert.equal(w.r.worth(100, "USD", "XAF"), null);
    assert.deepEqual([w.r.rate("XAF", "KES").rate, w.r.rate("XAF", "KES").worked_out], [[500, 31], true]); // 10/62 x 100
    w.r.crypto.push({ id: "k", name: "K", country: "CM", licence: "L", until: T0 + 9 * D, fee_text: "0.1%", checked: T0, site: "https://example.com/" });
    assert.equal(w.r.refer("ola", true, "k", "CM", true).why, "not_here");
    w.r.cryptoYes = ["CM"];
    assert.equal(w.r.refer("ola", false, "k", "CM", true).why, "adults_only");
    assert.equal(w.r.refer("ola", true, "k", "CM", false).why, "warning_first");
    assert.equal(w.r.refer("ola", true, "k", "CM", true).we_get, 0);
});
test("EXC-20: a group's month: levels, the desk, papers, the partner's list and a report that adds up", () => {
    const w = world("Pro"), p = w.pay("Mill"), s = w.pay("School");
    w.add(D);
    assert.equal(w.x.part(), 30);
    w.done(must(w.go(p, 10_000_000)).id);
    assert.equal(w.x.part(), 20); // 100 000 dollars in 30 days reaches the last level
    assert.equal(w.go(s, 50_000, "abe", { purpose: "school_fees" }).why, "papers");
    assert.deepEqual(w.x.before("CM", "school_fees", ["fee_note"]).missing, ["admission_letter"]);
    const t = must(w.x.addTemplate({ name: "Fees", purpose: "school_fees", payee: s, from: "USD", papers: ["fee_note", "admission_letter"] }, "abe")).id, q = must(w.x.fromTemplate(t, 600_000, "abe"));
    w.done(must(w.x.place(q.id, { payee: q.payee, papers: q.papers, checked: w.now() }, "abe")).id);
    const d = must(w.x.askDesk({ from: "USD", to: "XAF", amount: 200_000_000, payee: p }, "abe")).id, dq = must(w.x.deskAnswers(d, { partner: "A", person: "Desk person", rate: [599, 100], fee: 0, seconds: 900, arrives_s: D }));
    assert.equal(dq.quote.to_amount, 1_195_604_000);
    w.done(must(w.x.place(dq.id, { payee: p, checked: w.now() }, "ola")).id); // 200 000 000 - 400 000 = 199 600 000 x 5.99
    const R = w.x.report(0, w.now() + 1, "abe");
    assert.equal(R.length, 1);
    assert.equal(R[0].amount, w.x.orders.reduce((n, o) => n + o.amount, 0));
    assert.equal(R[0].part, 30_000 + 201 + 400_000); // 0.30% of 10 000 000; 0.20% of 100 603 = 201.2; 0.20% of 200 000 000
    const rows = w.x.orders.map((o) => ({ ref: o.ref, amount: o.amount, arrived: o.arrived }));
    assert.deepEqual(w.x.matchList("A", rows, 0, w.now() + 1, "abe"), { same: 3, not_with_us: [], not_with_them: [], differs: [] });
    rows[0].arrived -= 1;
    rows[1].ref = "ghost";
    assert.deepEqual(w.x.matchList("A", rows, 0, w.now() + 1, "abe"), { same: 1, not_with_us: ["ghost"], not_with_them: [w.x.orders[1].id], differs: [w.x.orders[0].ref] });
    assert.equal(world("Plus").x.letIn("sam", "ola").why, "higher_plan");
    w.x.online = false;
    assert.equal(w.x.price({ from: "USD", to: "XAF", amount: 1_000, country: "CM" }, "ola").why, "no_connection");
    must(w.x.letOut("abe", "ola"));
    assert.equal(w.x.report(0, 9, "abe"), null);
});
