import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BA, BA_SAMPLE, baAnswer, baAsk, baCopied, baNumber, baRight, baSampleProof, baTidy } from "../src/badges.js";
import { BadgeAsk } from "../src/badgeask.js";
import { BgDesk } from "../src/badgesview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/checks.v1.json", import.meta.url), "utf8")).badges, T0 = 1_800_000_000;
test("badges: the device and the server agree", () => {
  for (const [n, x] of V.numbers) assert.equal(baNumber(n), x);
  for (const c of V.typed) { assert.equal(baTidy(c.text), c.tidy, c.text); assert.equal(baRight(baTidy(c.text)), c.right, c.text); }
  for (const c of V.answers) assert.equal(baAnswer(c.works, c.proof), c.expect); for (const [n, x] of V.copied) assert.equal(baCopied(n), x);
});
test("badges: the number alone is never a yes, and an answer never names anyone", () => {
  const r = BA_SAMPLE.rows, b = r[0]!, ask = (n: string, p: string | null = null, t = T0) => baAsk(r, "Shop", n, p, t); assert.deepEqual(ask(b.number), { native: "number_only", business: "Shop", kind: "agent" });
  const p = baSampleProof(b.number, T0).numbers; assert.equal(p.length, 6); assert.equal(ask(b.number, p).native, "here"); assert.equal(ask(b.number, p, T0 + 110).native, "here"); assert.equal(ask(b.number, p, T0 + 190).native, "wrong_proof");
  assert.deepEqual(ask(r[2]!.number), { native: "not_here", business: null, kind: null }); assert.equal(ask("12").native, "mistyped"); assert.equal(baAsk(r, "Shop", b.number, null, T0, BA.asks_per_day + 1).native, "too_many");
  assert.ok(!JSON.stringify([ask(b.number), ask(b.number, p)]).includes(b.name.split(" ")[0]!));
});
test("badges: the page for the business and the question", () => {
  let on = true, n = 100; const t = (k: string, v?: Record<string, string | number>): string => k + (v ? JSON.stringify(v) : ""), l = { t, icon: () => "", now: () => T0, online: () => on, tier: () => "pro" }, D = new BgDesk(l, (w) => (w === "o" ? "owner" : "staff"), () => n++);
  assert.ok(D.html().includes("kg_none")); D.input("name", "Ana K."); D.act("s", "give"); assert.ok(D.html().includes("kd_err_role")); D.act("o", "give"); assert.ok(D.html().includes("Ana K.") && D.html().includes("kg_f_now")); const first = D.rows[0]!.number;
  D.input("name", "Ana K."); D.input("kind", "agent"); D.act("o", "give"); assert.deepEqual(D.rows.map((r) => r.on), [false, true]); D.act("o", "give"); assert.ok(D.html().includes("kg_err_name"));
  const A = new BadgeAsk(l, "x:", () => D.rows, "Shop"); A.input("n", first); A.act("go"); assert.ok(A.html().includes("kg_n_not_here")); A.act("next"); A.input("n", "123"); A.act("go"); assert.ok(A.html().includes("kg_n_mistyped"));
  A.input("n", D.rows[1]!.number); A.act("go"); assert.ok(A.html().includes("kg_n_number_only") && A.html().includes("please_check")); A.input("p", "12"); A.act("go"); assert.ok(A.html().includes("kg_err_proof")); on = false; A.act("go"); assert.ok(A.html().includes("fd_go_online")); on = true;
  A.act("try"); assert.ok(A.html().includes("kg_n_here") && A.html().includes("passed")); assert.ok(!A.html().includes("Ana")); D.loadSample(); assert.ok(D.html().includes("kg_copied"));
});
