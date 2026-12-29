/** Johnny's POS-01 to POS-20: a shop, a chain and a restaurant at Microsoft, with invented goods and people. Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { tpCash, tpCodeOk, tpLabel, tpPriceAt, tpShare, tpTotal } from "../src/tillprice.js";
import { LiveTill, tlDay, tlLook, tlSigns } from "../src/tilllive.js";
import { LiveTables, tbTips } from "../src/tilltables.js";
const T0 = 1_796_032_800, H = 3600, D = 86_400; // Monday 30 November 2026, 10:00 UTC
const ITEMS = [{ sku: "BREAD", name: "Bread", group: "food", barcode: "4006381333931" }, { sku: "MILK", name: "Milk", group: "food" }, { sku: "COLA", name: "Cola", group: "drink", deposit: 25 }, { sku: "WINE", name: "Wine", group: "drink", age: 18, tax: "std" }, { sku: "APPLE", name: "Apples", unit: "weight", group: "fruit" }, { sku: "LAMP", name: "Lamp", group: "home", tax: "std" }];
const P = (sku, price, from = 0, x = {}) => ({ sku, price, from, ...x });
const shop = (x = {}) => ({ id: "S1", area: "north", currency: "EUR", cash_step: 5, offset_min: 0, taxes: { included: true, bp: { std: 2000 } }, items: ITEMS, offers: [], prices: [P("BREAD", 250), P("MILK", 119), P("COLA", 150), P("WINE", 899), P("APPLE", 399), P("LAMP", 6000)], people: [{ id: "ana", role: "cashier" }, { id: "ben", role: "cashier" }, { id: "johnny", role: "manager" }, { id: "olga", role: "owner" }], ...x });
function till(x = {}, name = "T1", clock = { t: T0 }) { const T = new LiveTill(shop(x), name, () => clock.t); assert.ok(T.start("ana", 10_000).ok); return { T, clock, sell: (...a) => { const id = T.open("ana").id; for (const [s, q] of a)
        assert.ok(T.add(id, s, q).ok); return id; } }; }
const L = (id, sku, qty, unit, x = {}) => ({ id, sku, qty, unit, extra: 0, group: "", tax: "", deposit: 0, hand_bp: 0, no_offers: false, ...x });
const ASK = { at: T0, day: 1, minute: 600 }, OF = (id, kind, x) => ({ id, kind, from: 0, to: T0 + 99 * D, ...x });
test("POS-01: one price list for a chain: the shop's own price, then the customer's, then the area's, from the minute it starts", () => {
    const list = [P("MILK", 119), P("MILK", 115, 0, { area: "north" }), P("MILK", 99, 0, { customers: "staff" }), P("MILK", 105, T0 + H, { shop: "S1" }), P("MILK", 125, T0 + D)], at = (t, w) => tpPriceAt(list, "MILK", t, w);
    assert.equal(at(T0, { shop: "S1", area: "north" }), 115);
    assert.equal(at(T0, { shop: "S1", area: "north", customers: "staff" }), 99);
    assert.equal(at(T0 + H - 1, { shop: "S1" }), 119);
    assert.equal(at(T0 + H, { shop: "S1", customers: "staff" }), 105);
    assert.equal(at(T0 + D, { shop: "S2" }), 125);
    assert.equal(tpPriceAt(list, "NONE", T0, { shop: "S1" }), null);
});
test("POS-02: a scale's label carries its price or its grams, and a wrong digit is never sold", () => {
    // 2 12345 00399 -> prefix 21, item 2345, 006 39: digits 210234500639; sum: from the right 9*3+3+6*3+0+0+5+4*3+3+2*3+0+1*3+2 = 27+3+18+0+0+5+12+3+6+0+3+2 = 79; check 1
    assert.ok(tpCodeOk("2102345006391"));
    assert.deepEqual(tpLabel("2102345006391", { prefix: "21", item: 5, value: "price" }), { item: "02345", price: 639 });
    assert.deepEqual(tpLabel("2102345006391", { prefix: "21", item: 5, value: "weight" }), { item: "02345", grams: 639 });
    assert.equal(tpLabel("2102345006392", { prefix: "21", item: 5, value: "price" }), null);
    assert.equal(tpLabel("4006381333931", { prefix: "21", item: 5, value: "price" }), null);
    assert.ok(tpCodeOk("4006381333931"));
    assert.ok(tpCodeOk("96385074"));
    assert.ok(!tpCodeOk("4006381333932"));
    // 0.756 kg at 3.99: 301.644 -> 302
    const { T, sell } = till(), s = sell(["APPLE", 756]);
    assert.equal(T.total(s).total, 302);
    assert.equal(T.add(s, "BREAD", 500).why, "tl_why_amount");
    assert.ok(T.add(s, "4006381333931").ok);
    assert.equal(T.total(s).total, 552);
});
test("POS-03: offers that overlap: the customer gets the mix that saves most, and no piece is used twice", () => {
    const three = OF("three", "n_for", { groups: ["food"], n: 3, price: 500 }), pct = OF("pct", "percent", { skus: ["MILK"], bp: 5000 }), pay = OF("pay", "n_pay", { groups: ["drink"], n: 3, pay: 2 }), both = OF("both", "together", { skus: ["BREAD"], with: ["COLA"], price: 300 });
    const B = L("b", "BREAD", 2000, 250, { group: "food" }), M = L("m", "MILK", 2000, 200, { group: "food" }), C = L("c", "COLA", 4000, 150, { group: "drink" });
    // Three for 5.00 on 250+250+200 saves 200, the other milk at half saves 100: 300. Milk at half on both saves 200 only.
    let t = tpTotal([B, M], [three, pct], ASK);
    assert.equal(t.off, 300);
    assert.deepEqual(t.offers, { three: 200, pct: 100 });
    assert.equal(t.total, 600);
    assert.equal(t.lines.reduce((a, l) => a + l.net, 0), 600);
    // Four colas, three pay two: 150 off. Bread with cola 3.00: 100 off each, twice. Together: two pairs (200), two colas left: 200; or 150 + one pair 100 = 250.
    t = tpTotal([B, C], [pay, both], ASK);
    assert.equal(t.off, 250);
    assert.deepEqual(t.offers, { pay: 150, both: 100 });
    // Six pieces at 300,300,300,100,100,100, three for 2.80 or a fifth off: once three for 2.80 (620 off) and a fifth off 300 (60) = 680; twice would save 640.
    t = tpTotal([L("x", "X", 3000, 300), L("y", "Y", 3000, 100)], [OF("a", "n_for", { n: 3, price: 280 }), OF("z", "percent", { bp: 2000 })], ASK);
    assert.equal(t.off, 680);
    // One lamp is never its own pair: three lamps make one pair (6000 + 6000 - 10000 = 2000 off), and one is left.
    assert.equal(tpTotal([L("l", "LAMP", 3000, 6000)], [OF("two", "together", { skus: ["LAMP"], with: ["LAMP"], price: 10_000 })], ASK).off, 2000);
    assert.equal(tpTotal([B], [OF("late", "percent", { bp: 1000, from_min: 960, to_min: 1080 })], ASK).off, 0);
    assert.equal(tpTotal([B], [OF("late", "percent", { bp: 1000, from_min: 540, to_min: 1080, days: [1] })], ASK).off, 50);
    assert.equal(tpTotal([B], [OF("c", "percent", { bp: 1000, code: "X1" })], { ...ASK, codes: ["X1"] }).off, 50);
    assert.equal(tpTotal([B], [OF("c", "percent", { bp: 1000, most: 2 })], { ...ASK, used: { c: 2 } }).off, 0);
});
test("POS-04: spend and save, a hand discount, deposits, tax inside or on top, and cash in the coins there are", () => {
    // Lamp 60.00 with 10% by hand = 54.00; bread 2 x 2.50 = 5.00; cola 1.50 + 0.25 deposit. Goods after: 6050. Spend 60.00, 5.00 off, shared 5400:500:150 -> 446.28, 41.32, 12.40 -> 446, 41, 12 = 499, one left to the largest rest (.40) -> cola 13.
    const lines = [L("l", "LAMP", 1000, 6000, { hand_bp: 1000, tax: "std" }), L("b", "BREAD", 2000, 250), L("c", "COLA", 1000, 150, { deposit: 25 })], spend = OF("s", "spend", { least: 6000, off: 500 }), t = tpTotal(lines, [spend], ASK, { included: true, bp: { std: 2000 } });
    assert.deepEqual(t.lines.map((x) => x.net), [4954, 459, 137]);
    assert.equal(t.deposits, 25);
    assert.equal(t.total, 5575);
    // Tax inside 4954 at 20%: 4954 - 4954/1.2 = 4954 - 4128.33 -> 826. On top: 990.8 -> 991.
    assert.deepEqual(t.tax, [{ code: "std", on: 4954, tax: 826 }]);
    const u = tpTotal(lines, [spend], ASK, { included: false, bp: { std: 2000 } });
    assert.equal(u.tax_on_top, 991);
    assert.equal(u.total, 6566);
    assert.deepEqual([1002, 1003, 1007, 1008].map((n) => tpCash(n, 5)), [1000, 1005, 1005, 1010]);
    assert.equal(tpCash(1003, 1), 1003);
    assert.deepEqual(tpShare(100, [1, 1, 1]), [34, 33, 33]);
});
test("POS-05: who may do what: a discount above the limit needs another person's yes, and a business may only be stricter", () => {
    const { T, sell } = till({ limits: { discount_bp: { cashier: 500, manager: 9000 } } }), s = sell(["LAMP"]), l = T.sale(s).lines[0].id;
    assert.equal(T.discountLimit("cashier"), 500);
    assert.equal(T.discountLimit("manager"), 5000);
    assert.equal(T.discount(s, l, 500, "ana", "").why, "tl_why_reason");
    assert.ok(T.discount(s, l, 500, "ana", "Scratched").ok);
    assert.equal(T.discount(s, l, 501, "ana", "Scratched").why, "tl_why_manager");
    assert.equal(T.discount(s, l, 501, "ana", "Scratched", "ben").why, "tl_why_manager");
    assert.ok(T.discount(s, l, 2000, "ana", "Scratched", "johnny").ok);
    assert.equal(T.discount(s, l, 6000, "ana", "Broken", "johnny").why, "tl_why_limit");
    assert.equal(T.discount(s, l, 6000, "johnny", "Broken", "johnny").why, "tl_why_own");
    assert.ok(T.discount(s, l, 6000, "johnny", "Broken", "olga").ok);
    assert.equal(T.total(s).total, 2400);
    assert.equal(T.drop(s, "ana", "Changed mind").why, "tl_why_manager");
    assert.ok(T.drop(s, "ana", "Changed mind", "johnny").ok);
    assert.equal(T.facts.at(-1).what, "voids");
});
test("POS-06: one sale paid three ways: cash counts at once, a card only when its provider says yes", () => {
    const { T, sell } = till(), s = sell(["LAMP"], ["MILK", 2000]);
    T.stored["G1"] = 2000; // 6000 + 238 = 6238
    assert.equal(T.pay(s, "gift_card", 2001, { card: "G1" }).why, "tl_why_card");
    assert.ok(T.pay(s, "gift_card", 2000, { card: "G1" }).ok);
    assert.equal(T.stored["G1"], 0);
    const c = T.pay(s, "card", 4000).id;
    assert.equal(T.due(s), 238);
    assert.equal(T.add(s, "BREAD").why, "tl_why_state");
    // 2.38 left goes to 2.40 in coins; 5.00 given, 2.60 back.
    assert.equal(T.pay(s, "card", 239).why, "tl_why_over");
    const k = T.pay(s, "cash", 238, { given: 500 }).id;
    const p = T.sale(s).pays.find((x) => x.id === k);
    assert.equal(p.amount, 240);
    assert.equal(p.change, 260);
    assert.equal(T.sale(s).state, "paying");
    T.answer(s, c, "failed");
    assert.equal(T.due(s), 4000);
    const d = T.pay(s, "mobile_money", 4000).id;
    T.answer(s, d, "confirmed");
    T.answer(s, d, "confirmed");
    assert.equal(T.sale(s).state, "done");
    assert.equal(T.sale(s).receipt, "T1-000001");
    assert.equal(T.answer(s, d, "failed").why, "tl_why_state");
    assert.equal(T.sale(s).rounding, 2);
    const day = tlDay([T]);
    assert.deepEqual(day.ways, { gift_card: 2000, cash: 240, mobile_money: 4000 });
    assert.equal(day.total + day.rounding, 6240);
});
test("POS-07: things come back at what they really cost, the way they were paid, and never more than were bought", () => {
    const { T, sell, clock } = till({ offers: [OF("three", "n_for", { skus: ["BREAD"], n: 3, price: 500 })] }), s = sell(["BREAD", 3000], ["MILK"]); // 500 + 119 = 619
    const c = T.pay(s, "card", 400).id;
    T.pay(s, "cash", 219);
    T.answer(s, c, "confirmed");
    const l = T.sale(s).lines[0].id;
    // Each bread cost 166.67: 167, then 333 - 167 = 166, then 167. The same person who sold never gives back alone.
    assert.equal(T.giveBack(s, { [l]: 1000 }, "ana", "Stale").why, "tl_why_manager");
    const a = T.giveBack(s, { [l]: 1000 }, "ben", "Stale");
    assert.equal(a.amount, 167);
    assert.deepEqual(a.ways.map((w) => [w.way, w.amount]), [["card", 167]]);
    assert.equal(T.giveBack(s, { [l]: 3000 }, "ben", "Stale").why, "tl_why_more");
    const b = T.giveBack(s, { [l]: 2000 }, "ben", "Stale");
    assert.equal(b.amount, 333);
    assert.deepEqual(b.ways.map((w) => [w.way, w.amount]), [["card", 233], ["cash", 100]]);
    clock.t += 31 * D;
    const m = T.sale(s).lines[1].id;
    assert.equal(T.giveBack(s, { [m]: 1000 }, "ben", "Sour").why, "tl_why_manager");
    const z = T.giveBack(s, { [m]: 1000 }, "ben", "Sour", "johnny");
    assert.equal(z.amount, 119);
    assert.equal(z.ways[0].amount, 120);
    // Paid 400 + 220 (219 in coins); back 400 + 100 + 120: nothing left anywhere.
    assert.deepEqual(tlDay([T]).ways, { card: 0, cash: 0 });
});
test("POS-08: no receipt means store credit at the lowest price of the last weeks, with a manager", () => {
    const { T } = till({ prices: [P("LAMP", 5000), P("LAMP", 4500, T0 - 60 * D), P("LAMP", 6000, T0 - 10 * D), P("LAMP", 100, T0 + D)] });
    assert.equal(T.noReceipt("LAMP", 1000, "C1", "ana", "Gift").why, "tl_why_manager");
    assert.equal(T.noReceipt("LAMP", 1000, "C1", "ana", "Gift", "johnny").amount, 4500);
    assert.equal(T.stored["C1"], 4500);
    const n = T.open("ana").id;
    T.add(n, "LAMP");
    assert.ok(T.pay(n, "store_credit", 4500, { card: "C1" }).ok);
    assert.equal(T.due(n), 1500);
    assert.ok(T.pay(n, "cash", 1500).ok);
    assert.equal(T.sale(n).state, "done");
});
test("POS-09: a basket held at one till is paid at another, once, at today's prices", () => {
    const clock = { t: T0 }, a = till({ prices: [P("BREAD", 250), P("BREAD", 260, T0 + H)] }, "T1", clock), b = till({ prices: [P("BREAD", 250), P("BREAD", 260, T0 + H)] }, "T2", clock), s = a.sell(["BREAD", 2000]);
    assert.ok(a.T.hold(s).ok);
    assert.equal(a.T.held().length, 1);
    clock.t += H;
    assert.ok(b.T.bring(a.T, s, "ben").ok);
    assert.equal(a.T.sale(s), null);
    assert.equal(b.T.total(s).total, 520);
    assert.equal(b.T.bring(a.T, s, "ben").why, "tl_why_state");
    assert.ok(b.T.pay(s, "cash", 520).ok);
    assert.equal(b.T.sale(s).receipt, "T2-000001");
    const old = a.sell(["BREAD"]);
    a.T.hold(old);
    clock.t += 24 * H;
    assert.equal(a.T.held().length, 0);
    assert.equal(b.T.bring(a.T, old, "ben").why, "tl_why_late");
    assert.ok(a.T.sale(old));
});
test("POS-10: lay-by: paid in parts, handed over only when all of it is confirmed", () => {
    const { T, sell, clock } = till(), s = sell(["LAMP"]);
    assert.equal(T.layby(s, 6000, T0 + 30 * D).why, "tl_why_amount");
    assert.ok(T.layby(s, 2000, T0 + 30 * D).ok);
    assert.equal(T.hand(s).why, "tl_why_due");
    clock.t += 7 * D;
    const c = T.pay(s, "card", 4000).id;
    assert.equal(T.hand(s).why, "tl_why_due");
    assert.equal(tlDay([T]).sales, 0);
    assert.equal(tlDay([T]).waiting, 1);
    T.answer(s, c, "confirmed");
    assert.equal(T.sale(s).state, "paying");
    assert.ok(T.hand(s).ok);
    assert.equal(T.sale(s).state, "done");
    assert.equal(tlDay([T]).total, 6000);
});
test("POS-11: the drawer is counted blind, and a large difference needs its reason", () => {
    const { T, sell, clock } = till();
    clock.t += 60;
    const a = sell(["LAMP"]);
    T.pay(a, "cash", 6000);
    const b = sell(["BREAD"]);
    const c = T.pay(b, "card", 250).id;
    assert.equal(T.move("out", 1500, "ana", "Window cleaner").why, "tl_why_manager");
    T.move("out", 1500, "ana", "Window cleaner", "johnny");
    T.move("safe", 5000, "ana", "To the safe");
    assert.equal(T.move("safe", 99_999, "ana", "x").why, "tl_why_over");
    assert.deepEqual(T.peek(), { opened: T0, sales: 1 });
    assert.equal(T.count(9000, "ana").why, "tl_why_paying");
    T.answer(b, c, "confirmed");
    // 10000 + 6000 - 1500 - 5000 = 9500; counted 8900: 600 short, over 5.00.
    assert.equal(T.count(9500, "ana").why, "tl_why_counted");
    const { T: U, sell: su } = till();
    U.pay(su(["LAMP"]), "cash", 6000);
    U.move("out", 1500, "johnny", "Cleaner", "olga");
    U.move("safe", 5000, "ana", "Safe");
    let r = U.count(8900, "ana");
    assert.equal(r.why, "tl_why_reason");
    assert.equal(r.expected, 9500);
    assert.equal(r.diff, -600);
    r = U.count(8900, "ana", "A note may have stuck");
    assert.ok(r.ok);
    assert.equal(U.shift(), null);
    assert.equal(U.open("ana").why, "tl_why_shift");
});
test("POS-12: age is checked once, how and by whom is kept, never a birth date", () => {
    const { T, sell } = till(), s = sell(["WINE"], ["BREAD"]);
    assert.equal(T.ageNeeded(s), 18);
    assert.equal(T.pay(s, "cash", 1149).why, "tl_why_age");
    assert.ok(T.age(s, "id_seen", "ana").ok);
    assert.equal(T.ageNeeded(s), 0);
    assert.ok(T.pay(s, "cash", 1149).ok);
    assert.deepEqual(T.sale(s).ages, { WINE: "id_seen" });
    const r = sell(["WINE"], ["BREAD"]);
    T.age(r, "refused", "ana");
    assert.equal(T.total(r).total, 250);
    assert.ok(!/birth|born/i.test(JSON.stringify(T.sales) + JSON.stringify(T.facts)));
});
test("POS-13: an item is stopped at every till at once, also in a basket already open, and its buyers are found", () => {
    const clock = { t: T0 }, a = till({}, "T1", clock), b = till({}, "T2", clock), sold = a.sell(["MILK", 3000]);
    a.T.pay(sold, "cash", 357);
    a.T.giveBack(sold, { [a.T.sale(sold).lines[0].id]: 1000 }, "ben", "Sour");
    const open = b.sell(["MILK"]);
    assert.equal(a.T.stop("MILK", "ana", "Glass").why, "tl_why_manager");
    assert.ok(a.T.stop("MILK", "johnny", "Glass").ok);
    b.T.hear(a.T.stopped);
    assert.equal(b.T.add(open, "MILK").why, "tl_why_stopped");
    assert.equal(b.T.pay(open, "cash", 119).why, "tl_why_stopped");
    assert.deepEqual(a.T.bought("MILK", 0), [{ receipt: "T1-000001", qty: 2000, day: T0 }]);
});
test("POS-14: a whole day with no network: two tills join later, in any order, and nothing counts twice", () => {
    const clock = { t: T0 }, a = till({}, "T1", clock), b = till({}, "T2", clock);
    for (let i = 0; i < 40; i++) {
        clock.t += 60;
        a.T.pay(a.sell(["BREAD", 2000]), "cash", 500);
        b.T.pay(b.sell(["LAMP"]), "cash", 6000);
    }
    // 40 x 500 + 40 x 6000 = 260000; the lamps hold 1000 tax each.
    const d = tlDay([a.T, b.T]);
    assert.equal(d.sales, 80);
    assert.equal(d.total, 260_000);
    assert.equal(d.tax, 40_000);
    assert.deepEqual(tlDay([b.T, a.T, b.T, a.T]), d);
    assert.equal(new Set([...a.T.sales, ...b.T.sales].map((s) => s.receipt)).size, 80);
});
test("POS-15: practice looks the same and never reaches a figure, a receipt number or the drawer", () => {
    const { T, sell } = till();
    T.practice = true;
    const s = sell(["LAMP"]);
    T.pay(s, "cash", 6000);
    assert.equal(T.sale(s).receipt, "T1-P");
    T.practice = false;
    T.pay(sell(["BREAD"]), "cash", 250);
    assert.equal(tlDay([T]).total, 250);
    assert.equal(T.sales.at(-1).receipt, "T1-000001");
    assert.equal(T.count(10_250, "ana").diff, 0);
});
test("POS-16: signs for a manager: only on enough sales, beside the others, and in words that accuse nobody", () => {
    const F = [], put = (by, what, n) => { for (let i = 0; i < n; i++)
        F.push({ id: `${by}${what}${i}`, till: "T1", at: T0, by, what }); };
    put("ana", "sale", 100);
    put("ben", "sale", 200);
    put("cy", "sale", 100);
    put("new", "sale", 10);
    put("new", "voids", 9);
    put("ana", "voids", 12);
    put("ben", "voids", 6);
    put("cy", "voids", 3);
    // Ana: the others 9 in 300 sales; (9+1) x 3 x 100 / 300 = 10; 12 is over. Ben: 15 in 200; 16 x 3 x 200 / 200 = 48. New: too few sales.
    assert.deepEqual(tlSigns(F, T0), [{ person: "ana", sign: "voids", times: 12, most: 10 }]);
    assert.deepEqual(tlSigns(F, T0 + 31 * D), []);
});
test("POS-17: self-scanning: weight, things taken off and age are looked at; the rest by a fair draw", () => {
    const { T } = till(), s = T.open("shopper", { self: true }).id;
    T.add(s, "BREAD", 4000);
    const l = T.sale(s).lines[0].id, x = T.sale(s), q = { draw: 9999, new_shopper: false, age: false };
    assert.equal(tlLook(x, q), null);
    assert.equal(tlLook(x, { ...q, draw: 499 }), "drawn");
    assert.equal(tlLook(x, { ...q, draw: 500 }), null);
    assert.equal(tlLook(x, { ...q, draw: 1999, new_shopper: true }), "drawn");
    assert.equal(tlLook(x, { ...q, grams: { told: 2000, weighed: 2031 } }), "weight");
    assert.equal(tlLook(x, { ...q, grams: { told: 2000, weighed: 2030 } }), null);
    assert.equal(tlLook(x, { ...q, age: true }), "age");
    for (let i = 0; i < 3; i++)
        T.less(s, l, 1000, "shopper");
    assert.equal(tlLook(x, q), "taken_off");
});
const MENU = [{ sku: "SOUP", name: "Soup", station: "hot", course: 1, allergens: ["milk"] }, { sku: "BURGER", name: "Burger", station: "grill", course: 2, allergens: ["gluten"], choices: [{ id: "cook", least: 1, most: 1, options: [{ id: "medium", price: 0 }, { id: "well", price: 0 }] }, { id: "side", least: 1, most: 1, options: [{ id: "fries", price: 0, choices: [{ id: "sauce", least: 0, most: 2, options: [{ id: "mayo", price: 50 }, { id: "chili", price: 60 }] }] }, { id: "salad", price: 200 }] }] }, { sku: "FISH", name: "Fish", station: "grill", course: 2 }, { sku: "BOTTLE", name: "Water", station: "bar", course: 1, allergens: [] }];
function room() { const clock = { t: T0 }, pr = { SOUP: 700, BURGER: 1500, FISH: 2100, BOTTLE: 500 }; return { R: new LiveTables(MENU, (s) => pr[s] ?? null, () => clock.t, { bp: 1000, from_guests: 3 }), clock }; }
test("POS-18: a table of three: choices inside choices, courses, stations, an allergy, and a dish that ran out", () => {
    const { R, clock } = room(), t = R.open("7", 3, "ana").id;
    assert.equal(R.open("7", 2, "ben").why, "tl_why_table");
    assert.equal(R.order(t, "BURGER", 1).why, "tl_why_choice");
    const b = R.order(t, "BURGER", 1, { choices: { cook: ["well"], side: ["fries"], "side/fries/sauce": ["mayo", "chili"] } }).id;
    assert.equal(R.order(t, "BURGER", 1, { choices: { cook: ["well"], side: ["salad"], "side/fries/sauce": ["mayo"] } }).why, "tl_why_choice");
    const s = R.order(t, "SOUP", 2).id;
    R.allergy(t, 2, ["milk"]);
    const T = R.get(t);
    assert.equal(T.dishes[0].price, 1610);
    assert.deepEqual(T.dishes[1].warn, ["milk"]);
    assert.deepEqual(R.order(t, "FISH", 2).warn, ["ask_kitchen"]);
    assert.deepEqual(R.order(t, "BOTTLE", 0).warn, []);
    assert.equal(R.next(t), 1);
    const k = R.send(t, 1);
    assert.deepEqual(Object.keys(k).sort(), ["bar", "hot"]);
    assert.deepEqual(R.send(t, 1), {});
    assert.equal(R.next(t), null);
    clock.t += 9 * 60 + 59;
    assert.equal(R.station("hot")[0].minutes, 9);
    for (const d of T.dishes.filter((x) => x.state === "sent")) {
        R.ready(d.id);
        R.serve(d.id);
    }
    assert.equal(R.next(t), 2);
    assert.ok(R.off(t, b, "ana").ok);
    assert.equal(R.off(t, s, "ana").why, "tl_why_manager");
    assert.equal(R.off(t, s, "johnny", { id: "johnny", manager: true }).why, "tl_why_own");
    R.out["FISH"] = true;
    assert.equal(R.order(t, "FISH", 3).why, "tl_why_out");
});
test("POS-19: two tables become one, and the bill splits four ways to the last coin", () => {
    const { R } = room(), a = R.open("1", 2, "ana").id, b = R.open("2", 1, "ana").id;
    R.allergy(b, 1, ["gluten"]);
    R.order(a, "SOUP", 1);
    R.order(a, "FISH", 2);
    R.order(b, "SOUP", 1);
    R.order(b, "BOTTLE", 0);
    assert.ok(R.join(a, b).ok);
    const T = R.get(a);
    assert.equal(T.guests, 3);
    assert.deepEqual(T.allergies, { 3: ["gluten"] });
    assert.equal(R.split(a, "even", { parts: 3 }).why, "tl_why_waiting");
    R.send(a, 1);
    R.send(a, 2);
    // 700 + 2100 + 700 + 500 = 4000, and 10% from three guests: 4400. In three: goods 1334, 1333, 1333; service 134, 133, 133.
    assert.deepEqual(R.owed(a), { goods: 4000, service: 400, total: 4400 });
    assert.deepEqual(R.split(a, "even", { parts: 3 }).bills.map((x) => x.amount), [1468, 1466, 1466]);
    // Seats: 700, 2100, 700 and the water 167, 167, 166: 867, 2267, 866. Service 86.7, 226.7, 86.6: 86, 226, 86 leaves 2 for the two largest rests.
    assert.deepEqual(R.split(a, "seats").bills.map((x) => x.amount), [954, 2494, 952]);
    const d = T.dishes.map((x) => x.id);
    assert.equal(R.split(a, "lines", { lines: [[d[0]], [d[0], d[1], d[2]]] }).why, "tl_why_split");
    assert.deepEqual(R.split(a, "lines", { lines: [[d[0], d[2]], [d[1], d[3]]] }).bills.map((x) => x.amount), [1540, 2860]);
    assert.equal(R.split(a, "amounts", { amounts: [2000, 2000] }).why, "tl_why_split");
    const g = R.split(a, "amounts", { amounts: [2000, 2400] }).bills;
    assert.ok(R.paid(a, g[0].id, 300).ok);
    assert.equal(R.unsplit(a).why, "tl_why_state");
    assert.ok(R.paid(a, g[1].id, 401).ok);
    assert.equal(R.get(a), null);
    // Tips 701 by minutes and weight: 480 x 2 : 240 x 1 : 300 x 1 = 960 : 240 : 300 of 1500 -> 448.64, 112.16, 140.2: one left goes to .64.
    const tips = R.tips(T0, T0 + 1);
    assert.equal(tips, 701);
    assert.deepEqual(tbTips(tips, [{ person: "ana", minutes: 480, weight: 2 }, { person: "ben", minutes: 240 }, { person: "cy", minutes: 300 }, { person: "off", minutes: 0 }], "hours"), { ana: 449, ben: 112, cy: 140 });
    assert.deepEqual(tbTips(701, [{ person: "ana", minutes: 1 }, { person: "ben", minutes: 9 }], "even"), { ana: 351, ben: 350 });
});
test("POS-20: a big basket with many offers on the busiest day: exact to the last coin, never slower than a person", () => {
    let seed = 7;
    const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
    let slow = 0;
    for (let r = 0; r < 300; r++) {
        const lines = Array.from({ length: 1 + rnd(40) }, (_, i) => L(`l${i}`, `S${rnd(12)}`, 1000 * (1 + rnd(4)), 50 + rnd(2000), { group: `g${rnd(4)}`, tax: ["", "std"][rnd(2)], deposit: rnd(3) ? 0 : 25 }));
        const offers = Array.from({ length: rnd(9) }, (_, i) => { const k = rnd(6), g = { groups: [`g${rnd(4)}`] }; return k === 0 ? OF(`o${i}`, "n_for", { ...g, n: 3, price: 300 + rnd(900) }) : k === 1 ? OF(`o${i}`, "n_pay", { ...g, n: 3, pay: 2 }) : k === 2 ? OF(`o${i}`, "percent", { ...g, bp: 100 * (1 + rnd(40)) }) : k === 3 ? OF(`o${i}`, "amount", { skus: [`S${rnd(12)}`], off: 1 + rnd(80) }) : k === 4 ? OF(`o${i}`, "together", { skus: [`S${rnd(12)}`], with: [`S${rnd(12)}`], price: 100 + rnd(900) }) : OF(`o${i}`, "spend", { least: 5000, off: 300 }); });
        const t0 = performance.now(), t = tpTotal(lines, offers, ASK, { included: true, bp: { std: 1925 } });
        slow = Math.max(slow, performance.now() - t0);
        assert.equal(t.goods - t.off - t.hand + t.deposits, t.total);
        assert.equal(t.lines.reduce((a, l) => a + l.net, 0) + t.deposits, t.total);
        assert.equal(Object.values(t.offers).reduce((a, b) => a + b, 0), t.off);
        assert.ok(t.lines.every((l) => l.net >= 0 && l.off >= 0));
        for (const o of offers)
            assert.ok(tpTotal(lines, [o], ASK).off <= t.off + (offers.some((x) => x.kind === "spend") ? 300 : 0));
    }
    assert.ok(slow < 400, `slowest ${Math.round(slow)} ms`);
    console.log(`slowest basket ${Math.round(slow)} ms`);
});
