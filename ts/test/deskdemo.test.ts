import { test } from "node:test";
import assert from "node:assert/strict";
import { DeskDemo, ddSample } from "../src/deskdemo.js";
import type { MsLook } from "../src/marketdesk.js";

const goods = Array.from({ length: 12 }, (_, i) => ({ name: `Good ${i}`, price: 100 * (i + 1) }));
const L: MsLook = { t: (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k), esc: (s) => s, icon: () => "", lang: "en", dir: "ltr", money: (n, c) => `${c} ${n}`, num: (n) => String(n), clock: (s) => `@${s}`, parse: (x) => Number(x), decimals: 0, online: true, now: 1e6, country: "KE", countries: [{ code: "KE", name: "Kenya" }] };
const W = { shirt: "Shirt", blue: "Blue", white: "White", ask: "Is it warm?", gift: "Enjoy", note: "Ring", firm: "Corner Shop", contents: "Rice", keep: "Dry", head: "Cook it", how: "Rinse it" };
const make = (): DeskDemo => new DeskDemo(goods, "KES", 1e6, "Open box.", W, () => undefined);

test("the sample adds up: an order's total is its lines, and what waits is counted", () => {
  for (const o of ddSample(goods, "KES", 1e6, "", W).orders) assert.equal(o.total, o.lines.reduce((a, l) => a + l.qty * l.price, 0));
  assert.equal(make().waiting, 8); // one public question, three new orders (one of them needs an age check), one late order, one problem, one return asked, one question about a brand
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

test("a question about a brand is answered, a brand is added and an item is reported", () => {
  const d = make(), b = d.desk.d.brands, q = b.questions[0]!; d.act("tab:brands", L); assert.match(d.html(L), /mkb_q_look\(Kivora\)/);
  d.act(`b:take:${q.id}`, L); d.act(`b:answer:${q.id}`, L); assert.equal(q.step, "asked"); assert.match(d.html(L), /mkd_type_answer/);      // nothing typed: said, not sent
  d.input("b-text", "Bought from the maker."); d.act(`b:answer:${q.id}`, { ...L, online: false }); assert.equal(q.step, "asked"); d.act(`b:answer:${q.id}`, L); assert.equal(q.step, "answered");
  d.act("b:open:new", L); d.input("b-name", "Zelt"); d.input("b-number", "77"); d.input("b-office", "WIPO"); d.input("b-until", "1970-01-05"); d.file("new", "certificate.pdf"); d.act("b:add:1", L); assert.equal(b.brands.length, 1); assert.match(d.html(L), /mkb_until_bad/);   // now is day 11 of 1970
  d.input("b-until", "1970-01-12"); d.act("b:add:1", L); assert.deepEqual([b.brands[1]!.name, b.brands[1]!.state], ["Zelt", "waiting"]);
  d.act("b:open:report", L); d.input("b-address", "https://shop.lynkomni.com/a/pantry/0ku-tea-LOLST-7A"); d.act("b:reason:fake", L); d.input("b-text", "The label is not ours."); d.act("b:report:1", L); assert.equal(b.reports.length, 1);      // not yet said to be true
  d.act("b:sure:1", L); d.act("b:report:1", L); assert.equal(b.reports[0]!.name, "0ku tea"); d.act(`b:withdraw:${b.reports[0]!.id}`, L); assert.equal(b.reports[0]!.step, "withdrawn");
});
