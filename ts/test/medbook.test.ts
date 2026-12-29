/** Is this member covered today (ts/src/medbook.ts), with the same cases as the cloud (contract/vectors/health-door.v1.json). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MedCoverAsk, MedCoverBook, MedSandBook } from "../src/medbook.js";
import { LiveCoverDesk } from "../src/medcover.js";
import type { MedCoverMemberRow, MedCoverPlanRow } from "../src/meddoor.js";
import { LiveCover, medCoverYear } from "../src/medlink.js";
import type { MedAnswer } from "../src/medlink.js";

const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/health-door.v1.json", import.meta.url), "utf8")) as { cover: { plan: MedCoverPlanRow; years: [number, number, number][]; cases: { member: MedCoverMemberRow; code: string; day: number; used: number; answer: MedAnswer }[] } }).cover;
const TEAM = [{ id: "alex", insurer: "ins", role: "senior" }, { id: "mia", insurer: "ins", role: "members" }] as const;
const desk = (t: { day: number } = { day: 100 }): LiveCoverDesk => new LiveCoverDesk(TEAM, () => t.day);

test("the desk and the cloud give the same answer, and the same cover year", async () => {
  for (const [a, b, y] of V.years) assert.equal(medCoverYear(a, b), y, `${a} ${b}`);
  for (const c of V.cases) {
    const L = new LiveCover({ ins: ["alex"] }, () => c.day), b = new MedCoverBook(Object.assign(desk({ day: c.day }), { L }), "ins", { coverPut: async () => ({ kept: {}, changed: [] }), coverList: async (_b, after) => (after ? { rows: [], at: 2 } : { rows: [{ kind: "plan", n: 1, x: V.plan }, { kind: "member", n: 2, x: c.member }], at: 2 }) }, () => true);
    await b.round("alex"); { if (c.used) L.adopt({ id: "K", insurer: "ins", member: c.member.member, place: "p", code: "C1", day: 20_001, cents: c.used, state: "approved", pays: c.used, by: "alex", why: null, missing: [], times: 1 }, []); assert.deepEqual(L.check("ins", c.member.member, c.code), c.answer, `${c.code} ${c.day}`); }
  }
});
test("the yearly limit begins again on the member's own day", () => {
  const t = { day: 19_782 + 300 }, D = desk(t); D.plan("alex", { insurer: "ins", id: "std", pays_bp: { C1: 10_000 }, needs_yes: [], limit_cents: 10_000 }); D.L.issue("mia", { insurer: "ins", member: "M", plan: "std", from: 19_782, paid_to: 30_000, grace: 0 });
  D.L.send({ id: "K1", insurer: "ins", member: "M", place: "p", code: "C1", day: t.day, cents: 8_000 }); assert.ok(D.decide("alex", "K1", "approved").ok); assert.equal(D.L.check("ins", "M", "C1").left_cents, 2_000);          // 10 000 - 8 000
  t.day = 20_148; assert.equal(D.L.check("ins", "M", "C1").left_cents, 10_000, "a new year"); D.L.send({ id: "K2", insurer: "ins", member: "M", place: "p", code: "C1", day: 20_147, cents: 5_000 });
  assert.deepEqual(D.flags(D.L.claims.get("K2")!), ["over_the_limit"], "the last day of the old year still counts there"); assert.equal(D.decide("alex", "K2", "approved").ok, false);
});
test("two computers of one insurer: each change once, and nobody overwrites the other", async () => {
  const net = { on: true }, A = desk(), sand = new MedSandBook(() => net.on, A), B = desk(), a = new MedCoverBook(A, "ins", sand, () => net.on), b = new MedCoverBook(B, "ins", sand, () => net.on);
  A.plan("alex", { insurer: "ins", id: "std", pays_bp: { C1: 8_000 }, needs_yes: [] }); A.L.issue("mia", { insurer: "ins", member: "M1", plan: "std", from: 0, paid_to: 200, grace: 5 }); assert.equal(a.mark("alex"), 2);
  net.on = false; assert.equal(await a.round("alex"), false); assert.equal(a.waiting().length, 2); net.on = true; await a.round("alex"); assert.equal(a.waiting().length, 0); assert.equal(await b.round("mia"), true); assert.equal(B.L.state("ins", "M1"), "covered"); assert.equal(await b.round("mia"), false, "nothing new");
  A.L.end("mia", "ins", "M1", 90); a.mark("mia"); await a.round("mia"); B.L.renew("mia", "ins", "M1", 400); b.mark("mia"); await b.round("mia");
  assert.deepEqual(b.lost, ["member/M1"]); assert.deepEqual([B.L.members.get("ins/M1")!.ended, B.L.members.get("ins/M1")!.paid_to], [90, 200], "the cloud's version is shown"); B.L.renew("mia", "ins", "M1", 400); b.mark("mia"); await b.round("mia"); await a.round("mia"); assert.equal(A.L.members.get("ins/M1")!.paid_to, 400);
  const again = new MedCoverBook(B, "ins", sand, () => net.on, b.keep()); assert.equal(again.mark("mia"), 0, "a restart knows what the cloud has");
});
test("a place keeps the last answer with its day, asks again after five minutes, and says when it may not", async () => {
  const net = { on: true, t: 1_000, no: "" }, D = desk(); D.plan("alex", { insurer: "ins", id: "std", pays_bp: { C1: 8_000 }, needs_yes: [], limit_cents: 3_000 }); D.L.issue("mia", { insurer: "ins", member: "M1", plan: "std", from: 0, paid_to: 200, grace: 5 }); const sand = new MedSandBook(() => net.on, D); let n = 0;
  const Q = new MedCoverAsk({ async coverCheck(...x) { n++; if (net.no) throw new Error(net.no); return sand.coverCheck(...x); } }, () => net.on, () => net.t); assert.equal(Q.check("ins", "M1", "C1").answer, null); assert.equal(await Q.ask("rex", "ins", "M1", "C1"), true); assert.equal(await Q.ask("rex", "ins", "M1", "C1"), false); assert.equal(n, 1);
  assert.deepEqual(Q.price("ins", "M1", "C1", 5_000), { insurer: 3_000, person: 2_000 }, "80% is 4 000, but only 3 000 are left"); net.on = false; assert.deepEqual([Q.check("ins", "M1", "C1").fresh, Q.check("ins", "M1", "C1").answer!.day], [false, 100]);
  net.on = true; net.t += 300; net.no = "wait"; assert.equal(await Q.ask("rex", "ins", "M1", "C1"), true); assert.equal(Q.check("ins", "M1", "C1").why, "wait"); assert.equal(Q.check("ins", "M1", "C1").answer!.state, "covered", "the last answer stays");
});
