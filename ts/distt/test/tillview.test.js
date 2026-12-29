/** LynkPOS's office pages drawn from the real till: an empty shop, a labelled sample on every page, and the acts worked by hand. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ivMoney } from "../src/invview.js";
import { TL_PAGES, TillView } from "../src/tillview.js";
const W = JSON.parse(readFileSync(new URL("../../../web/office/strings.en.json", import.meta.url), "utf8")), F = JSON.parse(readFileSync(new URL("../../../web/fields/strings.en.json", import.meta.url), "utf8"));
const t = (k, v = {}) => (W[k] ?? F[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (m, x) => (x in v ? String(v[x]) : m));
const view = (cur = "EUR") => new TillView({ t, icon: () => "", today: "2027-03-05", money: (n, c) => new Intl.NumberFormat("en", { style: "currency", currency: c }).format(n / (c === "RWF" ? 1 : 100)), currency: () => cur });
const clean = (h, p) => assert.ok(!/MISSING:|undefined|NaN|\{\w+\}/.test(h), `${p}: ${h.match(/.{30}(MISSING:\w+|undefined|NaN|\{\w+\}).{20}/)?.[0]}`);
test("an empty shop says what to do first, and the sample is labelled on every page in both kinds of money", () => {
    for (const cur of ["EUR", "RWF"]) {
        const v = view(cur);
        for (const p of TL_PAGES) {
            const h = v.draw(p);
            clean(h, p);
            assert.ok(!h.includes(W["tl_sample_on"]));
        }
        v.act("of:tl:sample");
        for (const p of TL_PAGES) {
            const h = v.draw(p);
            clean(h, p);
            assert.ok(h.includes(W["tl_sample_on"]), p);
        }
    }
    const v = view();
    v.act("of:tl:sample");
    const d = v.O.day(); // breads 3 for 6.00 and one 2.50, two milks 2.40; oil 6.00; two wines 18.00 and a bread 2.50; two juices 6.00
    assert.equal(d.total, 1090 + 600 + 2050 + 600);
    assert.equal(d.off, 150);
    assert.equal(d.back, 120);
    assert.equal(d.sales, 4);
    const h = v.draw("tl_day");
    assert.ok(h.includes("€43.40"));
    assert.ok(h.includes("-€0.50"), "the second drawer is fifty cents short");
});
test("items are typed in a table: a good row is kept, a wrong one keeps its reason, and only the owner or a manager may", () => {
    const v = view(), g = (r, k, x) => v.input(`of:tl:grid:it:${r}:${k}`, x);
    v.draw("tl_items");
    g(0, "sku", "TEA");
    g(0, "name", "Tea");
    g(0, "price", "2.40");
    g(1, "sku", "CAKE");
    g(1, "name", "Cake");
    g(1, "price", "x");
    v.input("of:tl:who", "u-amina");
    v.act("of:tl:items");
    assert.equal(v.O.shop.items.length, 0);
    v.input("of:tl:who", "u-jean");
    v.act("of:tl:items");
    assert.deepEqual(v.O.shop.items.map((x) => x.sku), ["TEA"]);
    assert.ok(v.draw("tl_items").includes("Cake"));
    v.input("of:tl:f:psku", "TEA");
    v.input("of:tl:f:pprice", "2.60");
    v.input("of:tl:f:pfrom", "2027-03-01");
    v.act("of:tl:price");
    assert.equal(v.note.ok, false, "a price never starts in the past");
    v.input("of:tl:f:pfrom", "2027-03-12");
    v.act("of:tl:price");
    assert.equal(v.O.coming().length, 1);
    assert.ok(v.draw("tl_items").includes("€2.60"));
});
test("an offer of every kind is made from its own fields, and tried on the practice till, which is never counted", () => {
    const v = view();
    v.act("of:tl:sample");
    const f = (k, x) => { v.input(`of:tl:f:${k}`, x); }, before = v.O.day().total;
    const make = (name, kind, o) => { f("kind", kind); v.draw("tl_offers"); f("oname", name); f("osku", ""); f("ofrom", ""); f("oto", "2027-03-20"); f("ohours", ""); f("ocode", ""); for (const [k, x] of Object.entries(o))
        f(k, x); v.act("of:tl:offer"); assert.equal(v.note.ok, true, `${name}: ${v.note.text}`); };
    make("A", "n_pay", { osku: "WINE", n: "3", opay: "2" });
    make("B", "percent", { osku: "OIL", obp: "10", ocode: "OIL10" });
    make("C", "amount", { osku: "JUICE", ooff: "0.50" });
    make("D", "together", { osku: "BREAD", owith: "JUICE", oprice: "4.00" });
    make("E", "spend", { oleast: "50", ooff: "5" });
    make("F", "n_for", { osku: "OIL", n: "2", oprice: "11" });
    clean(v.draw("tl_offers"), "offers");
    f("oname", "A");
    f("oto", "2027-03-20");
    v.act("of:tl:offer");
    assert.equal(v.note.ok, false, "a name twice");
    f("oname", "G");
    f("ohours", "sixteen");
    v.act("of:tl:offer");
    assert.equal(v.note.text, W["tl_why_hours"]);
    v.draw("tl_try");
    f("sku", "WINE");
    f("qty", "3");
    v.act("of:tl:add");
    let h = v.draw("tl_try");
    assert.ok(h.includes("must be 18 or older"));
    assert.ok(h.includes("€18.00"), "three wines, two paid: 18.00");
    v.act("of:tl:age:id_seen");
    v.draw("tl_try");
    f("way", "cash");
    f("pay", "20");
    v.act("of:tl:pay");
    assert.ok(v.note.text.includes("€2.00"));
    h = v.draw("tl_try");
    assert.ok(h.includes(W["tl_take_back"]));
    const line = v.T.sale(v.sale).lines[0].id;
    f("why", "Damaged");
    v.act(`of:tl:back:${line}`);
    assert.ok(v.note.text.includes("€6.00"), "one of three goes back at what it cost: 6.00");
    assert.equal(v.O.day().total, before);
    v.act("of:tl:new");
    v.draw("tl_try");
    f("sku", "MILK");
    v.act("of:tl:add");
    assert.equal(v.note.text, W["tl_why_stopped"]);
});
test("rules only get stricter, a stopped item shows its receipts, and tips are shared to the last cent", () => {
    const v = view();
    v.act("of:tl:sample");
    const f = (k, x) => { v.input(`of:tl:f:${k}`, x); };
    v.draw("tl_rules");
    f("lc", "99");
    v.act("of:tl:limits");
    assert.equal(v.note.text, W["tl_why_stricter"]);
    f("lc", "3");
    v.act("of:tl:limits");
    assert.equal(v.O.limitsNow().cashier_bp, 300);
    f("coin", "0.05");
    v.act("of:tl:coin");
    assert.equal(v.O.shop.cash_step, 5);
    v.act("of:tl:seen:MILK");
    assert.match(v.draw("tl_rules"), /T1-/);
    v.input("of:tl:who", "u-jean");
    v.act("of:tl:free:MILK");
    assert.ok(v.O.stops["MILK"], "who stopped it does not free it");
    v.input("of:tl:who", "u-owner");
    v.act("of:tl:free:MILK");
    assert.equal(v.O.stops["MILK"], undefined);
    v.draw("tl_tables");
    for (const [i, [n, m]] of [["Ana", "480"], ["Ben", "240"], ["Eve", "240"]].entries()) {
        v.act("of:tl:grid:ti:add");
        v.input(`of:tl:grid:ti:${i}:name`, n);
        v.input(`of:tl:grid:ti:${i}:minutes`, m);
    }
    f("tip", "100.01");
    v.act("of:tl:tips");
    const h = v.draw("tl_tables");
    assert.ok(h.includes("€50.01") && h.includes("€25.00"));
    clean(h, "tips");
});
test("less than one whole unit below nothing shows one minus sign", () => { assert.equal(ivMoney(-50, "USD"), "-0.50 USD"); assert.equal(ivMoney(-150, "USD"), "-1.50 USD"); assert.equal(ivMoney(0, "USD"), "0.00 USD"); });
