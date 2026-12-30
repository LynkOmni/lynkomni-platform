/** Voting in a room, on paper and in a meeting: the TypeScript port must give the same answers as core/vote_room.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { seededRng } from "../src/votecrypto.js";
import * as Z from "../src/voteroom.js";

const X = JSON.parse(readFileSync(new URL("../../../contract/vectors/vote-room.v1.json", import.meta.url), "utf8"));
type A<T extends (...a: never[]) => unknown> = Parameters<T>;
test("every rule of a room, paper and a meeting agrees with the reference", () => {
  for (const [t, c] of X.codes) assert.equal(Z.vzTidy(t), c); for (const [t, c] of X.show) assert.equal(Z.vzShow(t), c); assert.equal(Z.vzNewCode(seededRng(X.new.seed)), X.new.code);
  for (const [a, w] of X.room) assert.equal(Z.vzRoomProblem(...(a as A<typeof Z.vzRoomProblem>)), w, JSON.stringify(a)); for (const [a, w] of X.let_in) assert.equal(Z.vzLetInProblem(...(a as A<typeof Z.vzLetInProblem>)), w); for (const [a, w] of X.wait) assert.equal(Z.vzWait(...(a as A<typeof Z.vzWait>)), w, JSON.stringify(a));
  for (const [r, w] of X.paper) assert.equal(Z.vzPaperProblem(r, [r, ...(r.more ?? [])]), w, JSON.stringify(r)); for (const [a, w] of X.to_paper) assert.equal(Z.vzToPaperProblem(...(a as A<typeof Z.vzToPaperProblem>)), w); for (const [q, a, w] of X.ballots) assert.equal(Z.vzBallotProblem(q, a), w, JSON.stringify([q, a]));
  for (const [a, w] of X.pile) assert.equal(Z.vzPileProblem(...(a as A<typeof Z.vzPileProblem>)), w); for (const [a, b, w] of X.differs) assert.deepEqual(Z.vzPileDiffers(a, b), w); for (const [m, w] of X.meeting) assert.equal(Z.vzMeetingProblem(m), w); assert.deepEqual(Z.vzHome(X.home.votes, X.home.now), X.home.rows);
});
