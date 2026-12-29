/** Johnny's VCC-01 to VCC-20: company cards for a team at Microsoft, with invented shops, people and sums. Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCards, cdLooser, cdSince, cdStatement } from "../src/cardlive.js";
const T0 = 1_796_032_800, M = 60, H = 3600, D = 86_400; // Monday 30 November 2026, 10:00 UTC
const PEOPLE = [{ id: "own", name: "Grace", role: "owner" }, { id: "man", name: "Eric", role: "manager" }, { id: "man2", name: "Lena", role: "manager" }, { id: "fin", name: "Paul", role: "finance" }, { id: "ana", name: "Ana", role: "holder" }, { id: "ben", name: "Ben", role: "holder" }];
function team(x = {}) {
    const clock = { t: T0 }, C = new LiveCards({ offset_min: 0, people: PEOPLE, ...(x.dispute_days === undefined ? { dispute_days: 120 } : { dispute_days: x.dispute_days }) }, () => clock.t);
    C.budgets.push({ id: "mkt", name: "Marketing", owner: "man", month: x.month ?? 1_000_000, rules: {}, extra: {} });
    C.money["EUR"] = x.money ?? 5_000_000;
    let k = 0, q = 0;
    const card = (rules = {}, o = {}) => { const r = C.ask({ by: "ana", holder: "ana", kind: "general", name: "Card", budget: "mkt", life: 50_000, why: "work", ...o, rules }); assert.ok(r.ok, JSON.stringify(r)); assert.ok(C.approve(r.id, "own").ok); const y = C.requests.at(-1); if (y.state === "asked")
        assert.ok(C.approve(r.id, "man").ok); const m = C.made(r.id, { ok: true, card: `c${++k}`, last4: String(1000 + k), currency: "EUR" }); assert.ok(m.ok); return `c${k}`; };
    const buy = (c, amount, o = {}) => { const a = { id: `a${++q}`, card: c, amount, merchant: "m1", name: "Shop One", mcc: "5999", country: "DE", way: "online", at: clock.t, ...o }; return { id: a.id, ...C.decide(a) }; };
    const take = (c, ask, amount, o = {}) => { const id = o.id ?? `t${++q}`; assert.ok(C.clear({ id, ask, card: c, amount, at: clock.t, merchant: "m1", name: "Shop One", mcc: "5999", ...o }).ok); return id; };
    return { C, clock, card, buy, take };
}
test("VCC-01: a card is asked for, approved by the right people and made only by the issuer, once", () => {
    const { C } = team(), ask = (life, by = "ana") => { const r = C.ask({ by, holder: "ana", kind: "general", name: "Travel", budget: "mkt", life, why: "fair in Oslo" }); assert.ok(r.ok); return r.id; };
    const a = ask(50_000);
    assert.deepEqual(C.approve(a, "ana"), { ok: false, why: "role" });
    assert.deepEqual(C.made(a, { ok: true, card: "x", last4: "1111", currency: "EUR" }), { ok: false, why: "state" });
    assert.ok(C.approve(a, "man").ok);
    assert.equal(C.requests[0].state, "approved");
    const b = ask(50_001);
    assert.ok(C.approve(b, "man").ok);
    assert.equal(C.requests[1].state, "asked", "above 500.00 the owner decides too");
    assert.deepEqual(C.approve(b, "man"), { ok: false, why: "own" });
    assert.ok(C.approve(b, "own").ok);
    assert.equal(C.requests[1].state, "approved");
    const c = ask(500_000);
    C.approve(c, "own");
    assert.equal(C.requests[2].state, "asked", "from 5,000.00 it takes two");
    C.approve(c, "man2");
    assert.equal(C.requests[2].state, "approved");
    const d = ask(10_000, "man");
    assert.deepEqual(C.approve(d, "man"), { ok: false, why: "own" });
    for (let i = 0; i < 2; i++)
        assert.ok(C.made(a, { ok: true, card: "c9", last4: "4242", currency: "EUR" }).ok);
    assert.equal(C.cards.length, 1);
    assert.equal(C.made(b, { ok: true, card: "c8", last4: "4242424242424242", currency: "EUR" }).ok, false, "a whole number is never taken in");
    assert.equal(C.made(c, { ok: false }).ok, false);
    assert.equal(C.requests[2].state, "failed");
    assert.equal(C.cards.length, 1);
});
test("VCC-02: the rules of the business, the budget and the card all speak, and every reason is told", () => {
    const { C, card, buy } = team(), c = card({ each: 10_000, countries: ["DE", "FR"], from_min: 480, to_min: 1200 });
    C.rules = { not_mccs: ["7995"] };
    C.budgets[0].rules = { ways: ["online", "shop"] };
    assert.ok(buy(c, 10_000).ok);
    const x = buy(c, 10_001, { mcc: "7995", country: "US", way: "wallet", at: T0 + 12 * H });
    assert.deepEqual(x.why, ["each", "category", "country", "way", "hours"]);
    assert.equal(x.amount, 0);
    assert.deepEqual(buy(c, 100, { way: "cash" }).why, ["way"]);
    assert.ok(buy(card({}, { by: "ben", holder: "ben" }), 100).ok);
    C.budgets[0].rules = {};
    assert.deepEqual(buy(c, 100, { way: "cash" }).why, ["way"], "cash from a machine only where a rule says so");
    // 20:00 is 1200 minutes: no longer inside; 08:00 is
    assert.deepEqual(buy(c, 100, { at: T0 + 10 * H }).why, ["hours"]);
    assert.ok(buy(c, 100, { at: T0 + 22 * H }).ok);
});
test("VCC-03: day, week and month start on the business's own clock", () => {
    // Douala is one hour ahead: Monday 30 November 00:30 there is Sunday 23:30 UTC
    const sun = T0 - 10 * H - 30 * M;
    assert.equal(cdSince(sun, "day", 60), T0 - 11 * H);
    assert.equal(cdSince(sun, "week", 60), T0 - 11 * H);
    assert.equal(cdSince(sun, "week", 0), T0 - 10 * H - 7 * D);
    assert.equal(cdSince(T0, "month", 60), Date.UTC(2026, 10, 1) / 1000 - 3600);
    assert.equal(cdSince(T0, "year"), Date.UTC(2026, 0, 1) / 1000);
    const { card, buy, clock } = team(), c = card({ day: 10_000, week: 15_000, month: 18_000 });
    assert.ok(buy(c, 9_000).ok);
    assert.deepEqual(buy(c, 1_001).why, ["day"]);
    assert.ok(buy(c, 1_000).ok);
    clock.t = T0 + D; /* 1 December: a new day and a new month in the same week, 10000 used */
    assert.deepEqual(buy(c, 5_001).why, ["week"]);
    assert.ok(buy(c, 5_000).ok);
    clock.t = T0 + 7 * D; /* week new, month has 5000 */
    assert.ok(buy(c, 10_000).ok);
    clock.t = T0 + 8 * D;
    assert.deepEqual(buy(c, 3_001).why, ["month"]);
    assert.ok(buy(c, 3_000).ok);
});
test("VCC-04: a hold, a night more, a part given back, and the money taken in two parts", () => {
    const { C, card, buy, take } = team(), c = card({ life: 50_000 }), h = buy(c, 20_000, { mcc: "7011", merchant: "hotel" });
    assert.ok(h.ok);
    assert.ok(C.add(h.id, 10_000).ok);
    assert.deepEqual(C.add(h.id, 20_001).why, ["life"]);
    assert.ok(C.less(h.id, 5_000).ok);
    assert.equal(C.budget("mkt").used, 25_000);
    take(c, h.id, 10_000, { mcc: "7011", merchant: "hotel", last: false });
    assert.equal(C.budget("mkt").used, 25_000, "10,000 taken and 15,000 still held");
    take(c, h.id, 14_000, { mcc: "7011", merchant: "hotel" });
    assert.equal(C.budget("mkt").used, 24_000, "1,000 is free again");
    assert.deepEqual(C.took.map((x) => x.marks), [[], []]);
    take(c, h.id, -4_000, { mcc: "7011", merchant: "hotel" });
    assert.equal(C.budget("mkt").used, 20_000);
    assert.equal(C.free("EUR"), 4_980_000);
});
test("VCC-05: a tip on top is usual, anything else above the hold is written down and marked, never lost", () => {
    const { C, card, buy, take } = team(), c = card(), a = buy(c, 5_000, { mcc: "5812", merchant: "bistro" }), b = buy(c, 5_000, { mcc: "5812", merchant: "bistro" }), s = buy(c, 5_000);
    take(c, a.id, 6_000, { mcc: "5812", merchant: "bistro" }); /* a fifth on top: 6000 */
    take(c, b.id, 6_001, { mcc: "5812", merchant: "bistro" });
    take(c, s.id, 5_001);
    assert.deepEqual(C.took.map((x) => x.marks), [[], ["over"], ["over"]]);
    take(c, "none", 700, { merchant: "m7" });
    assert.deepEqual(C.took[3].marks, ["no_hold"]);
    const id = C.took[0].id;
    take(c, a.id, 6_000, { id });
    assert.equal(C.took.length, 4, "the same line twice counts once");
    assert.equal(C.budget("mkt").used, 17_702);
    assert.equal(C.look_at().length, 3);
});
test("VCC-06: money moves only in the moment: nothing on a card, one pot behind all, never spent twice", () => {
    const { C, card, buy, take } = team({ money: 30_000 }), a = card(), b = card({}, { by: "ben", holder: "ben" });
    assert.ok(buy(a, 20_000).ok);
    assert.deepEqual(buy(b, 10_001).why, ["money"]);
    const x = buy(b, 10_000);
    assert.ok(x.ok);
    assert.equal(C.free("EUR"), 0);
    assert.deepEqual(buy(a, 1).why, ["money"]);
    assert.ok(C.less(x.id, 10_000).ok);
    assert.equal(C.free("EUR"), 10_000);
    C.money["EUR"] = 60_000; /* the issuer tells of a top-up */
    assert.ok(buy(b, 40_000).ok);
    take(a, "a1", 20_000);
    assert.equal(C.free("EUR"), 0);
    assert.deepEqual(C.decide(C.holds[0].ask), { ok: true, amount: 20_000, why: [], ask: false }, "the same question twice has the same answer and holds nothing more");
    assert.equal(C.free("EUR"), 0);
});
test("VCC-07: a shop that takes a part gets exactly what is left", () => {
    const { C, card, buy } = team({ month: 30_000 }), c = card({ each: 50_000, day: 25_000 });
    assert.ok(buy(c, 12_000).ok);
    const p = buy(c, 20_000, { part_ok: true });
    assert.ok(p.ok);
    assert.equal(p.amount, 13_000); /* the day: 25,000 - 12,000 */
    assert.equal(buy(c, 100, { part_ok: true }).ok, false);
    const d = card({}, { by: "ben", holder: "ben" }), q = buy(d, 20_000, { part_ok: true });
    assert.equal(q.amount, 5_000); /* the budget: 30,000 - 25,000 */
    assert.equal(C.budget("mkt").left, 0);
    assert.deepEqual(buy(d, 9_000, { part_ok: true, way: "cash" }).why, ["way", "budget"], "a part never passes a rule that says no");
});
test("VCC-08: a budget asks for more: another manager says yes, for this month only", () => {
    const { C, card, buy, clock } = team({ month: 20_000 }), c = card();
    assert.ok(buy(c, 18_000).ok);
    assert.deepEqual(buy(c, 5_000).why, ["budget"]);
    const m = C.askMore("mkt", 10_000, "man", "print for the fair");
    assert.ok(m.ok);
    assert.deepEqual(C.answerMore(m.id, "man", true), { ok: false, why: "own" });
    assert.deepEqual(C.answerMore(m.id, "ana", true), { ok: false, why: "role" });
    assert.ok(C.answerMore(m.id, "own", true).ok);
    assert.deepEqual(C.budget("mkt"), { limit: 30_000, used: 18_000, left: 12_000 });
    assert.ok(buy(c, 5_000).ok);
    clock.t = T0 + 2 * D;
    assert.deepEqual(C.budget("mkt"), { limit: 20_000, used: 0, left: 20_000 });
    assert.equal(C.answerMore(m.id, "own", true).ok, false);
});
test("VCC-09: a card for one task or one AI helper: one place, few uses, an end, and a person who answers for it", () => {
    const { C, clock, buy, take } = team(), T = { by: "ana", holder: "ana", kind: "task", name: "Book flight", budget: "mkt", life: 40_000, why: "trip" };
    assert.deepEqual(C.ask({ ...T, uses: 1, rules: { mccs: ["4511"] } }), { ok: false, why: "task_end" });
    assert.deepEqual(C.ask({ ...T, until: T0 + 8 * D, uses: 1, rules: { mccs: ["4511"] } }), { ok: false, why: "task_end" });
    assert.deepEqual(C.ask({ ...T, until: T0 + D, rules: { mccs: ["4511"] } }), { ok: false, why: "task_uses" });
    assert.deepEqual(C.ask({ ...T, until: T0 + D, uses: 1 }), { ok: false, why: "task_where" });
    const r = C.ask({ ...T, until: T0 + D, uses: 2, rules: { mccs: ["4511"] } });
    assert.ok(r.ok);
    C.approve(r.id, "man");
    C.made(r.id, { ok: true, card: "k", last4: "7777", currency: "EUR" });
    assert.deepEqual(buy("k", 100).why, ["category"]);
    const x = buy("k", 25_000, { mcc: "4511" }), y = buy("k", 14_000, { mcc: "4511" });
    assert.ok(x.ok && y.ok);
    assert.deepEqual(buy("k", 500, { mcc: "4511" }).why, ["used_up"]);
    take("k", x.id, 25_000, { mcc: "4511" });
    assert.equal(C.card("k").state, "active");
    take("k", y.id, 14_000, { mcc: "4511" });
    assert.equal(C.card("k").state, "closed", "done: it closes itself");
    clock.t = T0 + D;
    assert.deepEqual(buy("k", 10, { mcc: "4511" }).why.slice(0, 2), ["card_state", "ended"]);
});
test("VCC-10: a supplier's card belongs to the first shop that uses it, and regular payments are found with their price", () => {
    const { C, card, buy, take, clock } = team(), c = card({}, { kind: "subscription", name: "Design tool" }), day = (y, m, d) => Date.UTC(y, m, d, 10) / 1000;
    let n = 0;
    for (const [t, amount] of [[day(2026, 10, 30), 4_900], [day(2026, 11, 30), 4_900], [day(2027, 0, 30), 5_900]]) {
        clock.t = t;
        const a = buy(c, amount, { merchant: "tool", name: "Tool Inc" });
        assert.ok(a.ok);
        take(c, a.id, amount, { merchant: "tool", name: "Tool Inc" });
        if (!n++)
            assert.deepEqual(buy(c, 100, { merchant: "other" }).why, ["merchant"]);
    }
    const [r] = C.regular();
    assert.deepEqual({ every: r.every, amount: r.amount, a_year: r.a_year, rose: r.rose, next: r.next }, { every: "month", amount: 5_900, a_year: 70_800, rose: 1_000, next: Date.UTC(2027, 1, 28) / 1000 }); /* 30 February is 28 February; 5,900 x 12 */
    assert.ok(C.stop(c, "tool", "ana").ok);
    assert.deepEqual(buy(c, 5_900, { merchant: "tool" }).why, ["stopped"]);
    clock.t = day(2027, 5, 1);
    assert.equal(C.regular()[0].missed, true);
});
test("VCC-11: a receipt finds its payment when only one fits; the rest a person joins; late receipts stop the card", () => {
    const { C, card, buy, take, clock } = team(), c = card(), P = (amount, name, o = {}) => { const a = buy(c, amount, { name, merchant: name, ...o }); return take(c, a.id, amount, { name, merchant: name, ...o }); };
    const a = P(4_500, "CAFE ALBA GmbH", { mcc: "5812" }), b = P(3_000, "Taxi Nord"), d = P(3_000, "Taxi Nord Berlin"), e = P(9_900, "Paper World");
    const r = C.receipt({ id: "r1", amount: 4_000, at: T0 - D, name: "Café Alba", by: "ana" });
    assert.ok(r.ok);
    assert.equal(r.took, a); /* 4,000 and a tip of 500, at most 800 */
    assert.equal(C.receipt({ id: "r2", amount: 3_000, at: T0, name: "Taxi Nord", by: "ana" }).took, undefined);
    assert.deepEqual(C.receipts[1].maybe, [b, d]);
    assert.ok(C.join("r2", d, "ana").ok);
    assert.equal(C.join("r2", b, "ana").ok, false);
    assert.equal(C.receipt({ id: "r3", amount: 9_900, at: T0 + 4 * D, name: "Paper World", by: "ana" }).took, undefined, "four days apart is a question");
    assert.deepEqual(C.receipt({ id: "r3", amount: 1, at: T0, name: "x", by: "ana" }), { ok: false, why: "twice" });
    clock.t = T0 + 7 * D + 1;
    C.lock_receipts = true;
    assert.deepEqual(C.missing("ana").map((x) => x.id), [b, e]);
    assert.deepEqual(buy(c, 100).why, ["receipts"]);
    assert.ok(C.join("r3", e, "fin").ok);
    C.receipt({ id: "r4", amount: 3_000, at: T0, name: "Taxi Nord", by: "ana" });
    assert.equal(C.missing("ana").length, 0);
    assert.ok(buy(c, 100).ok);
});
test("VCC-12: a doubtful payment asks its holder in time; a no freezes the card for good", () => {
    const { C, card, buy, clock } = team(), c = card();
    const x = buy(c, 9_000, { score: 700 });
    assert.equal(x.ask, true);
    assert.equal(C.budget("mkt").used, 0);
    assert.deepEqual(C.mine(x.id, "man", true), { ok: false, why: "role" });
    assert.ok(C.mine(x.id, "ana", true).ok);
    assert.equal(C.budget("mkt").used, 9_000);
    assert.deepEqual(buy(c, 9_000, { score: 850 }).why, ["risk"]);
    const y = buy(c, 9_000, { score: 600 });
    clock.t += 301;
    assert.deepEqual(C.mine(y.id, "ana", true), { ok: false, why: "late" });
    buy(c, 100, { way: "shop", country: "DE" });
    clock.t += 20 * M;
    const z = buy(c, 100, { way: "shop", country: "BR" });
    assert.equal(z.ask, true, "two shops, two countries, twenty minutes");
    assert.ok(C.mine(z.id, "ana", false).ok);
    assert.equal(C.card(c).state, "frozen");
    assert.deepEqual(C.thaw(c, "man"), { ok: false, why: "replace" });
});
test("VCC-13: many tiny tries in a row are stopped, a normal day of small things is not", () => {
    const { card, buy, clock } = team(), c = card();
    for (let i = 0; i < 4; i++) {
        clock.t += M;
        assert.ok(buy(c, 100, { merchant: `t${i}` }).ok);
    }
    clock.t += M;
    assert.deepEqual(buy(c, 100, { merchant: "t5" }).why, ["risk"]);
    const d = card({}, { by: "ben", holder: "ben" });
    for (let i = 0; i < 12; i++) {
        clock.t += 5 * M;
        assert.ok(buy(d, 150, { merchant: "coffee" }).ok, String(i));
    }
});
test("VCC-14: a lost phone stops one copy, a lost card gets a new one with its rules, its past and its regular payments", () => {
    const { C, card, buy, take } = team(), c = card({ life: 50_000 });
    C.wallet(c, "w1", "phone");
    C.wallet(c, "w2", "watch");
    assert.ok(buy(c, 1_000, { way: "wallet", token: "w1" }).ok);
    assert.ok(C.walletOff(c, "w1", "ana").ok);
    assert.deepEqual(buy(c, 1_000, { way: "wallet", token: "w1" }).why, ["card_state"]);
    assert.ok(buy(c, 1_000, { way: "wallet", token: "w2" }).ok);
    assert.ok(buy(c, 1_000).ok);
    const bad = buy(c, 7_000, { merchant: "odd" });
    take(c, "a1", 1_000);
    assert.ok(C.replace(c, "ana", { card: "n1", last4: "9999" }, ["odd"]).ok);
    const n = C.card("n1");
    assert.equal(C.card(c).state, "closed");
    assert.equal(n.rules.life, 40_000); /* 50,000 less 10,000 spent or held then */
    assert.deepEqual(n.tokens, []);
    assert.equal(C.holds.find((h) => h.ask.id === bad.id).held, 0);
    assert.deepEqual(buy("n1", 100, { merchant: "odd" }).why, ["stopped"]);
    assert.ok(buy("n1", 100).ok);
    assert.equal(C.replace(c, "ana", { card: "n2", last4: "1" }).ok, false);
});
test("VCC-15: stricter at once, looser only by somebody else; and rules are tried on the past first", () => {
    const { C, card, buy, clock } = team(), c = card({ each: 10_000, ways: ["online"] });
    assert.ok(C.change(c, { each: 5_000, ways: ["online"] }, "ana").ok);
    assert.deepEqual(C.change(c, { each: 5_001, ways: ["online"] }, "ana"), { ok: false, why: "looser" });
    assert.deepEqual(C.change(c, { each: 5_000 }, "ana"), { ok: false, why: "looser" });
    assert.ok(C.change(c, { each: 20_000 }, "man").ok);
    assert.ok(cdLooser({}, { ways: ["cash"] }));
    assert.ok(cdLooser({ from_min: 480, to_min: 1020 }, { from_min: 480, to_min: 1021 }));
    assert.ok(!cdLooser({ from_min: 480 }, { from_min: 540 }));
    assert.ok(cdLooser({ not_mccs: ["7995"] }, {}));
    for (const n of [4_000, 9_000, 6_000]) {
        assert.ok(buy(c, n).ok);
        clock.t += D;
    }
    const t = C.tryRules(c, { each: 8_000, week: 9_000 }, 30);
    assert.equal(t.seen, 3);
    assert.deepEqual(t.refused.map((x) => x.why), [["each", "week"], ["week"]]); /* 4,000 passes; 9,000 is too large and 13,000; 4,000 + 6,000 = 10,000 */
    assert.deepEqual(C.card(c).rules, { life: 50_000, each: 20_000 });
});
test("VCC-16: the issuer decided alone during an outage: written as it was, and shown when it broke a rule", () => {
    const { C, card, take } = team(), c = card({ each: 5_000 }), a = (id, amount) => ({ id, card: c, amount, merchant: "m1", name: "Shop One", mcc: "5999", country: "DE", way: "shop", at: T0 });
    C.standIn(a("s1", 4_000), true);
    C.standIn(a("s2", 9_000), true);
    C.standIn(a("s3", 2_000), false);
    C.standIn(a("s1", 4_000), true);
    assert.equal(C.budget("mkt").used, 13_000);
    assert.deepEqual(C.look_at(), [{ what: "stand_in", id: "s2" }]);
    take(c, "s2", 9_000);
    assert.deepEqual(C.took[0].marks, []);
    assert.equal(C.budget("mkt").used, 13_000);
});
test("VCC-17: a dispute has its proof and its last day; only the issuer lends and only the issuer decides", () => {
    const { C, card, buy, take, clock } = team({ dispute_days: 60 }), c = card(), a = buy(c, 30_000), t = take(c, a.id, 30_000);
    take(c, a.id, -5_000);
    assert.deepEqual(C.dispute(t, 25_001, "not_received", "ana"), { ok: false, why: "amount" });
    const d = C.dispute(t, 20_000, "not_received", "ana");
    assert.ok(d.ok);
    assert.deepEqual(C.dispute(t, 5_001, "twice", "fin"), { ok: false, why: "amount" });
    assert.deepEqual(C.needs(d.id), ["when_due", "asked_shop"]);
    assert.deepEqual(C.send(d.id), { ok: false, why: "proof" });
    C.proof(d.id, "when_due", "20 November");
    C.proof(d.id, "asked_shop", "wrote twice");
    assert.ok(C.send(d.id).ok);
    assert.deepEqual(C.issuerSays(d.id, { lent: 20_001 }), { ok: false, why: "amount" });
    assert.ok(C.issuerSays(d.id, { lent: 20_000 }).ok);
    assert.ok(C.issuerSays(d.id, { won: false }).ok);
    assert.equal(C.disputes[0].lent, 0);
    assert.equal(C.issuerSays(d.id, { won: true }).ok, false);
    clock.t = T0 + 60 * D + 1;
    assert.deepEqual(C.dispute(t, 100, "not_mine", "ana"), { ok: false, why: "late" });
});
test("VCC-18: a supplier's bill paid by its own card, in two deliveries, exactly to the end", () => {
    const { C, card, buy, take } = team(), c = card({ merchants: ["paper"] }, { kind: "bill", name: "Paper Ltd", bill: "B-77", life: 123_450 });
    const a = buy(c, 100_000, { merchant: "paper" });
    assert.ok(a.ok);
    take(c, a.id, 100_000, { merchant: "paper" });
    assert.equal(C.card(c).state, "active");
    assert.deepEqual(buy(c, 23_451, { merchant: "paper" }).why, ["life"]);
    const b = buy(c, 23_450, { merchant: "paper" });
    take(c, b.id, 23_450, { merchant: "paper" });
    assert.equal(C.card(c).state, "closed");
    assert.deepEqual(C.took.map((x) => x.bill), ["B-77", "B-77"]);
    assert.equal(C.took.reduce((s, x) => s + x.amount, 0), 123_450);
});
test("VCC-19: the day in the books balances, and the issuer's file agrees to the last coin or says where not", () => {
    const { C, card, buy, take } = team(), c = card(), go = (n, fee, o = {}) => { const a = buy(c, Math.abs(n), { merchant: `m${n}` }); return take(c, a.id, n, { fee, merchant: `m${n}`, ...o }); }, a = go(10_000, 0), b = go(4_321, 65, { told: { amount: 4_700, currency: "USD" } }), r = go(-1_000, 0), x = go(700, 0);
    C.code(a, "6200", "fin");
    C.code(b, "6300", "fin");
    C.code(r, "6200", "fin");
    assert.deepEqual(C.code(x, "6200", "ana"), { ok: false, why: "role" });
    assert.deepEqual(C.journal(T0, "2300", "6900"), { lines: [{ account: "6200", debit: 9_000, credit: 0 }, { account: "6300", debit: 4_321, credit: 0 }, { account: "6900", debit: 65, credit: 0 }, { account: "2300", debit: 0, credit: 13_386 }], without: [x] });
    const F = [{ id: a, amount: 10_000, fee: 0 }, { id: b, amount: 4_321, fee: 65 }, { id: r, amount: -1_000, fee: 0 }, { id: x, amount: 700, fee: 0 }];
    assert.deepEqual(C.check(F, T0, T0 + D), { agrees: true, file: 14_086, here: 14_086, not_here: [], not_in_file: [], differ: [], twice: [] });
    const g = C.check([F[0], F[0], { ...F[1], fee: 60 }, { id: "zz", amount: 5, fee: 0 }, F[3]], T0, T0 + D);
    assert.deepEqual([g.agrees, g.twice, g.differ, g.not_here, g.not_in_file], [false, [a], [{ id: b, file: 4_381, here: 4_386 }], ["zz"], [r]]);
});
test("VCC-20: money back on what was kept, holds that end, and a credit statement on the issuer's own terms", () => {
    const { C, card, buy, take, clock } = team(), c = card({}, { life: 400_000 }), a = buy(c, 100_050), b = buy(c, 30_000, { merchant: "m2" }), f = buy(c, 9_000, { mcc: "5541", merchant: "fuel" });
    take(c, a.id, 100_050);
    take(c, a.id, -20_000);
    take(c, b.id, 30_000, { mcc: "6051", merchant: "m2" });
    assert.equal(C.back(150, T0, T0 + D, ["6051"]), 1_200); /* 80,050 x 1.5 % = 1,200.75 */
    clock.t = T0 + 2 * D;
    assert.deepEqual(C.tick(), [f.id]);
    assert.equal(C.free("EUR"), 5_000_000 - 110_050);
    buy(c, 5_000);
    clock.t += 6 * D;
    assert.deepEqual(C.tick(), []);
    clock.t += D;
    assert.equal(C.tick().length, 1);
    // 30 days, opening 100,000; +50,000 on day 11, -60,000 on day 21: 10 x 100,000 + 10 x 150,000 + 10 x 90,000 = 3,400,000; x 18.25 % / 365 = 1,700
    const S = { opening: 100_000, days: 30, moves: [{ day: 11, amount: 50_000 }, { day: 21, amount: -60_000 }], terms: { apr_bp: 1_825, least_bp: 500, least: 2_500, year_days: 365 } };
    assert.deepEqual(cdStatement({ ...S, paid_in_full: false }), { closing: 91_700, interest: 1_700, least: 4_585 });
    assert.deepEqual(cdStatement({ ...S, paid_in_full: true }), { closing: 90_000, interest: 0, least: 4_500 });
    assert.deepEqual(cdStatement({ ...S, opening: 12_000, moves: [], paid_in_full: true }), { closing: 12_000, interest: 0, least: 2_500 });
    assert.equal(cdStatement({ ...S, moves: [{ day: 31, amount: 1 }], paid_in_full: true }), null);
    assert.equal(C.see("ben").length, 0);
    assert.equal(C.see("fin").length, 1);
    assert.doesNotMatch(JSON.stringify(C.cards), /\d{12,}/);
});
