import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveRewards } from "../src/rewardslive.js";
import { LiveRewardStand, rsClean, rsCodeOpen, rsJoinCard, rsLocked } from "../src/rewardstand.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/rewards.v1.json", import.meta.url), "utf8")), S = V.stand;
test("the stand agrees with the Python rules", () => {
  for (const c of S.clean) assert.equal(rsClean(c.in), c.out); for (const c of S.open) assert.equal(rsCodeOpen(c.in[0], c.in[1], c.in[2]), c.out); for (const c of S.locked) assert.equal(rsLocked(c.in[0], c.in[1]), c.out);
  for (const c of S.join) assert.deepEqual(rsJoinCard(c.to, c.card, V.programme, "2027-03-01"), c.out);
});
test("a visit by phone, a reward, a card, and what waits without internet", () => {
  const R = new LiveRewards(); R.setProgramme("owner", { points: { every: 100, give: 1 }, rewards: [{ id: "cake", name: "Cake", cost: 50 }] }); let now = 1000, on = true, k = 0;
  const s = new LiveRewardStand(R, () => now, () => "2027-03-01", (n) => (k += 1, "ABCDEFGHJKMNPQRSTVWXYZ23".slice(k % 9).padEnd(n, "Q").slice(0, n)), () => on);
  assert.equal(s.sayYes("ama", "Ama", s.code(), false).why, "yes"); assert.equal(s.sayYes("ama", "Ama", "WRONG", true).why, "code"); assert.ok(s.sayYes("ama", "Ama", s.code(), true).ok); R.sale("s1", "ama", 6000, "2027-03-01");
  on = false; assert.equal(s.take("cake").why, "offline"); on = true; assert.ok(s.take("cake").ok); assert.equal(R.balance("ama", "2027-03-01"), 10); assert.equal(s.take("cake").why, "few"); now += 120; assert.equal(s.visit, null); assert.equal(s.left, 0);
  on = false; const c = s.newCard(); assert.match(c.code!, /^\w{4}-\w{4}-\w{4}$/); assert.equal(s.visit!.card, true); s.end(); R.sale("c1", `card:${c.code!.replace(/-/g, "")}`, 3000, "2027-03-01"); assert.ok(s.readCard(c.code!.toLowerCase()).ok);
  assert.ok(s.keepCard("ama", "Ama", c.code!, true).ok); assert.equal(R.balance("ama", "2027-03-01"), 40); assert.equal(s.readCard(c.code!).why, "card");
  for (let i = 0; i < 4; i++) s.readCard("AAAABBBBCCCC"); assert.equal(s.readCard("AAAABBBBCCCC").why, "locked");
});
