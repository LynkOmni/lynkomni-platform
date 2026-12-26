import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { lmEntry, lmLeft, lmRefund, lmShare } from "../src/layoutmoney.js";
import { loAsk, loBest, loCancel, loDone, loFail, loGive, loGivenBack, loLeave, loMore, loOrder, loOwed, loPaid, loPart, loPay, loReplace, loReply, loSpent, loTook, loTotal, loUnpaid } from "../src/layoutorder.js";
import { loFits } from "../src/layoutfit.js";
import type { LoFound, LoOrder, LoPart } from "../src/layoutorder.js";
import type { LoHall } from "../src/layoutfit.js";
type Make = [string, string, string, number, Partial<LoPart>];
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/layout-order.v1.json", import.meta.url), "utf-8")) as { runs: { make: Make[]; steps: [string, unknown[], string, number, number, number][]; end: LoOrder }[]; halls: { hall: LoHall; need: { people: number; w: number; h: number }; unfit: number | null }[]; lists: { list: LoFound[]; best: string[] }[] };

test("the same order as the reference, step by step", () => {
  for (const r of V.runs) {
    let o = loOrder("o", "USD", r.make.map((m) => loPart(...m)));
    for (const [what, a, why, total, owed, spent] of r.steps) {
      let got = ""; const i = a[0] as string; try { o = what === "ask" ? loAsk(o) : what === "reply" ? loReply(o, i, a[1] as boolean) : what === "leave" ? loLeave(o, i) : what === "pay" ? loPay(o, a[0] as number) : what === "paid" ? loPaid(o, i, a[1] as number) : what === "unpaid" ? loUnpaid(o) : what === "fail" ? loFail(o, i) : what === "cancel" ? loCancel(o, i, a[1] as number) : what === "done" ? loDone(o, i) : what === "took" ? loTook(o, i, a[1] as string, a[2] as number) : what === "give" ? loGive(o, i, a[1] as number) : what === "back" ? loGivenBack(o, i, a[1] as string, a[2] as number) : loReplace(o, i, loPart(...(a[1] as Make))); } catch (e) { got = (e as Error).message; }
      assert.deepEqual([got, loTotal(o), loOwed(o), loSpent(o)], [why, total, owed, spent], what);
    }
    assert.deepEqual(o, r.end);
  }
  for (const x of V.halls) assert.equal(loFits(x.hall, x.need), x.unfit); for (const x of V.lists) assert.deepEqual(loBest(x.list), x.best);
});
test("five sellers, one part fails and is given back alone", () => {
  let o = loOrder("w", "USD", [loPart("hall", "E2", "a", 100000), loPart("chairs", "E1h", "b", 60000), loPart("cake", "E1g", "c", 15000), loPart("rooms", "E3s", "d", 50000), loPart("rides", "E3r", "e", 10000), loPart("van", "E14", "f", 8000, { of: "chairs" })]);
  o = loAsk(o); for (const p of o.parts) o = loReply(o, p.id, true); assert.throws(() => loPay(o, 1), /changed/); o = loPay(o, 243000); o = loPaid(o, "pay", 243000); assert.equal(loPaid(o, "pay", 243000), o);
  o = loFail(o, "chairs"); assert.deepEqual([loOwed(o), o.parts.filter((p) => p.state === "booked").length], [68000, 4]); o = loGivenBack(o, "chairs", "r1", 60000); o = loGivenBack(o, "van", "r2", 8000); assert.deepEqual([loOwed(o), loSpent(o)], [0, 175000]);
  let e = lmEntry("chairs", "E1h", "online", "USD", 60000, lmShare("E1h", 60000), 1); e = lmRefund(e, 60000, 2); assert.equal(lmLeft(e), 0);
  o = loReplace(o, "chairs", loPart("chairs2", "E1h", "g", 65000)); assert.equal(loMore(o, "chairs2"), 5000); assert.equal(o.parts.at(-1)!.state, "chosen"); assert.equal(loTotal(o), 240000);
});
