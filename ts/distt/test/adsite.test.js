/** Sales on the business's own website, on the page (ADS piece 6). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AdSitePage, adSiteHost } from "../src/adsiteview.js";
const page = new AdSitePage({ platforms: () => ["meta", "google"], name: (k) => k, currency: () => "RWF", may: () => true, online: () => true, practice: () => true, log: () => undefined });
const L = { t: (k) => k, esc: (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;"), locale: "en", btn: { primary: "p", secondary: "s" } };
const html = () => page.html(L, (x) => `!${x}`);
test("a website's name is tidied like in the cloud, and LynkOmni's own is refused", () => {
    assert.deepEqual(["bakery.example", "HTTPS://www.Bakery.example:443/x?y", "bäckerei.example", "localhost", "lynkomni.com", "shop.lynkomni.com", "a b", "", "http://[::1", "-x.example"].map(adSiteHost), ["bakery.example", "bakery.example", "xn--bckerei-5wa.example", "", "", "", "", "", "", ""]);
});
test("the line carries the business's code, and only a yes is counted", () => {
    page.input("o_ws_site", "nothing");
    page.act("o_ws_add", "");
    assert.match(html(), /!adp_ws_e_site/);
    page.input("o_ws_site", "bakery.example");
    page.act("o_ws_add", "");
    assert.match(html(), /data-site=&quot;web_practice1&quot;/);
    assert.doesNotMatch(html(), /@SITE@/);
    page.act("o_ws_try", "");
    assert.match(html(), /adp_ws_none/);
    page.act("o_ws_said", "no");
    page.act("o_ws_try", "");
    assert.equal(page.own.heard, 0);
    page.act("o_ws_said", "yes");
    page.act("o_ws_try", "");
    assert.equal(page.own.heard, 1);
    assert.match(html(), /adp_ws_counted/);
    page.act("o_ws_key", "");
    assert.match(html(), /Bearer lads_practice_2/);
    assert.match(html(), /&quot;RWF&quot;/);
    page.act("o_ws_key_off", "");
    assert.doesNotMatch(html(), /lads_/);
    page.act("o_ws_tag", "meta");
    page.act("o_ws_tag", "tiktok");
    assert.deepEqual(page.tags, ["meta"]);
    page.act("o_ws_off", "");
    assert.equal(page.own, null);
});
