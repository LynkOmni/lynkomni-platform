import { test } from "node:test";
import assert from "node:assert/strict";
import { DEMO_SAMPLES, DemoVote, changeOne, checkRecord } from "../src/votedemo.js";
import { seededRng } from "../src/votecrypto.js";
const all = (g) => { for (;;) {
    const r = g.next();
    if (r.done)
        return r.value;
} };
test("the demo vote counts the visitor's choice with the samples, and every check passes", () => {
    const v = new DemoVote(seededRng("demo-1"));
    all(v.lock());
    assert.equal(v.view.stage, "choose");
    assert.equal(v.view.ask, true); // nothing chosen yet
    v.pick(1);
    all(v.lock());
    assert.equal(v.view.stage, "locked");
    assert.equal(v.view.code.length, 64);
    all(v.cast());
    assert.equal(v.view.stage, "cast");
    assert.equal(v.view.codes.length, DEMO_SAMPLES.length + 1);
    assert.equal(v.view.codes.at(-1), v.view.code);
    all(v.count());
    assert.deepEqual(v.view.totals, [2, 2, 1]); // samples 0, 2, 0, 1 and the visitor's 1
    assert.deepEqual(all(checkRecord(v.record)), [true, true, true, true, true]);
    assert.ok(v.record.ballots.every((b) => b.every((c) => c._r === undefined))); // what locked a ballot never leaves with it
});
test("a ballot changed after it was cast is found", () => {
    const v = new DemoVote(seededRng("demo-2"));
    v.pick(0);
    all(v.lock());
    all(v.cast());
    all(v.count());
    const r = all(checkRecord(changeOne(v.record)));
    assert.equal(r[0], true);
    assert.equal(r[1], false);
    assert.equal(r[2], false);
    assert.equal(all(checkRecord({ ...v.record, totals: [2, 1, 2] }))[4], false); // a wrong result is found too
    assert.equal(all(checkRecord({ ...v.record, opened: v.record.opened.map((x) => x.slice(0, 1)) }))[3], false); // one trustee alone opens nothing
});
test("a checked ballot is never counted: the person locks again", () => {
    const v = new DemoVote(seededRng("demo-3"));
    v.pick(2);
    all(v.lock());
    const first = v.view.code;
    all(v.device());
    assert.equal(v.view.deviceOk, true);
    all(v.cast());
    assert.equal(v.view.stage, "checked");
    v.relock();
    all(v.lock());
    assert.notEqual(v.view.code, first);
    all(v.cast());
    all(v.count());
    assert.deepEqual(v.view.totals, [2, 1, 2]);
});
test("the Verify page works without a vote of one's own", () => {
    const v = new DemoVote(seededRng("demo-4"));
    all(v.verify(false));
    assert.deepEqual(v.view.checks, [true, true, true, true, true]);
    assert.deepEqual(v.record.totals, [2, 1, 1]);
    all(v.verify(true));
    assert.equal(v.view.checks.every(Boolean), false);
    assert.equal(v.view.changed, true);
});
