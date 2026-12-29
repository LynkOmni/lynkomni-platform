import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBets, bsSample } from "../src/betshop.js";
const D = 86400, T0 = 1_800_000_000 - (1_800_000_000 % D);
const make = () => new LiveBets([{ id: "a", name: "A", max: 20_000 }, { id: "b", name: "B", max: 20_000 }], [{ id: "o", name: "O", licence: "L", commission_bps: 500, report_at: 10_000 }], 10_000, () => T0 + 3600);
const bet = (stake, o = {}) => ({ shop: "a", operator: "o", kind: "sports", stake, at: T0 + 60, by: "Ann", ticket: "T1", state: "open", paid: 0, paid_at: null, slip: false, ...o });
test("a day's figures: what the operator refused or cancelled is never a stake, and a payout counts on the day it was paid", () => {
    const k = make();
    k.add(bet(1000));
    k.add(bet(2000, { state: "paid", paid: 6000, paid_at: T0 + D + 5 }));
    k.add(bet(500, { state: "failed" }));
    k.add(bet(700, { state: "cancelled" }));
    k.add(bet(900, { shop: "b" }));
    assert.deepEqual(k.figures(T0, T0 + D, "a"), { bets: 2, stakes: 3000, payouts: 0, kept: 3000, refused: 1, cancelled: 1 }); // 10.00 + 20.00
    assert.deepEqual(k.figures(T0 + D, T0 + 2 * D), { bets: 0, stakes: 0, payouts: 6000, kept: -6000, refused: 0, cancelled: 0 });
    assert.equal(k.figures(T0, T0 + D).stakes, 3900);
    assert.throws(() => k.add(bet(1.5)));
});
test("please check: a ticket scanned three times, stakes just under the reporting amount, many large payouts and many cancelled", () => {
    const k = make();
    for (let i = 0; i < 3; i++) {
        k.scanned("a", "T9");
        k.add(bet(9500));
        k.add(bet(100, { state: "cancelled" }));
        k.add(bet(8999, { shop: "b" }));
        k.add(bet(50, { state: "paid", paid: 16_000, paid_at: T0 + 90 }));
    }
    assert.deepEqual(k.look("a", T0), [{ flag: "repeat_scans", n: 3, code: "T9" }, { flag: "many_big_payouts", n: 3 }, { flag: "stake_splitting", n: 3 }, { flag: "cash_churn", n: 3 }]);
    assert.deepEqual(k.look("b", T0), []);
});
test("a statement is compared with the shop's own records and comes in once", () => {
    const k = make();
    k.add(bet(1000));
    k.add(bet(2000, { state: "paid", paid: 6000, paid_at: T0 + 90 }));
    const s = k.statement("a", "o", T0, T0 + D, 2500, 6000, 125);
    assert.deepEqual([s.net, k.differs(s)], [-3625, { stakes: -500, payouts: 0 }]); // 25.00 - 60.00 - 1.25; the shop took 30.00
    assert.equal(k.statement("a", "o", T0, T0 + D, 1, 1, 1), s);
    k.ask(s.id);
    assert.ok(s.asked);
    assert.equal(k.differs(k.statement("b", "o", T0, T0 + D, 0, 0, 0)), null);
});
test("only the owner or a manager lets an inspector in, for at most a day", () => {
    const k = make();
    assert.throws(() => k.letIn("cashier", 2));
    assert.throws(() => k.letIn("owner", 25));
    k.letIn("manager", 1);
    assert.ok(k.inside);
    k.endInspector();
    assert.ok(!k.inside);
    assert.throws(() => k.setSecond("cashier", 5));
    k.setSecond("owner", 500);
    assert.equal(k.second, 500);
});
test("the sample has something to show on every page", () => { const k = bsSample(() => T0 + 40_000, 100); assert.ok(k.figures(T0, T0 + D).bets > 10); assert.deepEqual(k.look("s1", T0).map((x) => x.flag), ["repeat_scans", "stake_splitting"]); assert.equal(k.statements.filter((s) => k.differs(s)).length, 1); });
