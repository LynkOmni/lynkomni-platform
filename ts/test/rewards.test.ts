import { rwOff } from "../src/rewardoff.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveRewards, rwAddMonths, rwBirthdayOk, rwIsBirthday, rwProblem, rwUsable } from "../src/rewardslive.js";

const V = JSON.parse(readFileSync(`${new URL("../../..", import.meta.url).pathname}/contract/vectors/rewards.v1.json`, "utf8"));
test("LynkRewards: programmes, months and birthdays agree with the Python reference", () => {
  for (const c of V.problem) assert.equal(rwProblem(c.in), c.out, JSON.stringify(c.in));
  for (const c of V.months) assert.equal(rwAddMonths(c.in[0], c.in[1]), c.out);
  for (const c of V.birthday_ok) assert.equal(rwBirthdayOk(c.in), c.out, c.in);
  for (const c of V.is_birthday) assert.equal(rwIsBirthday(c.in[0], c.in[1]), c.out, String(c.in));
});
test("LynkRewards: eight stories of three members end the same on the device and in the cloud, step by step", () => {
  for (const [k, s] of V.stories.entries()) {
    const R = new LiveRewards(), pays: string[] = []; assert.ok(R.setProgramme("owner", V.programme).ok); const ids = Object.fromEntries(s.who.map((p: string) => [p, R.join(p, p, true, "2027-01-10").id!]));
    for (const [i, x] of s.steps.entries()) {
      const a = x.in, at = `story ${k + 1}, step ${i + 1}: ${x.do} ${JSON.stringify(a)}`; let ok = true, got: unknown = null;
      switch (x.do) {
        case "sale": { const g = R.sale(a[0], a[1], a[2], x.day, a[3])!; got = [g.points, g.vouchers.length, g.store_credit]; break; } case "refund": got = R.refund(a[0], a[1], x.day); break;
        case "redeem": ok = R.redeem(a[0], a[1], x.day).ok; break; case "use": got = R.use([...R.vouchers.keys()][a[0]] ?? "none", a[1], x.day); break; case "give": ok = R.give(a[0], ids[a[1]], a[2], x.day).ok; break;
        case "family": ok = R.startFamily(a[0]).ok; break; case "ask": ok = R.askFamily(a[0], ids[a[1]]).ok; break; case "yes": ok = R.joinFamily(a[0], true).ok; break; case "leave": ok = R.leaveFamily(a[0]); break;
        case "birthday": ok = R.setBirthday(a[0], a[1], a[2], x.day).ok; break; case "birthdays": got = R.birthdays(x.day).length; break; case "club": { const r = R.askClub(a[0], a[1]); ok = r.ok; if (r.id) pays.push(r.id); break; } default: got = R.answer(pays[a[0]]!, a[1], x.day);
      }
      assert.equal(ok, x.ok, at); assert.deepEqual(got, x.got, at);
      assert.deepEqual(s.who.map((p: string) => { const m = R.of(p)!; return [R.balance(p, x.day), m.debt, m.level, m.stamps["coffee"] ?? 0, !!m.family, R.inClub(p, x.day)]; }), x.stand, at);
      assert.equal(R.vouchers.size, x.vouchers, at); assert.equal(R.checks.length, x.checks, at);
    }
  }
});
test("LynkRewards: joining needs the person's own yes, a full plan says so, and leaving takes everything away", () => {
  const R = new LiveRewards(1); assert.equal(R.setProgramme("cashier", V.programme).why, "role"); R.setProgramme("owner", V.programme); assert.equal(R.join("ann", "Ann", false, "2027-01-10").why, "yes"); assert.ok(R.join("ann", "Ann", true, "2027-01-10").ok); assert.equal(R.join("ben", "Ben", true, "2027-01-10").why, "full");
  R.sale("s1", "ann", 20000, "2027-01-10"); assert.ok(R.redeem("ann", "mug", "2027-01-10").ok); assert.ok(R.leave("ann")); assert.equal(R.members.size + R.vouchers.size + R.sales.size, 0); assert.equal(R.sale("s2", "ann", 500, "2027-01-10"), null);
});
test("LynkRewards: what earns, presents, money off and pauses end the same on the device and in the cloud, step by step", () => {
  for (const [k, s] of V.earn_stories.entries()) {
    const R = new LiveRewards(); assert.ok(R.setProgramme("owner", V.plus).ok); for (const p of s.who) R.join(p, p, true, "2027-01-10");
    for (const [i, x] of s.steps.entries()) {
      const a = x.in, at = `story ${k + 1}, step ${i + 1}: ${x.do} ${JSON.stringify(a)}`, v = (): string => [...R.vouchers.keys()][a[0]]!; let ok = true, got: unknown = null;
      switch (x.do) {
        case "sale": { const g = R.sale(a[0], a[1], a[2], x.day, null, { items: a[3], parts: a[4] })!; got = [g.points, g.vouchers.length, g.store_credit]; break; } case "refund": got = R.refund(a[0], a[1], x.day); break; case "redeem": ok = R.redeem(a[0], a[1], x.day).ok; break;
        case "off": got = rwOff(R.vouchers.get(v())!, a[1]); break; case "use": got = R.use(v(), "till", x.day, a[1]); break; default: R.pause("owner", a[0], x.day);
      }
      assert.equal(ok, x.ok, at); assert.deepEqual(got, x.got, at);
      assert.deepEqual(s.who.map((p: string) => { const m = R.of(p)!; return [R.balance(p, x.day), m.debt, m.level, R.mine(p, x.day).length, rwUsable(m.lots, x.day).reduce((e: string | null, l) => (e === null || (l.until ?? "9") < e ? l.until : e), null)]; }), x.stand, at);
    }
  }
});
