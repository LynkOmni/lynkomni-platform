/** TikTok on the page (ADS piece 9): the shared cases of the three figures, what goes with an ad, and the choices of people. Worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adShopThree } from "../src/adshopsum.js";
import { adShopSumHtml } from "../src/adshopsumview.js";
import { AdExtrasPage } from "../src/adextrasview.js";
import { AdCreatorsPage } from "../src/adcreatorsview.js";
import { adNobody, adPeopleWho } from "../src/adwhoview.js";
import { adPeopleWrong } from "../src/adchoices.js";
const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-shopsum.v1.json`, "utf8"));
test("the three figures agree with the cloud, and every step adds up to the cent", () => {
    for (const [a, out] of V.three) {
        const r = adShopThree(...a);
        assert.deepEqual(JSON.parse(JSON.stringify(r)), out);
        assert.equal(r.shop + r.a.reduce((n, [, x]) => n + x, 0), r.ads);
        if (r.books !== null)
            assert.equal(r.ads + r.b.reduce((n, [, x]) => n + x, 0), r.books);
    }
});
const L = { t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s) => s, locale: "en", day: (d) => String(d), money: (c) => `$${(c / 100).toFixed(2)}`, btn: { primary: "p", secondary: "s" } };
test("a cost nobody knows leaves the last figure open, and says how many orders", () => {
    const h = adShopSumHtml(L, "TikTok", { shop: 2160, ads: 2200, orders: [{ paid: 2160, tax: 160, help: 200, creator: 220, fees: 132, goods: null, delivery: 150 }] }, 0);
    assert.match(h, /adp_tt_unknown\{"n":"1"\}/);
    assert.match(h, /adp_tt_books<\/th><td class="of-num"><strong>–/);
    assert.doesNotMatch(h, /adp_tt_each/);
    assert.match(adShopSumHtml(L, "TikTok", { shop: 2160, ads: 2200, orders: [{ paid: 2160, tax: 160, help: 200, creator: 220, fees: 132, goods: 900, delivery: 150 }] }, 500), /adp_tt_books<\/th><td class="of-num"><strong>\$2\.98/); // 2200 - 220 - 132 - 900 - 150 - 500 = 298
});
test("a creator's post needs its code and its last day; words, votes and line-ups are asked only where they fit", () => {
    let formats = ["tiktok_spark"];
    const day = Math.floor(Date.now() / 86_400_000), p = new AdExtrasPage({ formats: () => formats, goal: () => "", name: (k) => k, goods: () => [], offers: () => ({}), first: () => day, last: () => day + 6 });
    p.act("o_ex_on", "tt_post");
    assert.equal(p.post(), true);
    assert.deepEqual(p.ask(), { tt_post: { own: true } });
    p.act("o_ex_own", "0");
    assert.deepEqual(p.wrong(L).map((x) => x.text), ["adp_ex_post: adp_ex_e_code{\"n\":\"60\"}", "adp_ex_post: adp_ex_e_ends{\"n\":\"60\"}"]);
    p.input("o_ex_pcode", "#kq8Zp2LmV0aTt9sYw3Rb==");
    p.input("o_ex_plast", new Date((day + 6) * 86_400_000).toISOString().slice(0, 10));
    assert.deepEqual(p.wrong(L), []);
    formats = ["tiktok_search"];
    assert.deepEqual(p.ask(), {});
    p.act("o_ex_on", "tt_words");
    assert.equal(p.wrong(L).length, 1);
    p.input("o_ex_l_tt_words", "bread\n[bakery near me]\n");
    assert.deepEqual(p.ask(), { tt_words: ["bread", "[bakery near me]"] });
    assert.deepEqual(p.wrong(L), []);
    p.act("o_ex_on", "tt_words_no");
    p.input("o_ex_l_tt_words_no", "free");
    assert.deepEqual(p.ask()["tt_words_no"], ["free"]);
    assert.deepEqual(p.ask()["tt_words"], ["bread", "[bakery near me]"]);
    formats = ["tiktok_poll"];
    p.act("o_ex_on", "tt_vote");
    p.input("o_ex_t_tt_vote_ask", "White or brown?");
    p.input("o_ex_t_tt_vote_one", "Brown");
    p.input("o_ex_t_tt_vote_two", "brown");
    assert.deepEqual(p.wrong(L).map((x) => x.text), ["adp_ex_vote: adp_ex_e_same{\"n\":\"60\"}"]);
    p.input("o_ex_t_tt_vote_two", "x".repeat(17));
    assert.deepEqual(p.wrong(L).map((x) => x.field), ["adExT_tt_vote_two"]);
    formats = ["tiktok_pulse"];
    p.act("o_ex_on", "tt_lineup");
    assert.deepEqual(p.ask(), { tt_lineup: ["beauty"] });
    p.input("o_ex_p_tt_lineup", "food");
    assert.deepEqual(p.ask(), { tt_lineup: ["food"] });
    formats = ["tiktok_feed"];
    p.act("o_ex_on", "tt_count");
    p.input("o_ex_t_tt_count_head", "#Ends soon");
    assert.deepEqual(p.ask()["tt_count"].head, "Ends soon");
});
test("hashtags are tidied as typed, and what people did needs at least one thing", () => {
    assert.deepEqual(adPeopleWho({ ...adNobody(), hashtags: "#bread, #ரொட்டி\nbread fresh", alone: true, acts: ["liked"], about: ["food"], back: "7" }), { hashtags: ["bread", "ரொட்டி", "fresh"], alone: true, acts: { how: ["liked"], about: ["food"], days: 7 } });
    assert.deepEqual(adPeopleWho({ ...adNobody(), about: ["food"] }), {});
    assert.deepEqual(adPeopleWrong({ hashtags: ["ரொட்டி"], alone: true }), []);
    assert.deepEqual(adPeopleWrong({ hashtags: ["a b"] }), ["hashtags"]);
});
test("a call to creators: its days in order, and a chosen video is an agreement", () => {
    const later = [], p = new AdCreatorsPage({ today: () => 20_000, cents: (v) => Math.round(Number(v) * 100), log: () => undefined, ask: (f) => { later.push(f); }, start: () => undefined }), iso = (d) => new Date(d * 86_400_000).toISOString().slice(0, 10);
    p.known = ["Ana", "Zed", "Kim"];
    assert.deepEqual(p.act("o_q_call", "").map(([f]) => f), ["acpLast", "acpLabel", "acpWish", "acpCloses"]);
    p.last = iso(20_030);
    p.label = "Paid ad";
    p.pay = "50";
    p.wish = "Your breakfast";
    p.closes = iso(20_031);
    assert.deepEqual(p.act("o_q_call", ""), [["acpCloses", "adp_e_order"]]);
    p.closes = iso(20_010);
    assert.deepEqual(p.act("o_q_call", ""), []);
    later[0]();
    assert.deepEqual(p.calls[0].sent, ["Ana", "Zed"]);
    p.act("o_q_take", `${p.calls[0].n}~Zed`);
    p.act("o_q_take", `${p.calls[0].n}~Kim`);
    assert.deepEqual(p.deals.map((d) => [d.name, d.state, d.last, d.fee]), [["Zed", "yes", 20_030, 5_000]]);
});
