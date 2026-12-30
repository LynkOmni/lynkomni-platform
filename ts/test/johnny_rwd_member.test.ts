/** Johnny's tasks for the member's side of LynkRewards (every option on screen, piece 2). LynkRewards alone; each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveRewards, rwBalance } from "../src/rewardslive.js";
import type { RwProgramme } from "../src/rewardslive.js";
import { LiveOffers } from "../src/rewardoffers.js";
import { MyRewards, rwJoinAt, rwLines } from "../src/myrewards.js";
import type { RwShop } from "../src/myrewards.js";
import { RewardsView } from "../src/rewardsview.js";
import type { RvCtx } from "../src/rewardsview.js";

const D = "2027-01-11", P: RwProgramme = { points: { every: 100, give: 1, months: 6 }, rewards: [{ id: "cake", name: "Cake", cost: 30 }] };
const shop = (): RwShop & { O: LiveOffers } => { const R = new LiveRewards(); R.setProgramme("owner", P); return { id: "cafe", name: "Café Lune", R, O: new LiveOffers(R) }; };
const phone = (shops: RwShop[], me: string, on: { net: boolean; sent: string[]; day: string }): MyRewards => new MyRewards({ t: (w, v) => `${w}${v ? JSON.stringify(v) : ""}`, icon: () => "", today: () => on.day, lang: () => "en", prefix: "r:", online: () => on.net, money: (n) => `USD ${(n / 100).toFixed(2)}`, share: (x) => { on.sent.push(x); }, letters: () => "ABCDEFGHJKMN", code: () => "FRND2345" }, shops, me);
const text = (M: MyRewards): string => M.html().replaceAll("&quot;", '"');

test("RWD-27: every point a member ever had is a line, and the lines add up to what is there now", () => {
  const s = shop(), { R, O } = s; R.join("ann", "Ann", true, D); R.join("bob", "Bob", true, D); O.sale("a", "ann", 5000, D); O.sale("b", "ann", 2550, "2027-02-01"); O.redeem("ann", "cake", "2027-02-02"); O.refund("b", 1000, "2027-02-03"); R.give("ann", R.of("bob")!.id, 5, "2027-02-04");
  const m = R.of("ann")!, day = "2027-02-05"; assert.equal(rwBalance(m.lots, day), 31, "50 + 25 is 75, less the cake of 30 is 45, less 9 (10.00 of 25.50 of 25 points) is 36, less 5 given is 31");
  assert.deepEqual(rwLines(m, day).map((l) => [l.day, l.n, l.what]), [["2027-02-04", -5, "gift"], ["2027-02-03", -9, "refund"], ["2027-02-02", -30, "reward"], ["2027-02-01", 25, "sale"], [D, 50, "sale"]]); assert.equal(rwLines(m, day).reduce((n, l) => n + l.n, 0), 31);
  const late = "2028-01-01"; assert.equal(rwBalance(m.lots, late), 0); assert.equal(rwLines(m, late).reduce((n, l) => n + l.n, 0), 0, "what ran out is a line too"); assert.ok(rwLines(m, late).some((l) => l.what === "out"));
});
test("RWD-28: a voucher for a sister: the old code dies, the new one works once, at most five in a month", () => {
  const s = shop(), { R } = s, on = { net: true, sent: [] as string[], day: D }; R.join("ann", "Ann", true, D); R.sale("a", "ann", 50000, D); const old = R.redeem("ann", "cake", D).id!, A = phone([s], "ann", on), Z = phone([s], "zoe", on);
  assert.ok(A.act(`r:pass:cafe:${old}`)); assert.match(text(A), /ABCD-EFGH-JKMN/); A.act("r:send"); assert.match(on.sent[0]!, /Cake.*ABCD-EFGH-JKMN/); assert.equal(R.use(old, "t1", D), "unknown", "the printed old code"); assert.deepEqual(R.mine("ann", D), []);
  Z.input("r::in", "abcd efgh jkm"); Z.act("r:takein"); assert.match(text(Z), /rw_why_code/); on.net = false; Z.input("r::in", "abcd-efgh-jkmn"); Z.act("r:takein"); assert.match(text(Z), /rw_why_offline/); on.net = true; Z.act("r:takein"); assert.equal(R.mine("zoe", D)[0]!.what, "Cake", "with small letters and dashes"); assert.equal(R.balance("zoe", D), 0, "the voucher, never the points");
  Z.input("r::in", "ABCDEFGHJKMN"); Z.act("r:takein"); assert.match(text(Z), /rw_why_code/, "the code worked once"); const v = R.mine("zoe", D)[0]!; assert.equal(R.passOn("zoe", v.id, "XXXXYYYYZZZZ", D).why, "pass", "not passed on twice"); assert.equal(R.use(v.id, "t2", D), "used");
  for (let i = 2; i <= 6; i++) { const id = R.redeem("ann", "cake", D).id!; assert.equal(R.passOn("ann", id, `CODE0000000${i}`, D).why, i < 6 ? undefined : "passes", `voucher ${i}`); } assert.ok(R.passOn("ann", R.mine("ann", D)[0]!.id, "CODE00000009", "2027-02-01").ok, "a new month"); assert.equal(R.balance("ann", D), 320, "500 less six cakes of 30");
});
test("RWD-29: a poster on the door and a link from a friend: only the person's own yes joins", () => {
  const s = shop(), { R, O } = s, on = { net: true, sent: [] as string[], day: D }; R.join("ann", "Ann", true, D); O.setReferral("owner", 50, 0, 1000, "Tart"); const A = phone([s], "ann", on), Z = phone([s], "zoe", on), Y = phone([s], "yan", on);
  assert.equal(rwJoinAt("J-", "cafe"), "https://account.lynkomni.com/loyalty#J-cafe"); Z.scanned("J-cafe", ""); assert.match(text(Z), /rw_jn_ask\{"shop":"Café Lune"\}/); assert.equal(R.of("zoe"), undefined, "scanning joins nobody"); Z.act("r:joinno"); assert.equal(R.of("zoe"), undefined); Z.scanned("J-cafe", ""); Z.act("r:join:cafe"); assert.ok(R.of("zoe")); Z.scanned("J-nowhere", ""); assert.match(text(Z), /rw_why_code/);
  A.act("r:invite:cafe"); assert.match(text(A), /loyalty#F-FRND2345/); A.act("r:sendfriend:cafe"); assert.match(on.sent[0]!, /loyalty#F-FRND2345/); Y.scanned("F-FRND2345", ""); assert.match(text(Y), /rw_fr_why\{"what":"Tart"\}/, "what waits is said before the yes"); Y.act("r:join:cafe"); assert.deepEqual(R.mine("yan", D), [], "joining brings nothing"); assert.equal(R.balance("ann", D), 0);
  O.sale("y0", "yan", 999, D); assert.deepEqual(R.mine("yan", D), [], "a purchase under the smallest one"); O.sale("y1", "yan", 2000, D); assert.deepEqual(R.mine("yan", D).map((v) => v.what), ["Tart"]); Y.scanned("F-FRND2345", ""); assert.match(text(Y), /rw_jn_done/, "a member is not asked again");
});
test("RWD-30: a challenge with steps that starts again on the first of the month", () => {
  const s = shop(), { R, O } = s; R.join("ann", "Ann", true, D); assert.equal(O.setChallenge("owner", { id: "x", name: "X", kind: "sales", need: 4, steps: [{ need: 3, points: 5 }, { need: 3, points: 9 }], from: D, to: "2027-06-30", points: 40 }).why, "steps", "a step must need more than the one before");
  assert.ok(O.setChallenge("owner", { id: "reg", name: "Regular", kind: "sales", need: 4, steps: [{ need: 2, points: 10 }, { need: 3, reward: "Tea" }], monthly: true, from: D, to: "2027-06-30", points: 40 }).ok); O.joinChallenge("ann", "reg", D);
  for (let i = 1; i <= 4; i++) O.sale(`j${i}`, "ann", 100, `2027-01-${11 + i}`); assert.equal(R.balance("ann", "2027-01-20"), 54, "4 purchases of 1 point, the step of 10 and the goal of 40"); assert.deepEqual(R.mine("ann", "2027-01-20").map((v) => v.what), ["Tea"]);
  assert.equal(O.standing("ann", "2027-02-01")[0]!.have, 0, "February starts at nothing"); O.sale("f1", "ann", 100, "2027-02-01"); O.sale("f2", "ann", 100, "2027-02-02"); assert.equal(R.balance("ann", "2027-02-03"), 66, "54, 2 purchases and the step again"); O.refund("f2", 100, "2027-02-03"); assert.equal(R.balance("ann", "2027-02-04"), 55, "the purchase and its step go; January stays");
});
test("RWD-31: at the till the member's own code finds them, and a present's code is taken whoever holds it", () => {
  const V = new RewardsView({ t: (w, v) => `${w}${v ? JSON.stringify(v) : ""}`, icon: () => "", today: D, lang: () => "en", money: (n, cur) => `${cur} ${(n / 100).toFixed(2)}`, currency: () => "USD", handle: () => "cafe.lune" } as RvCtx), press = (a: string): void => { assert.ok(V.act(`of:rw:${a}`)); }, type = (k: string, v: string): void => { assert.ok(V.input(`of:rw:f:${k}`, v)); }, page = (p = "rw_till"): string => V.draw(p).replaceAll("&quot;", '"');
  assert.ok(V.R.setProgramme("owner", { ...P, rewards: [{ id: "five", name: "Five off", cost: 30, kind: "amount", off: 500, basket: 1000 }] }).ok); V.R.join("ann", "Ann", true, D); V.R.join("bob", "Bob", true, D); V.R.sale("a", "bob", 5000, D); const v = V.R.redeem("bob", "five", D).id!; V.R.passOn("bob", v, "ABCDEFGHJKMN", D);
  press("find"); assert.match(page(), /rw_why_empty/); type("find", "LYNK-MEMBER:M0002"); press("find"); assert.match(page(), /<bdi>Bob<\/bdi>/); type("find", "M0009"); press("find"); assert.match(page(), /rw_why_code/);
  type("find", ""); type("vcode", "abcd-efgh-jkmn"); press("find"); assert.match(page(), /Five off/); const id = V.R.byCode("ABCDEFGHJKMN")!.id; press(`use:${id}`); assert.match(page(), /rw_why_bill/, "money off needs the bill"); type("bill", "9.99"); press(`use:${id}`); assert.match(page(), /rw_why_basket/); type("bill", "12"); press(`use:${id}`); assert.match(page(), /rw_take_off\{"money":"USD 5.00"\}/); type("vcode", "ABCDEFGHJKMN"); press("find"); assert.match(page(), /rw_why_code/, "used once");
  assert.match(page("rw_members"), /loyalty#J-cafe\.lune/, "the poster carries the shop's own name");
});
