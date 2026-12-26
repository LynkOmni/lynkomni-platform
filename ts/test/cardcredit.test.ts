/** Company cards on credit: invented sums, every expected figure worked by hand. */
import { test } from "node:test"; import assert from "node:assert/strict";
import { LiveCards } from "../src/cardlive.js"; import { LiveCredit } from "../src/cardcredit.js";
const D = 86_400, T0 = 20_000 * D, TERMS = { line: 500_000, apr_bp: 1_825, least_bp: 500, least: 2_500, year_days: 365 as const, due_days: 20, back_bp: 100, back_not: ["6051"] };
function shop() {
  const k = { t: T0 }, now = (): number => k.t, C = new LiveCards({ offset_min: 0, people: [{ id: "own", name: "Grace", role: "owner" }, { id: "fin", name: "Paul", role: "finance" }, { id: "ana", name: "Ana", role: "holder" }] }, now), L = new LiveCredit(C, "EUR", now); let q = 0;
  C.budgets.push({ id: "b", name: "Travel", owner: "own", month: 900_000, rules: {}, extra: {} }); C.cards.push({ id: "c", last4: "1234", name: "Ana", holder: "ana", kind: "general", budget: "b", currency: "EUR", rules: {}, state: "active", tokens: [], made: T0, stopped: [] }); assert.ok(L.offered(TERMS).ok);
  const buy = (day: number, amount: number, mcc = "5999"): boolean => { k.t = T0 + day * D; const id = `a${++q}`, r = C.decide({ id, card: "c", amount, merchant: "m", name: "Shop", mcc, country: "DE", way: "online", at: k.t }); if (r.ok) C.clear({ id: `t${q}`, ask: id, card: "c", amount, at: k.t, merchant: "m", name: "Shop", mcc }); return r.ok; };
  const pay = (day: number, amount: number): void => { k.t = T0 + day * D; const r = L.pay(amount, "fin"); assert.ok(r.ok, r.why); assert.ok(L.approve(r.id!, "own").ok); L.partner(r.id!, true); };
  return { k, C, L, buy, pay };
}

test("the line is what the cards may spend; paying it back frees it again, on the partner's word only", () => {
  const { C, L, buy, k } = shop(); assert.ok(buy(0, 400_000)); assert.equal(L.owed(), 400_000); assert.equal(L.free(), 100_000); assert.equal(C.free("EUR"), 100_000); assert.ok(!buy(1, 100_001)); assert.ok(buy(1, 60_000)); assert.equal(L.free(), 40_000);
  assert.deepEqual(L.pay(1, "ana"), { ok: false, why: "role" }); assert.deepEqual(L.pay(460_001, "fin"), { ok: false, why: "amount" }); const p = L.pay(200_000, "own").id!; assert.deepEqual(L.approve(p, "own"), { ok: false, why: "own" }); assert.deepEqual(L.partner(p, true), { ok: false, why: "state" });
  const r = L.pay(200_000, "fin").id!; assert.deepEqual(L.pay(60_001, "fin"), { ok: false, why: "amount" }, "both asks still count"); L.approve(r, "own"); assert.equal(L.owed(), 460_000); L.partner(r, true); L.partner(r, true); assert.equal(L.owed(), 260_000); assert.equal(C.free("EUR"), 240_000); k.t += D; assert.ok(buy(3, 240_000)); assert.equal(L.free(), 0);
});
test("statements: no interest after paying in full, interest after the least, and money back only on what was kept", () => {
  const { L, buy, pay, k, C } = shop(); buy(0, 100_000); buy(5, 20_000, "6051"); k.t = T0 + 30 * D; assert.ok(L.close(T0 + 30 * D).ok); const a = L.statements[0]!; // 100,000 + 20,000; 1 % on 100,000 only
  assert.deepEqual([a.opening, a.spent, a.interest, a.back, a.closing, a.least], [0, 120_000, 0, 1_000, 120_000, 6_000]); assert.equal(L.owed(), 119_000); assert.equal(L.stateOf(a), "open"); assert.deepEqual(L.close(T0 + 30 * D), { ok: false, why: "state" });
  pay(40, 19_000); assert.equal(L.stateOf(a), "least"); C.took.push({ ...C.took[0]!, id: "ref", amount: -50_000, at: T0 + 45 * D }); k.t = T0 + 60 * D; assert.ok(L.close(k.t).ok); const b = L.statements[1]!;
  // day 1 to 10: 119,000; day 11 to 15: 100,000; day 16 to 30: 50,000 = 1,190,000 + 500,000 + 750,000 = 2,440,000; x 18.25 % / 365 = 1,220
  assert.deepEqual([b.opening, b.spent, b.paid, b.interest, b.back, b.closing, b.least], [119_000, -50_000, 19_000, 1_220, 0, 51_220, 2_561]);
  buy(61, 70_000); pay(70, 51_220); assert.equal(L.stateOf(b), "full"); k.t = T0 + 90 * D; L.close(k.t); const c = L.statements[2]!; assert.deepEqual([c.interest, c.closing, c.back], [0, 70_000, 200], "70,000 less the 50,000 given back before, 1 %");
  L.said(c.id, 70_500); assert.deepEqual(c.said, { closing: 70_500, differs: 500 }); k.t = T0 + 111 * D; assert.equal(L.stateOf(c), "late");
});
test("an amount a month: how long, what it costs, and never when interest eats it", () => {
  const { L } = shop(); // 1.5 % a month: 100,000 -> 101,500 - 40,000 = 61,500 -> 62,423 (61,500 x 1.5 % = 922.5, half up) - 40,000 = 22,423 -> + 336 = 22,759, paid
  assert.deepEqual(L.plan(40_000, 100_000), { months: 3, interest: 1_500 + 923 + 336 }); assert.deepEqual(L.plan(100_000, 100_000), { months: 1, interest: 0 }); assert.equal(L.plan(1_500, 100_000), null); assert.deepEqual(L.plan(10, 0), { months: 0, interest: 0 }); assert.equal(L.plan(NaN, 5), null);
});
