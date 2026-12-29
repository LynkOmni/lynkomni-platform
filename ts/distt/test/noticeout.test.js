import assert from "node:assert/strict";
import { noticePreviewHtml } from "../src/noticemore.js";
import { banner, noticeTap, whySheet } from "../src/notify.js";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as O from "../src/noticeout.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/notice.v1.json", import.meta.url), "utf8"));
test("outside, badge, live, install, switch and health agree with core/notice.py", () => {
    for (const [k, r, w, chosen, shared, again, soundPlays, out] of V.outside)
        assert.deepEqual(O.outsideLine(k, r, w, { chosen, shared, again, soundPlays }), out, `${k} ${w}`);
    for (const [ls, n] of V.badge)
        assert.equal(O.iconCount(ls.map(([kind, record, seen]) => ({ kind, record, seen }))), n);
    for (const [k, a, n, now, u, over, out] of V.live)
        assert.deepEqual(O.liveLine(k, a, n, now, u, over), out);
    for (const [b, weak, cp, sa, more, out] of V.install)
        assert.deepEqual(O.installOffer(b, weak, cp, sa, V.at, more), out, `${b} ${JSON.stringify(more)}`);
    for (const [i, d, out] of V.switch)
        assert.equal(O.switchOffer(i, d), out);
    for (const [s, p, n, a, out, fix] of V.health) {
        const h = O.healthOf(s, p, n, "ok", a, V.at);
        assert.deepEqual(h, out);
        assert.equal(O.firstFix(h), fix);
    }
});
test("how much, quiet times and one cause agree with core/notice.py", () => {
    for (const [k, h, d, m, s, c, out] of V.rings)
        assert.equal(O.ringsNow(k, h, V.quiet, d, m, s, c), out, `${k} ${h} ${d} ${m}`);
    for (const [f, out] of V.fold)
        assert.deepEqual(O.foldFacts(f), out);
});
test("the browser is recognised for its install steps", () => {
    const k = (ua, touch = 0) => O.browserKind({ ua, touch, standalone: false });
    assert.equal(k("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", 5), "ios_safari");
    assert.equal(k("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/130 Mobile Safari/604.1", 5), "ios_other");
    assert.equal(k("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", 5), "ios_safari");
    assert.equal(k("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15"), "mac_safari");
    assert.equal(k("Mozilla/5.0 (Linux; Android 14) SamsungBrowser/25 Chrome/121 Mobile Safari/537.36", 5), "samsung");
    assert.equal(k("Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537.36 Edg/130"), "desktop_edge");
    assert.equal(k("Mozilla/5.0 (X11; Linux) Gecko/20100101 Firefox/130.0"), "desktop_firefox");
});
test("a line moves on in place, stays small, never leaves LynkOmni and is taken back", async () => {
    const shown = new Map();
    const reg = { showNotification: async (title, o) => { shown.set(String(o["tag"]), { title, o }); }, getNotifications: async () => [...shown.keys()].map((tag) => ({ tag, close: () => { shown.delete(tag); } })) };
    const o = { address: "/orders/7", at: 1, labels: { acknowledge: "Seen" } };
    assert.ok(await O.showOutside(reg, O.outsideLine("order_step", "7"), { title: "Order", body: "Paid" }, o));
    assert.ok(await O.showOutside(reg, O.outsideLine("order_step", "7", "closed", { again: true }), { title: "Order", body: "On the way" }, o));
    assert.equal(shown.size, 1);
    assert.equal(shown.get("r:7")?.o["body"], "On the way");
    assert.equal(shown.get("r:7")?.o["silent"], true);
    assert.equal(await O.showOutside(reg, O.outsideLine("order_step", "8"), { title: "x", body: "y".repeat(2000) }, o), false);
    assert.throws(() => O.outsideOptions(O.outsideLine("order_step", "7"), { title: "", body: "" }, { address: "https://elsewhere.example", at: 1 }));
    assert.throws(() => O.outsideOptions(O.outsideLine("order_step", "7"), { title: "", body: "" }, { address: "//elsewhere.example", at: 1 }));
    assert.equal(await O.showOutside(reg, O.outsideLine("order_step", "9", "locked", { shared: true }), { title: "x", body: "y" }, o), false, "a shared device shows nothing personal");
    assert.equal(await O.takeBackOutside(reg, ["r:7"]), 1);
    assert.equal(shown.size, 0);
});
test("a preview cuts where each place cuts and says so once for each", () => {
    const w = (k) => k, long = "x".repeat(150), h = noticePreviewHtml("Orders", long, w);
    assert.equal(h.split('class="nx-seen').length - 1, 5);
    assert.equal(h.split("nx_v_cut").length - 1, 3); // 150 letters: over 110, 140 and 60; under 160 and 170
    assert.ok(!noticePreviewHtml("Orders", "Your order is ready", w).includes("nx_v_cut"));
    assert.ok(!noticePreviewHtml("<b>", "<img>", w).includes("<img>"));
});
test("fewer like this keeps a kind out of the banner; danger and security have no such button", () => {
    const t = (k) => k, i = () => "", l = { nid: "1", kind: "staff_request", title: "x", at: 1 };
    assert.ok(banner(l, t, i));
    assert.ok(noticeTap("ntf:fewer:staff_request"));
    assert.equal(banner(l, t, i), "");
    assert.ok(whySheet(l, t, i).includes("nx_b_fewer_done"));
    noticeTap("ntf:fewer:staff_request");
    assert.ok(banner(l, t, i));
    for (const kind of ["protection_alert", "new_sign_in"])
        assert.ok(!whySheet({ ...l, kind }, t, i).includes("nx_b_"));
});
