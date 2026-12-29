/** What a business adds to an ad, on the page (ADS piece 8). Worked by hand; the shared cases come from core/ad_extras.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as X from "../src/adextras.js";
import { AdExtrasPage } from "../src/adextrasview.js";
const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-extras.v1.json`, "utf8"));
test("the page and the cloud agree on every shared case", () => {
    for (const [a, out, fits] of V["offered"]) {
        assert.deepEqual(X.adExtrasOffered(a[0], a[1]), out);
        for (const [i, f] of Object.entries(fits))
            assert.deepEqual(X.adExtraFits(i, a[0], a[1]), f);
    }
    for (const [u, h] of V["host"])
        assert.equal(X.adLinkHost(u), h, u);
    for (const [i, v, c, have, out] of V["wrong"])
        assert.deepEqual(X.adExtraWrong(i, v, c, have), out, JSON.stringify([i, v]));
    for (const [e, g, o, d, out] of V["now"])
        assert.deepEqual(X.adExtrasStand(e, g, o, d), out);
});
const L = { t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s) => s, locale: "en", day: (d) => String(d), btn: { primary: "p", secondary: "s" } };
test("only what fits is offered and sent, a sold-out product is never chosen by itself", () => {
    let formats = ["meta_feed", "google_demand"];
    const goods = [0, 1, 2, 3, 4, 5].map((n) => ({ id: `p${n}`, name: `N${n}`, price: "$1", left: n === 1 ? 0 : 9 })), day = Math.floor(Date.now() / 86_400_000);
    const p = new AdExtrasPage({ formats: () => formats, goal: () => "visits", name: (k) => k, goods: () => goods, offers: () => ({ o1: { name: "Ten", first: day - 1, last: day + 1 } }), first: () => day, last: () => day + 6 });
    assert.match(p.html(L), /adEx_ig_tags/);
    assert.match(p.html(L), /adEx_yt_products/);
    assert.doesNotMatch(p.html(L), /ig_reminder|yt_links|yt_offer/);
    p.act("o_ex_on", "yt_products");
    assert.deepEqual(p.ask(), { yt_products: ["p0", "p2", "p3", "p4"] });
    assert.deepEqual(p.wrong(L), []);
    p.act("o_ex_good", "yt_products~p4");
    assert.equal(p.wrong(L)[0].text, 'adp_ex_prod: adp_ex_e_count{"a":"4","b":"50"}');
    formats = ["youtube_skip"];
    p.act("o_ex_good", "yt_products~p5");
    p.act("o_ex_on", "yt_offer");
    assert.deepEqual(p.ask(), { yt_products: ["p0", "p2", "p3", "p5"], yt_offer: "o1" });
    assert.deepEqual(p.wrong(L), []);
    p.act("o_ex_on", "yt_links");
    p.input("o_ex_w0", "Bread");
    p.input("o_ex_u0", "https://a.example/1");
    assert.deepEqual(p.wrong(L).map((x) => x.field), ["adEx_yt_links"]);
    p.input("o_ex_w1", "Hours");
    p.input("o_ex_u1", "https://a.example/2");
    assert.deepEqual(p.wrong(L), []);
    formats = ["x_photo"];
    assert.deepEqual(p.ask(), {});
    assert.equal(p.html(L), "");
});
