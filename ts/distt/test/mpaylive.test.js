import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LivePayments, mpAskAgainAt, mpCompare, mpExtra, mpFee, mpRate, mpRoute } from "../src/mpaylive.js";
const V = JSON.parse(readFileSync(`${new URL("../../..", import.meta.url).pathname}/contract/vectors/mpay.v1.json`, "utf8")), T0 = 1_803_902_400;
test("LynkMPay: fees, rates, routes, extra charges and the day check agree with the Python reference", () => {
    for (const c of V.fee)
        assert.equal(mpFee(c.in[0], c.in[1]), c.out, JSON.stringify(c.in));
    for (const c of V.rate)
        assert.equal(mpRate(V.heard.slice(0, c.in[1]), c.in[0], "card", T0), c.out, String(c.in));
    for (const c of V.route)
        assert.deepEqual(mpRoute(V.providers, c.in[0], c.in[1], "USD", V.heard.slice(0, c.in[2]), T0), c.out, String(c.in));
    for (const c of V.again)
        assert.equal(mpAskAgainAt(T0, c.in), c.out);
    for (const c of V.extra)
        assert.equal(mpExtra(c.in[0], c.in[1], c.in[2], c.in[3]), c.out, JSON.stringify(c.in));
    assert.deepEqual(mpCompare(V.compare.ours, V.compare.theirs), V.compare.out);
});
test("LynkMPay: twelve stories of payments, holds, refunds, disputes and lists end the same on the device and in the cloud, step by step", () => {
    for (const [k, s] of V.stories.entries()) {
        const E = new LivePayments();
        E.setLimits("owner", 20_000, 70_000);
        for (const { live: _live, ...p } of V.providers)
            E.connect("owner", p);
        const P = (n) => [...E.pays.keys()][n], B = (n) => [...E.backs.keys()][n], D = (n) => [...E.disputes.keys()][n], L = (n) => [...E.lists.keys()][n], at = (m, id) => [...m.keys()].indexOf(id);
        for (const [i, x] of s.steps.entries()) {
            const a = x.in, t = x.t, say = `story ${k + 1}, step ${i + 1}: ${x.do} ${JSON.stringify(a)}`;
            let ok = true, got = null;
            switch (x.do) {
                case "pay": {
                    const r = E.pay(a[0], a[1], "USD", a[2], t, { hold: a[3], customer: a[4], device: a[5], country: a[6], home: "FR" });
                    ok = "id" in r;
                    got = "id" in r ? at(E.pays, r.id) : null;
                    break;
                }
                case "answer":
                    got = E.answer(P(a[0]), a[1], t, { reason: a[2], outside: a[3] });
                    break;
                case "again":
                    got = E.toAskAgain(t).map((y) => at(E.pays, y.payment));
                    break;
                case "charge":
                    ok = E.charge(P(a[0]), a[1], t, a[2]) === null;
                    break;
                case "release":
                    got = E.release(P(a[0]));
                    ok = got !== null;
                    break;
                case "raise":
                    ok = E.raiseHold(P(a[0]), a[1]) === null;
                    break;
                case "raised":
                    got = E.raiseAnswer(P(a[0]), a[2]);
                    break;
                case "back":
                    ok = "id" in E.giveBack(P(a[0]), a[1], a[2], a[3], a[4], t);
                    break;
                case "approve":
                    ok = E.approveBack(B(a[0]), a[1], a[2]) === null;
                    break;
                case "backed":
                    got = E.backAnswer(B(a[0]), a[3]);
                    break;
                case "dispute":
                    got = at(E.disputes, E.dispute(P(a[0]), a[1], a[2], a[3], a[4], t));
                    break;
                case "proof":
                    ok = E.evidence(D(a[0]), a[1], "here") === null;
                    break;
                case "reply":
                    ok = E.answerDispute(D(a[0]), "ben", a[3], t, a[2] ? "so" : null) === null;
                    break;
                case "give_in":
                    ok = E.giveIn(D(a[0]), a[3]) === null;
                    break;
                case "ended":
                    got = E.disputeAnswer(D(a[0]), a[2]);
                    break;
                case "tick":
                    got = E.tick(t).map((y) => [y.what, at(y.what === "dispute_ends_soon" ? E.disputes : E.pays, y.id)]);
                    break;
                case "fault":
                    E.fault(a[0], a[1]);
                    break;
                case "list":
                    got = E.lists.get(E.prepareList("ben", a[0], "USD")).problems;
                    break;
                case "sign":
                    ok = E.approveList(L(a[0]), a[1], a[2]) === null;
                    break;
                case "line":
                    got = E.lineAnswer(L(a[0]), a[3], a[4]);
                    break;
                case "resend":
                    got = E.sendFailedAgain(L(a[0]), a[2]);
                    ok = got !== null;
                    break;
                default: assert.fail(x.do);
            }
            assert.equal(ok, x.ok, say);
            assert.deepEqual(got, x.got, say);
            assert.deepEqual([...E.pays.values()].map((p) => [p.state, p.provider, p.charged, p.held, p.givenBack, p.waitingBack, p.disputed, p.cost, p.look, p.tried.length]), x.pays, say);
            assert.deepEqual([...E.backs.values()].map((b) => b.state), x.backs, say);
            assert.deepEqual(E.desk(t).map((d) => [at(E.disputes, d.id), d.hours_left, d.missing, d.give_in_costs_less]), x.desk, say);
            assert.deepEqual([...E.lists.keys()].map((l) => E.listSums(l)), x.lists, say);
        }
        assert.deepEqual(E.figures(), s.figures);
    }
});
