import { test } from "node:test";
import assert from "node:assert/strict";
import { DeskDemo, ddSample } from "../src/deskdemo.js";
import type { MsLook } from "../src/marketdesk.js";

const goods = Array.from({ length: 12 }, (_, i) => ({ name: `Good ${i}`, price: 100 * (i + 1) }));
const L: MsLook = { t: (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k), esc: (s) => s, icon: () => "", lang: "en", dir: "ltr", money: (n, c) => `${c} ${n}`, num: (n) => String(n), clock: (s) => `@${s}`, parse: (x) => Number(x), decimals: 0, online: true, now: 1e6 };
const make = (): DeskDemo => new DeskDemo(goods, "KES", 1e6, "Open box.", () => undefined);

test("the sample adds up: an order's total is its lines, and what waits is counted", () => {
  for (const o of ddSample(goods, "KES", 1e6, "").orders) assert.equal(o.total, o.lines.reduce((a, l) => a + l.qty * l.price, 0));
  assert.equal(make().waiting, 6);                                                 // three new orders (one of them needs an age check), one late order, one problem, one return asked
});
test("an order is received only on the buyer's code, five tries at most", () => {
  const m = make(); m.act("open:o4", L); for (let i = 0; i < 5; i++) { m.input("code", "000000"); m.act("do:hand_over", L); }
  assert.match(m.html(L), /mkd_code_locked/); m.input("code", "123456"); m.act("do:hand_over", L); assert.equal(m.desk.d.orders[3]!.step, "on_the_way");
  const n = make(); n.act("open:o4", L); n.input("code", "123456"); n.act("do:hand_over", L); assert.equal(n.desk.d.orders[3]!.step, "received");
});
test("a paid order that is refused owes its money back, and only the partner returns it", () => {
  const m = make(); m.act("open:o2", L); m.act("ask", L); m.act("why:closed", L); m.act("do:refused", L); assert.equal(m.desk.d.orders[1]!.refund, "due"); assert.match(m.html(L), /mkd_give\(KES 1500\)/);
  m.act("refund:o2", L); assert.equal(m.desk.d.orders[1]!.refund, "asked"); assert.match(m.html(L), /mkd_give_sent\(KES 1500\)/);
});
test("less than the buyer asked for waits for the buyer; the whole of it settles", () => {
  const m = make(); m.act("tab:problems", L); m.act("take:p1", L); m.act("out:part", L); m.input("amount", "300"); m.act("answer:p1", L); assert.equal(m.desk.d.problems[0]!.step, "offered"); assert.equal(m.desk.d.owed.length, 0);
  const n = make(); n.act("tab:problems", L); n.act("take:p1", L); n.act("out:all", L); n.act("answer:p1", L); assert.equal(n.desk.d.problems[0]!.step, "settled"); assert.equal(n.desk.d.owed[0]!.amount, 600);
});
