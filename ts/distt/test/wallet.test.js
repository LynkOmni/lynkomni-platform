import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MyWallet, WL_GIFT, wlSample } from "../src/mywallet.js";
import { LiveTrip, wlStaffItem, wlStillWaiting, wlTrip } from "../src/walletlive.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/wallet.v1.json", import.meta.url), "utf8"));
test("a trip's sum is the cloud's own", () => {
    for (const c of V.trips) {
        assert.deepEqual(wlTrip(c.lines), c.is);
        for (const l of c.lines)
            assert.equal(wlStaffItem(l), l.staff);
    }
    for (const [a, b, n] of V.waiting)
        assert.equal(wlStillWaiting(a, b), n);
});
test("a trip: scan, staff, a changed price, paying", () => {
    const items = [{ code: "111", name: "a", price: 200 }, { code: "222", name: "b", price: 400, unit: "kg" }, { code: "333", name: "c", price: 1200, age: true }], T = new LiveTrip("s", () => items);
    assert.deepEqual([T.ready(), T.scan("000111"), T.scan("111"), T.scan("999"), T.scan("000"), T.scan("111", 1500), T.scan("111", 100000)], ["empty", "ok", "ok", "unknown", "unknown", "number", "number"]);
    assert.equal(T.sum().total, 400);
    T.scan("222");
    assert.deepEqual([T.ready(), T.staffOk("222"), T.staffOk("222", 750), T.ready(), T.sum().total], ["staff", false, true, "ok", 700]); // 2 x 200 + 0.75 x 400
    T.scan("333");
    T.staffOk("333");
    assert.equal(T.ready(), "ok");
    T.scan("333");
    assert.deepEqual([T.lines[2].qty, T.ready()], [2000, "staff"]);
    T.scan("333", 0);
    items[0].price = 250;
    assert.deepEqual([T.ready(), T.sum().total, T.ready()], ["changed", 800, "ok"]);
    assert.equal(T.paid("1", false), false);
    T.state = "paying";
    assert.equal(T.scan("111"), "state");
    assert.ok(T.paid("123456", true));
});
const page = (online = true) => { const paid = [], w = new MyWallet({ t: (k, v) => k + (v ? JSON.stringify(v) : ""), icon: () => "", today: () => "2027-01-10", lang: () => "en", prefix: "w:", online: () => online, money: (n) => `$${n}` }, { code: () => "123456", gift: () => "abc", look: () => true, later: (f) => f(), pay: (n) => paid.push(n) }, wlSample(100)); return { w, paid }; };
test("the wallet: show, send, take back, open a gift, cancel an order", () => {
    const { w } = page(), h = () => w.walletHtml();
    w.act("w:show:c1");
    assert.match(h(), /123456/);
    w.act("w:send:c1");
    assert.doesNotMatch(h(), /123456/);
    w.input("w:words:c1", "x".repeat(201));
    w.act("w:make:c1");
    assert.match(h(), /wl_why_long/);
    w.input("w:words:c1", "Hi <b>");
    w.act("w:make:c1");
    assert.ok(h().includes(`${WL_GIFT}abc`));
    assert.doesNotMatch(h(), /data-act="w:show:c1"/);
    w.act("w:back:c1");
    assert.ok(!h().includes(`${WL_GIFT}abc`));
    w.input("w:gift", "nope");
    w.act("w:look");
    assert.match(h(), /wl_why_gift/);
    w.input("w:gift", `${WL_GIFT}SAMPLE-GIFT`);
    w.act("w:look");
    assert.match(h(), /\$1500/);
    w.act("w:keep");
    assert.equal(w.d.cards.length, 3);
    w.act("w:drop:o1");
    assert.equal(w.d.orders.length, 2);
    w.act("w:drop:o1");
    assert.equal(w.d.orders.length, 1);
    w.act("w:drop:o2");
    w.act("w:drop:o2");
    assert.equal(w.d.orders.length, 1, "goods that are ready are not cancelled here");
    const off = page(false).w;
    off.act("w:show:c1");
    assert.match(off.walletHtml(), /rw_why_offline/);
});
test("shopping: from the shelf to the door", () => {
    const { w, paid } = page(), s = () => w.shoppingHtml();
    w.act("w:begin:corner");
    w.act("w:pay");
    assert.match(s(), /wl_why_empty/);
    w.input("w:item", "12");
    w.act("w:add");
    assert.match(s(), /wl_why_unknown/);
    w.act("w:more:4006381333931");
    w.act("w:more:4000417025005");
    assert.equal(w.act("w:pay"), "pay");
    assert.deepEqual(paid, [500]); // 200 + 0.75 x 400
    w.answered(false);
    assert.match(s(), /wl_bag/);
    w.act("w:cash");
    assert.match(s(), /123456/);
    assert.match(s(), /wl_look/);
    w.act("w:left");
    assert.match(s(), /wl_out/);
    w.act("w:new");
    assert.equal(w.trip, null);
});
