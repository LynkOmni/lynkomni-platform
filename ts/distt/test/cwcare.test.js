/** LynkChat's CHAT pages for care (ts/src/cwcare.ts): real results from what people type and tap. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwCare } from "../src/cwcare.js";
import { LiveInbox } from "../src/inboxlive.js";
const words = (place) => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8"));
const EN = { ...words("fields"), ...words("office") }, T0 = Date.UTC(2026, 11, 22, 10, 0) / 60_000;
const make = () => {
    const I = new LiveInbox(), v = new CwCare({ t: (k, o) => { const s = EN[k]; if (s === undefined)
            throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${(n / 100).toFixed(2)}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T0, business: () => "Kivu Fresh Market", currency: () => "USD" });
    const put = (k, x) => { v.input(`of:cw:f:${k}`, x); }, tap = (a) => { v.act(`of:cw:${a}`); return v.note ? v.note.ok : null; };
    return { I, v, put, tap };
};
test("a person's words are deleted at their request, theirs only, and nothing waits for them any more", () => {
    const { I, v, put, tap } = make();
    assert.ok(v.draw("cht_about").includes(EN["sd_none"]));
    const a = I.open("chat", "Ama", "", "en", "Shoes", T0 - 9).id, b = I.open("chat", "Ama", "", "fr", "Bag", T0 - 8).id, c = I.open("chat", "Ben", "", "en", "Hours", T0 - 7).id;
    for (const [id, x] of [[a, "My address is 5 Lake Road"], [b, "Bonjour"], [c, "Open?"]])
        I.fromCustomer(id, x, T0 - 5);
    put("cust", "Ama");
    const d = v.draw("cht_about");
    assert.ok(d.includes("5 Lake Road") && d.includes("en, fr") && !d.includes("Open?"));
    tap("forget:0");
    assert.ok(v.draw("cht_about").includes("Delete at their request: Ama"));
    tap("forgetno");
    assert.equal(tap("forgetyes"), false);
    tap("forget:0");
    assert.ok(tap("forgetyes"));
    assert.equal(v.note.text, "Conversations deleted: 2");
    assert.ok(!JSON.stringify([I.convs, I.messages]).match(/Ama|Lake Road|Bonjour|Shoes|Bag/));
    assert.equal(I.unanswered(a).length, 0);
    assert.equal(I.unanswered(c).length, 1);
    assert.ok(v.draw("cht_about").includes("Open?"));
    assert.equal(I.fromCustomer(a, "Again", T0).ok, true, "they may write again");
});
test("a lost phone is closed only from another device, and only people who work here are confirmed", () => {
    const { v, put, tap } = make();
    assert.equal(tap("device"), false);
    put("devname", "My phone");
    assert.ok(tap("device"));
    assert.equal(tap("gone:dv-1"), false);
    assert.equal(v.note.text, EN["cw_why_device"]);
    put("devname", "Shop tablet");
    tap("device");
    assert.ok(tap("gone:dv-1"));
    assert.ok(v.draw("cht_devices").includes(EN["cw_is_lost"]));
    assert.equal(v.devices.may("dv-1"), false);
    assert.equal(tap("gone:dv-2"), false, "the last device stays");
    put("staffname", "Grace");
    tap("hire");
    put("isname", "grace");
    tap("really");
    assert.ok(v.draw("cht_devices").includes("Yes, grace works here."));
    tap("leaves:st-1");
    tap("really");
    assert.ok(v.draw("cht_devices").includes("No, grace does not work here."));
});
test("closing for good waits until every open order has a place, then tells each customer once", () => {
    const { I, v, put, tap } = make();
    for (const n of ["Ama", "Ama", "Ben"])
        I.fromCustomer(I.open("chat", n, "", "en", "Hi", T0).id, "Hi", T0);
    put("good", "Rice");
    put("goodp", "4.50");
    put("goodn", "3");
    tap("item");
    tap("more:0:customer");
    tap("basket");
    assert.equal(tap("tellall"), false);
    assert.equal(v.note.text, EN["cw_why_stuck"]);
    put("goesto", "Lake Shop");
    assert.ok(tap("tellall"));
    assert.equal(v.note.text, "Customers told: 2. Orders moved: 1.");
    assert.ok(!v.draw("cht_closing").includes("of:cw:tellall"));
});
