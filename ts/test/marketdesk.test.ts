import { test } from "node:test";
import assert from "node:assert/strict";
import { MarketDesk } from "../src/marketdesk.js";
import type { MsDesk, MsLook, MsOrder } from "../src/marketdesk.js";

const order = (o: Partial<MsOrder> = {}): MsOrder => ({ id: "o1", code: "LOORD-1", step: "placed", way: "delivery", cash: false, total: 111500, currency: "KES", at: 1000, answerBy: 4600, why: null, refund: "none", lines: [{ name: "<b>Rice</b>", qty: 2, price: 30000 }], ...o });
const desk = (o: Partial<MsDesk> = {}): MsDesk => ({ abroad: { home: "KE", currency: "KES", ready: false, rows: [], items: [], facts: {} }, paid: { all: { payouts: [], waiting: [] }, currency: "KES", past: {} }, standing: [{ kind: "late", n: 2, of: 9 }, { kind: "refused", n: null, of: null }, { kind: "problem", n: 0, of: 9 }], goods: { currency: "KES", items: [], stock: [] }, times: { currency: "KES", times: null, away: null, wrap: null }, questions: [], offers: { currency: "KES", items: [], offers: [], orders: [] }, choices: { currency: "KES", items: [] }, orders: [order()], problems: [{ id: "p1", order: "LOORD-2", kind: "damaged", want: "refund", text: "It leaked.", items: ["Oil"], most: 50000, currency: "KES", step: "open", answerBy: 9000 }], returns: [{ id: "r1", order: "LOORD-3", item: "Lamp", step: "asked", shopPays: false }], reviews: [{ id: "v1", item: "Oil", stars: 2, text: "Leaks.", answer: null, pictures: 1 }], owed: [],
  items: [{ name: "Rice", seen: null, seenChange: null, orders: 3, ordersChange: -40, perHundred: null, money: 180000, currency: "KES", reviews: 0, stars: null, price: 33000, priceWas: 30000 }], words: [{ word: "rice 5kg", visits: 5 }], brands: { questions: [], notes: [], brands: [], reports: [], pausedUntil: null }, ...o });
const look = (o: Partial<MsLook> = {}): MsLook => ({ t: (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k), esc: (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), icon: () => "", lang: "en", dir: "ltr", money: (n, c) => `${c} ${n}`, num: (n) => String(n), clock: (s) => `@${s}`, parse: (x) => (/^\d+$/.test(x) ? Number(x) : null), decimals: 2, online: true, now: 2000, country: "KE", countries: [{ code: "KE", name: "Kenya" }], ...o });

