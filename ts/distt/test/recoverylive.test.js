import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveRecovery, rcBestDays, rcBestHour, rcFigures, rcMoveDay, rcParts, rcPolicyProblem } from "../src/recoverylive.js";
const V = JSON.parse(readFileSync(`${new URL("../../..", import.meta.url).pathname}/contract/vectors/recovery.v1.json`, "utf8"));
test("LynkRecover: policies, the best hour and day, parts and moved days agree with the Python reference", () => {
    for (const c of V.policy_problem)
        assert.equal(rcPolicyProblem(c.in), c.out, JSON.stringify(c.in));
    for (const c of V.best_hour)
        assert.equal(rcBestHour(V.history.slice(0, c.in[0]), c.in[1], c.in[2]), c.out, String(c.in));
    for (const c of V.best_days)
        assert.deepEqual(rcBestDays(V.history.slice(0, c.in[0]), c.in[1]), c.out);
    for (const c of V.parts)
        assert.deepEqual(rcParts(...c.in), c.out);
    for (const c of V.move_day)
        assert.equal(rcMoveDay(c.in[0], c.in[1]), c.out, String(c.in));
});
test("LynkRecover: eight stories of failed payments end the same on the device and in the cloud, step by step", () => {
    for (const [k, s] of V.stories.entries()) {
        const E = new LiveRecovery(), asks = [], T0 = 1_803_902_400, D = 86400;
        assert.equal(E.setPolicy("owner", V.policies, s.offset), null);
        for (const c of ["c0", "c1", "c2", "c3"]) {
            E.agree(c, "visa", "alpha", { cap: 60_000 });
            E.agree(c, "momo", "beta", { kind: "wallet", ends: T0 + 40 * D });
        }
        const of = (ref) => [...E.cases.values()].find((c) => c.ref === ref);
        for (const [i, x] of s.steps.entries()) {
            const a = x.in, t = x.t, at = `story ${k + 1}, step ${i + 1}: ${x.do} ${JSON.stringify(a)}`;
            let ok = true, got = null;
            switch (x.do) {
                case "fail":
                    E.failed(a[0], a[1], a[2], "USD", a[3], t, { way: a[4], provider: a[4] === "visa" ? "alpha" : a[4] === "momo" ? "beta" : null, kind: a[5], lastOk: a[6] });
                    break;
                case "due": {
                    const q = E.due(t);
                    asks.push(...q.map((y) => y.id));
                    got = q.length;
                    break;
                }
                case "answer":
                    got = E.answer(asks[a[0]], a[1], a[2], t);
                    break;
                case "tick":
                    got = E.tick(t).map((y) => [E.cases.get(y.case).ref, y.message]);
                    break;
                case "paid":
                    got = E.paidElsewhere(a[0], t);
                    break;
                case "choose":
                    ok = E.choose(of(a[0]).id, a[1], a[2], t, { ...a[3], gap: a[3].gap_days }) === null;
                    got = of(a[0]).plan;
                    break;
                case "back":
                    E.takeBack(a[0], a[1], t);
                    break;
                case "new":
                    E.wayUpdated(a[0], a[1], a[2], t);
                    break;
                case "agree":
                    E.agree(a[0], a[1], a[2], { cap: a[3] });
                    break;
                default: assert.fail(x.do);
            }
            assert.equal(ok, x.ok, at);
            assert.deepEqual(got, x.got, at);
            assert.deepEqual([...E.cases.values()].map((c) => [c.ref, c.state, c.next, c.way, Object.values(c.tries).reduce((n, m) => n + m, 0), c.wonBy, c.days, E.serviceOn(c.id, t)]), x.stand, at);
            assert.equal(E.faults.length, x.faults, at);
            assert.deepEqual(E.callList().map((c) => c.ref), x.calls, at);
        }
        assert.deepEqual(rcFigures([...E.cases.values()]), s.figures);
    }
});
