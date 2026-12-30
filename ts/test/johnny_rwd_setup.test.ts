/** Johnny's tasks for setting up LynkRewards in full (every option on screen, piece 1). LynkRewards alone; each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { rwOff } from "../src/rewardoff.js";
import { LiveRewards } from "../src/rewardslive.js";
import type { RwProgramme } from "../src/rewardslive.js";
import { MyRewards, rwSample } from "../src/myrewards.js";
import { RewardsView } from "../src/rewardsview.js";
import type { RvCtx } from "../src/rewardsview.js";

const D = "2027-01-11", P: RwProgramme = { points: { every: 100, give: 1, months: 6 } };
const make = (p: RwProgramme): LiveRewards => { const R = new LiveRewards(); assert.deepEqual(R.setProgramme("owner", p), { ok: true }); R.join("ann", "Ann", true, D); return R; };
const view = (): { V: RewardsView; press: (a: string) => void; type: (k: string, v: string) => void; page: (p?: string) => string } => {
  const V = new RewardsView({ t: (w, v) => `${w}${v ? JSON.stringify(v) : ""}`, icon: () => "", today: D, lang: () => "en", money: (n, cur) => `${cur} ${(n / 100).toFixed(2)}`, currency: () => "USD" } as RvCtx);
  return { V, press: (a) => { assert.ok(V.act(`of:rw:${a}`)); }, type: (k, v) => { assert.ok(V.input(`of:rw:f:${k}`, v)); }, page: (p = "rw_programme") => V.draw(p).replaceAll("&quot;", '"') };
};

test("RWD-21: a tobacconist's basket: stamps and tickets give nothing, tea gives points by the piece, a visit counts once a day", () => {
  const R = make({ ...P, visit: 5, own: { tea: 3 }, none: ["stamps"], least: 200 });
  assert.equal(R.sale("a", "ann", 2550, D, null, { items: { tea: 2 }, parts: { stamps: 1200 } })!.points, 24, "25.50 less 12.00 is 13.50: 13, and 2 teas at 3 are 6, and the visit 5"); assert.equal(R.sale("b", "ann", 500, D)!.points, 5, "the visit was counted this morning");
  assert.equal(R.sale("c", "ann", 199, D)!.points, 0, "under the smallest sale, nothing at all"); assert.equal(R.sale("d", "ann", 900, D, null, { parts: { stamps: 5000 } })!.points, 0, "never below nothing"); assert.equal(R.sale("e", "ann", 200, "2027-01-12")!.points, 7, "2 and the visit of a new day");
  assert.equal(R.setProgramme("owner", { ...P, own: { tea: 3 }, none: ["tea"] }).why, "goods"); assert.equal(R.setProgramme("owner", { visit: 5 }).why, "points_first");
});
test("RWD-22: joining only for the present brings nothing, and every purchase keeps all points alive", () => {
  const R = make({ points: { every: 100, give: 1, months: 6, stay: true }, hello: { points: 40 } }); assert.equal(R.balance("ann", D), 0, "nothing for joining"); assert.equal(R.sale("a", "ann", 1000, D)!.points, 50, "10 and the present of 40"); assert.equal(R.sale("b", "ann", 1000, "2027-06-01")!.points, 10, "the present comes once");
  assert.equal(R.balance("ann", "2027-11-30"), 60, "the first 50 would have ended on 11 July; the June purchase keeps them until 1 December"); assert.equal(R.balance("ann", "2027-12-02"), 0);
});
test("RWD-23: a level's present, once in a year even when somebody falls and comes back", () => {
  const R = make({ ...P, levels: [{ name: "Silver", from: 100, bonus_bp: 0, gift: "Cake" }, { name: "Gold", from: 200, bonus_bp: 0, gift: "Tart" }] }); R.sale("a", "ann", 25000, D); assert.deepEqual(R.mine("ann", D).map((v) => v.what), ["Cake", "Tart"], "250 points passes both levels at once");
  R.refund("a", 25000, D); R.sale("b", "ann", 25000, "2027-02-01"); assert.equal([...R.vouchers.values()].length, 2, "no second present in the same year");
});
test("RWD-24: money off the bill, never more than the bill and never more than was said", () => {
  const R = make({ ...P, rewards: [{ id: "five", name: "Five off", cost: 10, kind: "amount", off: 500, basket: 1000 }, { id: "ten", name: "Ten percent", cost: 10, kind: "percent", bp: 1000, most: 300, from: "2027-02-01", days: 30 }] }); R.sale("a", "ann", 10000, D);
  assert.equal(R.redeem("ann", "ten", D).why, "not_today"); const five = R.vouchers.get(R.redeem("ann", "five", D).id!)!, ten = R.vouchers.get(R.redeem("ann", "ten", "2027-02-01").id!)!; assert.deepEqual([rwOff(five, 999), rwOff(five, 1000), rwOff(ten, 1999), rwOff(ten, 9900)], [{ why: "basket" }, { off: 500 }, { off: 199 }, { off: 300 }], "10 % of 19.99 is 1.99, of 99.00 it is 9.90 but at most 3.00");
  assert.equal(rwOff({ kind: "amount", off: 500 }, 320).off, 320); assert.equal(ten.until, "2027-03-03", "30 days"); assert.equal(R.use(five.id, "t1", D, 999), "basket"); assert.equal(R.use(five.id, "t1", D, 1500), "used"); assert.equal(R.use(five.id, "t2", D, 1500), "already_used");
  R.setProgramme("owner", { ...R.programme, rewards: [{ id: "ten", name: "Ten percent", cost: 10, kind: "percent", bp: 200, most: 100 }] }); assert.equal(rwOff(ten, 9900).off, 300, "a voucher keeps the terms of its own day");
});
test("RWD-25: a shop closes for a month of works, and nobody loses a point", () => {
  const R = make({ ...P, start: "2027-01-20", rewards: [{ id: "mug", name: "Mug", cost: 5 }] }); assert.equal(R.sale("a", "ann", 5000, D)!.points, 0, "not before the first day"); R.sale("b", "ann", 5000, "2027-01-20"); assert.equal(R.members.get("M0001")!.lots[0]!.until, "2027-07-20");
  assert.equal(R.pause("cashier", true, "2027-03-01").why, "role"); assert.ok(R.pause("manager", true, "2027-03-01").ok); assert.equal(R.sale("c", "ann", 5000, "2027-03-10")!.points, 0); assert.ok(R.redeem("ann", "mug", "2027-03-10").ok, "rewards can still be taken"); assert.equal(R.balance("ann", "2027-08-01"), 45, "in the pause nothing runs out");
  assert.equal(R.pause("manager", false, "2027-03-31").n, 30); assert.equal(R.members.get("M0001")!.lots[0]!.until, "2027-08-19", "20 July and 30 days"); assert.equal(R.mine("ann", "2027-03-31")[0]!.until, "2027-07-08", "10 March and 90 days is 8 June, and 30 more");
});
test("RWD-26: a whole programme set up on screen, with every wrong step said, and read by the member", () => {
  const { V, press, type, page } = view(); assert.match(page(), /rw_x_start/); type("s-start0", "shop"); press("s:starter"); assert.match(page(), /rw_x_done/); assert.equal(V.R.programme.rewards![0]!.off, 500, "five whole steps of the shop's money"); assert.doesNotMatch(page(), /rw_x_start/);
  type("s-visit", "5"); type("s-word", "Beans"); type("s-none", "Tobacco, Stamps"); type("s-hello", "points"); press("s:earn"); assert.match(page(), /rw_why_empty/, "how many points is missing"); type("s-hellov", "20"); press("s:earn"); assert.match(page(), /rw_saved/); assert.deepEqual([V.R.programme.visit, V.R.programme.word, V.R.programme.none, V.R.programme.hello], [5, "Beans", ["Tobacco", "Stamps"], { points: 20 }]);
  type("s-kind", "percent"); type("s-bp", "12.5"); type("s-most", ""); press("s:about"); assert.match(page(), /rw_why_off/); type("s-most", "20"); type("s-days", "20"); press("s:about"); assert.match(page(), /rw_why_voucher_days/); type("s-days", "60"); type("s-about", "On everything"); press("s:about"); const r = V.R.programme.rewards![0]!; assert.deepEqual([r.bp, r.most, r.days, r.about, r.basket], [1250, 2000, 60, "On everything", 2000]);
  type("s-terms", "One each"); press("s:terms"); type("every", "2"); press("save"); assert.match(page(), /rw_saved/); assert.deepEqual([V.R.programme.points!.every, V.R.programme.terms, V.R.programme.word, V.R.programme.rewards![0]!.bp], [200, "One each", "Beans", 1250], "saving the first part keeps all the others");
  V.R.join("zoe", "Zoe", true, D); type("who", "zoe"); assert.match(page("rw_till"), /rw_f_total: Tobacco/); type("total", "50"); type("part0", "60"); press("sale"); assert.match(page("rw_till"), /rw_why_number/, "more tobacco than the whole basket"); type("part0", "10"); press("sale"); assert.match(page("rw_till"), /rw_sold\{"n":45\}/, "50 less 10 is 40, 2 for each point is 20, the visit 5, the present 20");
  press("s:pause"); assert.match(page(), /rw_z_on/); const M = new MyRewards({ t: (w, v) => `${w}${v ? JSON.stringify(v) : ""}`, icon: () => "", today: () => D, lang: () => "en", prefix: "r:", online: () => true, money: (n: number) => `USD ${(n / 100).toFixed(2)}` } as ConstructorParameters<typeof MyRewards>[0], [{ id: "x", name: "Shop", R: V.R }], "zoe"), h = M.html().replaceAll("&quot;", '"');
  for (const w of [/Beans: 45/, /rw_z_on/, /rw_e_none: Tobacco and Stamps/, /rw_e_hello: Beans: 20/, /One each/, /On everything/, /rw_d_basket: USD 20.00/]) assert.match(h, w); assert.equal(rwSample(D, 100)[0]!.R.programme.rewards!.length, 4);
});
