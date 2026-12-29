/** Better than any single platform, on the page (ADS piece 12): the page and the cloud give the same answers. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adApart, adBestAreas, adFeels, adSamePeople, adTimesSeen, adTired, adToTell, adWorked } from "../src/adbetter.js";
import { adFromWords } from "../src/adbetterview.js";
import { AdOut } from "../src/adoutview.js";
import { adNobody } from "../src/adwhoview.js";
const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-better.v1.json`, "utf8"));
test("the page and the cloud agree on every case", () => {
    for (const [a, out] of V.areas)
        assert.deepEqual(adBestAreas(a[0], a[1]), out);
    for (const [a, out] of V.same)
        assert.deepEqual(adSamePeople(a), out);
    for (const [a, range, no] of V.times)
        assert.deepEqual(adTimesSeen(a), [range, no]);
    for (const [a, out] of V.tired)
        assert.deepEqual(adTired(a[0], a[1]), out);
    for (const [a, g, out] of V.worked)
        assert.deepEqual(adWorked(a, g), out);
    for (const [a, out] of V.look)
        assert.deepEqual(adFeels(a[0], a[1]), out);
    for (const [a, out] of V.tell)
        assert.deepEqual(adToTell(a[0], a[1]), out);
    assert.deepEqual(adApart(), V.apart);
});
const L = { t: (k, v) => `${{ adp_by_and: "and", adp_by_not: "not, without, except", adp_by_area: "deliver, delivery", adp_se_women: "Women", adp_se_men: "Men" }[k] ?? k}${v ? JSON.stringify(v) : ""}`, esc: (s) => s, locale: "en", lang: "en", language: "English", day: (d) => String(d), money: (c) => String(c), country: (c) => c, btn: { primary: "p", secondary: "s" } };
const spot = (n, lat) => ({ id: `s:${n}`, kind: "pin", cc: "RW", names: [n], at: [lat, 0] });
function page(online = true) {
    const wait = [], log = [];
    const o = AdOut.sample({ online: () => online, plan: "max", practice: true, later: (f) => { wait.push(f); }, log: (a, b) => { log.push([a, b]); }, today: () => 200, home: () => "RW", countries: () => ["RW", "KE"], names: () => [spot("Kofare", 0), spot("Nyota", 60_000)], shops: () => [spot("Kofare", 0), spot("Nyota", 60_000)], area: () => ({ name: "Kofare", cc: "RW", points: [[0, 0], [0, 300_000], [300_000, 300_000], [300_000, 0]] }) }, (v) => Math.round(Number(v) * 100), "Bread", "Beds", "Why");
    return { o, log, run: () => { while (wait.length)
            wait.shift()(); } };
}
const plain = (h) => h.replaceAll("&quot;", "\"");
const words = { and: "and", not: "not, without, except", area: "deliver, delivery", women: "Women", men: "Men", subjects: { fashion: "Fashion" } }, known = (n) => (["douala", "yaounde"].includes(n.toLowerCase()) ? n : null);
test("the brief's own sentence becomes choices, and what is not understood is said", () => {
    assert.deepEqual(adFromWords("Women’s shoes, Douala and Yaounde, 20 km, not where we already deliver free", words, known), { text: "Women’s shoes", places: ["Douala, 20 km", "Yaounde, 20 km"], area: "out", gender: "", age: null, interests: [], left: [] });
    assert.deepEqual(adFromWords("Shoes; women; 18-34; fashion; without Douala; Atlantis and Yaounde", words, known), { text: "Shoes", places: ["-Douala", "Yaounde"], area: "", gender: "women", age: [18, 34], interests: ["fashion"], left: ["Atlantis"] });
    assert.deepEqual(adFromWords("Douala 12 mi, 70-90", words, known), { text: "70-90", places: ["Douala, 19 km"], area: "", gender: "", age: null, interests: [], left: [] }); // 12 miles is 19.3 km; an age nobody can choose is never bent into another one
});
test("two own ads after the same people: the newer stops first, only then its money goes to the older", () => {
    const { o, run, log } = page(), h = o.html(L);
    assert.match(h, /adp_sm\{/);
    assert.equal(o.act("o_bt_join", "no0~test1", L.t, L.money), true);
    assert.match(o.html(L), /adp_sm_wait/);
    const older = o.camps.find((c) => c.id === "no0");
    assert.equal(older.reach.goal ?? older.reach.total, 9_000);
    run();
    o.html(L);
    assert.equal(older.reach.goal ?? older.reach.total, 9_950);
    assert.deepEqual(log.filter(([k]) => k === "adbetter.joined").map(([, x]) => x), [{ into: "no0", out: "test1", cents: 950 }]); // 40.00 less the 30.50 it spent is 9.50; 90.00 and 9.50 are 99.50
    const off = page(false).o;
    off.act("o_bt_join", "no0~test1", L.t, L.money);
    assert.equal(off.camps.find((c) => c.id === "test1").reach.stopping, false);
    const two = page().o;
    two.act("o_bt_apart", "no0~test1", L.t, L.money);
    assert.deepEqual(["no0", "test1"].map((i) => two.camps.find((c) => c.id === i).c.groups[0].hours), adApart());
    two.act("o_bt_apart", "no0~test1", L.t, L.money);
    assert.equal(two.msg?.text, "adp_sm_hours");
    const one = page().o;
    one.act("o_bt_leave", "no0~test1", L.t, L.money);
    assert.doesNotMatch(one.html(L), /no0~test1/);
});
test("a choice that ends: go on without it or stop there, never a wider ad in silence", () => {
    const { o } = page();
    assert.match(plain(o.html(L)), /adp_ge\{"name":"TikTok","n":"212","a":"adp_se_interests"\}/);
    o.act("o_bt_gone", "0~stop", L.t, L.money);
    const c = o.camps[0];
    assert.equal(c.reach.off.has("tiktok"), true);
    assert.equal(c.without, undefined);
    assert.doesNotMatch(o.html(L), /adp_ge\{/);
    const b = page().o;
    b.act("o_bt_gone", "0~without", L.t, L.money);
    assert.deepEqual(b.camps[0].without, { tiktok: ["interests"] });
    assert.equal(b.camps[0].reach.off.has("tiktok"), false);
});
test("booked places in the calendar: only the platform's own yes cancels, and never after the last day", () => {
    const { o, run } = page();
    o.act("o_page", "calendar", L.t, L.money);
    const h = o.html(L);
    assert.match(h, /adp_bo_cancel\{"n":"206"\}/);
    assert.match(h, /adp_bo_off\{"a":"212","b":"214"\}/);
    assert.match(h, /adp_bo_book\{"n":"211"\}/);
    o.act("o_bt_booked", "b1~cancel", L.t, L.money);
    assert.equal(o.booked[0].state, "booked");
    run();
    assert.equal(o.booked[0].state, "cancelled");
    const b = page().o;
    b.booked[0].cancel_by = 199;
    b.act("o_bt_booked", "b1~cancel", L.t, L.money);
    assert.equal(b.msg?.text, "adp_bo_late");
});
test("a new ad: a ready start, where orders come from, what worked, and all of it in one sentence", () => {
    const { o } = page();
    o.act("o_new", "", L.t, L.money);
    assert.match(o.html(L), /Kofare<\/bdi> \(41\)[\s\S]*Nyota<\/bdi> \(17\)/);
    assert.match(o.html(L), /10 km · 25 – 44 · adp_su_food[\s\S]*?adp_r_each: 120[\s\S]*?25 km · Women[\s\S]*?adp_r_each: 168/); // 84.00 for 70 is 1.20 each, 69.00 for 41 is 1.68
    o.act("o_bt_use", "0", L.t, L.money);
    assert.deepEqual([o.spots.map((p) => [p.name, p.km]), o.crowd.from, o.crowd.to, o.crowd.interests], [[["Kofare", 10]], "25", "44", ["food"]]);
    o.act("o_bt_area", "Nyota", L.t, L.money);
    assert.deepEqual(o.spots.map((p) => p.name), ["Kofare", "Nyota"]);
    o.input("o_bt_kind", "food");
    assert.deepEqual([o.goal, o.timed, o.from, o.to], ["place", true, "06:00", "20:00"]);
    o.text = "Bread";
    o.name = "Bread";
    o.goal = "visits";
    assert.match(o.html(L), /adp_su\{"who":"[^"]*Kofare[^"]*","name":"[^"]+","a":"200","b":"206"\}/);
    const c = o.camps[0];
    o.act("o_back", "", L.t, L.money);
    o.act("o_open", "out0", L.t, L.money);
    const one = plain(o.html(L));
    assert.match(one, /adp_bt_tired\{"n":"18 – 24"\}/);
    assert.match(one, /adp_tm\{"a":"2.6","b":"2.7"\}/);
    assert.match(one, /adp_tm_no\{"name":"Google/);
    assert.equal(c.id, "out0"); // 41,200 seen by 15,600 is 2.64; 9.00 for 9 and then 19.00 for 6: from 1.00 to 3.17 each
});
test("a test of two audiences needs a second one that differs", () => {
    const { o } = page();
    o.act("o_new", "", L.t, L.money);
    o.text = o.name = "Bread";
    o.act("o_test", "", L.t, L.money);
    o.input("o_tby", "who");
    o.act("o_send", "", L.t, L.money);
    assert.ok(o.wrong.some((x) => x.text === "adp_tw_e"));
    o.whereP.kept = [{ id: "a1", name: "Nyota", shared: false, seen: { spots: [{ kind: "pin", cc: "RW", name: "Nyota", id: "s:Nyota", at: [60_000, 0], km: 10, out: false }], adults: false, list: "", crowd: adNobody() } }];
    o.input("o_taud", "a1");
    o.tdays = "7";
    const n = o.tests.length;
    o.act("o_send", "", L.t, L.money);
    assert.deepEqual(o.wrong, []);
    assert.equal(o.tests.length, n + 1);
    const [a, b] = o.tests[0].arms.map((i) => o.camps.find((c) => c.id === i));
    assert.equal(a.text, b.text);
    assert.deepEqual([a.c.groups[0].who.countries, b.c.groups[0].who.near.map((x) => [x.place, x.km])], [["RW"], [["Nyota", 10]]]);
    assert.equal(o.tests[0].by, "who");
});
