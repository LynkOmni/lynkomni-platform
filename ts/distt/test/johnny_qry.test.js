/** Johnny's 40 LynkQuery tasks (QRY-01 to QRY-40) on invented samples. Every expected figure is worked out by hand and written beside it.
 *  LYNK_QRY_FULL=1 runs the full sizes; the everyday checks use smaller ones. A sample proves the working, never the real web: the tasks
 *  that need real websites, real owners' figures or measured servers say so in their name and stay open until those exist. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { QyClean, qyCountries, qyDemand, qyError, qyForecast, qyGroups, qyIdeas, qyJoin, qyMeaning, qyRising, qySeason } from "../src/querywords.js";
import { QyLinkIndex, qyAttack, qyInside, qyLetters, qyLinkGap, qyLinkWorth, qyLost, qyMentions, qyRescue } from "../src/querylinks.js";
import { qyAdverts, qyChanges, qyMerge, qyMove, qyRivalFall, qyShares, qyVisits, qyWordGap } from "../src/queryrivals.js";
import { QyLogReader, QyRanges, QyRankBook, qyAnswers, qyBranch, qyCheckAgain, qyDrop, qyGridPoints, qyLogJoin, qyProve, qySeparate, qyVoice, qyWrongs } from "../src/queryrank.js";
import { QyMoveIn, QyPurse, qyAdDraft, qyCopied, qyOldPages, qyPagePlan, qyThree, qyWorth } from "../src/querycontent.js";
import { LiveQuery, QyClub, QyPool, qyMonth } from "../src/querylive.js";
import { QyCrawl } from "../src/queryweb.js";
import { qyFacts, qyReturns, qyWhole } from "../src/querycheck.js";
const FULL = process.env["LYNK_QRY_FULL"] === "1", size = (full, small) => (FULL ? full : small);
const T0 = Date.UTC(2026, 11, 25) / 1000, range = (n) => Array.from({ length: n }, (_, i) => i);
test("QRY-01 one million rows: 800,000 stay, every removed row has its reason", () => {
    const n = size(1_000_000, 50_000), keep = n * 8 / 10, rep = n * 18 / 100, bad = n * 2 / 100, c = new QyClean(), start = ["bread", "pain", "хлеб", "パン", "خبز", "ዳቦ"];
    const faults = ["", "\ufffd\ufffd", "x".repeat(81), "a b c d e f g h i j k", "!!!", "https://x.example", "me@x.example"];
    let row = 0;
    for (let i = 0; i < keep; i++)
        c.add(`file${i % 12}`, ++row, `${start[i % 6]} ${i}`);
    for (let i = 0; i < rep; i++)
        c.add(`file${i % 12}`, ++row, `  ${start[i % 6].toUpperCase()}   ${i} `);
    for (let i = 0; i < bad; i++)
        c.add(`file${i % 12}`, ++row, faults[i % 7]);
    assert.equal(c.kept.size, keep);
    assert.equal(c.removed.filter((r) => r.reason === "repeat").length, rep);
    assert.equal(c.removed.length, rep + bad);
    assert.ok(c.adds_up && c.removed.every((r) => r.reason && (r.reason !== "repeat" || r.first)));
});
test("QRY-02 words join only when their result pages overlap", () => {
    const n = size(50_000, 5_000), rows = range(n).map((i) => { const g = Math.floor(i / 5), k = i % 5, own = range(10).map((j) => `g${g}/${j}`); return { word: `w${i}`, demand: n - i, results: k === 4 ? [...own.slice(0, 3), ...range(7).map((j) => `x${i}/${j}`)] : own.slice(0, 10 - k).concat(range(k).map((j) => `y${i}/${j}`)) }; });
    const g = qyGroups(rows); // four words share 7 or more pages, the fifth only 3: a page of its own
    assert.equal(g.length, (n / 5) * 2);
    assert.ok(g.slice(0, 200).every((x) => { const a = Number(x.head.slice(1)); return a % 5 === 4 ? x.words.length === 1 : x.words.join() === [a, a + 1, a + 2, a + 3].map((y) => `w${y}`).join(); }));
});
test("QRY-03 jaguar: each country's main meaning, shown with its pages", () => {
    const M = [{ id: "car", signs: ["engine", "dealer", "saloon"] }, { id: "animal", signs: ["cat", "jungle", "species"] }, { id: "team", signs: ["league", "stadium", "score"] }], p = (k, n) => range(n).map((i) => ({ address: `https://${k}${i}.example`, words: { car: ["engine", "dealer"], animal: ["cat", "jungle"], team: ["league", "score"] }[k] }));
    const main = (l) => qyMeaning(l.flatMap(([k, n]) => p(k, n)), M).main;
    assert.deepEqual([main([["car", 7], ["animal", 3]]), main([["animal", 8], ["car", 2]]), main([["team", 6], ["car", 4]]), main([["animal", 6], ["team", 4]]), main([["car", 9], ["team", 1]])], ["car", "animal", "team", "animal", "car"]);
    assert.equal(qyMeaning([...p("car", 1), ...p("animal", 1)], M).sure, false);
    assert.equal(qyMeaning([], M).main, null);
});
test("QRY-04 the forecast: 700 clicks for $640, 21 orders at $30.48, and $320 buys 500 clicks", () => {
    const w = [{ word: "a", searches: 10_000, click_bp: 400, price: 50 }, { word: "b", searches: 4_000, click_bp: 500, price: 120 }, { word: "c", searches: 1_000, click_bp: 1_000, price: 200 }];
    const f = qyForecast(w, 300);
    assert.deepEqual([f.clicks, f.cost, f.orders, f.per_order], [700, 64_000, 21, 3_048]); // 400+200+100; 20,000+24,000+20,000; 64,000/21=3,047.6
    const b = qyForecast(w, 300, 32_000);
    assert.deepEqual([b.clicks, b.cost], [500, 32_000]);
    assert.deepEqual([f.low_clicks, f.high_clicks, f.estimate], [560, 840, true]); // 400 at 50 = 20,000; 12,000 left buys 100 at 120
});
test("QRY-05 two halves of the world, six months apart", () => {
    const year = (peak) => range(24).map((i) => ({ month: `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, n: (i % 12) + 1 === peak ? 400 : 100 })), n = qySeason(year(7)), s = qySeason(year(1));
    assert.deepEqual([n.peaks, s.peaks, n.prepare, s.prepare], [[7], [1], [5], [11]]);
    assert.equal(Math.abs(n.peaks[0] - s.peaks[0]), 6);
    assert.equal(qySeason(year(7).slice(0, 23)).state, "no_data");
    assert.equal(qySeason(year(99)).state, "steady");
});
test("QRY-06 forty countries: own words only, and missing is no data", () => {
    const c = range(40).map((i) => `C${i}`), figs = range(30).map((i) => ({ source: "own_crawl", value: 100 + i, day: "2026-12-01", country: `C${i}`, word: `local ${i}` })), r = qyCountries(c, [...figs, { source: "own_crawl", value: 0, day: "2026-12-01", country: "C35", word: "only translated" }], new Set(["C35:only translated"]));
    assert.equal(Object.values(r).filter((x) => x === "no_data").length, 10);
    assert.ok(range(30).every((i) => { const x = r[`C${i}`]; return x !== "no_data" && x[0].word === `local ${i}`; }));
});
test("QRY-07 12,000 against 8,000: both shown with their days, never 10,000", () => {
    const j = qyJoin([{ source: "public_copy", value: 8_000, day: "2026-11-01" }, { source: "lynkomni_searches", value: 12_000, day: "2026-12-20" }]);
    assert.ok(j.state === "range" && j.low === 8_000 && j.high === 12_000 && j.oldest === "2026-11-01" && j.parts.length === 2);
    assert.ok(!JSON.stringify(j).includes("10000"));
    assert.deepEqual(qyJoin([]), { state: "no_data" });
    const d = qyDemand([{ word: "a", figs: [{ source: "wikipedia", value: 5, day: "" }] }, { word: "b", figs: [{ source: "wikipedia", value: 50, day: "" }] }, { word: "c", figs: [] }]);
    assert.deepEqual([d.get("a").score, d.get("b").score, d.get("c")], [50, 100, null]);
    assert.deepEqual(qyError([{ said: 90, real: 100 }, { said: 150, real: 100 }, { said: 100, real: 100 }]), { middle_bp: 1_000, n: 3 });
});
test("QRY-08 a new trend is found early, in two sources, and marked early", () => {
    const quiet = [10, 10, 10, 10, 10, 10];
    assert.equal(qyRising({ wikipedia: [...quiet, 25, 30], search_box: [...quiet, 22, 28] }).state, "early");
    assert.equal(qyRising({ wikipedia: [...quiet, 25, 30], search_box: [...quiet, 10, 11] }).state, "no");
    assert.equal(qyRising({ wikipedia: [...quiet, 50, 5], search_box: [...quiet, 60, 4] }).state, "no", "one good week is not a trend");
    assert.equal(qyRising({ wikipedia: [...quiet, 25, 30] }).state, "no_data");
    assert.deepEqual(qyIdeas("rye bread", [{ site: "a", text: "Fresh rye bread recipe" }, { site: "b", text: "best rye bread recipe" }, { site: "b", text: "old rye bread" }]).map((x) => x.word), ["rye bread recipe"]);
});
test("QRY-09 on samples: 22,500 words less 2,800 shared are 19,700 gaps, each once and by value", () => {
    const all = range(22_500).map((i) => ({ word: `w${i}`, value: (i * 7919) % 100_003, position: 1 })), r = Object.fromEntries(range(5).map((k) => [`r${k}`, all.filter((_, i) => i % 5 === k || i % 3 === 0)])), g = qyWordGap(new Set(all.slice(0, 2_800).map((x) => x.word)), r);
    assert.equal(g.length, 19_700);
    assert.equal(new Set(g.map((x) => x.word)).size, 19_700);
    assert.ok(g.every((x, i) => i === 0 || g[i - 1].value >= x.value));
});
test("QRY-10 a rival falls 40%: pages, days, causes and the proof; what nobody saw is not known", () => {
    const f = qyRivalFall([{ address: "/a", before: 500, after: 250, fell_from: "2026-12-05", changes: [{ day: "2026-12-04", what: "hidden" }] }, { address: "/b", before: 300, after: 200, fell_from: "2026-12-10", changes: [{ day: "2026-12-09", what: "text_cut" }, { day: "2026-12-20", what: "gone" }] }, { address: "/c", before: 200, after: 150, fell_from: "2026-12-12", changes: [] }]);
    assert.deepEqual([f.lost, f.lost_pct, f.estimate], [400, 40, true]);
    assert.deepEqual(f.pages.map((p) => [p.address, p.cause, p.share_bp]), [["/a", "hidden", 6_250], ["/b", "text_cut", 2_500], ["/c", "not_known", 1_250]]);
    assert.equal(f.pages[0].proof, "hidden seen 2026-12-04");
    const page = { address: "/a", status: 200, hops: 0, hidden: false, title: "t", words: 100, linking: 10, main: null };
    assert.deepEqual(qyChanges(page, { ...page, words: 50, linking: 6, title: "u" }), ["title_changed", "text_cut", "links_lost"]);
});
test("QRY-11 stays open (needs 50 real owners' figures): the error is worked and shown, and too few owners is no data", () => {
    const known = range(10).map((i) => ({ band: 5_000, visits: (i + 1) * 1_000 }));
    assert.deepEqual(qyVisits(5_000, known), { low: 2_000, high: 10_000, owners: 10, estimate: true });
    assert.equal(qyVisits(1_000, known), null);
    assert.equal(qyVisits(null, known), null);
});
test("QRY-12 on samples: 200 websites, shares are exactly 100% and no brand twice", () => {
    const s = range(200).map((i) => ({ site: `s${i}.example`, owner: `o${i % 60}`, visits: 100 + i * 37 })), r = qyShares([...s, { ...s[0], site: "www.S0.example" }]);
    assert.equal(r.reduce((a, x) => a + x.share_bp, 0), 10_000);
    assert.equal(r.length, 60);
    assert.equal(r.flatMap((x) => x.sites).length, 200);
    assert.equal(r.reduce((a, x) => a + x.visits, 0), 200 * 100 + 37 * 19_900);
});
test("QRY-13 fourteen websites become one: each useful page has one new home", () => {
    const p = range(14).flatMap((s) => range(100).map((i) => ({ address: `https://s${s}.example/${i < 10 ? "same" : "p"}-${i}`, title: `t${i}`, mark: i < 10 ? `m${i}` : `m${s}-${i}`, value: s * 100 + i, useful: i !== 99 }))), m = qyMerge(p, "one.example");
    assert.equal(m.homes.size, 14 * 99);
    assert.equal(m.dropped.length, 14);
    assert.equal(m.joined, 10 * 13);
    assert.equal(new Set(m.homes.values()).size, 14 * 99 - 130);
    assert.ok([...m.homes.values()].every((h) => h.startsWith("https://one.example/")));
});
test("QRY-14 on samples: twelve months of ads from public libraries only, unknown spend is no data", () => {
    const a = { rival: "r", text: "Big sale", country: "RW", first: "2026-01-05", last: "2026-03-02", spend: null }, r = qyAdverts([{ ...a, library: "meta_ad_library" }, { ...a, library: "google_ads_transparency", country: "KE", last: "2026-04-01" }, { ...a, library: "bought_list" }, { ...a, library: "meta_ad_library", text: "Old", first: "2024-01-01", last: "2024-02-01" }], "2026-01-01", "2026-12-31");
    assert.equal(r.refused, 1);
    assert.equal(r.adverts.length, 1);
    assert.deepEqual([r.adverts[0].countries, r.adverts[0].months, r.adverts[0].spend], [["KE", "RW"], ["2026-01", "2026-02", "2026-03", "2026-04"], null]);
});
test("QRY-15 five million links: a hundred from one website are one linking website", () => {
    const n = size(5_000_000, 200_000), x = new QyLinkIndex();
    for (let i = 0; i < n; i++)
        x.add(`https://s${Math.floor(i / 100)}.example/p${i % 100}`, "https://me.example/", "2026-12-01");
    for (let i = 0; i < 1_000; i++)
        x.add(`https://s${Math.floor(i / 100)}.example/p${i % 100}`, "https://me.example/", "2026-12-02");
    assert.deepEqual([x.links, x.linking, x.repeats, x.adds_up], [n, n / 100, 1_000, true]);
});
test("QRY-16 sixty thousand harmful links in three days: a draft without one good link, for a person", () => {
    const bad = range(60_000).map((i) => ({ from: `https://bad${i % 3_000}.example/${i}`, day: `2026-12-0${1 + (i % 3)}`, signs: ["same_words", "new_site"] })), good = range(2_000).map((i) => ({ from: `https://good${i % 500}.example/${i}`, day: "2026-12-02", signs: i % 2 ? [] : ["no_topic"] })), both = { from: "https://bad7.example/real", day: "2026-11-01", signs: [] }, a = qyAttack([...bad, ...good, both]);
    assert.ok(a.attack && a.draft);
    assert.deepEqual([a.bad, a.draft.state, a.draft.sites.length, a.draft.left_out], [60_000, "draft", 2_999, ["bad7.example"]]);
    assert.ok(!a.draft.text.includes("good"));
    assert.equal(qyAttack(good).attack, false);
});
test("QRY-17 three hundred lost links: 120 + 90 + 60 + 30", () => {
    const l = (n, again) => range(n).map((i) => ({ from: `https://a.example/${i}`, to: "https://me.example/", again })), r = qyLost([...l(120, { status: 200, hops: 0, links_to: [] }), ...l(90, { status: 404, hops: 0, links_to: [] }), ...l(60, { status: 200, hops: 1, links_to: [] }), ...l(30, null), ...l(50, { status: 200, hops: 0, links_to: ["https://me.example/"] })]);
    assert.deepEqual(r.by, { removed: 120, page_gone: 90, redirected: 60, not_checked: 30, website_gone: 0 });
    assert.deepEqual([r.lost.length, r.still], [300, 50]);
});
test("QRY-18 websites linking to three or more of ten rivals, and not to you", () => {
    const rivals = Object.fromEntries(range(10).map((r) => [`r${r}.example`, range(1_000).filter((s) => s % 10 >= r).map((s) => `s${s}.example`)])), mine = new Set(range(100).map((i) => `s${i}.example`)), g = qyLinkGap(mine, rivals);
    assert.equal(g.length, 720);
    assert.ok(g.every((x) => x.rivals.length >= 3 && !mine.has(x.site))); // s links to (last digit + 1) rivals: digits 2 to 9 pass, 8 in 10 of 900
});
test("QRY-19 four thousand broken pages: by value, one step, no circles", () => {
    const live = range(4_000).map((i) => ({ address: `https://me.example/shop/item-${i}`, title: `Item ${i}` })), r = qyRescue([...live.map((_, i) => ({ address: `https://me.example/old/item-${i}.html`, linking: i % 50, visits: i })), { address: "https://me.example/zzz", linking: 1, visits: 0 }], live);
    assert.equal(r.redirects.length, 4_000);
    assert.ok(r.redirects.every((x) => x.to === x.from.replace("/old/", "/shop/").replace(".html", "")));
    assert.ok(r.redirects.every((x, i) => i === 0 || r.redirects[i - 1].value >= x.value));
    const from = new Set(r.redirects.map((x) => x.from));
    assert.ok(r.redirects.every((x) => !from.has(x.to)));
    assert.deepEqual(r.ask.map((x) => x.from), ["https://me.example/zzz"]);
});
test("QRY-20 five hundred publishers: nobody who said no, no bought link, and a person sends", () => {
    const to = range(500).map((i) => ({ site: `p${i}.example`, contact: `news@p${i}.example`, person: i >= 490 })), r = qyLetters(to, new Set(range(40).map((i) => `p${i}.example`)), "Hello {site}, our bread study may help your readers.");
    assert.deepEqual([r.state, r.letters.length, r.left_out.length], ["draft", 450, 50]);
    for (const bad of ["We pay $50 for a link", "How much is a backlink? We buy", "a link for 40 dollars"])
        assert.equal(qyLetters(to, new Set(), bad).why, "pays_for_links", bad);
    assert.equal(qyLinkWorth({ linking: 60, on_topic: true, follow: true, open: true, signs: [] }).worth, "strong");
    assert.deepEqual(qyMentions("Good Bread", "me.example", [{ address: "https://n.example/", text: "We love Good Bread here", links: [] }, { address: "https://m.example/", text: "Good Bread", links: ["https://www.me.example/"] }]), ["https://n.example/"]);
    assert.equal(qyInside([{ address: "/a", title: "Rye bread", text: "", own: [] }, { address: "/b", title: "Shop", text: "try our rye bread today", own: [] }]).length, 1);
});
test("QRY-21 five million pages, stopped halfway: carries on, each once, never faster than allowed", () => {
    const n = size(5_000_000, 100_000), at = (i) => `https://big.example/${i}`, num = (a) => Number(a.slice(20) || 0), kids = (i) => [2 * i + 1, 2 * i + 2].filter((x) => x < n).map(at).concat(at(i >> 1)), hit = new Uint8Array(n);
    let c = new QyCrawl("https://big.example/0", n + 5), slow = Infinity;
    c.rules(404, "");
    const go = (most) => { for (let k = 0; k < most; k++) {
        const a = c.next();
        if (!a)
            return;
        const i = num(a);
        hit[i]++;
        slow = Math.min(slow, c.got(a, { status: 200, ms: 20, links: kids(i) }));
    } };
    go(n / 2);
    const saved = c.save();
    c = QyCrawl.from(saved);
    go(n);
    assert.equal(c.done, n);
    assert.ok(hit.every((x) => x === 1));
    assert.ok(slow >= 1_000);
});
test("QRY-22 text that only scripts bring: both views and the difference", () => {
    const p = qyFacts({ address: "https://a.example/", status: 200, hops: 0, headers: {}, ms: 1, html: "<title>Shop</title><div id=app>one two</div>", rendered: `<title>Shop</title><div id=app>${range(8).map((i) => `word${i}`).join(" ")}</div><a href=/x>x</a>` });
    assert.deepEqual([p.facts["words"], p.facts["js_words_pct"], p.facts["js_links_only"]], [2, 77, 1]); // 9 words with x: 7 of 9
});
test("QRY-23 250,000 addresses move, each in one step", () => {
    const n = size(250_000, 20_000), old = range(n).map((i) => ({ address: `https://old.example/c${i % 100}/item-${i}.php` })), homes = range(n).map((i) => ({ address: `https://new.example/c${i % 100}/item-${i}`, title: "" })), m = qyMove([...old, { address: "https://old.example/odd-thing" }], homes, new Map([["https://old.example/older", "https://old.example/c1/item-1.php"], ["https://old.example/x", "https://old.example/y"], ["https://old.example/y", "https://old.example/x"]]));
    assert.ok(old.every((o, i) => m.map.get(o.address) === homes[i].address));
    assert.equal(m.map.get("https://old.example/older"), "https://new.example/c1/item-1");
    assert.deepEqual([m.circles.length, m.ask], [2, ["https://old.example/odd-thing"]]);
    assert.ok([...m.map.values()].every((t) => !m.map.has(t)));
});
test("QRY-24 forty languages, 1,560 return links, exactly seven missing", () => {
    const L = "af am ar az be bg bn bs ca cs cy da de el en es et eu fa fi fr ga gl gu ha he hi hr hu hy id ig is it ja ka kk km kn ko".split(" "), gone = new Set(["af>am", "ar>en", "de>fr", "fr>de", "ja>ko", "it>es", "ko>af"]);
    assert.equal(L.length, 40);
    assert.equal(40 * 39, 1_560);
    const pages = L.map((l) => qyFacts({ address: `https://w.example/${l}`, status: 200, hops: 0, headers: {}, ms: 1, html: `<html lang=${l}>${L.filter((o) => !gone.has(`${l}>${o}`)).map((o) => `<link rel=alternate hreflang=${o} href=https://w.example/${o}>`).join("")}` }));
    qyWhole(pages, { robots_status: 404, robots_text: "", list_status: 404, list: null, now: T0 }, "https://w.example/en");
    assert.equal(pages.reduce((s, p) => s + p.facts["hl_no_return"], 0), 7);
    assert.deepEqual(qyReturns(pages).map((x) => `${x.from.slice(-2)}>${x.to.slice(-2)}`).sort(), [...gone].sort());
});
test("QRY-25 at a reduced size (2 billion lines are never run here): real robots, fakes, wasted visits, and parts that add up", () => {
    const n = size(4_000_000, 200_000), ranges = new QyRanges(["66.249.64.0/19", "2001:4860:4801::/48"]), parts = range(4).map(() => new QyLogReader([{ name: "Googlebot", ranges }])), L = (ip, path, st, ua) => `${ip} - - [25/Dec/2026:00:00:00 +0000] "GET ${path} HTTP/1.1" ${st} 12 "-" "${ua}"`, G = "Mozilla/5.0 (compatible; Googlebot/2.1)";
    const lines = [L("66.249.66.1", "/a/1", 200, G), L("66.249.95.255", "/a/2", 404, G), L("2001:4860:4801:10::5", "/b?x=1", 200, G), L("66.249.96.0", "/a", 200, G), L("9.9.9.9", "/a", 200, "Mozilla/5.0 Safari")];
    for (let i = 0; i < n; i++)
        parts[i % 4].line(lines[i % 5]);
    const s = qyLogJoin(parts.map((p) => p.sum)), g = s.robots["Googlebot"], f = n / 5;
    assert.deepEqual([s.lines, g.real, g.fake, s.people, s.broken], [n, 3 * f, f, f, 0]);
    assert.deepEqual(g.wasted, { status_404: f, address_with_extras: f });
    assert.ok(!JSON.stringify(s).includes("66.249"));
});
test("QRY-26 five causes planted at once: all found with their share, the rest not known", () => {
    const side = (shows, clicks, pos, counted = null) => ({ shows, clicks, position_x10: pos, counted }), ok = { status: 200, hidden: false }, d = qyDrop([{ page: "/broken", before: side(1_000, 300, 20), after: side(0, 0, 20), status: 404, hidden: false }, { page: "/hidden", before: side(1_000, 250, 20), after: side(100, 50, 20), status: 200, hidden: true }, { page: "/lower", before: side(1_000, 250, 20), after: side(900, 100, 80), ...ok }, { page: "/season", before: side(1_000, 200, 20), after: side(400, 80, 20), ...ok }, { page: "/counter", before: side(1_000, 200, 20, 200), after: side(1_000, 199, 20, 20), ...ok }, { page: "/odd", before: side(1_000, 200, 20), after: side(1_000, 190, 20), ...ok }]);
    assert.deepEqual(d.causes.map((c) => [c.cause, c.lost]), [["page_broken", 300], ["hidden", 200], ["counter_broken", 180], ["position", 150], ["demand", 120], ["not_known", 10]]);
    assert.equal(d.lost, 960);
    assert.equal(d.causes.reduce((s, c) => s + c.share_bp, 0), 10_000);
});
test("QRY-27 a fix is proved against untouched pages; a weak result is not sure", () => {
    const p = (n, up, spread) => range(n).map((i) => ({ before: 100, after: 100 + up + (i % 2 ? spread : -spread) }));
    assert.equal(qyProve(p(20, 30, 5), p(20, 0, 5)).answer, "worked");
    assert.equal(qyProve(p(20, 30, 5), p(20, 0, 5)).effect_pct, 30);
    assert.equal(qyProve(p(20, 5, 30), p(20, 0, 30)).answer, "not_sure");
    assert.equal(qyProve(p(20, -30, 5), p(20, 0, 5)).answer, "made_worse");
    assert.deepEqual([qyProve(p(4, 30, 5), p(20, 0, 5)).answer, qyProve(p(4, 30, 5), p(20, 0, 5)).why], ["not_sure", "too_few_pages"]);
});
test("QRY-28 100,000 words, 40 websites, two devices: 200,000 positions a day, each website its own", () => {
    const per = size(2_500, 250), b = new QyRankBook();
    for (const t of [0, 1])
        for (let s = 0; s < 40; s++)
            for (let i = 0; i < per; i++)
                for (const device of ["phone", "computer"])
                    b.add(`s${s}`, { word: `s${s} w${i}`, device, day: "2026-12-24", position_x10: 10 + (i % 90), shows: i, clicks: t });
    assert.equal(b.count("2026-12-24"), 40 * per * 2);
    assert.ok(b.read("s7").every((x) => x.word.startsWith("s7 ") && x.position_x10 === 10 + (x.shows % 90)));
    assert.equal(b.read("nobody").length, 0);
});
test("QRY-29 share of voice 14.29% with its working", () => {
    const v = qyVoice([{ word: "a", mine: 300, all: 1_000 }, { word: "b", mine: 200, all: 2_000 }, { word: "c", mine: 0, all: 500 }]);
    assert.equal(v.bp, 1_429);
    assert.equal(v.working, "(300 + 200 + 0) / (1000 + 2000 + 500) = 500 / 3500");
});
test("QRY-30 400 branches at 49 points: 19,600, with weak areas named", () => {
    let n = 0;
    for (let b = 0; b < 400; b++) {
        const at = { lat_e6: -1_950_000 + b * 1_000, lng_e6: 30_060_000 }, r = qyBranch(at, qyGridPoints(at.lat_e6, at.lng_e6, 500).map((p) => ({ ...p, position: p.lat_e6 > at.lat_e6 && p.lng_e6 > at.lng_e6 ? 15 : 2 })));
        n += r.asked;
        assert.deepEqual([r.good, r.weak, r.weak_areas], [40, 9, ["north_east"]]);
    }
    assert.equal(n, 19_600);
});
const ans = (q, a, time, more = {}) => ({ question: `q${q}`, assistant: `a${a}`, time, named: q < 100 + time * 50, cited: ["n.example"], says: {}, paid_by: "customer", ...more });
test("QRY-31 on samples: 500 questions, five assistants, four times: 10,000 answers as a range", () => {
    const r = qyAnswers(range(500).flatMap((q) => range(5).flatMap((a) => range(4).map((t) => ans(q, a, t)))));
    assert.equal(r.answers, 10_000);
    assert.deepEqual(r.assistants.map((x) => [x.asked, x.low_bp, x.high_bp]), range(5).map(() => [2_000, 2_000, 5_000]));
    assert.equal(qyAnswers([ans(1, 1, 0)]).assistants[0].low_bp, null); // 100/500 to 250/500
});
test("QRY-32 a wrong price: the page it came from, a drafted correction, checked again", () => {
    const w = qyWrongs([ans(1, 1, 0, { says: { price: "$29", city: "Kigali" }, cited: ["old.example"] })], { price: "$39", city: "Kigali" }, [{ address: "https://z.example/x", text: "costs $29" }, { address: "https://old.example/p", text: "only $29 now" }, { address: "https://me.example/", text: "$39" }], "2026-12-25");
    assert.equal(w.length, 1);
    assert.deepEqual([w[0].found_on[0], w[0].draft, w[0].state, w[0].check_again], ["https://old.example/p", "price: $29 -> $39", "draft", "2027-01-08"]);
    assert.equal(qyCheckAgain(w[0], ans(1, 1, 1, { says: { price: "$39" } })).state, "right_now");
    assert.equal(qyCheckAgain(w[0], ans(1, 1, 1, { says: { price: "$29" } })).state, "still_wrong");
});
test("QRY-33 an update and a change on one day: separated, or it cannot be", () => {
    const p = (n, up) => range(n).map((i) => ({ before: 100, after: 100 + up + (i % 2 ? 2 : -2) })), r = qySeparate(p(20, 10), p(20, -20));
    assert.ok(r.state === "separated" && r.update_pct === -20 && r.change.effect_pct === 30 && r.change.answer === "worked");
    assert.deepEqual(qySeparate(p(20, 10), []), { state: "cannot", why: "no_untouched_pages" });
});
test("QRY-34 3,000 old pages in four groups; no page that sells is removed", () => {
    const p = range(3_000).map((i) => ({ address: `/p${i}`, word: `w${i % 2_500}`, clicks: i % 4 ? i % 50 : 0, shows: i % 4 ? 500 : 3, sales: i % 20 === 0 ? 1 : 0, linking: i % 4 ? 1 : 0, changed_days: i % 2 ? 800 : 100 + (i % 4 ? 0 : 700), law: i % 97 === 0 })), r = qyOldPages(p), all = Object.values(r.group).flat();
    assert.equal(all.length, 3_000);
    assert.equal(new Set(all).size, 3_000);
    assert.ok(Object.values(r.group).every((g) => g.length > 0));
    const safe = new Set(p.filter((x) => x.sales || x.law).map((x) => x.address));
    assert.ok([...r.group.remove, ...r.group.join].every((a) => !safe.has(a)));
    assert.ok(Object.values(r.into).every((t) => !(t in r.into) && !r.group.remove.includes(t)));
});
test("QRY-35 a gap becomes an ad plan; the spend never passes the budget by a cent", () => {
    const d = qyAdDraft([{ word: "a", price: 50 }, { word: "dear", price: 99_999 }], 10_000, 7, "USD");
    assert.equal(d.per_day.reduce((a, b) => a + b, 0), 10_000);
    assert.deepEqual([d.state, d.words.map((w) => w.word)], ["draft", ["a"]]);
    assert.equal(qyAdDraft([], 3, 7, "USD"), null);
    const u = new QyPurse(10_000);
    let bought = 0;
    for (let i = 0; i < 5_000; i++)
        if (u.hold(33)) {
            bought++;
            u.settle(33, i % 2 ? 33 : 40);
        }
    assert.equal(bought, 303);
    assert.equal(u.spent, 9_999);
    assert.equal(u.hold(2), false);
    assert.equal(u.hold(1), true); // 303 x 33 = 9,999
    let door = 0;
    const q = new LiveQuery("own", "pro", () => T0, { ads: () => `ad${++door}` });
    assert.ok(q.toAds("own", d).ok);
    assert.deepEqual(new LiveQuery("own", "pro", () => T0).toAds("own", d), { ok: false, why: "no_door" });
});
test("QRY-36 page plans in twelve languages: each from its own pages, facts with sources, text of its own", () => {
    const L = "en fr rw sw ar es pt de hi zh ja ko".split(" "), plan = (l, own = true) => qyPagePlan({ word: "bread", lang: l, own_language: own, results: range(4).map((i) => ({ address: `https://${l}${i}.example`, lang: l, headings: [`${l} price`, `only ${i}`], words: 500 + i * 100 })), facts: [{ text: "Baked daily", source: "https://me.example" }, { text: "Best in the world", source: null }], also: [] });
    for (const l of L) {
        const p = plan(l);
        assert.ok(p.state === "draft" && p.parts.length === 1 && p.parts[0].heading === `${l} price` && p.facts.length === 1 && p.left_out[0] === "Best in the world");
    }
    assert.deepEqual(plan("fr", false), { state: "no_data", lang: "fr", why: "only_translated" });
    const src = [{ address: "/s", text: "one two three four five six seven eight nine ten" }];
    assert.deepEqual([qyCopied("one two three four five six seven eight nine ten", src).pct, qyCopied("we bake our own bread every day before the sun is up in town", src).ok], [100, true]);
});
test("QRY-37 300 clients, 300 reports, each its own logo, and nobody sees another", () => {
    const q = new LiveQuery("own", "max", () => T0), ids = [];
    for (let i = 0; i < 300; i++) {
        const c = q.addClient("own", `Client ${i}`, `logo${i}`);
        assert.ok(c.ok);
        ids.push(c.id);
        assert.ok(q.letIn("own", c.id, `p${i}`).ok);
    }
    for (let i = 0; i < 40; i++)
        assert.ok(q.addSite("own", `https://c${i}.example`, ids[i]).ok);
    assert.deepEqual(q.addSite("own", "https://c41.example", ids[41]), { ok: false, why: "plan_limit" });
    const r = q.reports("2027-01", (s) => ({ [s]: 1 }));
    assert.equal(r.length, 300);
    assert.ok(r.every((x, i) => x.logo === `logo${i}` && x.to.join() === `p${i}` && x.sites.every((s) => s.site === `c${i}.example` && Object.keys(s.figures).join() === s.site)));
    assert.equal(q.reports("2027-01", () => ({})).length, 0, "never twice");
    assert.deepEqual(q.mySites("p3"), ["c3.example"]);
    assert.equal(q.see("p3", "c4.example").ok, false);
    assert.ok(q.log.some((l) => l.who === "p3" && l.what === "refused"));
});
test("QRY-38 moving in with five years: every row accounted for, clashes listed, nothing changed silently", () => {
    const m = new QyMoveIn();
    let row = 0;
    for (let y = 2021; y < 2026; y++)
        for (let k = 0; k < 12; k++)
            for (let w = 0; w < 50; w++) {
                const day = `${y}-${String(k + 1).padStart(2, "0")}-01`;
                m.add({ file: "a.csv", row: ++row, tool: "A", day, word: `w${w}`, country: "RW", value: "1,000" });
                m.add({ file: "b.csv", row, tool: "B", day, word: `W${w}`, country: "RW", value: w === 0 ? "900" : "1000" });
            }
    m.add({ file: "a.csv", row: ++row, tool: "A", day: "2025-02-30", word: "x", country: "RW", value: "1" });
    m.add({ file: "a.csv", row: ++row, tool: "A", day: "2025-02-01", word: "x", country: "RW", value: "many" });
    m.add({ file: "a.csv", row: ++row, tool: "A", day: "2021-01-01", word: "w1", country: "RW", value: "1000" });
    m.add({ file: "a.csv", row: ++row, tool: "A", day: "2021-01-01", word: "w1", country: "RW", value: "7" });
    const r = m.report();
    assert.ok(m.adds_up);
    assert.deepEqual([r.rows, r.joined, r.repeats, r.faulty.map((f) => f.why), r.clashes.length, r.first, r.last], [6_004, 6_000, 1, ["day", "number", "same_tool_says_two"], 60, "2021-01-01", "2025-12-01"]);
    assert.equal(m.read("w0", "RW", "2021-01-01").state, "range");
});
test("QRY-39 a free source stops: own data goes on, old figures keep their day, nothing is bought", () => {
    const told = [], q = new LiveQuery("own", "pro", () => T0, { tell: (_, k) => told.push(k) });
    q.stopSource("chrome_bands", "2026-12-31");
    assert.deepEqual(q.sourceState("chrome_bands"), { state: "stopped", since: "2026-12-31" });
    assert.equal(q.sourceState("own_crawl").state, "working");
    assert.deepEqual(told, ["query_source_stopped"]);
    const j = qyJoin([{ source: "chrome_bands", value: 5, day: "2026-12-30" }, { source: "own_crawl", value: 6, day: "2027-01-10" }]);
    assert.ok(j.state === "range" && j.oldest === "2026-12-30");
    assert.ok(q.useReport("own").ok);
});
test("QRY-40 stays open (server cost is not measured): refunds and failures are taken out, and suppliers are $0", () => {
    const m = qyMonth([{ plan: "plus", paid: 2_900, refunded: 0, failed: false, server: 900 }, { plan: "plus", paid: 2_900, refunded: 2_900, failed: false, server: 900 }, { plan: "pro", paid: 8_900, refunded: 0, failed: true, server: 100 }, { plan: "max", paid: 24_900, refunded: 0, failed: false, server: 9_000 }]);
    assert.deepEqual([m.suppliers, m.income, m.server, m.by.plus.covered, m.by.pro.covered], [0, 27_800, 10_900, true, false]);
});
test("roles, limits, consent, fixes and privacy hold", () => {
    const told = [], put = [], q = new LiveQuery("own", "plus", () => T0, { page: (_, p, v) => { put.push(`${p}=${v}`); return true; }, tell: (_, k) => told.push(k) });
    assert.ok(q.addPerson("own", "man", "manager").ok);
    assert.ok(q.addPerson("man", "sta", "staff").ok);
    assert.equal(q.addPerson("man", "x", "owner").ok, false);
    assert.equal(q.addPerson("man", "man", "staff").ok, false);
    assert.ok(q.addSite("sta", "https://www.me.example/x").ok);
    assert.deepEqual(q.addSite("sta", "http://localhost"), { ok: false, why: "bad_address" });
    assert.deepEqual(q.connectGoogle("own", "me.example", true), { ok: false, why: "not_yours" });
    assert.deepEqual(q.askProof("man", "me.example"), { ok: false, why: "not_allowed" });
    assert.ok(q.askProof("own", "me.example").ok);
    assert.equal(q.sites.get("me.example").proven, false, "only the cloud's look proves it");
    assert.deepEqual(q.setCounter("own", "me.example", true), { ok: false, why: "prove_first" });
    q.sites.get("me.example").proven = true;
    assert.deepEqual(q.connectGoogle("own", "me.example", false), { ok: false, why: "no_consent" });
    assert.equal(q.connectGoogle("man", "me.example", true).ok, false);
    assert.ok(q.connectGoogle("own", "me.example", true).ok);
    q.ranks.add("me.example", { word: "a", device: "phone", day: "2026-12-24", position_x10: 10, shows: 1, clicks: 1 });
    assert.deepEqual(q.endGoogle("own", "me.example"), { ok: true, deleted: 1 });
    assert.equal(q.ranks.read("me.example").length, 0);
    const fx = { site: "me.example", page: "https://me.example/a", check: "title", before: "old", after: "new" }, d = q.draftFix("LynkAssist", fx);
    assert.ok(d.ok);
    assert.equal(q.goLive("own", d.id).ok, false, "never without a yes");
    assert.equal(q.approve("LynkAssist", d.id).ok, false);
    assert.equal(q.approve("sta", d.id).ok, false);
    assert.ok(q.approve("man", d.id).ok);
    assert.ok(q.goLive("man", d.id).ok);
    assert.ok(q.undo("own", d.id).ok);
    assert.deepEqual(put, ["title=new", "title=old"]);
    const e = q.draftFix("man", fx);
    assert.ok(e.ok);
    assert.deepEqual(q.approve("man", e.id), { ok: false, why: "same_person" });
    assert.deepEqual(q.refuse("own", e.id, " "), { ok: false, why: "needs_reason" });
    assert.equal(q.follow("sta", "me.example", range(1_200).map((i) => `w${i}`)).ok && q.left().keywords, 0);
    q.online = false;
    let ran = 0;
    assert.equal(q.later("crawl", "me.example", () => ran++), "waiting");
    q.later("crawl", "me.example", () => ran++);
    assert.equal(q.back(), 1);
    assert.equal(ran, 1);
    const v = { day: "2026-12-25", page: "/a", kind_of_source: "search", kind_of_device: "phone" };
    assert.ok(q.count("me.example", v).ok);
    assert.deepEqual(q.count("me.example", { ...v, email: "x" }), { ok: false, why: "private" });
    assert.deepEqual(q.visitsOf("me.example", "source"), { search: 1 });
    for (let i = 0; i < 5; i++)
        q.searched("me.example", "Rye Bread", true);
    q.searched("me.example", "rare", true);
    assert.deepEqual(q.searches("me.example", true), [{ word: "rye bread", n: 5 }]);
    assert.equal(q.searched("me.example", "call 0788 000 000", false), "thrown_away");
    assert.equal(q.watch("me.example", { status: 503, hidden: false }), "query_site_down");
    assert.equal(q.watch("me.example", { status: 503, hidden: false }), null);
    q.watch("me.example", { status: 200, hidden: false });
    assert.equal(q.watch("me.example", { status: 200, hidden: true }), "query_site_hidden");
    assert.equal(told.filter((k) => k === "query_site_down").length, 2);
    const pool = new QyPool();
    assert.deepEqual(pool.add("google_console", "b1", "bread", 9), { ok: false, why: "private" });
    for (let i = 0; i < 4; i++)
        pool.add("lynkomni_searches", `b${i}`, "bread", 10);
    assert.equal(pool.read("bread"), null);
    pool.add("lynkomni_searches", "b4", "bread", 10);
    assert.equal(pool.read("Bread"), 50);
    const club = new QyClub();
    assert.deepEqual(club.give("m0", "bakery", 5, "google_console", true), { ok: false, why: "private" });
    for (let i = 0; i < 4; i++)
        club.give(`m${i}`, "bakery", 1_234 * (i + 1), "counter", true);
    assert.deepEqual(club.see("m0"), { ok: false, why: "too_few" });
    club.give("m4", "bakery", 9_876, "counter", true);
    const s = club.see("m4");
    assert.ok(s.ok && s.members === 5 && s.place_pct === 80 && s.middle === 3_700);
    assert.deepEqual(qyThree([{ id: "a", kind: "fix", worth: 100, minutes: 10, what: "" }, { id: "b", kind: "fix", worth: 90, minutes: 1, what: "" }, { id: "c", kind: "write", worth: 5, minutes: 5, what: "" }, { id: "d", kind: "link", worth: 1, minutes: 50, what: "" }]).map((x) => x.id), ["b", "c", "d"]);
    assert.deepEqual([qyWorth(100, 300, 5_000), qyWorth(null, 1, 1)], [15_000, null]);
});
