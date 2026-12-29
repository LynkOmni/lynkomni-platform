import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MarketOrders } from "../src/marketorders.js";
import type { MkStep } from "../src/market.js";
import { REGISTER } from "../src/tracking.generated.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/market-orders.v1.json`, "utf8")) as { runs: { way: string; cash: boolean; total: number; at: number; moves: { ready_by: number | null; op: string; at: number; ans: string | null; step: string; refund: string; paid: number }[] }[] };
test("an order on the page moves exactly as the cloud moves it, money included", () => {
  V.runs.forEach((r, i) => {
    const m = new MarketOrders(() => 7), o = m.place(`o${i}`, r.way, r.cash, r.total, r.at); let code = "";
    for (const v of r.moves) {
      let ans: string | null = null;
      if (v.op === "pay" || v.op === "fail") m.paid(o, v.op === "pay", v.at);
      else if (v.op === "cancel") ans = m.move(o, "cancelled", "buyer", v.at) ? "no" : null;
      else if (v.op === "code") { const c = m.showCode(o); if (c) code = c; ans = c ? "code" : "no"; }
      else if (v.op === "hand" || v.op === "wrong") { const x = m.handOver(o, v.op === "hand" ? code : "x", v.at); ans = x.ok ? "ok" : x.why === "not_now" ? "no" : x.why!; }
      else if (v.op.startsWith("tick")) m.tick(v.at);
      else if (v.op.startsWith("time")) ans = m.newTime(o, Number(v.op.slice(4)), v.at) ? null : "no";
      else if (v.op === "refund") ans = m.refund(o) ? null : "no";
      else if (v.op.startsWith("refund_")) m.refunded(o, v.op === "refund_yes");
      else ans = m.move(o, v.op as MkStep, "shop", v.at) ? "no" : null;
      assert.deepEqual([o.step, o.refund, o.paid, ans, o.readyBy], [v.step, v.refund, v.paid, v.ans, v.ready_by], `run ${i} ${r.way} ${r.cash ? "cash" : "online"}: ${v.op}`);
    }
  });
});
test("every step an order tells about is one its tracker knows, and one tap is one order", () => {
  const known = new Set(REGISTER.kinds.find((k) => k.id === "market_order")!.steps.flatMap((s) => s.on.map((x) => x.state))), said: string[] = [], m = new MarketOrders(() => 1, (_, s) => said.push(s));
  const a = m.place("a", "delivery", false, 10, 0); assert.equal(m.place("a", "pickup", true, 99, 5), a); m.paid(a, true, 1); m.tick(3601); const b = m.place("b", "delivery", true, 10, 0); for (const s of ["accepted", "ready", "on_the_way"] as const) m.move(b, s, "shop", 1); m.handOver(b, m.showCode(b)!, 2); m.paid(m.place("c", "pickup", false, 1, 0), false, 1);
  assert.deepEqual(said, ["waiting_payment", "placed", "cancelled", "placed", "accepted", "prepared", "on_the_way", "received", "waiting_payment", "failed"]); for (const s of said) assert.ok(known.has(s), s);
  assert.throws(() => m.place("d", "online", true, 1, 0));
});
