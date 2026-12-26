/** The payment code stand: one amount, one code, once. Every expected value is worked by hand beside it. */
import { test } from "node:test"; import assert from "node:assert/strict"; import { LiveQrStand, qsKey } from "../src/qrstand.js";
const make = (): { Q: LiveQrStand; c: { t: number; on: boolean } } => { const c = { t: 1000, on: true }; let n = 0; return { c, Q: new LiveQrStand(() => c.t, () => `CODE${++n}`, () => c.on) }; };
test("an amount from the till is paid once, and only the provider's answer with the same amount says so", () => {
  const { Q, c } = make(); assert.equal(Q.current(), null); for (const bad of [0, -5, 1.5, NaN, 1_000_000_000]) assert.equal(Q.ask(bad).why, "qs_why_amount"); const id = Q.ask(4_500).id!; assert.equal(Q.left(Q.current()!), 300);
  assert.equal(Q.answered(id, { ok: true, amount: 4_500 }).why, "qs_why_over"); assert.ok(Q.opened("CODE1").ok); assert.equal(Q.opened("CODE1").why, "qs_why_busy"); assert.equal(Q.ask(900).why, "qs_why_busy"); assert.equal(Q.stop().why, "qs_why_busy");
  // A payment on its way outlives the five minutes of its code.
  c.t += 400; assert.equal(Q.current()!.state, "paying"); assert.ok(Q.answered(id, { ok: true, amount: 4_500 }).ok); assert.equal(Q.current()!.state, "paid"); Q.answered(id, { ok: false }); assert.equal(Q.current()!.state, "paid"); assert.equal(Q.opened("CODE1").why, "qs_why_over"); c.t += 11; assert.ok(Q.current()); c.t += 1; assert.equal(Q.current(), null);
});
test("another amount than asked, or three failures, is for a person at the counter", () => {
  const { Q, c } = make(), id = Q.ask(4_500).id!; Q.opened("CODE1"); Q.answered(id, { ok: true, amount: 4_000 }); assert.equal(Q.current()!.state, "check"); assert.ok(Q.stop().ok); assert.equal(Q.current(), null);
  const b = Q.ask(700).id!; c.t += 290; Q.opened("CODE2"); Q.answered(b, { ok: false }); assert.equal(Q.current()!.state, "failed"); assert.equal(Q.left(Q.current()!), 60); Q.opened("CODE2"); Q.answered(b, { ok: false }); Q.opened("CODE2"); Q.answered(b, { ok: false }); assert.equal(Q.current()!.state, "check");
});
test("a code ends after five minutes, a new amount replaces it, and without the internet there is none", () => {
  const { Q, c } = make(); Q.ask(100); Q.ask(200, "customer"); assert.equal(Q.opened("CODE1").why, "qs_why_over"); assert.equal(Q.current()!.amount, 200); c.t += 299; assert.equal(Q.current()!.state, "ready"); c.t += 1; assert.equal(Q.current(), null); assert.equal(Q.opened("CODE2").why, "qs_why_over"); c.on = false; assert.equal(Q.ask(100).why, "qs_why_offline");
  assert.equal(["0", "4", "5", "0", "back", "7", "x"].reduce(qsKey, ""), "457"); assert.equal(qsKey("123456789", "1"), "123456789"); assert.equal(qsKey("12", "clear"), "");
});
