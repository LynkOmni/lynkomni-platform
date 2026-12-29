import assert from "node:assert/strict";
import test from "node:test";
import { loAsk, loGivenBack, loOrder, loPaid, loPart, loPay, loReply, loTotal } from "../src/layoutorder.js";
import type { LoOrder } from "../src/layoutorder.js";
import { PlanTalk } from "../src/plantalk.js";
import type { GtHost } from "../src/planget.js";

const made = (): { T: PlanTalk; o: () => LoOrder; put: (x: LoOrder) => void } => {
  let o = loAsk(loOrder("w", "USD", [loPart("hall", "E2", "h", 100000), loPart("cash", "E1h", "c", 5000, { pay: "cash" })])); o = loReply(loReply(o, "hall", true), "cash", true); o = loPaid(loPay(o, 105000), "p", 100000);
  const h = { unit: () => 100, t: (k: string, v?: Record<string, string | number>) => `${k}${v ? JSON.stringify(v) : ""}`, e: (s: string) => s, money: (n: number) => String(n), btn: (a: string) => `[${a}]`, field: () => "", select: () => "" } as unknown as GtHost; return { T: new PlanTalk(h, () => o, (x) => { o = x; }), o: () => o, put: (x) => { o = x; } };
};
const hall = (o: LoOrder) => o.parts[0]!;

test("a quarter is asked back, half of it is offered and taken", () => {
  const { T, o, put } = made(); assert.ok(!T.html(hall(o())).includes("getbad")); T.act("getday2", "hall"); assert.ok(T.html(hall(o())).includes("getbad")); T.act("getbad", "hall"); T.set("getwhy", "Too late"); T.act("getclaim", "hall"); assert.equal(T.talks.get("hall")!.asks, 25000);
  T.act("gettake", "hall"); T.act("gethalf", "hall"); assert.deepEqual([T.talks.get("hall")!.offers, T.talks.get("hall")!.state], [12500, "offered"]); T.act("gettake", "hall"); assert.deepEqual([hall(o()).state, hall(o()).owed, T.talks.get("hall")!.gives], ["done", 12500, 12500]);
  T.act("gettake", "hall"); T.act("getfull", "hall"); assert.equal(hall(o()).owed, 12500); put(loGivenBack(o(), "hall", "b", 12500)); assert.equal(hall(o()).back, 12500); assert.equal(loTotal(o()), 105000);
});
test("all of it comes back at the seller's yes, more than asked never does, and cash is not offered it", () => {
  const { T, o } = made(); T.set("getpart", "10000"); T.act("getclaim", "hall"); T.answer("hall", 100001); assert.equal(T.talks.get("hall")!.state, "open"); T.answer("hall", 100000); assert.equal(hall(o()).owed, 100000); T.act("getday2", "cash"); assert.ok(!T.html(o().parts[1]!).includes("getbad"));
});
test("LynkSupport decides only when it was asked", () => {
  const { T, o } = made(); T.act("getclaim", "hall"); T.act("getjudge", "hall"); assert.equal(hall(o()).owed, 0); T.act("gethalf", "hall"); T.act("getlet", "hall"); assert.equal(T.talks.get("hall")!.state, "judged"); T.act("getjudge", "hall"); assert.equal(hall(o()).owed, 12500);
});
