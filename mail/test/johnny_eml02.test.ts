/** EML-02, The whole ladder, at its full size. Every figure is worked out by hand here, before the engine runs.
 *  10,000 bills go to billing@ of Beta and 10,000 to billing@ of Alpha, each from another sender: 20,000 emails, 20,000 senders.
 *  The first level keeps 10,000 + 10,000 = 20,000. All climb to billing@, then finance@, then owner@ of the group: 20,000 at each.
 *  Copies: 20,000 + 3 x 20,000 = 80,000. Automatic answers: one for each sender = 20,000, although all five mailboxes have one on.
 *  Fifty more rules run in circles: 25 pairs of mailboxes that forward to each other, and each pair gets one email = 25 x 2 = 50 copies. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { house, mail, PASS, T0, who } from "./help.js";
import { setUp } from "./sample.js";

test("EML-02: 20,000 bills up the ladder, fifty rules in circles, 80,000 copies, 20,000 answers, nothing twice", async () => {
  const BILLS = 10_000, { h, sent } = house(); setUp(h.registryHere, h.companyHere("group")); const c = h.companyHere("group");
  const ladder = ["group-billing", "group-finance", "group-owner"], first = ["beta-billing", "alpha-billing"]; for (const b of [...first, ...ladder]) h.mailboxHere("group", b).setAutoReply({ on: true, text: "We have your bill." });
  for (let i = 0; i < 50; i++) c.addMailbox(`ring-${i}`, `ring${i}@group.example`, `Ring ${i}`); for (let i = 0; i < 50; i++) c.addStep(`ring-${i}`, `ring${i ^ 1}@group.example`);
  for (let i = 0; i < BILLS; i++) for (const d of ["beta.example", "alpha.example"]) {
    const from = `no.${i}@${d === "beta.example" ? "b" : "a"}-cloud.example`, r = await h.post.receive({ from, to: [`billing@${d}`], raw: mail({ from: who(from), to: [who(`billing@${d}`)], subject: `Invoice ${i}`, files: [{ name: `invoice-${i}.pdf`, type: "application/pdf", bytes: new Uint8Array(300) }] }), proof: PASS, at: T0 + i * 4000 });
    assert.ok(r.ok && r.copies === 1); if (i % 100 === 99) await h.run(T0 + i * 4000);
  }
  for (let i = 0; i < 50; i += 2) assert.ok((await h.post.receive({ from: "z@z.example", to: [`ring${i}@group.example`], raw: mail({ from: who("z@z.example"), to: [who(`ring${i}@group.example`)] }), proof: PASS, at: T0 })).ok); await h.run(T0 + BILLS * 4000);
  const n = (b: string): number => h.mailboxHere("group", b).counts().emails; assert.deepEqual(first.map(n), [10_000, 10_000]); assert.deepEqual(ladder.map(n), [20_000, 20_000, 20_000]); assert.equal([...first, ...ladder].reduce((x, b) => x + n(b), 0), 80_000);
  assert.equal(sent.length, 20_000); assert.equal(new Set(sent.map((s) => s.to[0])).size, 20_000, "each sender once"); assert.equal(Array.from({ length: 50 }, (_, i) => n(`ring-${i}`)).reduce((a, b) => a + b, 0), 50);
  for (const b of [...first, ...ladder, "ring-0", "ring-49"]) { const m = h.mailboxHere("group", b); assert.equal(m.stuck().length, 0); assert.deepEqual(m.jobs(T0 + 1e12).filter((j) => j.kind !== "day"), [], "only the daily tidying stays planned"); } const top = h.mailboxHere("group", "group-owner").list("inbox", { limit: 200 }).rows; assert.equal(top.length, 200);
  for (const r of top.slice(0, 50)) { const p = h.mailboxHere("group", "group-owner").thread(r.thread)[0]!.info.path; assert.equal(new Set(p).size, p.length); assert.equal(p.length, 4); }
});
