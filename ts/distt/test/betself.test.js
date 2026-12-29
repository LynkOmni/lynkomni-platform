import assert from "node:assert/strict";
import test from "node:test";
import { bfSample } from "../src/betself.js";
const at = 1_800_000_000, make = () => { let now = at; const k = bfSample(() => now, 100, 18); return { k, wait: (s) => { now += s; } }; };
test("a kiosk makes no code before staff checked the age, without internet, or with nothing picked", () => {
    const { k } = make();
    k.pick("g1", "home");
    assert.throws(() => k.make(true), /age/);
    k.open();
    assert.throws(() => k.make(false), /offline/);
    k.pick("g1", "home");
    assert.equal(k.picks.length, 0);
    assert.throws(() => k.make(true), /picks/);
});
test("the sums follow the slip: one bet for all games, or one for each", () => {
    const { k } = make();
    k.open();
    k.pick("g1", "home");
    k.pick("g2", "away");
    k.stake = 500;
    assert.deepEqual(k.sums(), { lines: 1, due: 500, total: 9890, win: 4945 }); // 2.15 x 4.60 = 9.89; 5.00 x 9.89 = 49.45
    k.together = false;
    const s = k.sums();
    assert.equal(s.due, 1000);
    assert.equal(s.win, 1075 + 2300); // 5.00 x 2.15 and 5.00 x 4.60
});
test("a code holds picks only, for seven days, and the next person starts closed again", () => {
    const { k } = make();
    k.open();
    k.pick("g1", "draw");
    const c = k.make(true);
    assert.match(c.code, /^[2-9A-Z]{8}$/);
    assert.equal(c.until, at + 7 * 86_400);
    assert.equal(c.together, false);
    k.close();
    assert.equal(k.allowed, false);
    assert.equal(k.picks.length, 0);
    assert.equal(k.code, null);
});
test("a game that has started takes no pick", () => { const { k, wait } = make(); wait(6000); assert.throws(() => k.pick("g1", "home"), /started/); assert.throws(() => k.pick("g4", "home"), /started/); });
test("the screen stops and asks after 30 minutes, and again after the next 30", () => {
    const { k, wait } = make();
    assert.equal(k.pause, false);
    k.open();
    wait(1799);
    assert.equal(k.pause, false);
    wait(1);
    assert.equal(k.pause, true);
    k.goOn();
    assert.equal(k.pause, false);
    wait(1800);
    assert.equal(k.pause, true);
});
test("a break or stopping for good closes preparing a bet, and only the operator's answer makes it count", () => {
    const { k, wait } = make();
    k.open();
    k.pick("g1", "home");
    assert.throws(() => k.ask("break", 2, true), /amount/);
    assert.throws(() => k.ask("limit", 100, false), /offline/);
    const a = k.ask("break", 1, true);
    assert.equal(a.state, "sent");
    assert.throws(() => k.make(true), /break/);
    k.answered(a);
    assert.equal(a.state, "confirmed");
    wait(86_401);
    assert.equal(k.away, null);
    k.ask("exclude", 1, true);
    wait(400 * 86_400);
    assert.ok(k.away);
});
test("only a ticket the operator knows is kept, once", () => {
    const { k } = make();
    assert.throws(() => k.keep("NOPE"), /not_valid/);
    k.keep("sample win1");
    k.keep("SAMPLEWIN1");
    assert.equal(k.kept.length, 1);
    assert.equal(k.check("SAMPLELOST").answer, "lost");
    k.drop("SAMPLEWIN1");
    assert.equal(k.kept.length, 0);
});
