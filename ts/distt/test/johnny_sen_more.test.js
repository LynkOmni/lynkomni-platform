/** Johnny's SEN-02 to SEN-20 (section 7B, beat the leader for LynkSentry): nineteen more real-life nights in the control room of the
 *  invented sample company Contoso Riders, on LynkSentry alone, with alarms typed or handed in. Every expected figure is worked by
 *  hand beside it (TST-001). LynkSentry tells people; it never contacts the police by itself. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSentry } from "../src/sentrylive.js";
const T = Date.UTC(2026, 10, 3, 22) / 1000;
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "op1", role: "operator" }, { id: "lee", role: "staff" }];
function room(chain = ["op1", "johnny"]) {
    let t = T;
    const told = [], s = new LiveSentry(PEOPLE, () => t, (p) => told.push(p));
    s.chain = chain;
    return { s, told, at: (x) => { t = T + x; } };
}
let n = 0;
const al = (about, alarm, level, t, id = `x${++n}`) => ({ id, about, alarm, level, t: T + t });
test("SEN-02: a knock is kept as a notice and wakes nobody", () => {
    const { s, told } = room();
    assert.deepEqual(s.raise(al("trailer", "shock", "notice", 0, "k1")), { ok: true });
    s.raise(al("trailer", "shock", "notice", 0, "k1"));
    s.raise(al("trailer", "shock", "notice", 60, "k2"));
    assert.deepEqual([s.notices.length, s.incidents.length, told.length], [2, 0, 0]);
});
test("SEN-03: alarms about one thing within half an hour are one incident, later ones a new one", () => {
    const { s, at } = room();
    const i = s.raise(al("gate", "door_opened", "warning", 0)).id;
    at(1_800);
    assert.equal(s.raise(al("gate", "gone_silent", "warning", 1_800)).id, i, "exactly thirty minutes after the last one");
    at(3_601);
    assert.notEqual(s.raise(al("gate", "door_opened", "warning", 3_601)).id, i, "thirty minutes and a second");
    assert.deepEqual(s.incidents.map((x) => x.alarms.length), [2, 1]);
});
test("SEN-04: two things in trouble at once are two incidents", () => {
    const { s } = room();
    const a = s.raise(al("bike", "tamper", "urgent", 0)).id, b = s.raise(al("van", "tamper", "urgent", 0)).id;
    assert.notEqual(a, b);
    assert.deepEqual(s.incidents.map((i) => [i.about, i.kind, i.level]), [["bike", "tamper", "urgent"], ["van", "tamper", "urgent"]]);
});
test("SEN-05: a warning nobody takes goes to the next person every ten minutes", () => {
    const { s, told, at } = room();
    s.raise(al("gate", "door_opened", "warning", 0));
    at(599);
    assert.equal(s.tick(), 0);
    at(600);
    assert.equal(s.tick(), 1);
    at(1_200);
    assert.equal(s.tick(), 1);
    assert.deepEqual(told, ["op1", "johnny", "op1"]);
});
test("SEN-06: an urgent one goes round every two minutes", () => {
    const { s, told, at } = room(["op1", "johnny", "omar"]);
    s.raise(al("bike", "tamper", "urgent", 0));
    for (const x of [119, 120, 240, 360]) {
        at(x);
        s.tick();
    }
    assert.deepEqual(told, ["op1", "johnny", "omar", "op1"]);
});
test("SEN-07: when the people named are not there, the owner is told", () => {
    const { s, told } = room(["ghost", "nobody"]);
    s.raise(al("bike", "tamper", "urgent", 0));
    assert.deepEqual(told, ["omar"]);
    const empty = room([]);
    empty.s.raise(al("bike", "tamper", "urgent", 0));
    assert.deepEqual(empty.told, ["omar"]);
});
test("SEN-08: once someone has it, nobody else is woken; if they go quiet they are called again, then everyone is", () => {
    const { s, told, at } = room(["dee", "op1"]), i = s.raise(al("bike", "tamper", "urgent", 0)).id;
    at(60);
    assert.ok(s.hasIt(i, "dee").ok, "a driver named in the round may take it");
    assert.ok(s.hasIt(i, "dee").ok, "saying it twice changes nothing");
    assert.equal(s.hasIt(i, "op1").why, "someone_has_it");
    at(659);
    assert.equal(s.tick(), 0, "taken at 60 s; ten quiet minutes end at 660 s");
    assert.deepEqual(told, ["dee"]);
    at(660);
    assert.equal(s.tick(), 1);
    assert.ok(s.incident(i).again);
    assert.equal(s.incident(i).has, "dee", "still hers");
    at(779);
    assert.equal(s.tick(), 0);
    at(780);
    assert.equal(s.tick(), 1, "again two minutes later");
    at(800);
    assert.ok(s.hasIt(i, "dee").ok, "she is still on it");
    assert.equal(s.incident(i).again, false);
    at(1_399);
    assert.equal(s.tick(), 0);
    s.note(i, "dee", "Cover refitted, waiting for the owner");
    at(1_998);
    assert.equal(s.tick(), 0, "a note is a sign too: quiet from 1,399 s");
    at(1_999);
    assert.equal(s.tick(), 1);
    at(2_598);
    s.tick();
    assert.equal(s.incident(i).has, "dee");
    at(2_599);
    assert.equal(s.tick(), 1, "twenty quiet minutes: nobody has it, the first person is called");
    assert.equal(s.incident(i).has, null);
    at(2_719);
    s.tick();
    assert.equal(told.at(-1), "op1", "and two minutes later the next");
    assert.ok(s.hasIt(i, "op1").ok);
    assert.equal(s.hasIt("nothing", "op1").why, "no_incident");
});
test("SEN-09: at the end of a shift a named person is asked with a note, and it stays with the first until they accept", () => {
    const { s, told, at } = room(), i = s.raise(al("bike", "tamper", "urgent", 0)).id;
    s.hasIt(i, "op1");
    assert.equal(s.handOver(i, "johnny", "op1", "Yours").why, "not_yours");
    assert.equal(s.handOver(i, "op1", "op1", "Mine").why, "no_person");
    assert.equal(s.handOver(i, "op1", "lee", "Yours").why, "no_person", "not someone who handles incidents");
    assert.ok(s.handOver(i, "op1", "johnny", "Owner rang, he is on his way").ok);
    assert.deepEqual([s.incident(i).has, s.incident(i).to, told], ["op1", "johnny", ["op1", "johnny"]]);
    assert.equal(s.incident(i).steps.at(-1).text, "johnny: Owner rang, he is on his way");
    assert.equal(s.accept(i, "omar").why, "not_yours");
    assert.equal(s.hasIt(i, "johnny").why, "someone_has_it", "he accepts, he does not take");
    at(119);
    assert.equal(s.tick(), 0);
    at(120);
    assert.equal(s.tick(), 1, "asked again after two minutes");
    assert.equal(told.at(-1), "johnny");
    assert.ok(s.accept(i, "johnny").ok);
    assert.deepEqual([s.incident(i).has, s.incident(i).to], ["johnny", null]);
    assert.equal(s.handOver(i, "op1", "omar", "Again").why, "not_yours", "no longer op1's");
    assert.equal(s.accept(i, "johnny").why, "not_yours");
});
test("SEN-10: notes are written by who has it or who manages, and never after it is closed", () => {
    const { s } = room(["dee", "op1"]), i = s.raise(al("bike", "tamper", "urgent", 0)).id;
    assert.equal(s.note(i, "dee", "Looking").why, "not_allowed", "not yet hers");
    s.hasIt(i, "dee");
    assert.ok(s.note(i, "dee", "Cover is loose").ok);
    assert.ok(s.note(i, "johnny", "Spare cover in the store").ok);
    assert.equal(s.note(i, "lee", "x").why, "not_allowed");
    assert.equal(s.note(i, "dee", " ").why, "note_missing");
    s.close(i, "dee", "resolved", "Refitted");
    assert.equal(s.note(i, "johnny", "One more thing").why, "no_incident");
});
test("SEN-11: a person closes it, with one of four outcomes and a reason", () => {
    const { s } = room(), i = s.raise(al("bike", "tamper", "urgent", 0)).id;
    assert.equal(s.close(i, "dee", "resolved", "Fine").why, "not_allowed");
    assert.equal(s.close(i, "op1", "lost", "Gone").why, "outcome");
    assert.ok(s.close(i, "op1", "handed_to_police", "Owner gave report 118 to the police himself").ok);
    assert.equal(s.close(i, "op1", "found", "Again").why, "no_incident");
    assert.deepEqual(s.incident(i).closed.outcome, "handed_to_police");
});
test("SEN-12: an SOS from someone already being looked for turns the incident into an SOS", () => {
    const { s, told, at } = room(), i = s.raise(al("dee", "gone_silent", "warning", 0)).id;
    at(60);
    assert.equal(s.raise(al("dee", "sos", "urgent", 60)).id, i);
    assert.deepEqual([s.incident(i).kind, s.incident(i).level, told], ["sos", "urgent", ["op1", "op1", "johnny"]]);
});
test("SEN-13: an SOS is repeated to everyone every two minutes until someone has it", () => {
    const { s, told, at } = room(), i = s.raise(al("dee", "sos", "urgent", 0)).id;
    at(119);
    assert.equal(s.tick(), 0);
    at(120);
    assert.equal(s.tick(), 2);
    s.hasIt(i, "op1");
    at(240);
    assert.equal(s.tick(), 0);
    assert.deepEqual(told, ["op1", "johnny", "op1", "johnny"]);
});
test("SEN-14: an SOS with no word from the person is closed only by the owner or a manager", () => {
    const { s } = room(), i = s.raise(al("dee", "sos", "urgent", 0)).id;
    s.hasIt(i, "op1");
    assert.equal(s.close(i, "op1", "resolved", "No answer on the phone").why, "person_not_safe");
    assert.ok(s.close(i, "johnny", "resolved", "Spoke to her at the depot").ok);
    assert.equal(s.incident(i).person_safe, false, "what the manager knows is in the reason; the person's own word was never given");
});
test("SEN-15: I am safe is the word of the person who asked for help, and only for an SOS", () => {
    const { s } = room(), theft = s.raise(al("bike", "tamper", "urgent", 0)).id, sos = s.raise(al("dee", "sos", "urgent", 0)).id;
    assert.equal(s.safe(theft, "dee").why, "no_incident");
    assert.equal(s.safe(sos, "johnny").why, "not_allowed", "nobody says it for her");
    assert.ok(s.safe(sos, "dee").ok);
    assert.equal(s.incident(sos).closed, null, "a person still closes it");
});
test("SEN-16: when it gets worse while someone has it, they keep it and nobody else is woken", () => {
    const { s, told } = room(), i = s.raise(al("bike", "door_opened", "warning", 0)).id;
    s.hasIt(i, "op1");
    s.raise(al("bike", "tamper", "urgent", 30));
    assert.deepEqual([s.incident(i).level, s.incident(i).kind, s.incident(i).has, told], ["urgent", "tamper", "op1", ["op1"]]);
});
test("SEN-17: the review afterwards gives the three times", () => {
    const { s, at } = room(), i = s.raise(al("bike", "tamper", "urgent", 0)).id;
    at(300);
    s.hasIt(i, "op1");
    at(1_000);
    s.close(i, "op1", "false_alarm", "Wind moved the cover");
    assert.deepEqual(s.review(i), { told_s: 0, had_s: 300, closed_s: 1_000, people_told: 1, alarms: 1 });
    assert.equal(s.review("nothing"), null);
    const open = s.raise(al("van", "tamper", "urgent", 1_000)).id;
    assert.deepEqual(s.review(open), { told_s: 0, had_s: null, closed_s: null, people_told: 1, alarms: 1 });
});
test("SEN-18: the report is a copy with a fingerprint that moves when the record does", () => {
    const { s } = room(), i = s.raise(al("bike", "tamper", "urgent", 0)).id;
    s.hasIt(i, "op1");
    const a = s.report(i, "omar");
    a.incident.steps.push({ t: 0, by: "nobody", what: "note", text: "added outside" });
    assert.equal(s.report(i, "omar").fingerprint, a.fingerprint, "changing the copy changes nothing");
    s.note(i, "op1", "Guard is there");
    assert.notEqual(s.report(i, "omar").fingerprint, a.fingerprint);
    assert.equal(s.report(i, "dee"), null);
    assert.equal(s.report("nothing", "omar"), null);
});
test("SEN-19: the kind of incident follows what was heard", () => {
    const { s } = room();
    const kinds = ["crash", "seal_broken", "zone_breach"].map((a, k) => s.incident(s.raise(al(`unit${k}`, a, a === "zone_breach" ? "warning" : "urgent", 0)).id).kind);
    assert.deepEqual(kinds, ["crash", "custody", "other"]);
    // A second warning that names a kind gives the incident its kind.
    s.raise(al("unit2", "power_cut", "warning", 10));
    assert.deepEqual([s.incidents[2].kind, s.incidents[2].level], ["tamper", "warning"]);
});
test("SEN-20: a night with two incidents at once, each with its own round and its own figures", () => {
    const { s, told, at } = room(), a = s.raise(al("bike", "tamper", "urgent", 0)).id;
    at(60);
    const b = s.raise(al("gate", "door_opened", "warning", 60)).id;
    at(120);
    assert.equal(s.tick(), 1, "the bike's second step; the gate's next one is at 660 s");
    assert.deepEqual(told, ["op1", "op1", "johnny"]);
    at(150);
    s.hasIt(a, "johnny");
    at(200);
    s.hasIt(b, "op1");
    at(900);
    s.close(a, "johnny", "found", "Behind the market");
    s.close(b, "op1", "false_alarm", "Gate left open by the cleaner");
    assert.deepEqual(s.review(a), { told_s: 0, had_s: 150, closed_s: 900, people_told: 2, alarms: 1 });
    // The gate's incident began at 60 s: taken 140 s later, closed 840 s later.
    assert.deepEqual(s.review(b), { told_s: 0, had_s: 140, closed_s: 840, people_told: 1, alarms: 1 });
    at(5_000);
    assert.equal(s.tick(), 0);
});
