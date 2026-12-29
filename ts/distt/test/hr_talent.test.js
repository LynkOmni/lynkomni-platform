/** LynkHR's six section 6 leader gaps (catalog/leaders.v1.json lynkhr) on ts/src/talentlive.ts: internal moves, gigs and mentors;
 *  succession; workforce plans; pay equity; the handbook and ID cards; LynkAssist drafts. Sample people and figures; every expected
 *  number is worked out by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay } from "../src/paylive.js";
import { LiveTalent } from "../src/talentlive.js";
function org() {
    const clock = { day: "2027-04-01" };
    const w = new LiveWorkforce(() => clock.day);
    w.users = [{ id: "owner", role: "owner" }, { id: "hr", role: "hr" }];
    w.addUnit({ id: "CO", name: "Sample company", kind: "company", parent: null }, "owner");
    w.addUnit({ id: "OPS", name: "Operations", kind: "department", parent: "CO" }, "owner");
    w.addPosition({ id: "HEAD", title: "Head of operations", unit: "OPS", reportsTo: null, budget: 0, currency: "EUR" }, "owner");
    w.addPosition({ id: "LEAD", title: "Team lead", unit: "OPS", reportsTo: "HEAD", budget: 0, currency: "EUR" }, "owner");
    for (let i = 1; i <= 12; i++)
        w.addPosition({ id: `AN${i}`, title: "Analyst", unit: "OPS", reportsTo: "HEAD", budget: 0, currency: "EUR", ...(i > 10 ? { fte: 5000 } : {}) }, "owner");
    const hire = (ref, pos) => { const r = w.hire({ ref, name: `${ref} (sample)`, kind: "permanent", day: "2027-01-01", position: pos, country: "IE", reason: "Sample" }, "hr"); assert.ok(r.ok, r.why); return r.id; };
    const head = hire("HEAD", "HEAD"), an = Array.from({ length: 10 }, (_, i) => hire(`A${i + 1}`, `AN${i + 1}`));
    w.addSkill("SQL", "SQL", "hr");
    w.addSkill("LEAD", "Leading people", "hr");
    return { w, clock, head, an };
}
test("internal moves: suggestions from confirmed skills, never for people who said no, never a decision", () => {
    const { w, head, an } = org(), t = new LiveTalent(w);
    assert.equal(t.setNeeds("LEAD", [{ skill: "SQL", level: 3 }, { skill: "LEAD", level: 2 }], head).why, "wf_why_role");
    assert.ok(t.setNeeds("LEAD", [{ skill: "SQL", level: 3 }, { skill: "LEAD", level: 2 }], "hr").ok);
    // A1: SQL 3, LEAD 2 → 10,000 + 10,000 = 10,000 average; A2: SQL 4, LEAD 1 → 10,000 + 5,000 → 7,500; A3: SQL 1, LEAD 1 → 3,333 + 5,000 → 4,166 (below 5,000)
    for (const [p, s, l] of [[an[0], 3, 2], [an[1], 4, 1], [an[2], 1, 1]]) {
        assert.ok(w.setLevel(p, "SQL", s, head).ok);
        assert.ok(w.setLevel(p, "LEAD", l, head).ok);
    }
    assert.deepEqual(t.moves(head).map((m) => [m.person, m.share, m.missing]), [[an[0], 10000, []], [an[1], 7500, ["LEAD"]]]);
    assert.equal(t.setSuggestMe(an[1], false, head).why, "wf_why_own_only", "only the person says no");
    assert.ok(t.setSuggestMe(an[1], false, an[1]).ok);
    assert.deepEqual(t.moves(head).map((m) => m.person), [an[0]]);
    // mentors only offer themselves, need the top level, and are never the asker
    assert.ok(w.setLevel(an[3], "LEAD", 4, head).ok);
    assert.deepEqual(t.mentorsFor("LEAD", an[1]), [], "nobody has offered yet");
    assert.equal(t.setMentor(an[3], true, head).why, "wf_why_own_only");
    assert.ok(t.setMentor(an[3], true, an[3]).ok);
    assert.deepEqual(t.mentorsFor("LEAD", an[1]), [an[3]]);
    assert.deepEqual(t.mentorsFor("LEAD", an[3]), []);
    // a development plan draft: A2 needs LEAD 1 → 2, with A3's offer as mentor (A4 here)
    assert.deepEqual(t.draftDevelopment(an[1], "LEAD"), [{ key: "tl_draft_dev_mentor", vars: { skill: "Leading people", from: 1, to: 2, mentor: "A4 (sample)" } }]);
    assert.deepEqual(t.draftJobPost("LEAD").map((x) => x.key), ["tl_draft_job_title", "tl_draft_job_fte", "tl_draft_job_skill", "tl_draft_job_skill"]);
});
test("gigs: posted by a manager or HR, interest only from the person, picked by the poster, never by themself", () => {
    const { w, head, an } = org(), t = new LiveTalent(w);
    assert.equal(t.postGig({ title: "Clean the customer list", skill: "SQL", level: 2, hours: 16 }, an[0]).why, "wf_why_scope");
    const g = t.postGig({ title: "Clean the customer list", skill: "SQL", level: 2, hours: 16 }, head);
    assert.ok(g.ok);
    assert.ok(t.interest(g.id, an[4]).ok);
    assert.ok(t.interest(g.id, an[5]).ok);
    assert.equal(t.pickGig(g.id, an[6], head).why, "wf_why_person", "only someone who showed interest");
    assert.equal(t.pickGig(g.id, an[4], an[5]).why, "wf_why_scope");
    assert.ok(t.pickGig(g.id, an[4], head).ok);
    assert.equal(t.gigs[0].state, "filled");
});
test("succession: key positions, readiest first, at risk without someone ready now, seen only by HR and the owner", () => {
    const { w, head, an } = org(), t = new LiveTalent(w);
    assert.ok(t.markKey("HEAD", true, "hr").ok);
    assert.equal(t.nominate("HEAD", head, "now", "hr").why, "tl_why_holder", "the holder is not their own successor");
    assert.ok(t.nominate("HEAD", an[0], "two_years", "hr").ok);
    assert.ok(t.nominate("HEAD", an[1], "one_year", "hr").ok);
    assert.equal(t.bench(head), null, "a manager never sees the bench");
    let b = t.bench("hr");
    assert.deepEqual(b[0].nominees.map((n) => n.person), [an[1], an[0]]);
    assert.equal(b[0].atRisk, true);
    assert.ok(t.nominate("HEAD", an[0], "now", "hr").ok);
    b = t.bench("owner");
    assert.deepEqual(b[0].nominees.map((n) => [n.person, n.readiness]), [[an[0], "now"], [an[1], "one_year"]]);
    assert.equal(b[0].atRisk, false);
});
test("workforce plan: planned against people in place and open positions, in full-time basis points", () => {
    const { w, head } = org(), t = new LiveTalent(w);
    assert.equal(t.planFte("OPS", "2027-05", 150_000, head).why, "wf_why_role");
    assert.ok(t.planFte("OPS", "2027-05", 150_000, "hr").ok);
    // in place on 1 May: head + 10 analysts, all full time = 110,000; open: LEAD 10,000 + AN11 5,000 + AN12 5,000 = 20,000
    assert.deepEqual(t.planGaps("2027-05", "hr"), [{ unit: "OPS", planned: 150_000, actual: 110_000, gap: 40_000, open: 20_000 }]);
    assert.equal(t.planGaps("2027-05", head), null);
});
test("pay equity: the usual pay by group within one job, groups under 5 hidden, gaps in basis points, nobody named", () => {
    const { w, an } = org(), pay = new LivePay(w), t = new LiveTalent(w, pay);
    // group X: A1 to A5 at 50,000.00 52,000.00 54,000.00 56,000.00 58,000.00 → median (third) 54,000.00
    // group Y: A6 to A10 at 48,000.00 49,000.00 50,000.00 51,000.00 52,000.00 → median 50,000.00; the head (group X, own job) is alone
    const yearly = [5_000_000, 5_200_000, 5_400_000, 5_600_000, 5_800_000, 4_800_000, 4_900_000, 5_000_000, 5_100_000, 5_200_000];
    an.forEach((p, i) => { assert.ok(pay.setPay({ person: p, from: "2027-01-01", yearly: yearly[i], currency: "EUR", reason: "Sample" }, "hr").ok); assert.ok(t.setGroup(p, i < 5 ? "X" : "Y", "hr").ok); });
    const rows = t.equity("hr");
    // Y's gap to X: (5,400,000 - 5,000,000) × 10,000 / 5,400,000 = 740.74 → 740 basis points
    assert.deepEqual(rows, [{ job: "Analyst", currency: "EUR", groups: [{ group: "X", people: 5, median: 5_400_000, gapBp: 0 }, { group: "Y", people: 5, median: 5_000_000, gapBp: 740 }], hidden: 0 }]);
    t.setGroup(an[9], "Z", "hr");
    assert.deepEqual(t.equity("owner")[0].groups.map((g) => g.group), ["X"], "Y now has 4 and Z 1: both hidden");
    assert.equal(t.equity("owner")[0].hidden, 5);
    assert.equal(t.equity(an[0]), null);
});
test("handbook and ID cards: versions acknowledged by each person; a card checks as valid, expired or not valid", () => {
    const { w, clock, head, an } = org(), t = new LiveTalent(w);
    const v1 = t.publishHandbook("Staff handbook", "2027-04-01", "hr");
    assert.ok(v1.ok);
    assert.equal(t.acknowledge(v1.id, an[0]).ok, true);
    assert.equal(t.notAcknowledged("hr").length, 10, "11 people, 1 acknowledged");
    const v2 = t.publishHandbook("Staff handbook (leave rules updated)", "2027-04-01", "hr");
    assert.equal(t.acknowledge(v1.id, an[1]).why, "wf_why_state", "only the version in force");
    assert.equal(t.notAcknowledged("hr").length, 11, "a new version is acknowledged again by everyone");
    assert.ok(t.acknowledge(v2.id, head).ok);
    const c = t.issueCard(an[0], "hr", "A2K9P2");
    assert.ok(c.ok);
    assert.equal(t.cards[0].until, "2029-04-01");
    assert.notEqual(t.cards[0].check, "A2K9P2", "the code is kept only as a fingerprint");
    assert.equal(t.checkCard(c.id, "A2K9P2"), "valid");
    assert.equal(t.checkCard(c.id, "A2K9P3"), "not_valid");
    clock.day = "2029-04-02";
    assert.equal(t.checkCard(c.id, "A2K9P2"), "expired");
    clock.day = "2027-04-02";
    const c2 = t.issueCard(an[0], "hr", "B3L8Q4");
    assert.equal(t.checkCard(c.id, "A2K9P2"), "not_valid", "a new card replaces the old one");
    assert.equal(t.checkCard(c2.id, "B3L8Q4"), "valid");
});
