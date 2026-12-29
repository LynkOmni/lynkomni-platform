/** LynkSchool and its families: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveFamilies, LiveSchoolGroup } from "../src/schoolfamilies.js";
const make = (kids = 3) => {
    const c = { day: "2026-09-07", t: 1, k: 0 }, sent = [];
    const s = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "olu", name: "Olu", role: "owner" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "ben", name: "Ben", role: "teacher" }], () => c.day, () => ++c.t);
    s.addTerm("ama", "Term 1", "2026-09-07", "2026-12-18");
    const a = s.addClass("omar", "4A", "tia", [{ subject: "Maths", teacher: "tia" }]).id, b = s.addClass("omar", "4B", "ben", [{ subject: "Maths", teacher: "ben" }]).id;
    const L = Array.from({ length: kids }, (_, i) => s.enrol("omar", { name: `Kid ${i}`, adult: false, cls: i === 2 ? b : a }).id);
    s.addGuardian("omar", L[0], "nadia", "h1", "");
    if (L[2])
        s.addGuardian("omar", L[2], "nadia", "h1", "");
    s.addGuardian("omar", L[0], "marc", "h2", "");
    s.addGuardian("omar", L[1], "peter", "h3", "");
    const F = new LiveFamilies(s, () => `K7QM-${++c.k}WXP`, (p, n) => sent.push(`${p}:${n.kind}`));
    return { c, s, F, a, b, L, sent };
};
test("a newsletter needs a second person, reaches each person once, and nobody who is kept away", () => {
    const { s, F, a, L, sent } = make();
    s.limit("ama", L[0], "marc", "no_contact", "Court order 12");
    const d = { kind: "newsletter", title: "June", text: "Sports day", classes: [] };
    assert.equal(F.write("tia", d).why, "not_allowed");
    assert.equal(F.write("omar", { ...d, text: " " }).why, "text_missing");
    const id = F.write("ama", d).id;
    assert.deepEqual(sent, []);
    assert.equal(F.approve("ama", id).why, "own_work");
    assert.equal(F.approve("omar", id).why, "not_allowed");
    assert.ok(F.approve("olu", id).ok);
    assert.deepEqual(sent, ["nadia:newsletter", "peter:newsletter"], "Nadia has two children and hears once; Marc nothing");
    assert.equal(F.approve("olu", id).why, "state");
    assert.equal(F.drop("ama", id).why, "state");
    assert.deepEqual(F.inbox("marc"), []);
    assert.equal(F.inbox("nadia").length, 1);
    assert.deepEqual(F.reach([a]), ["nadia", "peter"]);
});
test("an urgent word goes at once from a head, and who has not read it stays on the list", () => {
    const { s, F, L, sent } = make(), d = { kind: "urgent", title: "School is closed", text: "Flood", classes: [] };
    assert.equal(F.write("omar", d).why, "not_allowed");
    const id = F.write("ama", d).id;
    assert.equal(sent.length, 3);
    assert.ok(F.seen("nadia", id).ok);
    assert.deepEqual(F.unread("omar", id), ["marc", "peter"]);
    assert.equal(F.unread("tia", id), null);
    assert.equal(F.seen("stranger", id).why, "not_allowed");
    s.limit("ama", L[0], "marc", "no_contact", "Court order 12");
    assert.deepEqual(F.inbox("marc"), [], "kept away since then");
});
test("no answer is never a yes, two different answers are a no until settled, and new words start again", () => {
    const { c, s, F, a, L } = make(), [zoe, kai] = L, d = { title: "Museum", text: "By bus on Friday", classes: [a], due: "2026-09-10" };
    assert.equal(F.ask("tia", d).why, "not_allowed");
    assert.equal(F.ask("omar", { ...d, due: "2027-01-06" }).why, "days", "121 days");
    const id = F.ask("omar", d).id;
    assert.deepEqual(F.tally(id), { yes: [], no: [], differ: [], none: [zoe, kai] });
    assert.equal(F.allowed(id, zoe), false);
    assert.equal(F.answer("peter", id, zoe, true).why, "not_allowed");
    assert.ok(F.answer("nadia", id, zoe, true).ok);
    assert.ok(F.allowed(id, zoe));
    assert.ok(F.answer("marc", id, zoe, false).ok);
    assert.equal(F.says(id, zoe), "differ");
    assert.equal(F.allowed(id, zoe), false);
    assert.equal(F.settle("omar", id, zoe, true, "Called both").why, "not_allowed");
    assert.equal(F.settle("ama", id, zoe, true, "").why, "reason_missing");
    assert.ok(F.settle("ama", id, zoe, true, "Called both").ok);
    assert.ok(F.allowed(id, zoe));
    F.answer("marc", id, zoe, false);
    assert.equal(F.says(id, zoe), "differ", "a new answer opens it again");
    s.limit("ama", zoe, "marc", "no_records", "Court order 12");
    assert.equal(F.says(id, zoe), "yes", "only those who may speak for the child count");
    const two = F.ask("omar", { ...d, text: "By train on Friday" }, id).id;
    assert.equal(F.allowed(two, zoe), false);
    assert.equal(F.answer("nadia", id, zoe, true).why, "state");
    assert.equal(F.toAnswer("nadia").length, 1);
    F.answer("nadia", two, zoe, true);
    assert.ok(F.answer("nadia", two, zoe, false).ok, "taken back");
    c.day = "2026-09-11";
    assert.equal(F.answer("nadia", two, zoe, true).why, "too_late");
    assert.deepEqual(F.toAnswer("nadia"), []);
});
test("the card's code says only real and valid, and it ends when lost, out of date or when the learner leaves", () => {
    const { c, s, F, L } = make(), [zoe, kai] = L;
    assert.equal(F.issue("tia", zoe, "2027-07-01").why, "not_allowed");
    assert.equal(F.issue("omar", zoe, "2027-10-13").why, "days", "401 days");
    const one = F.issue("omar", zoe, "2027-07-01").code;
    assert.ok(!JSON.stringify(F.cards).includes(one));
    assert.deepEqual(F.check(one.toLowerCase().replace("-", " ")), { real: true, valid: true });
    assert.deepEqual(F.check("K7QM-9WXP"), { real: false, valid: false });
    assert.deepEqual(F.card("nadia", zoe), { name: "Kid 0", cls: "4A", until: "2027-07-01" });
    assert.equal(F.card("peter", zoe), null);
    assert.ok(F.stop("nadia", zoe).ok);
    assert.deepEqual(F.check(one), { real: true, valid: false });
    const two = F.issue("omar", zoe, "2026-09-30").code;
    assert.notEqual(two, one);
    c.day = "2026-10-01";
    assert.equal(F.check(two).valid, false);
    const k = F.issue("omar", kai, "2027-07-01").code;
    s.leave("omar", kai, "2026-10-01", "Moved");
    assert.equal(F.check(k).valid, false);
});
test("points are given with a reason and never as a punishment, and nobody sees another child's", () => {
    const { F, L } = make(), zoe = L[0];
    assert.equal(F.praise("ben", zoe, 5, "Helped").why, "not_allowed");
    assert.equal(F.praise("tia", zoe, -5, "Late").why, "points");
    assert.equal(F.praise("tia", zoe, 5, "").why, "reason_missing");
    F.praise("tia", zoe, 5, "Helped");
    const w = F.praise("ama", zoe, 3, "Choir").id;
    F.praise("tia", zoe, 2, "Read aloud");
    assert.equal(F.merit("nadia", zoe).total, 10);
    assert.equal(F.takeBack("tia", w, "Mistake").why, "not_allowed");
    assert.ok(F.takeBack("ama", w, "Another child").ok);
    assert.equal(F.merit("tia", zoe).total, 7);
    assert.equal(F.merit("peter", zoe), null); // 5 + 2
});
test("a picture with other learners needs a yes to photos for each, and goes when one is taken back", () => {
    const { F, L } = make(), [zoe, kai] = L, d = { learner: zoe, kind: "activity", title: "Choir", file: "f-1", shows: [zoe, kai] };
    assert.equal(F.add("tia", d).why, "no_photo_yes");
    const p = F.ask("omar", { title: "Photos", text: "May we keep photos?", classes: [], due: "2026-09-07", photo: true }).id;
    F.answer("peter", p, kai, true);
    const id = F.add("tia", d).id;
    assert.equal(F.portfolio("nadia", zoe).length, 1);
    assert.ok(F.add("nadia", { learner: zoe, kind: "award", title: "Swimming" }).ok);
    assert.equal(F.portfolio("peter", zoe), null);
    F.answer("peter", p, kai, false);
    assert.equal(F.portfolio("nadia", zoe).length, 1);
    assert.equal(F.remove("nadia", id).why, "not_allowed");
    assert.ok(F.remove("tia", id).ok);
});
test("a group sees totals of schools that said yes, and nothing about fewer than five learners", () => {
    const big = make(6), small = make(3), G = new LiveSchoolGroup("Hill Schools", () => "2026-09-07");
    assert.equal(G.join(big.s, "omar", "s1", "North").why, "not_allowed");
    assert.ok(G.join(big.s, "ama", "s1", "North").ok);
    assert.ok(G.join(small.s, "ama", "s2", "South").ok);
    for (const [i, l] of big.L.entries())
        if (i !== 2)
            big.s.tick("tia", big.a, "2026-09-07", l, i === 0 ? "absent" : "present"); // five learners of 4A, one away: 4 of 5
    const v = G.view();
    assert.deepEqual(v[0].totals, { learners: 6, here_bp: 8000, sessions: 1, registers_open: 1 });
    assert.deepEqual([v[1].hidden, v[1].totals], [true, null]);
    assert.deepEqual(G.whole(), { schools: 1, learners: 6 }, "the hidden school is not in the sum");
    assert.ok(!JSON.stringify(v).includes("Kid"));
    assert.ok(G.leave(big.s, "ama", "s1").ok);
    assert.equal(G.view().length, 1);
});
