/** The basket every selling device shares (ts/src/tillcart.ts) on the till's own rules: worked by hand. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { asciiDigits } from "../src/codefield.js";
import { StaffLock } from "../src/devicekit.js";
import { salePayload } from "../src/pos.js";
import { TillCart, tcShop } from "../src/tillcart.js";
import { LiveTill } from "../src/tilllive.js";
import { TillPart } from "../src/tillpart.js";
const W = Object.assign({}, ...["pos", "shell", "fields"].map((d) => JSON.parse(readFileSync(new URL(`../../../web/${d}/strings.en.json`, import.meta.url), "utf8"))));
const t = (k, v = {}) => (W[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (m, x) => (x in v ? String(v[x]) : m));
const I = [{ id: "bread", name: "Bread", price: 1000, category: "food" }, { id: "oil", name: "Oil", price: 3200, category: "food" }, { id: "wine", name: "Wine", price: 8000, category: "drinks", age: 18 }];
const kit = () => {
    const S = new StaffLock([{ person: "c1", name: "Aline", role: "cashier", pin: "1234", duress: "8642" }, { person: "m1", name: "Eric", role: "manager", pin: "2580" }]), who = { id: "c1" }, clock = { at: 1_800_000_000 }, back = [];
    const T = new LiveTill(tcShop({ items: I, people: S.staff, currency: "XAF", offers: [{ id: "Three", kind: "n_for", from: 0, to: 9e9, skus: ["bread"], n: 3, price: 2400 }, { id: "SAVE10", kind: "percent", from: 0, to: 9e9, bp: 1000, code: "SAVE10" }] }), "CT", () => clock.at), C = new TillCart(T, () => I, () => who.id);
    return { C, T, back, who, clock, P: new TillPart(C, { t, icon: () => "", money: (n) => `${n}`, name: (x) => x, staff: S, who: () => who.id, now: () => clock.at, clock: () => "10:00", decimals: () => 0, digits: asciiDigits, gaveBack: (...x) => { back.push(x); } }) };
};
const pin = (P, d) => { for (const c of d)
    P.act(`pin:${c}`); };
test("the devices' own basket carries the offers into the sale: three breads 2400, a fourth at its price", () => {
    const { C } = kit();
    C.add(I[0], 4000);
    C.add(I[1]);
    const p = salePayload(C, "s", "CT-1", "XAF"); // 2400 + 1000 + 3200
    assert.equal(C.total(), 6600);
    assert.equal(p.total, 6600);
    assert.equal(p.discount_total, 600);
    assert.deepEqual(p.lines.map((l) => l.line_total), [3400, 3200]);
    assert.deepEqual(C.offers(), [["Three", 600]]);
    assert.equal(C.count(), 5);
    C.setQty("bread", 2000);
    assert.equal(C.total(), 5200);
    C.setQty("bread", 0);
    assert.equal(C.lines().length, 1);
    C.clear();
    assert.equal(C.lines().length, 0);
    assert.equal(C.total(), 0);
});
test("a buyer's age is asked before anything is paid, a refusal takes the goods out, and a stopped item blocks an open basket", () => {
    const { C, P, T } = kit();
    C.add(I[2]);
    C.add(I[0]);
    assert.ok(P.blocked());
    assert.equal(P.ready(), false);
    assert.ok(P.html().includes("18 or older"));
    assert.equal(C.took({ payment_id: "p", method: "cash", amount: 9000 }), false);
    assert.equal(P.refused(), W["tp_why_age"]);
    P.act("tp:age:refused");
    assert.deepEqual(C.lines().map((l) => l.product.id), ["bread"]);
    assert.equal(P.blocked(), false);
    assert.equal(P.goesOn(), false);
    assert.equal(P.view, "");
    T.stop("bread", "m1", "x");
    assert.ok(P.blocked());
    assert.equal(P.ready(), false);
    assert.ok(P.html().includes(W["tp_why_stopped"]));
    P.act("tp:out:bread");
    assert.equal(P.blocked(), false);
    C.add(I[0]);
    assert.equal(P.refused(), W["tp_why_stopped"]);
});
test("a held basket is fetched once and the one being sold is kept too", () => {
    const { C, P, T } = kit();
    C.add(I[0]);
    P.act("tp:hold");
    assert.equal(C.lines().length, 0);
    C.add(I[1]);
    P.act("tp:open:held");
    const h = T.held()[0];
    assert.ok(P.html().includes("bread"));
    P.act(`tp:fetch:${h.id}`);
    assert.equal(C.lines()[0].product.id, "bread");
    assert.equal(T.held().length, 1);
    assert.equal(P.view, "");
});
test("a discount above the cashier's limit asks another person's own PIN; the cashier's PIN, or a wrong one, never opens it", () => {
    const { C, P } = kit();
    C.add(I[1]);
    P.act("tp:open:cut");
    P.act("tp:why:damaged");
    P.act("tp:give");
    assert.equal(C.total(), 2880); // 10% is the cashier's own: 3200 less 320
    P.act("tp:open:cut");
    P.act("tp:why:damaged");
    P.act("tp:bp:3000");
    P.act("tp:give");
    assert.equal(P.view, "yes");
    assert.equal(C.total(), 2880);
    const h = P.html();
    assert.ok(h.includes("Eric") && !h.includes("Aline"));
    P.act("staff:pick:m1");
    pin(P, "0000");
    assert.equal(P.view, "yes");
    pin(P, "2580");
    assert.equal(P.view, "");
    assert.equal(C.total(), 2240);
    assert.ok(!/MISSING:/.test(P.basketHtml()));
});
test("a code, and one sale paid in two ways: cash counts at once, the card on the provider's word, and a refusal leaves the rest to pay", () => {
    const { C, P, T } = kit();
    C.add(I[1]);
    P.act("tp:open:code");
    P.input("code", "save 10");
    P.act("tp:usecode");
    assert.equal(C.total(), 2880);
    P.input("part", "٨٨٠");
    assert.equal(P.takes(), 880);
    assert.ok(C.took({ payment_id: "a", method: "cash", amount: 880 }, 1000));
    P.took();
    assert.equal(C.due(), 2000);
    assert.ok(P.payHtml().includes("2000"));
    P.input("part", "2001");
    assert.equal(P.takes(), 0);
    P.input("part", "");
    assert.ok(C.took({ payment_id: "b", method: "card", amount: P.takes() }));
    assert.equal(C.due(), 0);
    assert.equal(C.sale().state, "paying");
    C.answered("b", false);
    assert.equal(C.due(), 2000);
    assert.ok(C.took({ payment_id: "c", method: "mobile_money", amount: 2000 }));
    C.answered("c", true);
    assert.equal(C.sale().state, "done");
    assert.equal(T.sales.filter((s) => s.state === "done").length, 1);
});
test("goods come back at what they really cost, with a second person on the seller's own sale, and never twice", () => {
    const { C, P, back } = kit();
    C.add(I[0], 3000);
    assert.ok(C.took({ payment_id: "a", method: "cash", amount: 2400 }, 2400));
    const id = C.id, line = C.sale().lines[0].id;
    C.clear();
    P.act("tp:open:back");
    P.act(`tp:sale:${id}`);
    P.act("tp:why:damaged");
    for (let k = 0; k < 3; k++) {
        P.act(`tp:take:${line}`);
        assert.equal(P.view, "yes");
        P.act("staff:pick:m1");
        pin(P, "2580");
        assert.equal(P.view, "back");
    }
    assert.deepEqual(back.map((x) => x[3]), [800, 800, 800]);
    assert.ok(P.html().includes(W["tp_all_back"]));
    P.act(`tp:take:${line}`);
    assert.equal(back.length, 3);
    for (const v of ["more", "held", "cut", "code", "back"]) {
        C.add(I[1]);
        P.act(`tp:open:${v}`);
        assert.ok(!/MISSING:|undefined|NaN/.test(P.html()), v);
    }
});
