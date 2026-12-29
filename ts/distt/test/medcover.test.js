/** The insurer's desk and the clinic's cover page (MED, section 121.12). Every expected figure is worked by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCoverDesk, LiveCoverPlace } from "../src/medcover.js";
import { medPrivate } from "../src/medreach.js";
const ok = (x) => { assert.ok(x.ok, JSON.stringify(x)); return x; };
const why = (x) => { assert.equal(x.ok, false, "it should have been refused"); return x.why; };
const TEAM = [{ id: "alma", insurer: "alpha", role: "claims" }, { id: "carl", insurer: "alpha", role: "claims" }, { id: "mia", insurer: "alpha", role: "members" }, { id: "alex", insurer: "alpha", role: "senior" }, { id: "sue", insurer: "alpha", role: "senior" }, { id: "pat", insurer: "alpha", role: "payments" }, { id: "bea", insurer: "beta", role: "senior" }];
/** The plan pays 80% of a visit and 90% of a scan, which needs a yes first; 1 000.00 a year. */
const desk = (limit = 100_000) => { const c = { t: 100 }, D = new LiveCoverDesk(TEAM, () => c.t); ok(D.plan("alex", { insurer: "alpha", id: "std", pays_bp: { C1: 8_000, S1: 9_000 }, needs_yes: ["S1"], limit_cents: limit })); for (const m of ["M1", "M2", "M3"])
    ok(D.L.issue("mia", { insurer: "alpha", member: m, plan: "std", from: 0, paid_to: 400, grace: 15 })); let n = 0; const claim = (member, code, cents, o = {}) => { const id = `K${++n}`; ok(D.L.send({ id, insurer: "alpha", member, place: o.place ?? "north", code, day: o.day ?? c.t, cents })); return id; }; return { c, D, claim }; };
