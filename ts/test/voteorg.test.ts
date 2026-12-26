import assert from "node:assert/strict";
import { test } from "node:test";
import { hmacSha256, lockBallot, publicBallot, seededRng } from "../src/votecrypto.js";
import { LiveElections, voPhoneSheet, voScrypt } from "../src/voteorg.js";
import type { VgSetup } from "../src/voteorg.js";

const NOW = 1_800_000_000, DAY = 86400;
const S = (x: Partial<VgSetup> = {}): VgSetup => ({ title: "Chair 2027", method: "plurality", choices: ["Ama", "Bola", "Chidi"], seats: 1, blank: true, again: false, pressure: false, majority: "simple", quorum_bp: 5000, opens: NOW, closes: NOW + 2 * DAY, phones: true, ...x });
const roll = (n: number) => Array.from({ length: n }, (_, i) => ({ ref: `M${i + 1}`, name: `Member ${i + 1}`, contact: `m${i + 1}@example.org`, group: i < 6 ? "North" : "South", weight: 1 }));

test("a whole vote on the organiser's device: set up, tested, opened, counted by two of three, certified by someone else", () => {
  const E = new LiveElections(seededRng("org")), r = E.create("owner", "Olga", S()), id = "id" in r ? r.id : "", v = E.votes.get(id)!; assert.deepEqual(E.create("cashier", "Eve", S()), { why: "role" });
  // 12 voters, one line twice, one with no name: 12 join, 2 are told
  assert.deepEqual(E.addVoters(id, "owner", [...roll(12), { ref: " m1", name: "Again", contact: "", group: "", weight: 1 }, { ref: "M13", name: " ", contact: "", group: "", weight: 1 }]), [{ row: 12, why: "same_ref" }, { row: 13, why: "name" }]); assert.equal(v.roll.length, 12);
  assert.equal(E.makePart(id, 1), "few_trustees"); E.setTrustees(id, "owner", ["Rita", "Sam", "Tom"]); assert.equal(v.threshold, 2); assert.equal(E.lockRoll(id, "owner"), null); assert.equal(E.open(id, "owner", NOW), "key_first"); for (const i of [1, 2, 3]) assert.equal(E.makePart(id, i), null); assert.equal(E.setTrustees(id, "owner", ["X"]), "parts_made");
  assert.deepEqual(E.test(id, "owner"), { right: true, totals: [2, 1, 1] }); assert.deepEqual(E.look(id, NOW), []); assert.equal(E.open(id, "owner", NOW), null); assert.equal(E.open(id, "owner", NOW), "roll_first");
  // Ama 4, Bola 2, Chidi 1, blank 1 = 8 of 12 = 66.67%; North 6 of 6, South 2 of 6
  const con = E.contest(v), pick = [[1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [0, 1, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]], one = publicBallot(lockBallot(E.key(v), id, [con], [pick[0]!], seededRng("b"))); assert.equal(E.arrive(id, "M1", one), null); assert.equal(E.arrive(id, "M1", one), "not_on_roll"); assert.equal(E.arrive(id, "M2", publicBallot(lockBallot(E.key(v), "other", [con], [pick[0]!], seededRng("b")))), "part_wrong");
  pick.slice(1).forEach((x, i) => E.sampleVote(id, `M${i + 2}`, x)); assert.deepEqual(E.turnout(id), { voters: 12, voted: 8, bp: 6667, groups: [["North", 6, 6], ["South", 2, 6]], hidden: 0 }); assert.equal(E.remind(id, "owner"), 4);
  assert.equal(E.close(id, "owner", NOW + DAY), "still_open"); assert.equal(E.askLater(id, "owner", "Olga", NOW + 3 * DAY, "storm"), null); assert.equal(E.agreeLater(id, "owner", "olga"), "two_people"); assert.equal(E.agreeLater(id, "manager", "Paul"), null); assert.equal(E.close(id, "owner", NOW + 2 * DAY), "still_open"); assert.equal(E.close(id, "owner", NOW + 3 * DAY), null);
  assert.equal(E.openPart(id, 1), null); assert.equal(E.count(id), "more_trustees"); assert.equal(E.openPart(id, 3), null); assert.equal(E.count(id), null); assert.deepEqual([v.result!.totals, v.result!.winners, v.result!.blank, E.enough(v)], [{ Ama: 4, Bola: 2, Chidi: 1 }, ["Ama"], 1, true]);
  assert.equal(E.certify(id, "owner", "Olga "), "two_people"); assert.equal(E.certify(id, "manager", "Paul"), null); assert.equal(v.state, "certified");
});
test("a motion needs its share and its least turnout; a ranked vote is counted from the shuffled ballots", () => {
  const E = new LiveElections(seededRng("two")), go = (s: Partial<VgSetup>, votes: number[][]): string => { const r = E.create("owner", "Olga", S({ blank: false, phones: false, ...s })), id = "id" in r ? r.id : ""; E.addVoters(id, "owner", roll(10)); E.setTrustees(id, "owner", ["R", "S", "T"]); E.lockRoll(id, "owner"); [1, 2, 3].forEach((i) => E.makePart(id, i)); E.open(id, "owner", NOW); votes.forEach((x, i) => E.sampleVote(id, `M${i + 1}`, x)); E.close(id, "owner", NOW + 2 * DAY); E.openPart(id, 2); E.openPart(id, 3); assert.equal(E.count(id), null); return id; };
  const yes = [1, 0, 0], no = [0, 1, 0], ab = [0, 0, 1], M = { method: "yes_no", choices: ["yes", "no", "abstain"] };
  assert.equal(E.votes.get(go({ ...M, majority: "two_thirds" }, [yes, yes, yes, yes, no, no]))!.result!.passed, true);          // 4 of 6 is exactly two thirds
  assert.equal(E.votes.get(go({ ...M, majority: "two_thirds" }, [yes, yes, yes, no, no, ab]))!.result!.passed, false);         // 3 of 5
  assert.equal(E.votes.get(go({ ...M, majority: "absolute" }, [yes, yes, yes, yes, yes]))!.result!.passed, false);              // 5 of 10 members is not more than half
  assert.equal(E.votes.get(go({ ...M, majority: "absolute" }, [yes, yes, yes, yes, yes, yes]))!.result!.passed, true);
  assert.equal(E.votes.get(go({ ...M }, [yes, yes, yes, yes]))!.result!.passed, false);                                        // 4 of 10 took part, 5 needed
  // ranked: Ama 2 first, Bola 2, Chidi 1; Chidi goes, its vote to Bola: Bola 3 of 5
  assert.deepEqual(E.votes.get(go({ method: "irv" }, [[1, 2, 3], [1, 3, 2], [2, 1, 3], [3, 1, 2], [3, 2, 1]]))!.result!.winners, ["Bola"]);
});
test("voting sheets are made by one person and given by another, and a PIN leaves only as a slow hash", () => {
  const E = new LiveElections(seededRng("three")), r = E.create("owner", "Olga", S({ pressure: true })), id = "id" in r ? r.id : "", v = E.votes.get(id)!; E.addVoters(id, "owner", roll(6)); assert.equal(E.makeSheets(id, "owner", "Uma", 2), "key_first"); E.setTrustees(id, "owner", ["R", "S", "T"]); [1, 2, 3].forEach((i) => E.makePart(id, i)); E.lockRoll(id, "owner");
  assert.equal(E.makeSheets(id, "owner", "Uma", 21), "sheets_many"); const p = E.makeSheets(id, "owner", "Uma", 2) as { number: string; pins: string[]; paper: unknown[] }[]; assert.deepEqual([p.length, p[0]!.paper.length, p[0]!.pins.length, p[0]!.number.length], [2, 4, 2, 10]);
  assert.equal(E.giveSheet(id, "uma", p[0]!.number, "M1"), "same_giver"); assert.equal(E.giveSheet(id, "Vic", p[0]!.number, "M9"), "not_on_roll"); assert.equal(E.giveSheet(id, "Vic", p[0]!.number, "M1"), null); assert.equal(E.giveSheet(id, "Vic", p[0]!.number, "M2"), "sheet_given"); assert.equal(E.makeSheets(id, "owner", "Vic", 1), "same_giver");
  assert.equal(E.giveSheet(id, "Vic", p[1]!.number, "M1"), null); assert.equal(v.sheets.get(p[0]!.number)!.stopped, true); assert.equal(E.change(id, "owner", S({ choices: ["Ama", "Zoe"] })), "sheets_made");
  const s = voPhoneSheet(E.key(v), id, E.contest(v), "1234567890", seededRng("s"), true); assert.deepEqual(s.rows.map((x) => x.length), [4, 4]);
  // RFC 7914, second and third checks
  assert.equal(voScrypt("pleaseletmein", new TextEncoder().encode("SodiumChloride"), hmacSha256), "7023bdcb3afd7348461c06cd81fd38ebfda8fbba904f8e3ea9b543f6545da1f2d5432955613f0fcf62d49705242a9af9e61e85dc0d651e40dfcf017b45575887");
});
