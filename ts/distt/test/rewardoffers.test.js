import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveRewards, rwBalance } from "../src/rewardslive.js";
import { LiveOffers, roChallengeProblem, roHeld, roLiability, roOfferProblem, roProof } from "../src/rewardoffers.js";
const V = JSON.parse(readFileSync(`${new URL("../../..", import.meta.url).pathname}/contract/vectors/reward-offers.v1.json`, "utf8"));
test("LynkRewards offers: rules, chance groups, proof and what points cost agree with the Python reference", () => {
    for (const c of V.offer_problem)
        assert.equal(roOfferProblem(c.in), c.out, JSON.stringify(c.in));
    for (const c of V.challenge_problem)
        assert.equal(roChallengeProblem(c.in), c.out, JSON.stringify(c.in));
    for (const [k, out] of V.held.out)
        assert.equal(roHeld(V.held.offer, k), out, k);
    for (const c of V.proof)
        assert.deepEqual(roProof(c.offer, new Map(Object.entries(c.spent))), c.out);
    for (const c of V.liability)
        assert.deepEqual(roLiability(...c.in), c.out);
});
test("LynkRewards offers: four stories of a busy shop end the same on the device and in the cloud, step by step", () => {
    for (const [k, s] of V.stories.entries()) {
        const R = new LiveRewards(), O = new LiveOffers(R, "m"), people = ["ann", "ben", "cat"], care = [];
        assert.ok(R.setProgramme("owner", V.programme).ok);
        for (const p of people)
            R.join(p, p, true, "2027-01-10");
        for (const o of V.offers)
            assert.ok(O.setOffer("owner", o).ok);
        for (const c of V.challenges)
            assert.ok(O.setChallenge("manager", c).ok);
        O.setReferral("owner", 40, 20, 300);
        O.setActions("owner", { review: 5, survey: 10 });
        O.setCause("owner", "trees", "Trees", 100);
        O.setStock("owner", "mug", 4, null, 2);
        O.setWorth("owner", 50);
        for (const [i, x] of s.steps.entries()) {
            const a = x.in, d = x.day, at = `story ${k + 1}, step ${i + 1}: ${x.do} ${JSON.stringify(a)}`;
            let ok = true, got = null;
            switch (x.do) {
                case "sale": {
                    const g = O.sale(a[0], a[1], a[2], d, { hour: x.hour, items: a[3], place: a[4] });
                    got = [g.points, g.vouchers.length, g.offer ?? null];
                    break;
                }
                case "refund":
                    got = O.refund(a[0], a[1], d);
                    break;
                case "joinch":
                    ok = O.joinChallenge(a[0], a[1], d).ok;
                    break;
                case "invite":
                    ok = O.invite(a[0], d, a[1]).ok;
                    break;
                case "brought":
                    ok = O.brought(a[0], a[0], a[1], true, d).ok;
                    if (ok)
                        people.push(a[0]);
                    break;
                case "due":
                    got = O.referralsDue(d);
                    break;
                case "happened":
                    got = O.happened(a[0], a[1], a[2], d);
                    break;
                case "receipt":
                    O.receipt(a[0], a[1], a[2], d, { tea: 1 }, x.hour);
                    break;
                case "claim": {
                    const r = O.claim(a[0], a[1], d);
                    ok = r.ok;
                    got = r.ok ? r.n : null;
                    break;
                }
                case "cause":
                    ok = O.toCause(a[0], "trees", a[1], d).ok;
                    break;
                case "redeem":
                    ok = O.redeem(a[0], "mug", d).ok;
                    break;
                case "care": {
                    const r = O.care(a[0], a[1], R.of(a[2]).id, a[3], a[4], d);
                    ok = r.ok;
                    if (r.id)
                        care.push(r.id);
                    break;
                }
                case "careyes":
                    ok = O.careYes(care[a[0]], a[1], a[2], d).ok;
                    break;
                case "close":
                    got = O.closeBy(d).map((c) => [R.members.get(c.member).person, c.what, c.name, c.left]);
                    break;
                default: assert.fail(x.do);
            }
            assert.equal(ok, x.ok, at);
            assert.deepEqual(got, x.got, at);
            assert.deepEqual(people.map((p) => { const m = R.of(p); return [rwBalance(m.lots, d), m.debt, m.level, O.standing(p, d).map((c) => [c.id, c.have, c.won, c.in])]; }), x.stand, at);
            assert.deepEqual(V.offers.map((o) => O.given.get(o.id) ?? 0), x.given, at);
            assert.equal(R.vouchers.size, x.vouchers, at);
            assert.equal(R.checks.length, x.checks, at);
            assert.deepEqual(O.liability(d), x.liability, at);
        }
        assert.deepEqual(O.trial("owner", { ...V.programme, points: { every: 100, give: 1, months: 12 } }, 365, s.trial.day), s.trial.out);
    }
});
