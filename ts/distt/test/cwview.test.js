/** LynkChat's CHAT pages (ts/src/cwview.ts): what a person types and taps gives the real result, and what they type is never markup. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CW_PAGES } from "../src/cwview.js";
import { CwMoney } from "../src/cwmoney.js";
import { LiveInbox } from "../src/inboxlive.js";
const make = () => { const I = new LiveInbox(), v = new CwMoney({ currency: () => "USD", t: (k, x) => (x ? `${k} ${JSON.stringify(x)}` : k), icon: () => "", money: (m) => (m / 100).toFixed(2), today: "2026-12-14", lang: () => "en", inbox: () => I, now: () => Date.parse("2026-12-14T09:00:00Z") / 60_000, business: () => "Kivu Fresh Market" }); return { I, v, put: (k, x) => v.input(`of:cw:f:${k}`, x), tap: (a) => { assert.ok(v.act(`of:cw:${a}`), a); return v.note; } }; };
test("a code is made, a guest writes, and the message is in the team inbox", () => {
    const { I, v, put, tap } = make();
    assert.equal(tap("addlink").ok, false);
    put("name", "Front <b>door</b>");
    assert.ok(tap("addlink").ok);
    const h = v.draw("cht_reach");
    assert.ok(h.includes("<svg class=\"qr-code\"") && h.includes("Front &lt;b&gt;door") && !h.includes("<b>door"));
    assert.ok(tap(`guest:${v.reach.links[0].id}`).ok);
    assert.equal(I.messages.length, 1);
    assert.equal(v.use.used, 1);
});
test("an offer is answered with another price and agreed by both sides", () => {
    const { v, put, tap } = make();
    put("what", "Rice");
    put("price", "abc");
    assert.equal(tap("offer").ok, false);
    put("price", "45.5");
    for (const bad of ["", "12", "2026-02-30", "2026-12-13"]) {
        put("ends", bad);
        assert.equal(tap("offer").ok, false, bad);
    }
    put("ends", "2026-12-20");
    assert.ok(tap("offer").ok);
    const a = [...v.A.all.values()][0];
    assert.equal(a.versions[0].terms.price, 4_550);
    assert.ok(!v.draw("cht_deals").includes(`of:cw:yes:${a.id}`), "nobody says yes to their own offer");
    put("side", "customer");
    assert.ok(v.draw("cht_deals").includes(`of:cw:yes:${a.id}:1`));
    put("price", "40");
    assert.ok(tap(`counter:${a.id}`).ok);
    put("side", "shop");
    assert.equal(tap(`yes:${a.id}:1`).ok, false);
    assert.ok(tap(`yes:${a.id}:2`).ok);
    assert.equal(v.A.price(a.id, 0), 4_000);
});
test("a shared chat ends only when everyone has paid", () => {
    const { v, put, tap } = make();
    put("record", "Lunch");
    assert.ok(tap("open").ok);
    const id = [...v.S.chats.keys()][0];
    tap(`join:${id}`);
    tap(`add:${id}:p2`);
    assert.ok(tap(`agree:${id}`).ok);
    assert.equal(tap(`end:${id}`).ok, false);
    assert.ok(tap(`paid:${id}:p2`).ok);
    assert.ok(tap(`end:${id}`).ok);
    assert.ok(v.draw("cht_shared").includes("cw_ended"));
});
test("a warning says why, a look is checked, and every page draws", () => {
    const { v, put, tap } = make();
    put("msg", "I have paid");
    tap("check");
    assert.deepEqual(v.verdict.reasons, ["claims_paid", "no_payment"]);
    assert.ok(tap("look").ok);
    put("lname", "LynkSupport");
    assert.equal(tap("look").ok, false);
    put("lname", "Kivu");
    put("colour", "red;}");
    assert.equal(tap("look").ok, false);
    assert.ok(!v.draw("cht_look").includes("background:red"));
    put("colour", "#123456");
    assert.equal(tap("look").ok, false, "Free has the ready colours");
    put("plan", "plus");
    assert.ok(tap("look").ok);
    for (const p of CW_PAGES)
        assert.ok(v.draw(p).startsWith("<h1>"), p);
});
test("On every screen: a driver sees no words, an answer by voice is read back first, and a kiosk forgets", () => {
    const { v } = make(), h = () => v.draw("cht_screens");
    assert.ok(h().includes("cw_sc_drive"));
    v.input("of:cw:f:scsay", "On my way");
    v.act("of:cw:schear");
    assert.ok(h().includes("cw_sc_back") && h().includes("On my way") && !h().includes("cw_sc_sent"));
    v.act("of:cw:scyes");
    assert.ok(h().includes("cw_sc_sent"));
    v.act("of:cw:schear");
    assert.ok(h().includes("cw_sc_unclear"));
    v.act("of:cw:schear");
    assert.ok(h().includes("cw_sc_kept"));
    v.input("of:cw:f:scat", "tv");
    assert.ok(h().includes("cw_sc_shared") && !h().includes("cw_sc_s1"));
    v.input("of:cw:f:scat", "kiosk");
    assert.ok(h().includes("cw_sc_s1"));
    v.act("of:cw:scend");
    assert.ok(h().includes("cw_sc_over") && !h().includes("cw_sc_s1"));
});
