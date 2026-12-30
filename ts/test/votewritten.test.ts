/** Written names and comments: the TypeScript port must give the same answers as core/vote_written.py and core/vote_crypto.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { challengeDevice, checkBallot, publicBallot, textNumber, trackingCode, type Contest, type LockedContest } from "../src/votecrypto.js";
import { vbComment, vbContest } from "../src/voteballot.js";
import { vvLockedWith, vvPartPrints, vvReadTest, vvReadWords } from "../src/votevoter.js";
import * as W from "../src/votewritten.js";

const X = JSON.parse(readFileSync(new URL("../../../contract/vectors/vote-written.v1.json", import.meta.url), "utf8"));
const hex = (b: Uint8Array): string => [...b].map((x) => x.toString(16).padStart(2, "0")).join(""), raw = (h: string): Uint8Array => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const big = (v: unknown): unknown => (Array.isArray(v) ? v.map(big) : typeof v === "string" ? BigInt(`0x${v}`) : v);
const same = (a: unknown, b: unknown, what: unknown): void => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, JSON.stringify(what));

test("names and comments are tidied, refused and read alike", () => {
  for (const [t, tidy, key] of X.tidy) { assert.equal(W.wnTidy(t), tidy, t); assert.equal(W.wnKey(t), key, t); }
  for (const [t, tidy, why, blocks] of X.comments) { assert.equal(W.wnCommentTidy(t), tidy); assert.equal(W.wnCommentProblem(t), why); same(W.wnCommentBlocks(t).map(hex), blocks, t); }
  for (const [q, why, n] of X.allowed) { assert.equal(W.wnAllowedProblem(q), why, JSON.stringify(q)); assert.equal(W.wnAllowed(q), n); }
  for (const [a, why] of X.name_problem) assert.equal(W.wnNameProblem(...(a as [string, string[], string[]])), why, JSON.stringify(a));
  for (const [t, name] of X.read) assert.equal(W.wnReadName(textNumber(new TextEncoder().encode(t))), name, t);
  for (const [x, name, said] of X.odd) { const n = BigInt(`0x${x}`), none = textNumber(new Uint8Array(0)); assert.equal(W.wnReadName(n), name, x); assert.equal(W.wnReadComment([n, none, none]), said, x); }
});

test("written names are counted, joined and shown alike", () => {
  const q = { candidates: ["Ama Mensah", "Bola Oke"] };
  for (const [a, want] of X.with_names) same(W.wnWithNames(q, a[0], a[1], a[2], a[3]), want, a);
  for (const [a, why] of X.join_problem) assert.equal(W.wnJoinProblem(...(a as Parameters<typeof W.wnJoinProblem>)), why, JSON.stringify(a));
  for (const [r, want] of X.for_everybody) same(W.wnForEverybody(r), want, r);
});

test("a ballot with a name and a comment locks to the same numbers, and a second device reads its words", () => {
  const L = X.lock, h = BigInt(`0x${L.h}`), contests = [vbContest({ method: "plurality", candidates: ["Ama Mensah", "Bola Oke"], blank: true, written: 1 }), vbComment()] as Contest[]; same(contests, L.contests, "contests");
  const words = Object.fromEntries(Object.entries(L.words as Record<string, string[]>).map(([k, v]) => [k, v.map(raw)])), b = vvLockedWith(L.seed, h, L.vote_id, contests, L.values, words), pub = publicBallot(b);
  const want = (L.ballot as Record<string, unknown>[]).map((c) => ({ ...(big([c["cts"], c["proofs"], c["total_proof"], c["text"], c["text_proofs"]]) as unknown[]).reduce<Record<string, unknown>>((o, v, i) => ({ ...o, [["cts", "proofs", "total_proof", "text", "text_proofs"][i]!]: v }), {}), contest: c["contest"] })) as unknown as LockedContest[];
  assert.deepEqual(pub.map((c) => c.text), want.map((c) => c.text)); assert.deepEqual(pub.map((c) => c.text_proofs), want.map((c) => c.text_proofs)); assert.equal(trackingCode("start", L.vote_id, b), L.code); assert.deepEqual(vvPartPrints(b), L.parts);
  assert.ok(checkBallot(h, L.vote_id, contests, pub)); assert.ok(challengeDevice(h, b, L.values, words)); assert.ok(!challengeDevice(h, b, L.values));
  same(vvReadTest(L.seed, h, contests, pub), L.values, "values"); const got = vvReadWords(L.seed, h, contests, pub)!; assert.equal(W.wnReadName(textNumber(got["main"]![0]!)), "Zoë A"); assert.equal(W.wnReadComment(got["comment"]!.map(textNumber)), "Thank you.\nMore light, please.");
  const swapped = publicBallot(b); swapped[1]!.text!.reverse(); assert.ok(!checkBallot(h, L.vote_id, contests, swapped)); const moved = publicBallot(b); moved[0]!.text = [pub[1]!.text![0]!]; moved[0]!.text_proofs = [pub[1]!.text_proofs![0]!]; assert.ok(!checkBallot(h, L.vote_id, contests, moved));      // another voter's words never fit on this ballot
});

test("the organiser: a written name wins once two people joined its spellings, and comments wait for five voters", async () => {
  const { LiveElections } = await import("../src/voteorg.js"), { seededRng } = await import("../src/votecrypto.js"), T = 1_800_000_000, DAY = 86400, E = new LiveElections(seededRng("words"));
  const S = { title: "Chair", method: "plurality", choices: ["Ama", "Ben"], seats: 1, blank: true, again: false, pressure: false, majority: "simple", quorum_bp: null, opens: T, closes: T + DAY, phones: false, written: 1, comment: true };
  assert.deepEqual(E.create("owner", "Olga", { ...S, method: "yes_no" }), { why: "written" }); const r = E.create("owner", "Olga", S), id = "id" in r ? r.id : "", v = E.votes.get(id)!;
  E.addVoters(id, "owner", Array.from({ length: 6 }, (_, i) => ({ ref: `M${i + 1}`, name: `P${i + 1}`, contact: "a@example.org", group: "", weight: 1 }))); E.setTrustees(id, "owner", ["Rita", "Sam", "Tom"]); E.lockRoll(id, "owner"); [1, 2, 3].forEach((i) => E.makePart(id, i)); const seen = E.test(id, "owner"); assert.ok("right" in seen && seen.right); assert.equal(E.open(id, "owner", T), null);
  assert.equal(E.contests(v, "M1").length, 2); [[1, 0], [1, 0], [0, 0, 1], [0, 0, 1], [0, 0, 1]].forEach((x, i) => E.sampleVote(id, `M${i + 1}`, x, T + 60, [i === 4 ? ["Nya"] : i > 1 ? ["Nia"] : []], i === 0 ? "Hello" : "")); assert.deepEqual(E.comments(id, "owner"), { state: "waiting", list: [] });
  assert.equal(E.close(id, "owner", T + DAY), null); [1, 2].forEach((i) => E.openPart(id, i)); assert.equal(E.count(id), null); assert.deepEqual([v.result!.totals, v.result!.blank], [{ Ama: 2, Ben: 0, Nia: 2, Nya: 1 }, 0]); assert.deepEqual(E.written(v)[0]!.names, [["Nia", 2], ["Nya", 1]]);
  assert.deepEqual([E.askJoin(id, "staff", "Vic", "main", "Nya", "Nia", ""), E.askJoin(id, "owner", "Olga", "main", "Zed", "Nia", ""), E.askJoin(id, "owner", "Olga", "main", "Nya", "", ""), E.askJoin(id, "owner", "Olga", "main", "Nya", "Nia", ""), E.askJoin(id, "owner", "Olga", "main", "Nia", "Ama", "")], ["role", "join_unknown", "reason", null, "asked"]);
  assert.deepEqual([E.answerJoin(id, "owner", "Olga", true), E.answerJoin(id, "manager", "Paul", true)], ["two_people", null]); assert.deepEqual([v.result!.winners, v.result!.totals], [["Nia"], { Ama: 2, Ben: 0, Nia: 3 }]); assert.deepEqual(E.comments(id, "owner"), { state: "ready", list: ["Hello"] }); assert.equal(E.comments(id, "staff").state, "off");
});
