import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { seededRng } from "../src/votecrypto.js";
import { LiveElections } from "../src/voteorg.js";
import type { VgSetup } from "../src/voteorg.js";
import { LiveRun } from "../src/voterun.js";
import { vrAgree, vrBookWrong, vrChangeProblem, vrDayOf, vrDayProblem, vrDays, vrFill, vrGoneProblem, vrLeaveOut, vrMay, vrPeopleProblem, vrShowProblem, vrToWhom, vrWordsProblem } from "../src/voterunning.js";
import type { VrTask } from "../src/voterunning.js";

const D = JSON.parse(readFileSync(new URL("../../../contract/vectors/vote-running.v1.json", import.meta.url), "utf8")), DAY = 86400, T = 1_800_000_000;
test("every rule of running a vote agrees with the reference", () => {
  for (const [a, b, e] of D.now_days) assert.equal(vrDayOf(a, b), e); for (const [s, w, e] of D.words) assert.equal(vrWordsProblem(s, w), e, w); for (const [w, v, e] of D.fill) assert.equal(vrFill(w, v), e);
  for (const [a, e] of D.days) assert.equal(vrDayProblem(a[0], a[1], a[2], a[3], a[4], a[5] ?? []), e, JSON.stringify(a)); for (const [a, e] of D.whom) assert.deepEqual(vrToWhom(a[0], a[1], a[2], D.people), e); for (const [x, e] of D.split) assert.deepEqual(vrDays(x), e);
  for (const [c, e] of D.changes) assert.equal(vrChangeProblem(c, ["M1", "m2"]), e); for (const [a, b, e] of D.agree) assert.equal(vrAgree(a, b), e); for (const [a, e] of D.gone) assert.equal(vrGoneProblem(a[0], a[1], a[2], a[3], a[4]), e);
  for (const [a, e] of D.left) { const x = vrLeaveOut(a[0], a[1], a[2], a[3], a[4]); assert.deepEqual([x.names, x.values, x.had], e); } for (const [l, e] of D.books) assert.equal(vrBookWrong(l), e);
  for (const [a, e] of D.shows) assert.equal(vrShowProblem(a[0], a[1], a[2], a[3]), e); for (const [a, e] of D.names) assert.equal(vrPeopleProblem(a[0], a[1], a[2]), e); for (const [r, w, e] of D.may) assert.equal(vrMay(r, w as VrTask), e);
});
const S: VgSetup = { title: "Chair", method: "irv", choices: ["Ama", "Ben", "Cy"], seats: 1, blank: false, again: false, pressure: false, majority: "simple", quorum_bp: null, opens: T + DAY, closes: T + 9 * DAY, phones: false };
const made = (): { E: LiveElections; R: LiveRun; id: string } => {
  const E = new LiveElections(seededRng("run")), r = E.create("owner", "Olga", S), id = "id" in r ? r.id : ""; E.addVoters(id, "owner", Array.from({ length: 8 }, (_, i) => ({ ref: `M${i + 1}`, name: `P${i + 1}`, contact: i === 7 ? "" : `m${i + 1}@example.org`, group: i < 5 ? "North" : "South", weight: 1 }))); E.setTrustees(id, "owner", ["Rita", "Sam", "Tom"]); E.lockRoll(id, "owner"); [1, 2, 3].forEach((i) => E.makePart(id, i)); E.test(id, "owner"); return { E, R: new LiveRun(E), id };
};
test("a vote runs: messages, a correction by two people, a name that steps back, the count, showing it", () => {
  const { E, R, id } = made(), v = E.votes.get(id)!, msg = (o: object, now = T): string | null => R.plan(id, "owner", "Olga", { kind: "reminder", at: T + 3 * DAY, subject: "", words: "", to: "everybody", group: "", ...o }, now);
  assert.deepEqual([msg({}), msg({}), msg({ at: T + 5 * DAY, to: "group", group: "West" }), msg({ kind: "invitation", at: T + DAY, subject: "Dear {name}", words: "We choose our chair." }), msg({ kind: "results" })], [null, "too_close", "group", null, null]);
  assert.equal(R.plan(id, "staff", "Vic", { kind: "reminder", at: T + 6 * DAY, subject: "", words: "", to: "everybody", group: "" }, T), "role"); assert.equal(R.give(id, "owner", "Olga", "Vic", "helper", T), null); assert.equal(R.plan(id, "staff", "Vic", { kind: "reminder", at: T + 6 * DAY, subject: "", words: "", to: "everybody", group: "" }, T), null);
  assert.equal(E.open(id, "owner", T), null); [[0, 1, 2], [0, 1, 2], [2, 1, 3], [1, 2, 3], [1, 0, 0]].forEach((x, i) => E.sampleVote(id, `M${i + 1}`, x, T + 2 * DAY + i)); assert.deepEqual(R.days(v), { days: [[2, 5]], hidden: 0 });
  R.tick(T + 3 * DAY); assert.deepEqual(R.of(id).msgs.map((m) => [m.kind, m.state, m.people]), [["reminder", "sent", 2], ["invitation", "sent", 7], ["results", "waiting", 0], ["reminder", "waiting", 0]]);
  R.bounced(id, "M6"); assert.deepEqual(R.notReached(id), ["M6", "M8"]); assert.equal(R.askChange(id, "staff", "Vic", { kind: "contact", ref: "m6", contact: "new@example.org", reason: "It came back" }, T), null); const a = R.of(id).asks[0]!.id;
  assert.deepEqual([R.answerChange(id, "staff", "Vic", a, true, T), R.answerChange(id, "manager", "vic", a, true, T), R.answerChange(id, "owner", "Olga", a, true, T), v.roll[5]!.contact, R.notReached(id)], ["role", "two_people", null, "new@example.org", ["M8"]]);
  assert.deepEqual([R.askStep(id, "owner", "Olga", "main", "Ben", "He moved away", T), R.answerStep(id, "owner", "Olga", true, T), R.answerStep(id, "manager", "Paul", true, T), v.gone], [null, "two_people", null, { main: ["Ben"] }]);
  assert.equal(E.close(id, "owner", S.closes), null); E.openPart(id, 1); E.openPart(id, 2); assert.equal(E.count(id), null); assert.deepEqual([v.result!.winners, v.result!.stepped_back], [["Ama"], { Ben: 3 }]);
  assert.equal(R.show(id, "owner", "Olga", true, "", T), "confirm_first"); assert.equal(R.putAway(id, "owner", "Olga", true, T), "away_open"); E.certify(id, "manager", "Paul"); assert.equal(R.show(id, "owner", "Olga", true, "", T), null); assert.equal(R.of(id).msgs[2]!.people, 7);
  assert.deepEqual([R.show(id, "owner", "Olga", false, "", T), R.show(id, "owner", "Olga", false, "Two people were on it twice", T), R.of(id).why], ["reason", null, "Two people were on it twice"]); assert.equal(R.wrong(id), 0); R.of(id).lines[2]!.words = "x"; assert.equal(R.wrong(id), 3);
});
