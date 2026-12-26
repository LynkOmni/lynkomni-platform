import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveConfirm, rnByArea, rnProblem, rnVouchProblem } from "../src/checkrounds.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/checks.v1.json", import.meta.url), "utf8")).rounds;
test("rounds: the device and the server agree", () => {
  for (const c of V.problems) assert.equal(rnProblem(c.round), c.expect, JSON.stringify(c.round));
  for (const c of V.areas) assert.deepEqual(rnByArea(c.state, c.areas), c.expect);
  for (const c of V.vouch) assert.equal(rnVouchProblem(c.row, c.voucher, c.used, c.limit, c.own, new Set(c.others)), c.expect);
});
test("rounds: a round on the device from start to end", () => {
  let now = 1_800_000_000, law = false; const role: Record<string, string> = { o: "owner", m: "manager", r: "reviewer", s: "staff" }, X = new LiveConfirm(() => now, (w) => role[w]!, () => law), plan = { people: 33, areas: [["North", 20], ["South", 13]] as const, ways: ["phone", "agent", "vouched"], open_days: 30, share_bp: 500 };
  assert.deepEqual(X.start("s", "P", plan, "region"), { ok: false, why: "role" }); assert.deepEqual(X.start("o", "P", plan, "region"), { ok: false, why: "law" }); law = true; assert.deepEqual(X.start("o", "P", plan, "country"), { ok: false, why: "store" }); assert.ok(X.start("o", "P", plan, "region").ok);
  const code = (n: number): string => X.round!.codes[n - 1]!; assert.ok(X.addAgent("o", "Post office", "agent", 1).ok); assert.ok(!X.addAgent("o", "Van", "home", 5).ok); assert.ok(X.addAgent("o", "Town hall", "agent", 9).ok); const [a, b] = X.agents.map((x) => x.id) as [string, string];
  assert.deepEqual(X.inPerson(a, 1, code(1), "passport"), { ok: true, word: "ok_confirmed" }); assert.deepEqual(X.inPerson(a, 2, code(2), "passport"), { ok: true, word: "ok_held" }); assert.deepEqual(X.inPerson(b, 1, code(1), "passport"), { ok: true, word: "ok_held" }); assert.deepEqual(X.inPerson(b, 34, "000000", "passport"), { ok: false, why: "code" });
  assert.deepEqual(X.held(), [{ n: 1, why: "two_places" }, { n: 2, why: "over_limit" }]); assert.deepEqual(X.decide("r", "Town hall", 1, true, "seen"), { ok: false, why: "not_your_own" }); assert.ok(X.decide("r", "Rita", 1, true, "seen").ok);
  for (const [n, p] of [["A", 5], ["B", 6], ["C", null]] as const) assert.ok(X.addVoucher("o", n, "village_head", p, 2).ok); const v = X.vouchers.map((x) => x.id); assert.deepEqual(X.trust("o", v[0]!), { ok: false, why: "two_people" }); for (const x of v) assert.ok(X.trust("m", x).ok);
  assert.deepEqual(X.vouch(v[0]!, 5, code(5), true), { ok: false, why: "yourself" }); assert.deepEqual(X.vouch(v[0]!, 6, code(6), true), { ok: true, word: "ok_one_more" }); assert.deepEqual(X.vouch(v[1]!, 5, code(5), true), { ok: false, why: "each_other" }); assert.deepEqual(X.vouch(v[2]!, 6, code(6), true), { ok: true, word: "ok_vouched" });
  assert.equal(X.counts().vouched, 1); assert.ok(X.stop("o", v[2]!).ok); assert.equal(X.held().at(-1)!.why, "voucher_stopped"); const g = X.give("o", "Audit", 30); assert.ok(g.ok && g.key!.length === 24); assert.ok(!X.give("o", "Audit", 91).ok); assert.ok(X.end("o", 0).ok);
  now += 30 * 86400; assert.deepEqual(X.inPerson(b, 9, code(9), "passport"), { ok: false, why: "closed" }); assert.ok(X.decide("r", "Rita", 9, false, "died").ok); assert.equal(X.counts().not_confirmed, 1);
});
