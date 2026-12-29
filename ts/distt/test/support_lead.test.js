/** Passing on, shifts, training, limits, overflow, the lead's board and the forecast (blueprint 74, build section 12). Worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { supportTalk } from "../src/supporttalk.js";
const MON = Date.UTC(2026, 11, 21) / 60_000, at = (day, h, m = 0) => MON + day * 1440 + h * 60 + m;
const helper = (id, x = {}) => ({ id, desk: "technical", langs: ["en"], lead: false, online: true, last: 0, ...x });
const ask = (S, x = {}) => { const a = { account: "ama", topic: "technical", side: "internal", asks: "person", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "It stopped", at: at(0, 9), ...x }, id = S.open(a).id; if (S.find(id).step === "assistant")
    S.person(id, a.at); return id; };
const lines = (S, id, now) => supportTalk(S, S.find(id), { name: (x) => x, now, me: "", team: (d) => d }).msgs.map((m) => (m.line ? `${m.line.kind}:${Object.values(m.line.values ?? {}).join(",")}` : `${m.author}`));
test("passing on: a reason and a note, mine until accepted, both sides see the line and nobody else reads the note", () => {
    const S = new LiveSupport([helper("ana"), helper("ben", { online: false }), helper("lea", { lead: true, online: false })]), id = ask(S);
    S.assign(at(0, 9));
    S.find("x");
    S.helpers[1].online = true;
    assert.equal(S.pass("ben", id, { helper: "lea" }, "needs_skill", "n", at(0, 9, 5)).why, "not_yours");
    assert.equal(S.pass("ana", id, { helper: "lea" }, "needs_skill", "n", at(0, 9, 5)).why, "to");
    assert.equal(S.pass("ana", id, { helper: "ben" }, "because", "n", at(0, 9, 5)).why, "reason");
    assert.equal(S.pass("ana", id, { helper: "ben" }, "needs_skill", " ", at(0, 9, 5)).why, "note");
    assert.ok(S.pass("ana", id, { helper: "ben" }, "needs_skill", "Cable is next", at(0, 9, 5)).ok);
    assert.equal(S.find(id).helper, "ana");
    assert.equal(S.pass("ana", id, { helper: "ben" }, "needs_skill", "n", at(0, 9, 6)).why, "passing");
    assert.ok(S.say("ana", id, "One moment", at(0, 9, 6)).ok);
    assert.ok(S.accept("ben", id, at(0, 9, 7)).ok);
    assert.equal(S.find(id).helper, "ben");
    assert.equal(S.say("ana", id, "Hi", at(0, 9, 8)).why, "not_yours");
    S.say("ben", id, "I have it", at(0, 9, 8));
    assert.deepEqual(lines(S, id, at(0, 9, 9)), ["customer", "joined:ana", "support", "passed:ana,ben,technical", "support"]);
    assert.ok(!JSON.stringify(S.forPerson("ama", id)).includes("Cable is next"));
    assert.equal(S.find(id).messages.some((m) => m.from === "note" && m.text === "Cable is next"), true);
});
test("an offer nobody answers in 10 minutes comes back; no and taking it back leave it where it was; a closed laptop too", () => {
    const S = new LiveSupport([helper("ana")]), id = ask(S);
    S.assign(at(0, 9));
    S.helpers.push(helper("ben"), helper("pay", { desk: "payments" }));
    S.pass("ana", id, { desk: "payments" }, "other_team", "About a payout", at(0, 9));
    assert.deepEqual(S.offeredTo("pay", at(0, 9, 9)).map((c) => c.id), [id]);
    assert.deepEqual(S.offeredTo("pay", at(0, 9, 10)), []);
    assert.deepEqual(S.passLate(at(0, 9, 9)), []);
    assert.deepEqual(S.passLate(at(0, 9, 10)), [id]);
    assert.equal(S.find(id).helper, "ana");
    S.pass("ana", id, { helper: "ben" }, "needs_skill", "n", at(0, 9, 11));
    assert.equal(S.decline("pay", id, at(0, 9, 12)).ok, false);
    assert.ok(S.decline("ben", id, at(0, 9, 12)).ok);
    S.pass("ana", id, { helper: "ben" }, "needs_skill", "n", at(0, 9, 13));
    S.offline("ben", at(0, 9, 14));
    assert.equal(S.find(id).pass, null);
    assert.equal(S.find(id).helper, "ana");
    S.pass("ana", id, { desk: "payments" }, "other_team", "n", at(0, 9, 15));
    S.accept("pay", id, at(0, 9, 16));
    assert.equal(S.find(id).desk, "payments");
    assert.equal(S.forHelper("ana", id), null);
});
test("the fast lane stays with the restricted desks", () => {
    const S = new LiveSupport([helper("sam", { desk: "safety" }), helper("ana")]), id = ask(S, { topic: "safety" });
    S.assign(at(0, 9));
    assert.deepEqual(S.passTo(id).desks, ["security"]);
    assert.equal(S.pass("sam", id, { desk: "technical" }, "other_team", "n", at(0, 9)).why, "to");
});
test("the end of a shift: every note first, the least busy who speaks the language, and nobody free means back in line at the old place", () => {
    const S = new LiveSupport([helper("ana", { langs: ["en", "ar"] })]), a = ask(S), b = ask(S, { account: "kofi", lang: "ar", at: at(0, 9, 5) });
    S.assign(at(0, 9, 6));
    S.helpers.push(helper("ben"), helper("noor", { langs: ["ar"] }));
    assert.deepEqual(S.endShift("ana", { [a]: "Half done" }, at(0, 13)).needs, [b]);
    assert.equal(S.helpers[0].online, true);
    assert.deepEqual(S.endShift("ana", { [a]: "Half done", [b]: "Waits for a photo" }, at(0, 13)).given, [{ case: a, to: "ben" }, { case: b, to: "noor" }]);
    assert.deepEqual(lines(S, a, at(0, 13)), ["customer", "joined:ana", "shift_end:ana,ben"]);
    S.offline("noor", at(0, 13));
    const r = S.endShift("ben", { [a]: "Still open" }, at(0, 14));
    assert.deepEqual(r.given, [{ case: a, to: null }]);
    assert.equal(S.find(a).step, "waiting");
    assert.equal(S.line("technical")[0].id, a);
    assert.equal(S.find(a).lines.length, 1);
});
test("in training: answers go out only while their lead is there, and the person sees the lead join", () => {
    const S = new LiveSupport([helper("ana"), helper("lea", { lead: true, online: false }), helper("sam", { desk: "safety", lead: true })]), id = ask(S);
    S.assign(at(0, 9));
    assert.equal(S.setHelper("ana", "ana", { learner: true }).why, "desk");
    assert.equal(S.setHelper("sam", "ana", { learner: true }).why, "desk");
    assert.equal(S.setHelper("lea", "lea", { learner: true }).why, "lead");
    assert.ok(S.setHelper("lea", "ana", { learner: true }).ok);
    assert.equal(S.say("ana", id, "Hello", at(0, 9, 1)).why, "learner");
    assert.equal(S.joinIn("sam", id, at(0, 9, 2)).why, "desk");
    assert.ok(S.joinIn("lea", id, at(0, 9, 2)).ok);
    assert.equal(S.joinIn("lea", id, at(0, 9, 3)).why, "step");
    assert.ok(S.say("ana", id, "Hello", at(0, 9, 4)).ok);
    assert.ok(S.say("lea", id, "And hello", at(0, 9, 5)).ok);
    assert.ok(S.say("ana", id, "Try this", at(0, 9, 6)).ok);
    assert.deepEqual(lines(S, id, at(0, 9, 7)), ["customer", "supervisor_joined:lea", "joined:ana", "support", "support", "support"]);
});
test("a limit is kept, hard ones are shared, and a quieter desk helps only at risk", () => {
    const S = new LiveSupport([helper("ana"), helper("ben"), helper("lea", { lead: true, online: false }), helper("gen", { desk: "general", skills: ["selling"] })]);
    assert.equal(S.setHelper("lea", "ana", { limit: 6 }).why, "limit");
    S.setHelper("lea", "ana", { limit: 1 });
    S.setHelper("lea", "ben", { limit: 1 });
    const h1 = ask(S, { account: "p1", level: "dedicated" });
    S.assign(at(0, 9));
    assert.equal(S.find(h1).helper, "ana");
    S.say("ana", h1, "Done", at(0, 9, 5));
    S.resolve("ana", h1, at(0, 9, 6));
    const h2 = ask(S, { account: "p2", level: "dedicated", at: at(0, 9, 10) });
    S.helpers[1].last = at(0, 9, 9);
    S.assign(at(0, 9, 10));
    assert.equal(S.find(h2).helper, "ben"); // ben was given one later, but none was hard
    const e = ask(S, { account: "p3", at: at(0, 9, 20) }), w = ask(S, { account: "p4", at: at(0, 9, 30) });
    S.assign(at(0, 9, 30));
    assert.equal(S.find(e).helper, "ana");
    assert.equal(S.find(w).step, "waiting");
    S.assign(at(0, 15, 29));
    assert.equal(S.find(w).step, "waiting");
    S.assign(at(0, 15, 30));
    assert.equal(S.find(w).helper, "gen");
    assert.ok(S.note("gen", w, "ok", at(0, 15, 31)).ok); // 360 of 480 minutes: three quarters
});
test("the board: who waits, how long in open minutes, nobody on it after 15, and what was passed on", () => {
    const S = new LiveSupport([helper("lea", { lead: true, online: false }), helper("ana", { online: false }), helper("pay", { desk: "payments", lead: true })]), a = ask(S, { at: at(0, 19, 50) }), b = ask(S, { account: "kofi", at: at(1, 6, 10) }), s = ask(S, { account: "z", topic: "safety", at: at(1, 6, 10) });
    assert.equal(S.board("ana", at(1, 6, 12)), null);
    assert.deepEqual(S.noOwner(at(1, 6, 4)), []);
    assert.deepEqual(S.noOwner(at(1, 6, 12)), [a, s]); // 10 on Monday and 12 on Tuesday; 2 for the fast lane
    const B = S.board("lea", at(1, 6, 12));
    assert.equal(B.waiting, 2);
    assert.equal(B.longest, 22);
    assert.deepEqual(B.noOwner, [a]);
    assert.equal(B.helpers.length, 2);
    S.helpers[1].online = true;
    S.assign(at(1, 6, 12));
    S.pass("ana", b, { desk: "payments" }, "other_team", "Payout", at(1, 6, 13));
    S.accept("pay", b, at(1, 6, 14));
    assert.deepEqual(S.board("pay", at(1, 7)).moves, [{ case: b, at: at(1, 6, 14), from: "ana", to: "pay", reason: "other_team", note: "Payout" }]);
    assert.equal(S.board("lea", at(1, 7)).moves[0].note, "");
});
test("the forecast: an estimate from the same weekday, only the open hours, and none before two weeks", () => {
    const S = new LiveSupport([helper("lea", { lead: true })]);
    for (let i = 0; i < 9; i++)
        ask(S, { account: `p${i}`, at: at(-7, 9, i) });
    assert.equal(S.forecast("lea", at(0, 0)), null);
    for (let i = 0; i < 6; i++)
        ask(S, { account: `q${i}`, at: at(-14, 9, i) });
    for (let i = 0; i < 20; i++)
        ask(S, { account: `r${i}`, at: at(-6, 9, i) });
    const F = S.forecast("lea", at(0, 0));
    assert.equal(F.length, 14);
    assert.deepEqual(F.find((x) => x.hour === 9), { hour: 9, asked: 15, people: 3 }); // 15 x 15 = 225 minutes over 2 x 48 usable = 2.34
    assert.equal(F.find((x) => x.hour === 10).people, 0);
    assert.equal(S.forecast("nobody", at(0, 0)), null);
});
