/** Selling adverts agrees with core/ad_sales.py on every price, problem, cost, look and invoice. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AdPurse, adGross, adNet } from "../src/adprepaid.js";
import { adSalesAct, adSalesHtml, adSalesInput, newAsvView } from "../src/adsalesview.js";
import { AdSalesDesk, adAlert, adFloor, adMayShow, adOdd, adProblems, adSigns, adSpent } from "../src/adsales.js";
import { adCaption, adCut, adFits, adMediaProblems, adShown } from "../src/admedia.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/ad-sales.v1.json", import.meta.url), "utf8"));
test("prices, problems, signs, costs and odd clicks", () => {
    for (const c of V.floors)
        assert.equal(adFloor(c.a[0], c.a[1], c.a[2]), c.out);
    for (const c of V.problems)
        assert.deepEqual(adProblems(c.ad, V.countries, V.today), c.out);
    for (const c of V.signs)
        assert.deepEqual(adSigns(c.words), c.out);
    for (const c of V.costs) {
        assert.equal(adSpent(c.ad, c.days), c.spent);
        assert.equal(adMayShow(c.ad, c.at, c.today, c.spent), c.show);
        assert.equal(adMayShow(c.ad, c.at, c.today, c.spent, c.local), c.there);
        assert.equal(adAlert(c.ad, Math.floor(c.at / 1440), c.spent), c.alert);
    }
    for (const c of V.odd)
        assert.deepEqual(adOdd(c.clicks, c.views), c.out);
});
test("files: what is wrong, where they fit, what shows and the captions", () => {
    for (const c of V.cuts)
        assert.deepEqual(adCut(c.a[0], c.a[1], c.a[2], c.a[3]), { box: c.box, ok: c.ok });
    for (const c of V.files) {
        assert.deepEqual(adMediaProblems(c.stream, c.media), c.problems);
        assert.deepEqual(adFits(c.stream, c.media), c.fits);
        assert.deepEqual(adSigns({ en: "Bread" }, c.media), c.signs);
        assert.deepEqual(adShown(c.media, c.stock, false), c.shown);
        assert.deepEqual(adShown(c.media, c.stock, true), c.lite);
        for (const [at, x] of c.captions)
            assert.equal(adCaption(c.media, at), x);
    }
});
test("every step of the desk", () => {
    for (const r of V.runs) {
        const d = new AdSalesDesk(V.teams);
        for (const s of r.steps)
            assert.deepEqual(d[s.do](...structuredClone(s.with)), s.out, JSON.stringify(s));
        assert.deepEqual([...d.ads.values()], r.ads);
        assert.deepEqual(d.docs, r.docs);
    }
});
const T = (k, v) => (v && Object.keys(v).length ? `${k}(${Object.values(v).join(",")})` : k), E = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), AT = 29_900_000;
const L = { t: T, esc: E, lang: "en", money: (c) => `$${c / 100}`, day: (d) => `d${d}`, when: (m) => String(m), name: (a) => `<${a}>`, country: (c) => c, language: (l) => l };
test("the staff page: one advert at a time, a rule and words to refuse, and never the maker's or approver's own", () => {
    const D = { desk: new AdSalesDesk({ una: "acme", tia: "staff", rafa: "staff" }), odd: [{ ad: "a", sign: "burst", shop: "s", device: "d", clicks: ["1", "2"] }, { ad: "a", sign: "rate", shop: "s", device: "", clicks: ["2", "3"] }] }, v = newAsvView(), log = [], day = Math.floor(AT / 1440);
    const act = (who, a, on = true, role = "ads_reviewer") => adSalesAct(D, v, T, who, role, on, AT, a, (x) => log.push(x)), html = (who, role = "ads_reviewer") => adSalesHtml(D, L, v, who, role, AT);
    const plan = { name: "x", stream: "listings", how: "cpc", places: ["shop_search_sponsored"], countries: ["RW"], category: "food", licensed: [], price: 12, day: 500, total: 5_000, start: day, end: day + 3, words: { en: "BUY <B>NOW</B>" }, managed: false };
    D.desk.draft("una", "a", plan);
    D.desk.send("una", "a", { RW: { index: 100, blocked: [], allowed: [], on: true } }, AT);
    assert.equal(html("x", "check_lead"), "");
    assert.equal(act("tia", "asv:look:a", true, "check_lead"), false);
    const h = html("tia");
    assert.match(h, /&lt;B>NOW/);
    assert.match(h, /asv_g_shout/);
    assert.match(h, /asv_h_cpc\(1,000,\$0\.12\)/);
    assert.doesNotMatch(h, /una/);
    act("tia", "asv:look:a", false);
    assert.equal(v.msg?.text, "offline");
    act("tia", "asv:look:a");
    assert.equal(v.msg?.text, "crv_choose");
    assert.equal(adSalesInput(v, "asv:out", "change"), "chosen");
    act("tia", "asv:look:a");
    assert.deepEqual(v.msg?.fix, { label: "asv_which", focus: "asv_rule" });
    adSalesInput(v, "asv:rule", "untrue");
    act("tia", "asv:look:a");
    assert.equal(v.msg?.text, "aw_need");
    v.outcome = "approved";
    act("tia", "asv:look:a");
    assert.equal(D.desk.ads.get("a").state, "approved");
    assert.equal(v.outcome, "");
    act("tia", "asv:take_off:a:0");
    assert.equal(v.msg?.text, "aw_second");
    assert.doesNotMatch(html("tia"), /asv:take_off/);
    act("rafa", "asv:take_off:a:0");
    assert.equal(v.msg?.text, "aw_need");
    adSalesInput(v, "asv:odd", "One phone");
    act("rafa", "asv:take_off:a:0");
    assert.equal(D.odd.length, 0);
    assert.deepEqual(log, ["adsale.looked", "ad.invalid"]);
});
test("a video is approved only by someone who says they watched all of it, and every shape is shown", () => {
    const land = { RW: { index: 100, blocked: [], allowed: [], on: true } }, D = new AdSalesDesk({ una: "acme", nia: "staff" }), v = newAsvView(), pic = { type: "webp", w: 1920, h: 1920, bytes: 9_000, alt: "A bag", crop: {}, src: "data:," };
    const media = { format: "video", files: [{ type: "mp4", w: 1920, h: 1080, bytes: 9_000, alt: "A bag", crop: {}, ms: 21_000, codec: "h264", sound: true, src: "blob:x" }], cover: pic, cut: [2_000, 12_000], quiet: true, captions: [], products: [] };
    D.draft("una", "v1", { name: "Bag", stream: "screens", how: "cpm", places: ["dscreen_signage"], countries: ["RW"], category: "goods", licensed: [], price: 300, day: 500, total: 5_000, start: 20_000, end: 20_009, words: { en: "A bag" }, managed: false, media });
    assert.equal(D.send("una", "v1", land, 20_000 * 1440), "");
    const t = (k) => k, L = { t, esc: (s) => s, lang: "en", money: String, day: String, when: String, name: String, country: String, language: String }, X = { desk: D, odd: [] }, act = (a) => adSalesAct(X, v, t, "nia", "ads_reviewer", true, 20_000 * 1440, a, () => undefined);
    const h = adSalesHtml(X, L, v, "nia", "ads_reviewer", 20_000 * 1440);
    assert.match(h, /adp_sh_wide/);
    assert.match(h, /adp_sh_tall/);
    assert.match(h, /asv_g_listen/);
    assert.match(h, /download="video.mp4"/);
    v.outcome = "approved";
    act("asv:look:v1");
    assert.equal(D.ads.get("v1").state, "checking");
    assert.equal(v.msg.text, "asv_e_watch");
    act("asv:watched");
    act("asv:look:v1");
    assert.equal(D.ads.get("v1").state, "approved");
    assert.equal(v.watched, false);
});
test("money paid ahead agrees with the Python reference on every step", () => {
    const v = JSON.parse(readFileSync(new URL("../../../contract/vectors/ad-prepaid.v1.json", import.meta.url), "utf8"));
    for (const run of v.runs) {
        const p = new AdPurse();
        for (const s of run) {
            const out = p[s.do](...s.a);
            assert.deepEqual([out ?? null, p.held, p.free(), p.left(s.used), p.low(s.used), p.owed(s.used)], [s.out, s.held, s.free, s.left, s.low, s.owed], s.do);
        }
    }
    for (const [c, g, n] of v.fee)
        assert.deepEqual([adGross(c, true), adNet(c, true)], [g, n]);
});
test("a link that opens another page: both addresses as plain text, a reason to stop it, and one decision for each ad", () => {
    const T = (k) => k, L = { t: T, esc: (s) => s, lang: "en", money: String, day: String, when: String, name: String, country: String, language: String }, D = { desk: new AdSalesDesk({}), odd: [], links: [{ campaign: "o1", advertiser: "a", text: "Beds", was: "beds.example/x", now: "prizes.example/win" }, { campaign: "o2", advertiser: "b", text: "Bread", was: "p", now: "q" }] }, v = newAsvView(), log = [];
    const act = (a, on = true, role = "ads_reviewer") => adSalesAct(D, v, T, "ola", role, on, 0, a, (x, p) => log.push([x, p]));
    const h = adSalesHtml(D, L, v, "ola", "ads_reviewer", 0);
    assert.match(h, /prizes\.example\/win/);
    assert.doesNotMatch(h, /href/);
    assert.equal(act("asv:link_stop:o1", true, "helper"), false);
    act("asv:link_stop:o1", false);
    assert.equal(v.msg.text, "offline");
    act("asv:link_stop:o1");
    assert.equal(v.msg.text, "aw_need");
    assert.equal(D.links.length, 2);
    adSalesInput(v, "asv:link", "A prize page");
    act("asv:link_stop:o1");
    act("asv:link_ok:o2");
    assert.deepEqual(log, [["adreach.link_looked", { campaign: "o1", ok: false }], ["adreach.link_looked", { campaign: "o2", ok: true }]]);
    assert.doesNotMatch(adSalesHtml(D, L, v, "ola", "ads_reviewer", 0), /asv_link/);
});
