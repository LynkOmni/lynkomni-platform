/** Coins: invented prices, every expected figure worked by hand. */
import { test } from "node:test"; import assert from "node:assert/strict"; import { LiveCoins, XK_LESSONS } from "../src/xccoinlive.js";
const D = 86_400, T0 = 20_000 * D;
test("the biggest fall of the year is found from its top, and a day's change only when a day ago is known", () => {
  const k = { t: T0 }, C = new LiveCoins(() => k.t), put = (back: number, dollars: number): void => { assert.ok(C.put({ coin: "ABC", micro: dollars * 1_000_000, t: T0 - back * D, source: "Feed" }).ok); };
  put(300, 100); put(200, 40); put(100, 80); put(50, 30); put(1, 50); put(0, 45); const s = C.seen("ABC")!; assert.deepEqual([s.micro, s.fall, s.day, s.old], [45_000_000, 7_000, -1_000, false]); // 100 to 30 is 70 %; 50 to 45 is -10 %
  k.t += 70 * D; assert.equal(C.seen("ABC")!.old, true); assert.equal(C.seen("ABC")!.fall, 6_250, "the top of 100 is over a year old now: 80 to 30"); assert.equal(C.put({ coin: "ABC", micro: 1, t: k.t + 1, source: "Feed" }).why, "time"); assert.equal(C.put({ coin: "ABC", micro: 1, t: k.t, source: " " }).why, "source"); assert.equal(C.seen("XYZ"), null);
  C.put({ coin: "NEW", micro: 5, t: k.t, source: "Feed" }); assert.equal(C.seen("NEW")!.day, null);
});
test("all five lessons, a wrong answer is not a right one, and a year later they are asked again", () => {
  const k = { t: T0 }, C = new LiveCoins(() => k.t); assert.ok(!C.answer("ama", "1", true)); assert.ok(!C.knows("ama", "1")); for (const l of XK_LESSONS) assert.ok(C.answer("ama", l.id, l.right)); assert.ok(C.learned("ama")); assert.ok(!C.learned("kofi")); assert.equal(C.wrong.length, 1); k.t += 365 * D; assert.ok(!C.learned("ama")); assert.ok(!C.answer("ama", "9", true));
});