test("the oldest claim comes first, what is odd is marked as a question, and only the right people decide", () => {
    const { D, claim } = desk(), a = claim("M1", "C1", 5_000), b = claim("M2", "C1", 5_000, { day: 90 }), d1 = claim("M3", "C1", 5_000), d2 = claim("M3", "C1", 5_000), odd = claim("M1", "X9", 1_000), none = claim("M9", "C1", 1_000);
    assert.deepEqual(D.todo("alpha").map((x) => [x.claim.id, x.days, x.flags.join()]), [[b, 10, ""], [a, 0, ""], [d1, 0, "likely_double"], [d2, 0, "likely_double"], [odd, 0, "not_in_plan"], [none, 0, "not_covered_that_day"]]);
    for (const x of ["mia", "pat", "bea", "clinic", "lynkassist"])
        assert.equal(why(D.decide(x, a, "approved")), "role", x);
    assert.equal(why(D.decide("alma", a, "refused")), "reason");
    assert.equal(why(D.decide("alma", odd, "approved")), "amount", "the plan pays nothing for it");
    ok(D.decide("alma", a, "approved"));
    assert.equal(D.L.claims.get(a).pays, 4_000); // 80% of 5 000
    ok(D.decide("alma", d2, "refused", { why: "Sent twice" }));
    assert.deepEqual(D.todo("alpha").find((x) => x.claim.id === d1).flags, [], "the other one is no longer in doubt");
    ok(D.decide("carl", b, "asked", { why: "Which day was it?" }));
    assert.equal(D.todo("alpha").some((x) => x.claim.id === b), false, "it waits with the clinic");
});
test("the insurer's own rule only says yes, and never to something marked, large, or needing a person", () => {
    const { D, claim } = desk();
    assert.equal(why(D.rule("alma", "alpha", ["C1"], 6_000)), "role");
    const small = claim("M1", "C1", 6_000), big = claim("M2", "C1", 6_001), scan = claim("M1", "S1", 5_000), t1 = claim("M3", "C1", 100), t2 = claim("M3", "C1", 100);
    assert.deepEqual(D.runRule("alpha"), { yes: [], left: 5 }, "no rule, no yes");
    ok(D.rule("alex", "alpha", ["C1", "S1"], 6_000));
    assert.deepEqual(D.runRule("alpha"), { yes: [small], left: 4 });
    assert.deepEqual([big, scan, t1, t2].map((x) => D.L.claims.get(x).state), ["sent", "sent", "sent", "sent"]);
    assert.equal(D.L.claims.get(small).by, "alex", "the rule has a name behind it");
    assert.equal([...D.L.claims.values()].some((x) => x.state === "refused"), false);
});
test("nobody is promised more than the year allows", () => { const { D, claim } = desk(10_000), a = claim("M1", "C1", 10_000), b = claim("M1", "C1", 5_000, { day: 99 }); ok(D.decide("alma", a, "approved")); /* 8 000 of 10 000: 2 000 left */ /* 8 000 of 10 000: 2 000 left */ assert.deepEqual(D.flags(D.L.claims.get(b)), ["over_the_limit"]); assert.equal(why(D.decide("alma", b, "approved")), "over_the_limit"); assert.equal(why(D.decide("alma", b, "part_approved", { pays: 2_001, why: "Limit" })), "over_the_limit"); ok(D.decide("alma", b, "part_approved", { pays: 2_000, why: "The year's limit" })); assert.equal(D.L.check("alpha", "M1", "C1").left_cents, 0); });
test("an appeal needs a reason and goes to a senior who did not say no", () => {
    const { c, D, claim } = desk(), a = claim("M1", "C1", 5_000), b = claim("M2", "C1", 5_000);
    assert.equal(why(D.askAppeal(a, "x")), "not_refused");
    ok(D.decide("alex", a, "refused", { why: "Wrong day" }));
    assert.equal(why(D.askAppeal(a, " ")), "reason");
    ok(D.askAppeal(a, "The day was right"));
    assert.equal(why(D.askAppeal(a, "Again")), "not_refused");
    c.t = 104;
    assert.deepEqual(D.openAppeals("alpha").map((x) => [x.claim.id, x.why, x.days]), [[a, "The day was right", 4]]);
    assert.equal(why(D.settleAppeal("carl", a, "approved", "ok")), "role");
    assert.equal(why(D.settleAppeal("alex", a, "approved", "ok")), "another_person");
    assert.equal(why(D.settleAppeal("bea", a, "approved", "ok")), "role");
    ok(D.settleAppeal("sue", a, "approved", "The day is right"));
    assert.equal(D.L.claims.get(a).pays, 4_000);
    assert.equal(D.openAppeals("alpha").length, 0);
    assert.equal(why(D.settleAppeal("sue", b, "approved", "ok")), "unknown");
});
test("approval before treatment: an emergency never waits, a no has a name and a reason", () => {
    const { D } = desk(), q = { insurer: "alpha", place: "north", code: "S1", cents: 20_000 };
    assert.deepEqual(ok(D.askApproval({ id: "Q1", member: "M1", emergency: false, ...q })), { ok: true, treat_now: false, again: false });
    assert.equal(ok(D.askApproval({ id: "Q2", member: "M2", emergency: true, ...q })).treat_now, true);
    assert.equal(ok(D.askApproval({ id: "Q1", member: "M1", emergency: false, ...q })).again, true);
    assert.equal(D.waitingApprovals("alpha").length, 2);
    assert.equal(why(D.answerApproval("mia", "Q1", true)), "role");
    assert.equal(why(D.answerApproval("alma", "Q1", false)), "reason");
    ok(D.answerApproval("alma", "Q1", true));
    assert.equal(D.L.ask("Q1", { emergency: false }).treat_now, true);
    assert.equal(why(D.answerApproval("carl", "Q1", false, "x")), "unknown", "answered once");
    ok(D.answerApproval("alma", "Q2", false, "Not in the plan"));
    assert.equal(D.L.ask("Q2", { emergency: true }).treat_now, true, "care that is urgent goes on whatever the answer is");
    assert.deepEqual([D.approvals.get("Q2").answer.by, D.approvals.get("Q2").answer.why], ["alma", "Not in the plan"]);
});
test("a card is issued only after the insurer's yes, the signature and the partner's word that the money is there", () => {
    const { D, c } = desk();
    ok(D.ask({ id: "J1", kind: "join", insurer: "alpha", member: "M7", plan: "std", employer: "acme" }));
    assert.equal(why(D.ask({ id: "J2", kind: "join", insurer: "alpha", member: "M8", plan: "gold" })), "plan");
    assert.equal(why(D.issue("mia", "J1", 15)), "unknown");
    assert.equal(why(D.accept("alma", "J1")), "role");
    ok(D.accept("mia", "J1"));
    assert.equal(why(D.issue("mia", "J1", 15)), "not_signed");
    ok(D.signed("J1"));
    assert.equal(why(D.issue("mia", "J1", 15)), "not_paid");
    assert.equal(D.L.state("alpha", "M7"), "unknown");
    ok(D.contribution("alpha", "M7", 130));
    ok(D.issue("mia", "J1", 15));
    assert.equal(D.L.state("alpha", "M7"), "covered");
    assert.deepEqual(D.L.forEmployer("acme").covered, ["M7"]);
    c.t = 122;
    assert.deepEqual(D.late("alpha"), []);
    c.t = 123;
    assert.deepEqual(D.late("alpha"), [{ member: "M7", ends: 130, grace: false }]); /* 7 days before day 130 */
    c.t = 131;
    assert.deepEqual(D.late("alpha"), [{ member: "M7", ends: 145, grace: true }]); /* 130 + 15 */
    ok(D.contribution("alpha", "M7", 160));
    assert.deepEqual(D.late("alpha"), []);
    ok(D.ask({ id: "L1", kind: "leave", insurer: "alpha", member: "M7" }));
    assert.equal(D.L.state("alpha", "M7"), "covered", "asking ends nothing");
    ok(D.accept("mia", "L1"));
    assert.equal(D.L.state("alpha", "M7"), "covered", "until the end of the day");
    c.t++;
    assert.equal(D.L.state("alpha", "M7"), "ended");
    ok(D.ask({ id: "J3", kind: "family", insurer: "alpha", member: "M9", plan: "std" }));
    assert.equal(why(D.refuse("mia", "J3", "")), "reason");
    ok(D.refuse("mia", "J3", "Two papers are missing"));
    assert.equal(D.openAsks("alpha").length, 0);
    assert.equal(why(D.ask({ id: "L2", kind: "lost_card", insurer: "alpha", member: "M99" })), "unknown");
});
test("two people pay, only the partner says paid, and a failed payment is paid once later", () => {
    const { D, claim } = desk(), a = claim("M1", "C1", 5_000), b = claim("M2", "S1", 10_000), s = claim("M3", "C1", 1_000, { place: "south" });
    for (const x of [a, b, s])
        ok(D.decide("alma", x, "approved"));
    assert.deepEqual(D.toPay("alpha"), [{ place: "north", claims: [a, b], cents: 13_000 }, { place: "south", claims: [s], cents: 800 }]); // 4 000 + 9 000; 80% of 1 000
    assert.equal(why(D.prepare("alma", "alpha", "north")), "role");
    const r = ok(D.prepare("pat", "alpha", "north")).run;
    assert.equal(why(D.prepare("pat", "alpha", "north")), "nothing", "already in a payment");
    assert.equal(why(D.partner(r.id, true)), "not_released");
    assert.equal(why(D.release("pat", r.id)), "another_person");
    ok(D.release("alex", r.id));
    assert.equal(D.L.claims.get(a).state, "approved", "released is not paid");
    ok(D.partner(r.id, false));
    assert.deepEqual(D.toPay("alpha")[0], { place: "north", claims: [a, b], cents: 13_000 });
    const r2 = ok(D.prepare("pat", "alpha", "north")).run;
    ok(D.release("alex", r2.id));
    ok(D.partner(r2.id, true));
    ok(D.partner(r2.id, true));
    ok(D.partner(r.id, true));
    assert.equal(D.L.claims.get(a).state, "paid");
    assert.equal(D.report("alpha", 0).paid, 13_000);
    assert.equal(D.toPay("alpha").length, 1);
});
test("figures hide small groups, and one insurer never sees another", () => {
    const { D, claim } = desk();
    for (let i = 0; i < 4; i++)
        ok(D.decide("alma", claim("M1", "C1", 1_000 + i, { day: 96 + i }), i ? "approved" : "refused", { why: "x" }));
    assert.deepEqual([D.report("alpha", 0).approved, D.report("alpha", 0).refused], [null, null], "four are too few");
    ok(D.decide("alma", claim("M2", "C1", 1_000), "approved"));
    claim("M3", "C1", 1_000, { day: 94 });
    assert.deepEqual(D.report("alpha", 0), { members: 3, claims: 6, waiting: 1, oldest: 6, approved: 4, refused: 1, paid: 0, days: 0 }); // sent and answered on day 100
    assert.equal(D.report("beta", 0).claims, 0);
    assert.equal(D.todo("beta").length, 0);
    assert.equal(D.can("bea", "alpha", "decide"), false);
    for (const l of D.log)
        assert.deepEqual(medPrivate({ type: l.kind, ref: l.ref }), []);
});
test("the clinic with no internet: the last answer with its day, everything sent once when the link is back", () => {
    const { c, D } = desk(), net = { on: true }, P = new LiveCoverPlace(D, "north", () => net.on);
    assert.deepEqual(P.price("alpha", "M1", "C1", 5_000), { insurer: 4_000, person: 1_000 });
    net.on = false;
    c.t = 103;
    const k = P.check("alpha", "M1", "C1");
    assert.deepEqual([k.fresh, k.answer.day], [false, 100]);
    assert.deepEqual(P.check("alpha", "M2", "C1"), { answer: null, fresh: false }, "never asked: nothing is made up");
    assert.equal(P.price("alpha", "M2", "C1", 5_000), null);
    const x = { id: "Z1", insurer: "alpha", member: "M1", code: "C1", day: 103, cents: 5_000 };
    assert.equal(P.claim(x), "queued");
    assert.equal(P.claim(x), "queued");
    assert.deepEqual(P.approval({ id: "Q9", insurer: "alpha", member: "M1", code: "S1", cents: 9_000, emergency: true }), { state: "queued", treat_now: true });
    assert.equal(D.L.claims.size, 0);
    assert.equal(P.flush(), 0);
    net.on = true;
    assert.equal(P.flush(), 2);
    assert.equal(P.flush(), 0);
    assert.equal(D.L.claims.get("Z1").state, "sent");
    assert.equal(D.waitingApprovals("alpha")[0].id, "Q9");
    assert.equal(P.claim({ ...x, id: "Z2", insurer: "nobody" }), "refused");
});