test("what waits on the shop is counted, and nothing a person typed becomes page code", () => {
  assert.equal(MarketDesk.waiting(desk(), 2000), 3); const h = new MarketDesk(desk()).html(look()); assert.match(h, /mkd_answer_by\(@4600\)/); assert.doesNotMatch(h, /<b>Rice/);
});
test("refusing needs a reason, and offline nothing is asked", () => {
  const m = new MarketDesk(desk()), L = look(); m.act("open:o1", L); assert.deepEqual(m.act("do:accepted", L), { what: "order", id: "o1", to: "accepted", minutes: 60 });
  m.act("ask", L); assert.equal(m.act("do:refused", L), null); assert.match(m.html(L), /mkd_choose/); m.act("why:closed", L); assert.equal(m.act("do:refused", look({ online: false })), null); assert.deepEqual(m.act("do:refused", L), { what: "order", id: "o1", to: "refused", reason: "closed" });
  assert.equal(m.act("do:received", L), null);                                    // the shop never says itself that it was received
});
test("an order is handed over only with the whole code, which is then forgotten", () => {
  const m = new MarketDesk(desk({ orders: [order({ step: "on_the_way", answerBy: null })] })), L = look(); m.act("open:o1", L); m.input("code", "12a34"); assert.equal(m.act("do:hand_over", L), null); assert.match(m.html(L), /mkd_code_short/);
  m.input("code", "123456"); assert.deepEqual(m.act("do:hand_over", L), { what: "order", id: "o1", to: "hand_over", code: "123456" }); assert.doesNotMatch(m.html(L), /123456/);
});
test("a problem is answered with no more than was paid", () => {
  const m = new MarketDesk(desk()), L = look(); m.show("problems"); m.act("take:p1", L); assert.equal(m.act("answer:p1", L), null); m.act("out:part", L); m.input("amount", "50001"); assert.equal(m.act("answer:p1", L), null); assert.match(m.html(L), /mkd_amount_how\(KES 50000\)/);
  m.input("amount", "20000"); assert.deepEqual(m.act("answer:p1", L), { what: "problem", id: "p1", outcome: "refund", amount: 20000 }); m.act("take:p1", L); m.act("out:all", L); assert.deepEqual(m.act("answer:p1", L), { what: "problem", id: "p1", outcome: "refund", amount: 50000 });
});
test("a return and a review are answered once, with a reason or words and no contact", () => {
  const m = new MarketDesk(desk()), L = look(); m.show("returns"); m.act("retask:r1", L); assert.equal(m.act("ret:r1:refused", L), null); m.act("why:used", L); assert.deepEqual(m.act("ret:r1:refused", L), { what: "return", id: "r1", to: "refused", reason: "used" }); assert.deepEqual(m.act("ret:r1:accepted", L), { what: "return", id: "r1", to: "accepted" });
  m.show("reviews"); m.act("take:v1", L); m.input("text", "Call 0788 123 456"); assert.equal(m.act("say:v1", L), null); assert.match(m.html(L), /mk_no_contact_how/); m.input("text", "Sorry, we changed the cap."); assert.deepEqual(m.act("say:v1", L), { what: "review", id: "v1", text: "Sorry, we changed the cap." });
});
test("figures say too few, a change and an earlier price, and money owed shows how it goes back", () => {
  const m = new MarketDesk(desk()), L = look(); m.show("figures"); const h = m.html(L); assert.match(h, /mkd_few\(5\)/); assert.match(h, /mkd_down\(40\)/); assert.match(h, /mkd_price_was\(KES 30000\)/); assert.match(h, /rice 5kg/); assert.match(h, /ms:out:csv/);
  const n = new MarketDesk(desk({ owed: [{ id: "b1", order: "LOORD-1", amount: 500, currency: "KES", byHand: false, state: "due" }] })); n.act("open:o1", L); assert.match(n.html(L), /mkd_give\(KES 500\)/); assert.deepEqual(n.act("back:b1", L), { what: "back", id: "b1" });
});
test("accepting says when it is ready; a late order is on top as a live alert, and only a later time can be given", () => {
  const d = desk(), m = new MarketDesk(d), L = look(); m.act("open:o1", L); assert.match(m.html(L), /mkd_ready_in[\s\S]*15 minutes[\s\S]*1 hour[\s\S]*3 days/); m.act("in:120", L); assert.deepEqual(m.act("do:accepted", L), { what: "order", id: "o1", to: "accepted", minutes: 120 });
  const o = d.orders.find((x) => x.id === "o1")!; o.step = "accepted"; o.answerBy = null; o.readyBy = 2000 + 7200; assert.doesNotMatch(m.html(L), /mkd_late/); assert.match(m.html(L), /mkd_ready_by\(@9200\)/);
  const late = look({ now: 9200 }); m.show("orders"); assert.match(m.html(late), /data-alert="overdue"[\s\S]*ms:open:o1/); assert.equal(MarketDesk.waiting(d, 9200), MarketDesk.waiting(d, 9199) + 1);
  o.readyBy = 2000 + 7200; m.act("open:o1", L); m.act("later", L); assert.doesNotMatch(m.html(L), /ms:in:120"/); assert.match(m.html(L), /ms:in:240" checked/); assert.deepEqual(m.act("time", L), { what: "time", id: "o1", minutes: 240 });
});
test("the packing slip never says who or where, and a gift carries no price", () => {
  const D = new MarketDesk(desk()), o = look(), plain = JSON.stringify(D.slip(order(), o)); assert.match(plain, /60000/); assert.match(plain, /LOORD-1/); assert.doesNotMatch(plain, /address"?:"(?!shop)/);
  const gift = D.slip(order({ wish: { gift: { words: "Hi", wrap: false }, note: "" } as never }), o); assert.doesNotMatch(JSON.stringify(gift), /KES|60000/); assert.ok(gift.about.includes("Hi"));
  D.show("figures"); const h = D.html(o); assert.match(h, /mkd_s_of\(2,9\)/); assert.match(h, /mkd_s_few/); assert.match(h, /mkd_s_late_how/); assert.doesNotMatch(h, /mkd_s_prob_how/);
});
