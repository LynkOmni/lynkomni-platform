/** The tables part on one till: money expected by hand beside each figure. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { TablePart } from "../src/tablepart.js";
import { TillCart, tcItem, tcShop } from "../src/tillcart.js";
import { LiveTill } from "../src/tilllive.js";
const I = [{ id: "bread", name: "bread", price: 1000, category: "food", station: "kitchen", course: 1, allergens: ["gluten"] }, { id: "soup", name: "soup", price: 2500, category: "food", station: "kitchen", course: 1, allergens: ["milk"] },
    { id: "chicken", name: "chicken", price: 6000, category: "food", station: "kitchen", course: 2, choices: [{ id: "with", least: 1, most: 1, options: [{ id: "rice", price: 0 }, { id: "chips", price: 500 }] }] }, { id: "juice", name: "juice", price: 1500, category: "drinks", station: "bar", course: 1, allergens: [] }];
const SV = { id: "sv", name: "service", price: 0, category: "service", no_offers: true };
function house(limit = null) {
    let n = 0, now = 1_000_000;
    const log = [], pays = [];
    let second = null, sale = "";
    const till = new LiveTill(tcShop({ items: [...I, SV], people: [{ person: "w", role: "cashier" }, { person: "m", role: "manager" }], currency: "XAF", offers: [{ id: "three", kind: "n_for", from: 0, to: 9e9, skus: ["bread"], n: 3, price: 2400 }] }), "T", () => now);
    const cart = new TillCart(till, () => [...I, SV], () => "w");
    const p = new TablePart(cart, I.map(tcItem), (s) => I.find((x) => x.id === s)?.price ?? null, { t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, icon: () => "", money: String, name: (x) => x, clock: String, now: () => now, who: () => "w", id: () => `u${++n}`, limits: () => ({ tables: limit, split: true }), emit: (a, b) => { log.push([a, b]); }, second: (run) => { second = run; }, manager: (x) => x === "m", pay: (x) => { pays.push(x); }, resumed: (c) => { sale = c; }, service: "sv" }, { bp: 1000, from_guests: 6 });
    const go = (...a) => { for (const x of a)
        p.act(`tb:${x}`); };
    const cash = (id, amount) => { p.began(id); assert.ok(cart.took({ payment_id: id, method: "cash", amount }, amount)); p.answered(id, true); };
    const dishes = () => p.tables.tables.at(-1).dishes;
    return { p, cart, till, log, pays, go, cash, dishes, later: (s) => { now += s; }, second: () => second, sale: () => sale };
}
test("a table of two: seats, a warning, tickets by station, each guest pays their own, the table closes with its last bill", () => {
    const h = house();
    h.go("new", "label:4", "guests:2", "open");
    assert.deepEqual(h.log[0], ["TableOpened", { table_id: "u1", table_label: "4", covers: 2 }]);
    h.go("allergy", "seat:2", "allergen:milk", "totable", "seat:1", "dish:juice", "seat:2", "dish:soup");
    assert.deepEqual(h.dishes()[1].warn, ["milk"]);
    assert.match(h.p.html(), /tb_warn/);
    h.go("course:2", "dish:chicken");
    assert.match(h.p.html(), /tb:opt:with:chips/);
    h.go("opt:with:chips");
    assert.equal(h.dishes()[2].price, 6500);
    h.go("bill");
    assert.match(h.p.html(), /tb_why_waiting/, "nothing is billed before the kitchen has it");
    h.go("send:1", "send:2");
    const T = h.log.filter((x) => x[0] === "OrderSentToKitchen");
    assert.equal(T.length, 3, "bar and kitchen each get their own, then the second course");
    assert.match(JSON.stringify(T[1][1]), /tb_warn/);
    assert.match(h.p.kitchenHtml(), /tb_s_bar/);
    h.go(`ready:${h.dishes()[1].id}`);
    assert.deepEqual(h.log.at(-1)[1], { order_id: T[1][1].order_id, line_no: 1 });
    h.go("go:t1", `serve:${h.dishes()[1].id}`, "bill", "how:seats");
    const b = h.p.tables.get("t1").bills;
    assert.deepEqual(b.map((x) => x.amount), [1500, 9000]); /* juice 1500; soup 2500 + chicken 6500 */
    h.go(`pay:${b[0].id}`);
    assert.equal(h.pays[0], 1500);
    h.cash("p1", 1500);
    assert.equal(h.cart.due(), 9000);
    assert.equal(h.p.view, "bill");
    h.go("close");
    h.cart.add(I[0]);
    h.cart.hold();
    h.go("go:t1", `pay:${b[1].id}`);
    assert.equal(h.pays[1], 9000);
    h.cash("p2", 9000);
    assert.equal(h.p.view, "");
    assert.equal(h.log.at(-1)[0], "TableClosed");
    assert.equal(h.cart.sale().state, "done");
    assert.equal(h.cart.sale().total.total, 10500);
});
test("offers and the service charge come into the bill, shared to the last coin", () => {
    const h = house();
    h.go("new", "guests:6", "open");
    for (let i = 0; i < 4; i++)
        h.go("dish:bread");
    h.go("send:1", "bill");
    // 4 breads 4000, three for 2400 gives 600 off: 3400; service 10 % = 340; together 3740
    assert.equal(h.p.tables.owed("t1").total, 3740);
    assert.equal(h.cart.total(), 3740);
    assert.match(h.p.html(), /-600/);
    h.go("how:even");
    const b = h.p.tables.get("t1").bills.map((x) => x.amount);
    assert.equal(b.length, 6);
    assert.equal(b.reduce((x, y) => x + y, 0), 3740);
    assert.ok(Math.max(...b) - Math.min(...b) <= 2, String(b));
    h.go("totable", "dish:juice", "send:1", "bill");
    assert.equal(h.p.tables.owed("t1").total, 5390); /* 3400 + 1500 = 4900, and 490 */
    assert.equal(h.cart.total(), 5390);
});
test("a refused payment leaves the bill open; what waits for its provider cannot be paid twice, also after Lock", () => {
    const h = house();
    h.go("new", "open", "dish:juice", "send:1", "bill");
    const b = h.p.tables.get("t1").bills[0];
    const pay = (id) => { h.go("go:t1", `pay:${b.id}`); h.p.began(id); assert.ok(h.cart.took({ payment_id: id, method: "card", amount: 1500 })); };
    pay("c1");
    h.p.shut();
    h.go("go:t1");
    assert.equal(h.p.view, "bill");
    assert.doesNotMatch(h.p.html(), /tb:pay:/);
    h.cart.answered("c1", false);
    h.p.answered("c1", false);
    assert.match(h.p.html(), /tb:pay:/);
    pay("c2");
    h.cart.answered("c2", true);
    h.p.answered("c2", true);
    assert.equal(h.p.open(), 0);
});
test("taking off what the kitchen has needs a manager; a sale at the counter is held, not lost; the plan's limit holds", () => {
    const h = house(1);
    h.cart.add(I[0]);
    h.go("new", "open", "dish:soup", "send:1", `off:${"d2"}`);
    const d = h.dishes()[0];
    h.go(`off:${d.id}`);
    assert.equal(d.state, "sent");
    assert.ok(h.second());
    assert.equal(h.second()("m").ok, true);
    assert.equal(d.state, "off");
    h.go("dish:juice", "send:1", "bill");
    assert.equal(h.till.held().length, 1);
    assert.equal(h.cart.total(), 1500);
    assert.equal(h.p.mayOpen(), false);
    h.go("close", "new", "open");
    assert.equal(h.p.open(), 1);
});
test("dishes chosen for two bills, moving and joining, and an empty table closed", () => {
    const h = house();
    h.go("new", "label:1", "open", "dish:juice", "dish:soup", "dish:bread", "send:1", "bill", "how:lines");
    assert.match(h.p.html(), /disabled data-why="tb_why_two"/);
    const [a, b, c] = h.dishes();
    h.go(`mine:${b.id}`, "splitlines");
    assert.deepEqual(h.p.tables.get("t1").bills.map((x) => x.amount), [2500, 2500]);
    assert.ok(a && c);
    h.go("totable", "moveto:9");
    assert.deepEqual(h.p.tables.get("t1").names, ["9"]);
    h.go("close", "new", "label:2", "guests:1", "open");
    const t2 = h.p.tables.tables.at(-1).id;
    h.go("dish:juice", "close", "go:t1", `joinwith:${t2}`);
    assert.equal(h.p.tables.get("t1").guests, 3);
    assert.equal(h.p.open(), 1);
    h.go("close", "new", "open", "closetable");
    assert.equal(h.p.open(), 1);
});
